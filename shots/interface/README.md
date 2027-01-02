# Sculpting in Caster

These captures use the 256 volumes and the production build under `/caster/`. Click an image to inspect the sliders and surface at full size.

## Pull

| Brush on the nose                   | First stroke               | Strength adjusted                       |
| ----------------------------------- | -------------------------- | --------------------------------------- |
| ![Brush size and cursor](brush.png) | ![Editable pull](pull.png) | ![Strength at 60 percent](strength.png) |

| After deleting                            | Restored and pulled again               | [Full 2× PNG](export.png)                          |
| ----------------------------------------- | --------------------------------------- | -------------------------------------------------- |
| ![After deleting the stroke](deleted.png) | ![Two consecutive pulls](two-pulls.png) | ![PNG after editing the second stroke](export.png) |

The [mouse test](../../tests/interface.mjs) drags the tip of Napoléon’s nose 62 pixels right and 17 pixels up. A [test-only WebGL attachment](../../tests/track.mjs) records the inverse-mapped position of every visible surface hit. The closest point to the grab landed at (454.5, 458.5), exactly on the target pixel in this run. The test allows 3 px.

The test moves Strength, undoes and redoes the entire adjustment, deletes the entry, restores it, grabs the moved tip, types a depth and Shift-drags Size. The WebGL counters stayed at four shader compilations and two program links across those edits, including both strokes. The 790 × 748 viewport exported at 1580 × 1496 with shadows and antialiasing. No brush or guides are drawn into it.

## Distort

| Empty stack                     | Add distortion              | Two stacks                              |
| ------------------------------- | --------------------------- | --------------------------------------- |
| ![Undistorted](undistorted.png) | ![All six choices](add.png) | ![Local and global entries](global.png) |

| Twist               | Ripple                        | Drag                       |
| ------------------- | ----------------------------- | -------------------------- |
| ![Twist](twist.png) | ![Ripple](ripple.png)         | ![Drag](drag.png)          |
| **Bend**            | **Bulge / pinch**             | **Slice offset**           |
| ![Bend](bend.png)   | ![Bulge and pinch](bulge.png) | ![Slice offset](slice.png) |

[Duplicated, disabled and reordered entries](reordered.png) keep their settings when toggled off.

## Where

| Height guide on the whole head    | Height band with edge wobble          |
| --------------------------------- | ------------------------------------- |
| ![Guide while sliding](guide.png) | ![Band and wobble controls](band.png) |
| **Sphere**                        | **One side**                          |
| ![Sphere](sphere.png)             | ![One side](one-side.png)             |

## Presets on Woman’s Head

| Soft twist                           | Ripple                                      |
| ------------------------------------ | ------------------------------------------- |
| ![Soft twist](preset-soft-twist.png) | ![Ripple below the eyes](preset-ripple.png) |
| **Nose pull**                        | **Half-face slice**                         |
| ![Nose pull](preset-nose-pull.png)   | ![Half-face slice](preset-half-slice.png)   |

## iPad landscape

| Touch pull                                           | Same global stack on a different head        |
| ---------------------------------------------------- | -------------------------------------------- |
| ![Landscape with touch controls](ipad-landscape.png) | ![Switch without reloading](switch-head.png) |

Chromium emulates a 1194 × 834 CSS pixel tablet. The test sends touch and pen input, transitions from a tentative stroke into a two-finger orbit and checks that the document survives the head change. Physical Apple Pencil input and iPad Safari still need hardware testing.

## Visual comparison

The local pull keeps the forehead and jaw in place and moves the nose and nearby cheek together. Twist gives the long sweep through the eyes seen in [ref5](../../reference/ref5.png). The smooth spherical falloff leaves rounder transitions than the sharp, broken edges in [ref8](../../reference/ref8.png). At strong settings a nostril can stretch into a dark crease. These views use the existing matte plaster light and continuous tones.

[Desktop shell](../shell.png) · [Panel hidden](../viewport.png) · [Compact landscape](../landscape.png) · [Unsupported device](../unsupported.png) · [Extreme stacks](../stacks/README.md)
