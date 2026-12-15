"""Axes for the timed dispatch experiment. Pure standard library."""

SHAPES = ("small", "medium", "long", "wide")
POSES = ((-110, 40), (-50, -20), (50, 0), (110, -40))  # lateral mm, yaw degrees
SPEEDS = (440, 660)  # mm/s
SHIFTS = (0, 60)  # mm
PLANS = ("instant", "stale", "early", "track")
DEADLINE = 500  # ms from pose
PERIOD = 4  # ms
MAX_TICK = DEADLINE // PERIOD
MODES = ("full", "half", "crop", "text")
CASES = tuple((shape, mm, angle) for shape in SHAPES for mm, angle in POSES)


def tick_after(ns, plan, early):
    """Ceil positive elapsed time to a sample. early is exact ticks between gates."""
    if plan not in PLANS or type(early) is not int or early < 0:
        raise ValueError(plan)
    if type(ns) is not int or ns < 0:
        raise ValueError(ns)
    if plan == "instant":
        return 0
    ticks = (ns + PERIOD * 1_000_000 - 1) // (PERIOD * 1_000_000)
    return max(0, ticks - early) if plan == "early" else ticks


def request_outcome(expect, decision, tick, physical):
    if expect not in ("Y", "N") or decision not in ("Y", "N", "?"):
        raise ValueError("expected and actual")
    if decision == "?":
        return "invalid"
    if tick > MAX_TICK:
        return "timeout"
    if decision != expect:
        return "omitted" if expect == "Y" else "wrong_call"
    if decision == "N":
        return "passed"
    return physical
