# Distortion studies

Compare the same operation on two different casts. Each image is a full-quality front view at 864 × 648 using the 256 volume. The camera fits the expanded bounds. Open an image for the full-size render or [change the settings on the live site](../../README.md#try-a-distortion). Maximum uses strength 1 with the default dimensions. Pinch uses the same radial map as bulge with strengths −0.5 and −1.

[Twist](#twist) · [Ripple](#ripple) · [Drag](#drag) · [Bend](#bend) · [Bulge](#bulge) · [Pinch](#pinch) · [Slice offset](#slice-offset)

## Twist

| Head         | Medium · 50%                                             | Maximum · 100%                                             |
| ------------ | -------------------------------------------------------- | ---------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Twist 50%](napoleon/twist-medium.png)    | ![Napoléon Ier, Twist 100%](napoleon/twist-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Twist 50%](womans-head/twist-medium.png) | ![Woman’s Head, Twist 100%](womans-head/twist-maximum.png) |

## Ripple

| Head         | Medium · 50%                                               | Maximum · 100%                                               |
| ------------ | ---------------------------------------------------------- | ------------------------------------------------------------ |
| Napoléon Ier | ![Napoléon Ier, Ripple 50%](napoleon/ripple-medium.png)    | ![Napoléon Ier, Ripple 100%](napoleon/ripple-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Ripple 50%](womans-head/ripple-medium.png) | ![Woman’s Head, Ripple 100%](womans-head/ripple-maximum.png) |

## Drag

| Head         | Medium · 50%                                           | Maximum · 100%                                           |
| ------------ | ------------------------------------------------------ | -------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Drag 50%](napoleon/drag-medium.png)    | ![Napoléon Ier, Drag 100%](napoleon/drag-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Drag 50%](womans-head/drag-medium.png) | ![Woman’s Head, Drag 100%](womans-head/drag-maximum.png) |

## Bend

| Head         | Medium · 50%                                           | Maximum · 100%                                           |
| ------------ | ------------------------------------------------------ | -------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Bend 50%](napoleon/bend-medium.png)    | ![Napoléon Ier, Bend 100%](napoleon/bend-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Bend 50%](womans-head/bend-medium.png) | ![Woman’s Head, Bend 100%](womans-head/bend-maximum.png) |

## Bulge

| Head         | Medium · 50%                                             | Maximum · 100%                                             |
| ------------ | -------------------------------------------------------- | ---------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Bulge 50%](napoleon/bulge-medium.png)    | ![Napoléon Ier, Bulge 100%](napoleon/bulge-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Bulge 50%](womans-head/bulge-medium.png) | ![Woman’s Head, Bulge 100%](womans-head/bulge-maximum.png) |

## Pinch

| Head         | Medium · 50%                                             | Maximum · 100%                                             |
| ------------ | -------------------------------------------------------- | ---------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Pinch 50%](napoleon/pinch-medium.png)    | ![Napoléon Ier, Pinch 100%](napoleon/pinch-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Pinch 50%](womans-head/pinch-medium.png) | ![Woman’s Head, Pinch 100%](womans-head/pinch-maximum.png) |

## Slice offset

| Head         | Medium · 50%                                                    | Maximum · 100%                                                    |
| ------------ | --------------------------------------------------------------- | ----------------------------------------------------------------- |
| Napoléon Ier | ![Napoléon Ier, Slice offset 50%](napoleon/slice-medium.png)    | ![Napoléon Ier, Slice offset 100%](napoleon/slice-maximum.png)    |
| Woman’s Head | ![Woman’s Head, Slice offset 50%](womans-head/slice-medium.png) | ![Woman’s Head, Slice offset 100%](womans-head/slice-maximum.png) |

## Reading the results

- The diagonal sweep through the eye in [ref5](../../reference/ref5.png) is clearest at half twist. At full twist the sockets narrow into dark slits. Fine eyelid detail gets lost.
- The sideways stretch in [ref8](../../reference/ref8.png) leaves sharp, isolated shapes. The plaster stays connected across the nose and cheek. The stretched nostrils can look like long dark lines, and the slice transitions are more regular than the hand-drawn curves.
- The drawings use open paper and selective colour. These studies keep the original matte lighting and grey background.

## Coverage check

[Playwright](../../tests/distortion.mjs) reads the ray hits before antialiasing. It checks that the head stays clear of the frame, that no primary ray runs out of steps and that a flood fill from the frame reaches every background pixel. It also compares a stack of six zero-strength operators with the undistorted image byte for byte. These checks apply to the captured views. [The unit tests](../../tests/warp.test.ts) also sample the swept bounds and derivatives away from the front view.
