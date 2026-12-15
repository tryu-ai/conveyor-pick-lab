"""Move the plant while waiting. Preserve the existing pick and outcome criteria."""

from pathlib import Path
import math
import sys
import numpy as np
import mujoco as mj

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "study"))

from cycle import (
    CONTACT_GATE,
    CONTROL,
    END_CYCLE,
    END_LIFT,
    HOLD,
    MAX_OVERLAP,
    MIN_CLEARANCE,
    WAIT,
    bottom,
    controls,
    ease,
    halfspan,
    head,
    meets,
)
from scene import BOX, SENSOR, START, TARGET, TRAY_X, TRAY_Y, start

STEP = round(1000 * CONTROL)
assert STEP == 4
LIFT = round(END_LIFT / CONTROL)
FINISH = round(END_CYCLE / CONTROL)
WINDOW = round(HOLD / CONTROL)
GATE = round(CONTACT_GATE / CONTROL)


def actuate(k, speed, y, yaw, lag_ticks, follow):
    u = k * CONTROL
    cmd = list(controls(u, speed, y, yaw))
    if follow:
        # Advance the moving target by known travel since the measurement.
        # Ease off that correction together with the original tracking component.
        cmd[1] += speed * (lag_ticks * CONTROL) * (1 - ease(u, END_LIFT, 2.68))
    return cmd


def divert(model, trial, lag_ticks, follow=False, record=False, lead_mm=0):
    """One isolated diversion request. lag_ticks is measured from the read event.
    Until the pose trigger both the early read and the response are inert.
    """
    if type(lag_ticks) is not int or not 0 <= lag_ticks <= 1000:
        raise ValueError("Delay must be 0–1,000 integer control ticks")
    if not 0 <= lead_mm <= (SENSOR - START) * 1000:
        raise ValueError("Read gate outside approach")
    substeps = round(CONTROL / model.opt.timestep)
    assert substeps >= 1 and abs(model.opt.timestep * substeps - CONTROL) < 1e-10
    b = BOX[trial.shape]
    d = start(model, trial.shape, trial.speed, trial.offset, trial.angle)
    q = d.qpos
    near, far, cross, item, floor = [
        model.geom(key).id for key in ("pad_near", "pad_far", "bar", "case", "tray")
    ]
    force = np.zeros(6)

    def loaded():
        loads = {}
        for i, c in enumerate(d.contact):
            if item != c.geom1 and item != c.geom2:
                continue
            other = c.geom2 if c.geom1 == item else c.geom1
            mj.mj_contactForce(model, d, i, force)
            loads[other] = loads.get(other, 0.0) + force[0]
        return {key for key, val in loads.items() if val > 0.1}

    read_at = trigger = sent = None
    cutoff = math.floor(((SENSOR - START) / trial.speed + WAIT) / CONTROL + 1e-10)
    now = consecutive = longest = unsupported = gap = settled = 0
    lifted = lost = broken = False
    low = peak = error = 0.0
    frames = [] if record else None
    while True:
        if record and now % 5 == 0:
            frames.append(list(map(float, q)))
        if read_at is None and q[7] >= SENSOR - lead_mm / 1000:
            read_at = now
        if trigger is None:
            if q[7] >= SENSOR:
                assert read_at is not None
                trigger = now
                y = float(q[8]) + trial.shift
                yaw = head(q[10:]) + math.radians(trial.turn)
                sent = max(trigger, read_at + lag_ticks)
                at_trigger = float(q[7])
            elif now >= cutoff:
                break
        if sent is not None and now >= sent:
            k = now - sent
            if k == 0:
                error = float(q[7]) - at_trigger
            if k >= round(1.10 / CONTROL):
                mj.mj_forward(model, d)
                z = bottom(b, q)
                peak = max(peak, z)
                if k <= LIFT:
                    hands = loaded() if z >= MIN_CLEARANCE else set()
                    consecutive = (
                        consecutive + 1 if near in hands and far in hands else 0
                    )
                    longest = max(longest, consecutive)
                    if k == LIFT:
                        lifted = longest >= GATE and consecutive > 0
                        if not lifted:
                            break
                elif k < round(2.74 / CONTROL):
                    hands = loaded()
                    unsupported = (
                        0 if near in hands and far in hands else unsupported + 1
                    )
                    gap = max(gap, unsupported)
                    if z < MIN_CLEARANCE or unsupported >= 10:
                        lost = True
                if k >= FINISH - WINDOW:
                    span, up = halfspan(b, q[10:])
                    hands = loaded()
                    settled += int(
                        meets(
                            dict(
                                margin=min(
                                    TARGET[0] - abs(q[7] - TRAY_X) - span[0],
                                    TARGET[1] - abs(q[8] - TRAY_Y) - span[1],
                                ),
                                contact=floor in hands,
                                upright=up,
                                linear=np.linalg.norm(d.qvel[7:10]),
                                angular=np.linalg.norm(d.qvel[10:13]),
                                clear=not hands.intersection([near, far, cross]),
                            )
                        )
                    )
            if k >= FINISH:
                break
            d.ctrl[:] = actuate(k, trial.speed, y, yaw, sent - trigger, follow)
        # During inference the original belt setpoint stays active.
        for _ in range(substeps):
            mj.mj_step(model, d)
            if d.ncon:
                low = min(low, float(d.contact.dist.min()))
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
        or -low > MAX_OVERLAP
    ):
        status = "inspect"
    elif trigger is None:
        status = "blocked"
    elif not lifted:
        status = "miss"
    elif lost:
        status = "lost"
    elif settled != WINDOW + 1:
        status = "tray"
    else:
        status = "placed"

    def ms(n):
        return -1 if n is None else n * STEP

    return dict(
        outcome=status,
        read_ms=ms(read_at),
        seen_ms=ms(trigger),
        action_ms=ms(sent),
        elapsed_ms=ms(now),
        travel_mm=round(1000 * error, 4),
        overlap_mm=round(-1000 * low, 6),
        pad_ms=STEP * longest,
        unheld_ms=STEP * gap,
        settled=settled,
        lift_mm=round(1000 * peak, 4),
        reach_mm=round(1000 * float(q[7]), 4),
    ), frames
