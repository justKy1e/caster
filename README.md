# Caster

Distorted plaster heads for drawing reference

[Open Caster](https://justky1e.github.io/caster/) to study either scan under matte plaster lighting. [Compare the camera views and close-ups](shots/render/README.md).

## Inspect a head

- Drag to orbit, Shift-drag or right-drag to pan, and scroll to zoom. On touchscreens use two fingers to pan or pinch.
- Choose a camera view with `1`–`7`. Use **Eyes** and **Lips** for detail, `F` to frame the head at the current angle, and `H` to hide or show the panel. The camera uses an 85 mm lens. The lights move with it.
- The page displays the 128 preview first. It then loads 256 by default. Use `?res=128` to keep the preview or `?res=320` to load 320 directly after the preview.

| Scan         | Preview                                                            | Default                                                    | Highest detail                                                     |
| ------------ | ------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Napoléon Ier | [128](https://justky1e.github.io/caster/?head=napoleon&res=128)    | [256](https://justky1e.github.io/caster/?head=napoleon)    | [320](https://justky1e.github.io/caster/?head=napoleon&res=320)    |
| Woman’s Head | [128](https://justky1e.github.io/caster/?head=womans-head&res=128) | [256](https://justky1e.github.io/caster/?head=womans-head) | [320](https://justky1e.github.io/caster/?head=womans-head&res=320) |

## Try a distortion

[Twist](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22twist%22%2C%22strength%22%3A0.5%7D%5D%7D) · [Ripple](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22ripple%22%2C%22strength%22%3A1%7D%5D%7D) · [Drag](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22drag%22%2C%22strength%22%3A1%7D%5D%7D) · [Bend](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22bend%22%2C%22strength%22%3A1%7D%5D%7D) · [Bulge / pinch](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22bulge%22%2C%22strength%22%3A-1%7D%5D%7D) · [Slice offset](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22slice%22%2C%22strength%22%3A0.5%7D%5D%7D)

You can change a number in the address bar and press Enter. The part after `#` is JSON. The browser may escape the punctuation. To start fresh, replace the whole address with a short example like this one.

```text
https://justky1e.github.io/caster/#{"head":"napoleon","warps":[{"type":"drag","strength":0.65,"distance":8}]}
```

Use `strength` from −1 to 1. Zero switches the operator off, 0.5 is the default, and 1 applies the full settings. Negative strength reverses the direction. For a pinch, give `bulge` a negative strength. [Compare all 28 views](shots/warp/README.md).

Distances are in centimetres, angles in degrees. The origin sits between the eyes. Positive X points to the viewer’s right in the front view, Y goes up and Z points out of the face. Each row shows what you get when you omit the settings.

| `type`   | Settings at full strength                                                 | Effect                                                                                             |
| -------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `twist`  | `angle` 75, `bottom` −9, `top` 6, `axis` "y", `pivot` [0, −1.5, −8.5]     | Turn the upper and lower face in opposite directions about X, Y or Z.                              |
| `ripple` | `amplitude` 4, `wavelength` 11, `phase` 35, `bottom` 9, `top` −5          | Grow a sideways wave from the first band edge to the second. Swap the heights to reverse the fade. |
| `drag`   | `center` [0, −4, 2.5], `direction` [1, 0, 0], `distance` 11, `radius` 4.5 | Pull the nose across the cheek. The pull falls off perpendicular to its direction.                 |
| `bend`   | `angle` 57, `radius` 15, `axis` "z", `pivot` [0, −3, −8.5]                | Slide sections along a circular arc that continues straight past the end angle.                    |
| `bulge`  | `center` [−2, 0, −2.5], `radius` 10.5, `amount` 0.9                       | Enlarge or pinch the area around an eye.                                                           |
| `slice`  | `height` −1, `thickness` 3, `softness` 3.5, `offset` 9                    | Move a horizontal slab sideways with a smooth transition above and below.                          |

Put operators in the order you want to apply them. This versioned scene gives Woman’s Head a small twist, then applies a ripple to whichever head you choose.

```json
{
  "v": 1,
  "head": "womans-head",
  "camera": 2,
  "headWarps": {
    "napoleon": [],
    "womans-head": [{ "type": "twist", "strength": -0.25 }]
  },
  "warps": [{ "type": "ripple", "strength": 0.4 }]
}
```

The hash takes priority over `?head=`. Use a camera number from 1 to 7, `"eyes"` or `"lips"`. Orbiting saves the camera position and target in the URL. Copy the address to share the view. Put device options such as `?res=320&stats=1` before the hash.

Each stack accepts up to eight entries. Steeper warps make the renderer take shorter steps. The [math](src/warp/maps.ts) bounds the combined stretch by multiplying each operator’s maximum stretch over its input box. Above 256×, float precision becomes a concern at normal viewing distances. Caster shows an error so you can reduce strengths or widen the transitions. The [scene reader](src/state/scene.ts) lists all parameter ranges.

## Measure performance

Open [Caster with statistics](https://justky1e.github.io/caster/?stats=1) or append `&stats=1` to a head link. This mode renders continuously. It shows the average interval between rendered animation frames, the corresponding fps and the drawing buffer size in pixels. The interval includes browser scheduling and display refresh. Normal viewing draws on demand.

Orbit continuously for a few seconds, then release and let the image settle. During motion each dimension is halved. After 150 ms without input the full resolution, soft shadows, smoothed normals and edge antialiasing return. The timing average restarts when quality changes. The volume resolution stays fixed while orbiting.

## Mark a head

1. Extract the scan ZIP on your device. Choose the STL, OBJ, PLY or self-contained GLB in Calibration. The file stays in your browser. Keep the original filenames `NAPOLEON_fix.OBJ` and `Womans_Head.stl` to open these scans facing forward.
2. Drag to orbit and scroll or pinch to zoom. Click the five points in order, starting with the head’s own left eye. Use Undo to correct a point.
3. Download the JSON. In [scans/](https://github.com/justKy1e/caster/tree/main/scans), choose **Add file → Upload files** on GitHub and commit the JSON alongside the original ZIP. Keep extracted meshes out of Git.

## Bake the heads

See the [gridded previews, slices and measurements](shots/bakes/README.md) for both heads at 128, 256 and 320.

The offline tools use Python 3.11+ and the original meshes. In a cloud workspace with a Python virtual environment, run these commands from the repository root.

```sh
python -m pip install -r tools/requirements.txt
python -m unittest discover -s tools
python tools/bake_head.py
python tools/verify_bakes.py
```

The baker checks both landmark files before extracting the ZIPs to temporary storage. A nose behind the eye plane stops the bake. Check that the subject’s own left and right eyes are labelled correctly. [Each scan’s settings](tools/heads.json) specify its credits and the shape of the neck in centimetres.

The [manifest](public/heads/manifest.json) links to each head’s `meta.json`. Its level filenames are relative to that metadata file. Each `.sdf` contains gzipped little-endian R16F distances in centimetres, negative inside and capped at ±1.5 cm. X varies fastest, then Y, then Z. The centre of voxel `(i, j, k)` is `gridBounds[0] + voxelSize * (i + 0.5, j + 0.5, k + 0.5)`. Use `bounds` for the shared canonical box.

To check the committed volumes without rebaking or updating the figures, run `python tools/verify_bakes.py --check-only`.

## Development

Use Node.js 24 and run `npm ci` followed by `npm run dev`. For tests and screenshots, install Chromium once with `npx playwright install chromium` or set `CHROMIUM_PATH` to your browser executable.

- `npm run lint` checks ESLint and Prettier. Use `npm run format` to format files.
- `npm test` runs Vitest, including WebGL2 float-target comparisons against the TypeScript inverse maps.
- `npm run build` checks strict TypeScript and builds the static site into `dist/`.
- Run `BASE_PATH=/caster/ npm run shots` to build the production site, check the renderer and calibration, and regenerate the views in `shots/`. The calibration check uses `unzip` to temporarily extract the two scans.

GitHub Actions checks pull requests and pushes to main. On pushes to `main`, the Pages workflow builds with `BASE_PATH=/caster/` and publishes `dist/` to https://justky1e.github.io/caster/. Select GitHub Actions as the deployment source in Settings → Pages. Local builds default to `/`.
