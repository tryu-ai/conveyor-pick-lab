# Where should the next improvement go?

December 14, 2026. Design notes before commissioning the scene. This is a local chronological record, not external preregistration.

## Buyer question

A parcel arrives off-center. Should we narrow the feed, give the gripper a better target, combine those changes, or separate some cartons before the station? Compare on the **same attempted arrivals**. Count a carton stopped before pickup as a failed delivery. Compare successful deliveries per assigned item and a break-even cost per item under explicit assumptions. Do not translate an isolated trial into hourly line capacity.

## Planned comparison

A primitive rigid carton, a driven belt, optional fixed guides, a Cartesian carriage with two physical jaw pads, and a receiving tray. No policy learning, recorded customer poses, adhesive constraints, attaching or teleporting a carton to the tool. A grip must survive gravity, acceleration and contact. No hardware connection.

- Hold the tracking and closing schedule fixed across the primary comparisons. First test open feed, close guides and wider guides. Cross these with a centerline grasp and a single downstream pose reading. Both controllers may use the same passage trigger and belt speed. The pose version sees a noiseless synthetic measurement at one instant. It is an informative reference, not a vision system or a bound on all policies.
- Compare side by side on multiple carton shapes and identical initial offsets and yaw angles, then stress the assumptions. Include at least one shape that cannot pass the tight guides. Flag this geometric incompatibility separately. It would be misleading to attribute that result to AI or claim it was discovered by the simulator.
- Distinguish not reaching the trigger, not securing a lift, losing the carton after lifting and failing to release it stably inside the tray. Log unstable simulations and implausible contact penetration separately. No silent retries. Include cases where the guides hurt or the pose reading fails.
- Tune on a small, clearly separated commissioning set. Freeze geometry, controller parameters, gates, seeds, and comparisons before scoring a different paired set. Report counts, additional deliveries and regressions, including geometrically feasible-only results. Use separate checks for time step, grip and alignment assumptions. Show where switching the work mix changes the decision, or report that it did not.
- Explicitly limit any claim to the specified simulated cases. Independent objects, simple rigid bodies, a single contact law, known dimensions and simplified sensor timing cannot validate a factory installation. Jams involving several parcels, camera failures, labels, packaging deformation, station uptime, real prices and safety are outside this test.

## Starting evidence

- [China Post's Beijing procurement notice](https://www.chinapost.com.cn/cn/report/2607/9487-1.htm) lists upstream separation, spacing, centering and feed equipment. That establishes an equipment choice. It does not price a guide or a software service.
- [Guangdong postal regulator](https://gd.spb.gov.cn/gdsyzglj/c106051/c106054/202607/acfbe81492fd4e40bbb03cb14610b059.shtml) reports an extended adaptation period for perception and oddly shaped parcels at a real facility. No factory measurements are used here.
- [Wiegley and colleagues on orienting parts with passive fences](https://peshkin.mech.northwestern.edu/publications/1997_Wiegley_CompleteAlgorithmFences.pdf) and [NIST on uncertainty and singulation](https://www.nist.gov/publications/simulation-based-line-evaluation-singulation-plans-handle-perception-uncertainty) establish prior work. Passive alignment and simulation are established techniques. The deliverable is a replayable comparison linking both interventions to completed, settled transfers with a shared denominator.
- [Independent discussion of robot reliability and item quality](https://cap.csail.mit.edu/stunt-or-substance-what-figures-robot-marathon-means-mit-csail-graduate-student-wil-norton) motivates tracking separate outcomes. The experiment is not an evaluation of any commercial robot.
