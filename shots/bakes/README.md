# Baked head checks

Each link opens a gridded proof sheet made from the compressed volume. The top row shows the first zero crossing along each view axis, shaded by the measured gradient. The lower slices pass through the eyes and nose tip, with signed distances in centimetres.

The download budget is 8,000,000 bytes per file. The 128 preview is a separate download.

<!-- prettier-ignore -->
| Head | Level | Gzip bytes | Over 8 MB | Grid X × Y × Z | Median gradient length | P05–P95 | Within 10% of 1 |
| --- | ---: | ---: | --- | --- | ---: | --- | ---: |
| Napoléon Ier | [128](napoleon-128.png) | 559,048 | No | 94 × 128 × 113 | 0.99771 | 0.9315–1.0087 | 97.42% |
| Napoléon Ier | [256](napoleon-256.png) | 4,326,456 | No | 187 × 256 × 225 | 0.99925 | 0.9726–1.0047 | 99.52% |
| Napoléon Ier | [320](napoleon-320.png) | 8,346,863 | Yes | 233 × 320 × 282 | 0.99947 | 0.9809–1.0038 | 99.76% |
| Woman's Head | [128](womans-head-128.png) | 627,026 | No | 94 × 128 × 113 | 0.99852 | 0.9798–1.0066 | 99.34% |
| Woman's Head | [256](womans-head-256.png) | 4,863,471 | No | 187 × 256 × 225 | 0.99943 | 0.9903–1.0048 | 99.83% |
| Woman's Head | [320](womans-head-320.png) | 9,390,332 | Yes | 233 × 320 × 282 | 0.99959 | 0.9918–1.0044 | 99.89% |

## Method

Run `python tools/verify_bakes.py` to verify the hashes, inflate the `.sdf` files, check the eye frame and reproduce the figures. The gradient test uses centred differences in centimetres at every sample with absolute distance no greater than one voxel edge. It includes creases and the neck rim.

Each volume has one connected negative region and positive values on all six walls. The interior probes are at (0, 0, −8), (0, 4, −7) and 0.5 cm behind the nose tip. The exterior probes are at (0, 0, 5), (0, 14.5, −7) and 0.5 cm in front of the nose tip. The nose, mouth and chin are within one voxel of the surface. Eye centres may be up to 0.2 cm off the surface. Woman’s Head uses eye points chosen for facial symmetry because the carved irises look sideways.
