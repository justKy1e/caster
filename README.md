# Caster

Distorted plaster heads for drawing reference

[Open Caster](https://justky1e.github.io/caster/) to study either scan under matte plaster lighting. [Compare the camera views and close-ups](shots/render/README.md).

## Sculpt a head

[See the controls and a 2× export](shots/interface/README.md).

- Press **G** for Pull and drag any point on the cast. The circle marks the brush size. Adjust it with `[` and `]` or the slider. Right-drag or use two fingers to orbit in Pull. Press **V** to return to Orbit.
- Each stroke becomes an editable **Pull**. Size controls the width across the stroke. Depth controls how far the soft sphere reaches, with a minimum of 1.75 times the displacement. Change the grab position, distance, direction or tilt to move the pull. Its sphere follows the destination. Choosing another **Where** option turns the stroke into an ordinary drag.
- Choose **Add distortion** to start an operator at 50%. A direct pull uses the full pointer displacement. Negative strength reverses a distortion. Click an entry to expand it. The eye toggles its effect without losing its settings. Use the arrows to move it, the overlapping squares to duplicate it and the bin to delete it.
- Type in a value box or drag the slider. Hold Shift for fine movement and double-click to reset. A blue line marks the height being adjusted. Under **Where**, choose the whole head, a height band, a sphere or one side. Edge softness and wobble are measured in centimetres.
- Check **Apply to both heads** when adding a global distortion. Pull appends to the global stack when present. Otherwise it stays on this head. Switching heads preserves both lists.
- **Reset** returns to the front view and clears the current head and global distortions. Presets replace those same stacks. The other head’s own list stays intact. Use **Z** or **Ctrl/Cmd+Z** to undo a complete drag or edit. Add Shift to redo.
- **Copy link** shares both heads’ stacks and the camera. **Save PNG** or **E** renders the current view at twice the viewport’s CSS width and height, with full shadows and antialiasing. Brush and guide overlays stay out of the PNG.

## Inspect a head

- Drag to orbit, Shift-drag or right-drag to pan, and scroll to zoom. On touchscreens use two fingers to pan or pinch.
- Choose a camera view with `1`–`7`. Use **Eyes** and **Lips** for detail, `F` to frame the head at the current angle, and `H` to hide or show the panel. The camera uses an 85 mm lens. The lights move with it.
- The page displays the 128 preview first. It then loads 256 by default. Use `?res=128` to keep the preview or `?res=320` to load 320 directly after the preview.

| Scan         | Preview                                                            | Default                                                    | Highest detail                                                     |
| ------------ | ------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Napoléon Ier | [128](https://justky1e.github.io/caster/?head=napoleon&res=128)    | [256](https://justky1e.github.io/caster/?head=napoleon)    | [320](https://justky1e.github.io/caster/?head=napoleon&res=320)    |
| Woman’s Head | [128](https://justky1e.github.io/caster/?head=womans-head&res=128) | [256](https://justky1e.github.io/caster/?head=womans-head) | [320](https://justky1e.github.io/caster/?head=womans-head&res=320) |

## Regions and stacks

Choose a study, then press `2` for the three-quarter view or `1` for the front. [Compare the screenshots and step counts](shots/stacks/README.md).

| Open on GitHub Pages                                                                                 | Scan         | What to look for                                                                        |
| ---------------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------- |
| [Ripple](https://justky1e.github.io/caster/?head=napoleon#ripple)                                    | Napoléon Ier | The forehead stays still. A sideways wave grows below the eyes.                         |
| [Nose drag](https://justky1e.github.io/caster/?head=napoleon#nose-drag)                              | Napoléon Ier | A sphere around the nose limits the pull. Seeded noise softens the outline.             |
| [Half-face slice](https://justky1e.github.io/caster/?head=womans-head#half-slice)                    | Woman’s Head | The eye and temple on the viewer’s right slide sideways.                                |
| [Twist, ripple and drag](https://justky1e.github.io/caster/?head=napoleon#twist-ripple-drag)         | Napoléon Ier | Two head operations and one global pull at full strength.                               |
| [Bend, pinch and slice](https://justky1e.github.io/caster/?head=womans-head#bend-pinch-slice)        | Woman’s Head | The two heads bend in opposite directions under the same pinch and slice.               |
| [Pinch, band twist, ripple and bend](https://justky1e.github.io/caster/?head=womans-head#band-twist) | Woman’s Head | A noisy height band confines the twist within a stack of four full-strength operations. |

The **Head stack** applies to the selected scan first. The **Global stack** follows it on either scan. Use the up and down arrows beside an operator to change its position in a stack. Switch scans with the head picker to see that scan’s own order.

### Limit an operator to a region

Each operator in the scene JSON accepts a `region`. Omit it for the whole head. For a soft edge, `softness` gives the distance in centimetres from the boundary inward to full strength. The default is 2 cm. Narrow bands can have overlapping fades. A twist scales its angle through the transition, keeping the distance to its axis constant.

| Region      | Example JSON                                                     | Selection                                                                                  |
| ----------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Whole head  | `{"type":"whole"}`                                               | Full strength everywhere                                                                   |
| Height band | `{"type":"band","bottom":-9,"top":0,"softness":2}`               | Between the two heights                                                                    |
| Sphere      | `{"type":"sphere","center":[1,-4,2],"radius":7,"softness":5}`    | Inside the radius                                                                          |
| Half-space  | `{"type":"half-space","normal":[1,0,0],"offset":0,"softness":4}` | On the side the normal points towards. Offset moves the plane along the unit normal in cm. |

Add `"noise":{"seed":13,"amplitude":0.4,"wavelength":10}` inside a region to vary its boundary. Amplitude and wavelength are in centimetres. Reuse the same integer seed to repeat a pattern. [The six studies](src/state/studies.json) show complete settings you can edit in the URL hash.

## Distortion links and settings

[Twist](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22twist%22%2C%22strength%22%3A0.5%7D%5D%7D) · [Ripple](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22ripple%22%2C%22strength%22%3A1%7D%5D%7D) · [Drag](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22drag%22%2C%22strength%22%3A1%7D%5D%7D) · [Bend](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22bend%22%2C%22strength%22%3A1%7D%5D%7D) · [Bulge / pinch](https://justky1e.github.io/caster/?head=napoleon#%7B%22warps%22%3A%5B%7B%22type%22%3A%22bulge%22%2C%22strength%22%3A-1%7D%5D%7D) · [Slice offset](https://justky1e.github.io/caster/?head=womans-head#%7B%22warps%22%3A%5B%7B%22type%22%3A%22slice%22%2C%22strength%22%3A0.5%7D%5D%7D)

The controls update the address automatically. You can also edit the link directly. The part after `#` accepts either a study name or JSON. The browser may escape the punctuation. To start fresh, replace the whole address with a short example like this one.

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

Each stack accepts up to 24 entries. [The scene reader](src/state/scene.ts) lists the parameter ranges. A very strong operation with a narrow transition can fold the surface back on itself. Increase the softness or reduce the strength to open up a fold.

The renderer checks the distance between two inverse-mapped points before taking a step. It uses the previous step’s measured stretch to propose the next one. Both camera and shadow rays reuse the accepted point. A saturated 1.5 cm sample supplies clearance only. The [conservative stretch bound](src/warp/maps.ts) provides a fallback after eight unsuccessful trials.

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
