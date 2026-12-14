# A paired conveyor test, fixed before scoring the grid

December 14, 2026. See [original question](intent.md). Exploratory engineering study of a synthetic scene. We built and tried a commissioning set before writing this protocol. The hash protects inputs against accidental changes, not against backdating.

## Calibration disclosure

The six starting pairs in (mm, degrees) were (0, 0), (24, −17), (−73, 23), (114, 0), (148, −32), (−159, −31). With four shapes, three feed geometries and two targets these give 144 trials. The scene helped choose dimensions, controller and tolerances. We fixed a floating point equality check at the lift boundary, coupled the two jaw joints to reduce lateral oscillation, and required a normal load before counting pad contact. In the final commissioning scene both 1 and 0.5 ms steps returned 114 placed, 16 not lifted and 14 not reaching the sensor. In particular, wider guides worked well with center targeting on these examples. None is in the scored grid. Calibration is a reason to expect favorable results, not additional evaluation data.

## Test grid

- Workpieces are rigid boxes from [scene.py](scene.py), measured in metres and kilograms. At release each starts at x = −0.98 m, moving with the conveyor. Lateral offsets in mm are −185, −135, −85, −35, +35, +85, +135 and +185. Yaws are −54, −36, −18, 0, +18, +36 and +54 degrees. Four shapes × eight offsets × seven yaws = 224 starting conditions. This is a stress grid, not a sampled parcel mix.
- For each condition run all six combinations. Feed is open, 218 mm exit or 291 mm exit. The gripper targets either the centerline with zero yaw or a one-time measurement of the item's lateral coordinate and long-axis yaw (modulo π). Both get the same crossing event and known belt speed. No controller follows subsequent y or yaw drift. One noiseless pose read is not a detector or an upper bound on control. "Open" describes no guide, not the gripper.
- The primary comparison uses 1 ms integration, 4 ms controller period, belt speed 0.44 m/s, rail friction 0.24, belt friction 0.66 and pad friction 1.15. Primary counts and rates use all 224 attempts per combination. Separately restrict **all six methods** to the three shapes whose smaller side fits 218 mm (168 each). The 237 mm carton cannot pass the 218 mm throat upright. That does not explain every possible delay.
- Use paired counts of additional and lost deliveries between configurations, by shape and across the grid. Start with open/center as the reference, then directly compare the 291 mm guide with a center target to open feed with pose. Report stage failures and the conditional rate among those reaching the trigger. Do not call a rate on triggered cases alone a delivery rate. Track individual delivery flips under perturbation and do not pool repeated variants into a larger sample.
- Budget illustration only. Compare the rate difference times an assumed avoidable cost per undelivered item and a planned number of isolated attempts to a given additional fixed cost. Do not infer service costs, line capacity, customer ROI or safety. Assume equal costs of misses only as a starting sensitivity, then expose different costs by stage. Retain negative values.

## Outcome rules, in priority order

1. Flag an attempt for inspection if the solver warns, time or state integrity fails or any integration step reports more than 6 mm of overlap. Count it as an attempted, unsuccessful transfer. Show the number explicitly.
2. Trigger at the first controller sample with carton center x ≥ 0.14 m. If it never crosses by the nominal travel time plus 0.80 s (rounded down to a controller sample), stop with no trigger. The label "blocked" is a deadline failure, not proof of a permanent jam.
3. Check for secure pickup until 1.64 s after the trigger. The lowest carton point must be at least 120 mm above the belt with both pads carrying a normal load over 0.1 N each for at least 20 consecutive 4 ms samples, and clear with both pads loaded at the final lift check. Otherwise stop at that check. The parcel is never attached to the tool.
4. During horizontal transfer after the lift checkpoint and before 2.74 s, mark a loss if clearance drops under 120 mm or a continuous sequence without both pads loaded reaches ten samples. A loss stays a failure even if the workpiece bounces into the tray. Failures during descent or release are classified at tray inspection.
5. At all 26 controller samples from 3.98 to 4.08 s inclusive, require the full oriented carton footprint inside the tray, over 0.1 N reaction on the tray floor, tilt ≤5°, speeds ≤0.03 m/s and ≤0.15 rad/s, and no tool surface applying more than 0.1 N of normal force. Otherwise count as a tray failure. A success must clear all stages. Force is summed by geometric surface before thresholding. Forces and contact geometry are recomputed at the sampled state. Durations for gates refer to sample counts, not continuous-time proof.

## Sensitivity, each applied alone

Repeat **all** combinations on five additional grids, always starting from the same poses.

- Half step, 0.5 ms, while keeping the controller period fixed.
- Belt speed 0.66 m/s. Give the same exact speed to each controller.
- Less slippery guide surface, friction 0.48.
- Less grip, pad friction 0.30.
- Noisy pose. A deterministic bounded synthetic perturbation (up to 24 mm and 8° either way) fixed by condition, shared between all guides. Same centerline policy. This is a scenario, not a measured camera distribution.

Report each separately. No significance intervals or extrapolation from correlated, deliberately selected conditions. Consider a second independent set only as a new, separately labeled check. Failure to match after changing solver version or platform is a result to investigate, not a reason to discard trials.
