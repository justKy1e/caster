# Plaster studies

These are 1152 × 864 pixel captures of the full-quality WebGL canvas in Chromium. The numbers across the columns are the volume resolutions. Open an image to inspect it at full size. See the [desktop controls](../shell.png), [wide viewport](../viewport.png) or [landscape tablet layout](../landscape.png).

## What to look for

- Follow the ridges above Napoléon’s forehead and the edges of the eyelids. The 128 preview loses those fine forms. Most of the definition returns at 256, with a smaller gain at 320.
- On Woman’s Head, the carved irises look sideways even when the face is centred. The hair is much less sharply modelled than Napoléon’s. The soft forms around the mouth are visible in the [baked volumes](../bakes/README.md) too.
- The light separates the cheek, nose and chin clearly. In shadow the plaster can look too even, and the fine grain cannot reproduce actual pitting in a cast. The cut necks have smooth, regular bases. The low view makes this especially clear.

## Volume cost per head

| Volume | Napoléon, gzip | Woman’s Head, gzip | R16F texture | Target GPU fps |
| ------ | -------------: | -----------------: | -----------: | -------------- |
| 128    |      559,048 B |          627,026 B |     2.59 MiB | Unmeasured     |
| 256    |    4,326,456 B |        4,863,471 B |    20.54 MiB | Unmeasured     |
| 320    |    8,346,863 B |        9,390,332 B |    40.10 MiB | Unmeasured     |

Texture storage is calculated as width × height × depth × 2 bytes. Framebuffers and driver overhead are additional. Including the preview, 256 costs 4.89 MB for Napoléon or 5.49 MB for Woman’s Head. Both 320 files alone exceed 8 MB. Use 256 for general drawing reference.

The cloud browser uses software rendering. [Measure on your device](../../README.md#measure-performance) with `?stats=1`.

## Napoléon Ier

| View          | 128                                                                 | 256                                                                 | 320                                                                 |
| ------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Front         | ![Napoléon Ier, Front, 128](napoleon/128-front.png)                 | ![Napoléon Ier, Front, 256](napoleon/256-front.png)                 | ![Napoléon Ier, Front, 320](napoleon/320-front.png)                 |
| Three-quarter | ![Napoléon Ier, Three-quarter, 128](napoleon/128-three-quarter.png) | ![Napoléon Ier, Three-quarter, 256](napoleon/256-three-quarter.png) | ![Napoléon Ier, Three-quarter, 320](napoleon/320-three-quarter.png) |
| Profile       | ![Napoléon Ier, Profile, 128](napoleon/128-profile.png)             | ![Napoléon Ier, Profile, 256](napoleon/256-profile.png)             | ![Napoléon Ier, Profile, 320](napoleon/320-profile.png)             |
| From below    | ![Napoléon Ier, From below, 128](napoleon/128-below.png)            | ![Napoléon Ier, From below, 256](napoleon/256-below.png)            | ![Napoléon Ier, From below, 320](napoleon/320-below.png)            |
| Eyes          | ![Napoléon Ier, Eyes, 128](napoleon/128-eyes.png)                   | ![Napoléon Ier, Eyes, 256](napoleon/256-eyes.png)                   | ![Napoléon Ier, Eyes, 320](napoleon/320-eyes.png)                   |
| Lips          | ![Napoléon Ier, Lips, 128](napoleon/128-lips.png)                   | ![Napoléon Ier, Lips, 256](napoleon/256-lips.png)                   | ![Napoléon Ier, Lips, 320](napoleon/320-lips.png)                   |

Other 256 camera positions include [three-quarter right](napoleon/256-three-quarter-right.png), [profile right](napoleon/256-profile-right.png) and [from above](napoleon/256-above.png).

## Woman’s Head

| View          | 128                                                                    | 256                                                                    | 320                                                                    |
| ------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Front         | ![Woman’s Head, Front, 128](womans-head/128-front.png)                 | ![Woman’s Head, Front, 256](womans-head/256-front.png)                 | ![Woman’s Head, Front, 320](womans-head/320-front.png)                 |
| Three-quarter | ![Woman’s Head, Three-quarter, 128](womans-head/128-three-quarter.png) | ![Woman’s Head, Three-quarter, 256](womans-head/256-three-quarter.png) | ![Woman’s Head, Three-quarter, 320](womans-head/320-three-quarter.png) |
| Profile       | ![Woman’s Head, Profile, 128](womans-head/128-profile.png)             | ![Woman’s Head, Profile, 256](womans-head/256-profile.png)             | ![Woman’s Head, Profile, 320](womans-head/320-profile.png)             |
| From below    | ![Woman’s Head, From below, 128](womans-head/128-below.png)            | ![Woman’s Head, From below, 256](womans-head/256-below.png)            | ![Woman’s Head, From below, 320](womans-head/320-below.png)            |
| Eyes          | ![Woman’s Head, Eyes, 128](womans-head/128-eyes.png)                   | ![Woman’s Head, Eyes, 256](womans-head/256-eyes.png)                   | ![Woman’s Head, Eyes, 320](womans-head/320-eyes.png)                   |
| Lips          | ![Woman’s Head, Lips, 128](womans-head/128-lips.png)                   | ![Woman’s Head, Lips, 256](womans-head/256-lips.png)                   | ![Woman’s Head, Lips, 320](womans-head/320-lips.png)                   |

Other 256 camera positions include [three-quarter right](womans-head/256-three-quarter-right.png), [profile right](womans-head/256-profile-right.png) and [from above](womans-head/256-above.png).
