"""Run a single isolated attempt. No grasp flags, constraints or resets inside a trial."""

from dataclasses import dataclass, asdict
import math
import numpy as np
import mujoco as mj
from scene import BOX, REST, SENSOR, START, TARGET, TRAY_X, TRAY_Y, start

CONTROL = 0.004
END_LIFT = 1.64
END_CYCLE = 4.08
WAIT = 0.80
CONTACT_GATE = 0.08
MIN_CLEARANCE = 0.12
HOLD = 0.10
MAX_OVERLAP = 0.006


@dataclass(frozen=True)
class Input:
    shape: str
    offset: float
    angle: float
    speed: float = 0.44
    shift: float = 0.0
    turn: float = 0.0


def head(quaternion):
    w, x, y, z = quaternion
    a = math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
    return (a + math.pi / 2) % math.pi - math.pi / 2


def ease(t, a, b):
    if t <= a:
        return 0.0
    if t >= b:
        return 1.0
    u = (t - a) / (b - a)
    return (3 - 2 * u) * u * u


def controls(t, speed, lateral, angle):
    # Feed forward the approximate steady tracking delay of the x servo.
    x = SENSOR + speed * (min(t, END_LIFT) + 0.03267)
    extra = max(0.0, t - END_LIFT)
    x += speed * min(extra, 0.18) * (1 - min(extra, 0.18) / 0.36)
    recenter = ease(t, END_LIFT, 2.68)
    x += (TRAY_X - x) * recenter
    tracking = ease(t, 0.00, 0.385)
    y = lateral * tracking * (1 - recenter) + TRAY_Y * recenter
    yaw = angle * tracking * (1 - recenter)
    z = (
        REST
        + (0.014 - REST) * ease(t, 0.33, 0.71)
        + (0.244 - 0.014) * ease(t, 1.18, 1.58)
    )
    z += (0.060 - 0.244) * ease(t, 2.74, 3.14) + (REST - 0.060) * ease(t, 3.57, 3.94)
    closed = 0.139 * (ease(t, 0.78, 1.10) - ease(t, 3.255, 3.50))
    return (speed, x, y, z, yaw, closed, closed)


def halfspan(b, q):
    rot = np.empty(9)
    mj.mju_quat2Mat(rot, q)
    return np.abs(rot.reshape(3, 3)) @ np.array([b.x / 2, b.y / 2, b.h / 2]), rot[8]


def bottom(b, q):
    w, x, y, z = q[10:14]
    extent = (
        abs(2 * (x * z - w * y)) * b.x / 2
        + abs(2 * (y * z + w * x)) * b.y / 2
        + abs(1 - 2 * (x * x + y * y)) * b.h / 2
    )
    return q[9] - extent


def meets(info):
    """All five constraints must hold on every observation in the final window."""
    return (
        info["margin"] >= 0
        and info["contact"]
        and info["upright"] >= math.cos(math.radians(5))
        and info["linear"] <= 0.03
        and info["angular"] <= 0.15
        and info["clear"]
    )


def run(model, trial, policy, record=False):
    assert policy in ("center", "pose")
    d = start(model, trial.shape, trial.speed, trial.offset, trial.angle)
    box = BOX[trial.shape]
    dt = model.opt.timestep
    steps = round(CONTROL / dt)
    assert steps >= 1 and abs(steps * dt - CONTROL) < 1e-10
    jaw0 = model.geom("pad_near").id
    jaw1 = model.geom("pad_far").id
    bar = model.geom("bar").id
    item = model.geom("case").id
    floor = model.geom("tray").id
    end_nominal = (SENSOR - START) / trial.speed
    max_start = math.floor((end_nominal + WAIT) / CONTROL + 1e-10)
    frames = [] if record else None
    trigger = None
    lift_ok = stable_ok = False
    grip_time = best_contact = 0
    peak = 0.0
    worst_gap = 0.0
    q = d.qpos
    ty = orient = None
    clear_samples = settled_samples = 0
    unsupported = max_unsupported = 0
    broken = False
    force = np.zeros(6)
    lost = False
    arrived = False
    now = 0

    def loaded():
        loads = {}
        for idx, c in enumerate(d.contact):
            if c.geom1 == item:
                other = c.geom2
            elif c.geom2 == item:
                other = c.geom1
            else:
                continue
            mj.mj_contactForce(model, d, idx, force)
            loads[other] = loads.get(other, 0.0) + force[0]
        return {idx for idx, val in loads.items() if val > 0.1}

    while True:
        if record and now % 5 == 0:
            frames.append([float(t) for t in q])
        if trigger is None and q[7] >= SENSOR:
            trigger = now
            arrived = True
            ty = float(q[8])
            orient = head(q[10:])
            lateral = ty + trial.shift if policy == "pose" else 0.0
            target_yaw = orient + math.radians(trial.turn) if policy == "pose" else 0.0
        if trigger is None and now >= max_start:
            break
        if trigger is not None:
            u = (now - trigger) * CONTROL
            if now - trigger >= round(1.10 / CONTROL):
                # Refresh contact geometry and loads at the exact sampled pose.
                mj.mj_forward(model, d)
                bottom_now = bottom(box, q)
                peak = max(peak, bottom_now)
                if now - trigger <= round(END_LIFT / CONTROL):
                    if bottom_now >= MIN_CLEARANCE:
                        contacts = loaded()
                        grip_time = (
                            grip_time + 1
                            if (jaw0 in contacts and jaw1 in contacts)
                            else 0
                        )
                        best_contact = max(best_contact, grip_time)
                    else:
                        grip_time = 0
                    if now - trigger == round(END_LIFT / CONTROL):
                        lift_ok = (
                            best_contact * CONTROL >= CONTACT_GATE and grip_time > 0
                        )
                        if not lift_ok:
                            break
                elif now - trigger < round(2.74 / CONTROL):
                    contacts = loaded()
                    unsupported = (
                        0
                        if (jaw0 in contacts and jaw1 in contacts)
                        else unsupported + 1
                    )
                    max_unsupported = max(max_unsupported, unsupported)
                    if bottom_now < MIN_CLEARANCE or unsupported >= 10:
                        lost = True
                if u >= END_CYCLE - HOLD - 1e-9:
                    span, up = halfspan(box, q[10:])
                    margin = min(
                        TARGET[0] - abs(q[7] - TRAY_X) - span[0],
                        TARGET[1] - abs(q[8] - TRAY_Y) - span[1],
                    )
                    contacts = loaded()
                    info = dict(
                        margin=margin,
                        contact=floor in contacts,
                        upright=up,
                        linear=np.linalg.norm(d.qvel[7:10]),
                        angular=np.linalg.norm(d.qvel[10:13]),
                        clear=not contacts.intersection([jaw0, jaw1, bar]),
                    )
                    clear_samples += 1
                    settled_samples += int(meets(info))
            if u >= END_CYCLE - 1e-9:
                stable_ok = (
                    settled_samples == clear_samples
                    and clear_samples == round(HOLD / CONTROL) + 1
                )
                break
            d.ctrl[:] = controls(u, trial.speed, lateral, target_yaw)
        for _ in range(steps):
            mj.mj_step(model, d)
            if d.ncon:
                worst_gap = min(worst_gap, float(d.contact.dist.min()))
        now += 1
        if abs(d.time - now * CONTROL) > 1e-6 or not math.isfinite(float(q[7])):
            broken = True
            break
    if record and now % 5:
        frames.append(list(map(float, q)))
    if (
        broken
        or d.warning.number.any()
        or not np.isfinite(q).all()
        or -worst_gap > MAX_OVERLAP
    ):
        status = "inspect"
    elif not arrived:
        status = "blocked"
    elif not lift_ok:
        status = "miss"
    elif lost:
        status = "lost"
    elif not stable_ok:
        status = "tray"
    else:
        status = "placed"
    out = dict(
        **asdict(trial),
        policy=policy,
        outcome=status,
        elapsed_ms=now * 4,
        seen_ms=-1 if trigger is None else trigger * 4,
        seen_mm="" if ty is None else round(ty * 1000, 4),
        seen_deg="" if orient is None else round(math.degrees(orient), 4),
        reach_mm=round(1000 * float(q[7]), 4),
        lift_mm=round(1000 * float(peak), 4),
        pad_ms=4 * best_contact,
        unheld_ms=4 * max_unsupported,
        overlap_mm=round(-1000 * worst_gap, 6),
        settled=settled_samples,
        end_y_mm=round(1000 * float(q[8]), 3),
        end_z_mm=round(1000 * float(q[9]), 3),
    )
    return out, frames
