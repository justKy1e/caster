# Regions and combined distortions

Each link opens a front view on GitHub Pages. Press `2` to turn the cast 42° or click an image here to see the 864 × 648 render. These studies use the 256 volume. The [stack controls](order.png) let you change the order on one head or in the global stack.

| Study                                                                                                | Front                                                                                      | Three-quarter                                                                                              |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [Ripple](https://justky1e.github.io/caster/?head=napoleon#ripple)                                    | ![Ripple, front](ripple-front.png)<br>15.98 mean · 292 max                                 | ![Ripple, three-quarter](ripple-three-quarter.png)<br>12.80 mean · 328 max                                 |
| [Nose drag](https://justky1e.github.io/caster/?head=napoleon#nose-drag)                              | ![Nose drag, front](nose-drag-front.png)<br>16.22 mean · 288 max                           | ![Nose drag, three-quarter](nose-drag-three-quarter.png)<br>12.92 mean · 285 max                           |
| [Half-face slice](https://justky1e.github.io/caster/?head=womans-head#half-slice)                    | ![Half-face slice, front](half-slice-front.png)<br>15.01 mean · 354 max                    | ![Half-face slice, three-quarter](half-slice-three-quarter.png)<br>12.18 mean · 269 max                    |
| [Twist, ripple and drag](https://justky1e.github.io/caster/?head=napoleon#twist-ripple-drag)         | ![Twist, ripple and drag, front](twist-ripple-drag-front.png)<br>22.17 mean · 315 max      | ![Twist, ripple and drag, three-quarter](twist-ripple-drag-three-quarter.png)<br>20.57 mean · 336 max      |
| [Bend, pinch and slice](https://justky1e.github.io/caster/?head=womans-head#bend-pinch-slice)        | ![Bend, pinch and slice, front](bend-pinch-slice-front.png)<br>17.81 mean · 246 max        | ![Bend, pinch and slice, three-quarter](bend-pinch-slice-three-quarter.png)<br>15.81 mean · 278 max        |
| [Pinch, band twist, ripple and bend](https://justky1e.github.io/caster/?head=womans-head#band-twist) | ![Pinch, band twist, ripple and bend, front](band-twist-front.png)<br>24.24 mean · 204 max | ![Pinch, band twist, ripple and bend, three-quarter](band-twist-three-quarter.png)<br>23.97 mean · 218 max |

## Reading the images

- The spherical drag pulls Napoléon’s nose into the cheek while the back of the head stays still. The half-space confines the slice to one side of Woman’s Head.
- The long diagonal ridge on the twist, ripple and drag study comes closest to the eye sweep in [ref5](../../reference/ref5.png). At full strength those folds hide parts of the eyes and mouth. The nostrils and compressed eyelids can leave thin, dark lines.
- The noisy height band gives a less regular turn at the brow. The bends and slices still have smoother, more regular arcs than the broken shapes in [ref8](../../reference/ref8.png). All views retain the matte plaster lighting.

## Counting steps

[Playwright](../../tests/stacks.mjs) records a second output from the same WebGL2 draw. One step counts one primary distance sample, including the final hit. The mean includes hits and misses that entered the ray box. Rays outside it take zero steps and are excluded. Rejected chord trials evaluate the inverse map only. The counts exclude those trials, shadow rays and shading probes.

The [raw counts](steps.json) total 80,953,671 samples over 4,651,608 rays, **17.40 on average and 354 maximum**. In these twelve views, a flood fill before antialiasing found no enclosed background pixels. No hits touched the frame edges and no primary rays exhausted their budget.

## Depth comparison

[The regression test](../../tests/march.ts) runs the old global-stretch marcher and the new shader against the same trilinear R16F data. The fixed 36 × 32 grid at each angle is independent of the screenshot framing. It covers all six studies and repeats maximum twist, ripple and drag on the second head. Across 16,128 rays there were no missed or additional hits. The largest first-hit depth difference was 0.00823 cm against a tolerance of 0.02 cm.

| Maximum twist, ripple and drag | Old mean | Old max | Chord mean | Chord max |
| ------------------------------ | -------: | ------: | ---------: | --------: |
| Napoléon Ier                   | 3,228.80 |  24,099 |      27.74 |       190 |
| Woman’s Head                   | 3,155.88 |  24,852 |      27.03 |       195 |

These counts measure sampling work. Hardware frame times remain unmeasured. A chord checks the endpoints of a curved path, so the comparisons cover the tested settings and views. Very abrupt custom masks can fold the surface or hide crossings between samples.
