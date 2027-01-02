# Caster

Distorted plaster heads for drawing reference

[Open Caster](https://justky1e.github.io/caster/) to study either scan under matte plaster lighting. The current renderer shows the undistorted casts. [Compare the camera views and close-ups](shots/render/README.md).

## Inspect a head

- Drag to orbit, Shift-drag or right-drag to pan, and scroll to zoom. On touchscreens use two fingers to pan or pinch.
- Choose a camera view with `1`–`7`. Use **Eyes** and **Lips** for detail, `F` to frame the head at the current angle, and `H` to hide or show the panel. The camera uses an 85 mm lens. The lights move with it.
- The page displays the 128 preview first. It then loads 256 by default. Use `?res=128` to keep the preview or `?res=320` to load 320 directly after the preview.

| Scan         | Preview                                                            | Default                                                    | Highest detail                                                     |
| ------------ | ------------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Napoléon Ier | [128](https://justky1e.github.io/caster/?head=napoleon&res=128)    | [256](https://justky1e.github.io/caster/?head=napoleon)    | [320](https://justky1e.github.io/caster/?head=napoleon&res=320)    |
| Woman’s Head | [128](https://justky1e.github.io/caster/?head=womans-head&res=128) | [256](https://justky1e.github.io/caster/?head=womans-head) | [320](https://justky1e.github.io/caster/?head=womans-head&res=320) |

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

Use Node.js 24 and run `npm ci` followed by `npm run dev`.

- `npm run lint` checks ESLint and Prettier. Use `npm run format` to format files.
- `npm test` runs Vitest.
- `npm run build` checks strict TypeScript and builds the static site into `dist/`.
- Run `npx playwright install chromium` once, then `BASE_PATH=/caster/ npm run shots` to build the production site, check the renderer and calibration, and regenerate the views in `shots/`. The calibration check uses `unzip` to temporarily extract the two scans. To use installed Chromium, set `CHROMIUM_PATH` to its executable instead.

GitHub Actions checks pull requests and pushes to main. On pushes to `main`, the Pages workflow builds with `BASE_PATH=/caster/` and publishes `dist/` to https://justky1e.github.io/caster/. Select GitHub Actions as the deployment source in Settings → Pages. Local builds default to `/`.
