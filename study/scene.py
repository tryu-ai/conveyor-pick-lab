"""A synthetic conveyor in SI units. Primitive geoms only. No hardware drivers."""

from dataclasses import dataclass
import math
import mujoco as mj


@dataclass(frozen=True)
class Carton:
    key: str
    x: float
    y: float
    h: float
    kg: float


CARTONS = (
    Carton("small", 0.16, 0.11, 0.092, 0.18),
    Carton("medium", 0.206, 0.164, 0.104, 0.29),
    Carton("long", 0.296, 0.143, 0.108, 0.36),
    Carton("wide", 0.267, 0.237, 0.110, 0.44),
)
BOX = {b.key: b for b in CARTONS}
GUIDE = {"open": None, "close": 0.218, "wide": 0.291}
START = -0.98
SENSOR = 0.14
REST = 0.218
TRAY_X = 0.83
TRAY_Y = -0.681
TARGET = (0.215, 0.202)
MOUTH = 0.724
FUNNEL = (-0.738, -0.108)
EXIT = 0.044
HALF_BELT = 0.414
FINGER_CENTRE = 0.165
FINGER_HALF = 0.010


def pieces(gap):
    """Centerline and half-size for each solid rail. The inner face sets the throat."""
    if gap is None:
        return
    x1, x2 = FUNNEL
    depth = 0.011
    for s in (-1, 1):
        angle = math.atan2(s * (gap - MOUTH) / 2, x2 - x1)
        width = math.hypot(x2 - x1, (MOUTH - gap) / 2)
        # Offset along the outward normal to keep the two inner faces symmetric.
        mid = (
            (x1 + x2) / 2 - s * math.sin(angle) * depth,
            s * ((MOUTH + gap) / 4 + math.cos(angle) * depth),
            0.067,
        )
        yield (f"angle{s}", mid, (width / 2, depth, 0.061), angle)
        yield (
            f"exit{s}",
            ((x2 + EXIT) / 2, s * (gap / 2 + depth), 0.067),
            ((EXIT - x2) / 2, depth, 0.061),
            0.0,
        )


def vec(values):
    return " ".join(format(x, ".12g") for x in values)


def xml(carton, guide, dt=0.001, grip=1.15, guide_mu=0.24, belt_mu=0.66):
    rail = "\n".join(
        f'<geom name="{name}" class="rail" pos="{vec(p)}" size="{vec(hw)}" euler="0 0 {yaw}"/>'
        for name, p, hw, yaw in pieces(GUIDE[guide])
    )
    walls = []
    for sign in (-1, 1):
        for axis in (0, 1):
            size = [TARGET[0] + 0.018, TARGET[1], 0.021]
            size[axis] = 0.009
            position = [TRAY_X, TRAY_Y, 0.021]
            position[axis] += sign * (TARGET[axis] + 0.009)
            walls.append(
                f'<geom name="wall{sign}_{axis}" pos="{vec(position)}" size="{vec(size)}" rgba=".32 .43 .57 1"/>'
            )
    jaws = ""
    for key, sign in [("near", -1), ("far", 1)]:
        jaws += f"""
      <body name="{key}" pos="0 {sign * FINGER_CENTRE} 0" gravcomp="1">
        <joint type="slide" name="{key}" axis="0 {-sign} 0" limited="true" range="0 .143" damping=".15"/>
        <geom type="box" name="pad_{key}" pos="0 0 .056" size=".042 {FINGER_HALF} .056" mass=".082" priority="3" rgba=".05 .16 .23 1" condim="4" friction="{grip} .006 .0001"/>
      </body>"""
    moves = ""
    for key, kp, kv, limit in [
        ("x", 3000, 98, 36),
        ("y", 3000, 105, 37),
        ("z", 4050, 121, 36),
        ("yaw", 110, 2.9, 2.3),
        ("near", 480, 8, 10),
        ("far", 480, 8, 10),
    ]:
        moves += f'<position name="motor_{key}" joint="{key}" kp="{kp}" kv="{kv}" forcelimited="true" forcerange="-{limit} {limit}"/>\n'
    b = carton
    return f"""<mujoco model="Before the Pick">
  <compiler angle="radian"/>
  <option timestep="{dt}" gravity="0 0 -9.81" cone="elliptic" solver="Newton" iterations="50" tolerance="1e-10" integrator="implicitfast" impratio="5"/>
  <default>
    <geom type="box" condim="3" friction=".55 .004 .0001" solref=".007 1" solimp=".97 .995 .001"/>
    <default class="rail">
      <geom priority="2" friction="{guide_mu} .004 .0001" rgba=".34 .54 .62 1"/>
    </default>
  </default>
  <worldbody>
    <light pos="-1 -1 3" dir="1 1 -3"/>
    <camera name="overview" pos="1.2 -2.8 2.45" xyaxes=".922 .39 0 -.25 .59 .77"/>
    <geom name="floor" pos="0 0 -.535" size="6 5 .025" rgba=".84 .88 .9 1"/>
    {rail}
    <geom name="tray" size="{TARGET[0] + 0.018} {TARGET[1] + 0.018} .020" pos="{TRAY_X} {TRAY_Y} -.020" rgba=".51 .73 .64 1"/>
    {" ".join(walls)}
    <body name="belt">
      <joint type="slide" name="belt" axis="1 0 0"/>
      <geom name="tread" type="box" pos="0 0 -.035" size="5 {HALF_BELT} .035" mass="65" priority="1" friction="{belt_mu} .005 .0001" rgba=".23 .31 .37 1"/>
    </body>
    <body name="tool" gravcomp="1">
      <inertial pos="0 0 .137" mass=".85" diaginertia=".015 .008 .014"/>
      <joint type="slide" name="x" axis="1 0 0"/>
      <joint type="slide" name="y" axis="0 1 0"/>
      <joint type="slide" name="z" axis="0 0 1"/>
      <joint type="hinge" name="yaw" axis="0 0 1"/>
      <geom type="box" name="bar" pos="0 0 .146" size=".051 .186 .029" rgba=".99 .65 .10 1"/>
      <geom type="cylinder" name="neck" pos="0 0 .205" size=".04 .03" rgba=".14 .23 .32 1"/>
      {jaws}
    </body>
    <body name="parcel">
      <freejoint name="free"/>
      <geom name="case" size="{vec((b.x / 2, b.y / 2, b.h / 2))}" mass="{b.kg}" rgba=".92 .44 .14 1"/>
    </body>
  </worldbody>
  <equality>
    <joint name="symmetric_slide" joint1="near" joint2="far" polycoef="0 1 0 0 0" solref=".004 1" solimp=".995 .999 .001"/>
  </equality>
  <actuator>
    <velocity name="conveyor" joint="belt" kv="3200" forcelimited="true" forcerange="-100 100"/>
    {moves}
  </actuator>
</mujoco>
"""


def setup(shape, guide, **kwargs):
    model = mj.MjModel.from_xml_string(xml(BOX[shape], guide, **kwargs))
    assert (model.nq, model.nv, model.nu) == (14, 13, 7)
    assert model.joint("free").qposadr[0] == 7
    assert [model.joint(i).name for i in range(8)] == [
        "belt",
        "x",
        "y",
        "z",
        "yaw",
        "near",
        "far",
        "free",
    ]
    return model


def start(model, shape, speed, offset, angle):
    half = math.radians(angle / 2)
    d = mj.MjData(model)
    d.qpos[:] = (
        0,
        SENSOR,
        0,
        REST,
        0,
        0,
        0,
        START,
        offset,
        BOX[shape].h / 2 + 0.00005,
        math.cos(half),
        0,
        0,
        math.sin(half),
    )
    d.qvel[0] = speed
    d.qvel[7] = speed
    d.ctrl[:] = (speed, SENSOR, 0, REST, 0, 0, 0)
    mj.mj_forward(model, d)
    assert d.ncon == 0
    return d
