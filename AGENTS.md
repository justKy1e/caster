# AGENTS.md

**Caster: distorted plaster heads for drawing reference.** A browser tool that distorts 3D head scans and fuses two heads into one surface, for artists to draw from.

- GitHub Pages serves `caster` at https://justky1e.github.io/caster/. Vite reads its base from `BASE_PATH`, defaulting to `/`.
- Use "Caster" as the page title and in the README heading, and use the subtitle above as the repo description and the page's meta description.

## What this is and who it is for

The owner is an artist who draws surreal, distorted portraits in marker and colored pencil. He uses this tool as drawing reference. It does not make art for him.

The app loads real 3D scans of heads and busts and distorts them with a twist, ripple, drag and other warps. It fuses two heads into one continuous form and lights the result like a plaster cast in a studio. It exports reference images, including value-band studies that show the shadow shapes as flat tones, which is how the owner works in marker.

Judge every decision by one question: **can an artist draw from this?**

**Quality bar**
- **Renders:** they should look like a photograph of a real plaster sculpture that was carved that way. That means one continuous surface and believable light, with no seams, holes, banding, stair-step artifacts or plastic shine.
- **UI:** it should look like a carefully made tool with the restraint of Blender, Figma or Procreate, not a template or a demo.

The owner's drawings and earlier test renders are in `/reference`. They show the target look.

## Hard constraints

- **Hosting:** GitHub Actions deploys the static site to GitHub Pages on every push to `main`. No serverless or edge functions, backend, accounts, external APIs or analytics, and no AI or ML models or image generation of any kind.
- **Assets:** use content-hashed names for baked heads. Resolve every runtime asset relative to `import.meta.env.BASE_URL`, including `heads/manifest.json`. Never hardcode a root-relative head URL.
- **Stack:** TypeScript (strict), Vite and Three.js (WebGL2), with Vitest for unit tests, Playwright for screenshots, and ESLint plus Prettier.
- **Dependencies:** add no other runtime dependencies without asking first. Use no UI component libraries or CSS frameworks.
- **Offline tools:** the asset tools are Python 3.11+ in `/tools` (trimesh, numpy, and libigl or equivalent). The site never needs them to run.
- **Assets:**
  - Never download 3D models or other assets from the internet. Use only the owner's scans. For baking, record source and license in `public/heads/manifest.json`.
  - If no head is present, say so and stop. Do not substitute a procedural, generated or downloaded head.
- **No faked features:** no placeholder controls, mock data or "coming soon". If something is unfinished, say so in your summary.
- **Quality vs speed:** don't quietly lower quality to meet a performance target. Report the tradeoff and let the owner decide.
- **Files:**
  - Don't use Git LFS for files the site serves.
  - Commit raw scans as ZIP archives in `scans/` alongside the corresponding `<head name>.json` landmark files. Extract meshes to a temporary directory. Keep the archives, raw meshes and landmark files out of the Pages build. Commit baked heads in `public/heads/`.

## Core idea (read this before designing anything)

Everything is a **signed distance field (SDF)** rendered by sphere tracing in a fragment shader. Scans have arbitrary topology, and SDFs let us warp space and blend two different heads into one seamless surface without any mesh correspondence.

1. **Canonical frame.** Each head is baked offline into a 3D SDF volume in a shared frame:
   - units are centimetres;
   - the midpoint between the eye centres is at the origin;
   - +Y is up and +Z points out of the face;
   - the eyes are level, and interpupillary distance is normalized to 6.4 cm.

   All heads therefore line up and can be fused.
2. **Distortions are domain warps.** To render a warped head, evaluate its SDF at an inverse-warped point: `d(p) = sdf(W⁻¹(p))`. Each operator is defined by its inverse map. That map must be continuous (C¹ where possible) and must be exactly the identity at strength 0.
3. **Fusion.** Fusion evaluates two heads, each with its own pose and warp stack, and combines them with a spatial mask `m(p) ∈ [0,1]`. There are three modes:
   - **Pose blend (domain):** use one head, interpolate its pose from transform A to transform B by `m(p)`, then sample. For example, the top of the head faces left, the bottom faces right, and a smooth twist joins them.
   - **Morph blend (field):** `d = mix(dA, dB, m(p))`, so two different heads melt into each other across the mask.
   - **Merge:** use a smooth union, `smin(dA, dB, k)`, so both heads are fully present and grown together where they meet.
4. **Safe stepping.** Warps break the SDF's 1-Lipschitz property. Compute a conservative step scale from the active operators' maximum stretch, or use relaxed sphere tracing with overshoot correction. Distorted heads must never show holes, even at the most extreme settings.

## Asset pipeline (`/tools`)

**`python tools/bake_head.py`** bakes the catalog in `tools/heads.json`. For one head use `python tools/bake_head.py <mesh-or-zip> <landmarks.json> --res 256 --out <directory>`.
- Load the full OBJ, STL, PLY or GLB. Never decimate. Use libigl 2.6.3 `signed_distance` with `SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER` on the original triangles, including all 989,996 for Napoléon Ier. Inside is negative.
- Fit a proper rotation and one uniform scale from the landmarks alone. The eyes set the midpoint, 6.4 cm separation and level. The subject’s left eye is at +3.2 cm on X. Use the mouth and chin for upright pitch and the nose to check +Z. Fail if the nose is behind the eyes and ask for the eye labels to be checked. Never mirror, stretch or silently swap the head.
- Use the same canonical box in centimetres for every head. X runs from −12 to +12, Y from −18 to +15 and Z from −23 to +6. Use cubic, cell-centred voxels. `--res` counts samples along the 33 cm Y axis. Round up the two shorter dimensions and record their symmetric sub-voxel padding in `gridBounds`.
- Bake 128 for the preview, 256 and 320. The scans hold about 0.1 cm of detail. Check compressed sizes against 8 MB per head without silently lowering quality.
- Trim the bust with per-head, softly blended neck settings. Keep the jaw and remove the robe before it reaches the box. Recompute distances around the cut.
- Store signed distances in cm, truncated at ±1.5 cm, as little-endian half floats for R16F. Eight-bit quantization makes the skin visibly bumpy. Pack X fastest, then Y, then Z.
- Give gzip-compressed baked volumes the `.sdf` extension. Vite's dev server serves `.gz` files with `Content-Encoding: gzip`, so the browser decompresses them before `DecompressionStream` can read the compressed bytes.
- Write `meta.json` with dimensions, bounds, voxel size, encoding, band, landmarks, source, credit and license. Run `python tools/verify_bakes.py` to check the saved files and regenerate gridded front, side and back views and eye and nose slices.

**[Calibration](https://justky1e.github.io/caster/calibrate.html)** ships in the production build. The owner selects an extracted STL, OBJ, PLY or GLB on their device. Three.js loads it locally. The owner can orbit, click the five labelled landmarks in order, undo and download `<head name>.json` for upload to `scans/` through GitHub. Use the head's own left and right. Save `leftEye`, `rightEye`, `noseTip`, `mouthCenter` and `chin` as [x, y, z] arrays in the original scan coordinates, including scene transforms for GLB.

**`public/heads/manifest.json`** lists the heads the app offers, with name, credit and license. The app's About panel shows these credits.

## Renderer

**Sampling**
- Use a full-screen sphere tracer in GLSL ES 3.0. Intersect the ray with the volume bounds, expanded by the maximum warp displacement, before marching.
- Load volumes as WebGL2 3D textures (R16F) with hardware trilinear filtering, and decompress the gzip with `DecompressionStream`.
- A clamped value outside the stored band means "at least the band width away", so step by the band.
- Compute normals with tetrahedral central differences. If close-ups show grid patterns in the shading, use tricubic B-spline sampling (8 trilinear taps) for normals only.

**Lighting**
- The lighting is for reference, not drama. Work in linear color with a matte plaster BRDF (Lambert or Oren–Nayar with adjustable roughness, and a broad faint specular that is off by default).
- Add SDF soft shadows whose penumbra comes from light size, plus 5-tap SDF ambient occlusion and an optional bounce fill. Finish with an exposure control, a gentle filmic curve and sRGB output.
- The light rig has key, fill and rim lights, each with azimuth, elevation, intensity and size.
- Presets: Rembrandt, Split, Top, Under, and **Two worlds**, where rig A lights mask side 0 and rig B lights side 1, blended by the fusion mask.

**Camera**
- Use perspective with focal length in mm, defaulting to 85 mm full-frame equivalent, and orbit, pan and dolly controls.
- Presets: Front, 3/4 left, 3/4 right, Profile left, Profile right, From below and From above. Each preset reframes the head.

**Progressive quality:** render at reduced scale while the user is interacting, and at full resolution with soft shadows once input has been idle for 150 ms.

## Looks (what the artist draws from)

- **Plaster:** the lit render.
- **Value bands:**
  - Posterize lit luminance into 2–6 bands, with draggable thresholds and edge softness.
  - Map the bands to a palette. Presets are listed from light to dark:
    - Greys
    - Cold: `#46B8D8 #129A86 #12477A #101820`
    - Warm: `#FAAC30 #DE4C24 #7A162A #1B1315`
    - Yellow-green: `#FADA3E #80B63A #0E5C3E #121B17`
    - Custom
  - Option: render the lightest band as paper white, so only the shadow shapes are colored.
- **Lines:** silhouette and crease lines from depth and normal discontinuities, with adjustable weight. They can overlay any look.
- **Mask overlay:** shows the fusion mask as a thin contour in the viewport. It never appears in exports unless the user asks.

## Distortion operators

All operators work in canonical space, and strength 0 is always the identity.

| Operator | What it does | Main parameters |
|---|---|---|
| Twist band | Rotates about an axis by `θ·(2·smoothstep(y0,y1,y)−1)` | angle, band top, band bottom, axis, pivot |
| Ripple | Shifts sideways by `A·e(y)·sin(2π(y−y0)/λ)`, where the envelope `e` grows across a band | amplitude, wavelength, phase, envelope band |
| Drag | Displaces a soft region along a direction. Falloff depends only on coordinates perpendicular to the drag, so the inverse is exact. Example: the nose pulled across the cheek. | direction, distance, region |
| Bend | Bends the head around an axis with a radius | angle, radius, axis |
| Bulge / pinch | Radial scale around a point with smooth falloff | amount, centre, radius |
| Slice offset | Shifts a soft slab sideways and stays continuous because the slab edges are smooth | offset, slab position, thickness, softness |

**Regions and stacks**
- Each operator has a region: whole head, height band, sphere or half-space. The region has a softness in cm and optional low-frequency seeded noise on its edge, so boundaries don't look ruled.
- There is one operator stack per head and one global stack. Each accepts up to 24 entries. Apply the current head first and the global stack last. Hide the global stack until it has an entry.
- Keep live values in uniforms. Only changes to types, order, axis or region type can require recompilation. Keep the current image visible during compilation. Group consecutive pulls in one uniform-array loop and reserve the final run even when empty.
- Pull traces the already distorted surface on the CPU. For a grab at c with view-plane displacement d, use a drag at c and a sphere at c + d. Set edge softness equal to the sphere radius and keep that radius at least 1.75 times the displacement length. Append to the last applied stack. Keep the camera fixed during edits.

**Tests**
- Every inverse map has a TypeScript reference implementation, with unit tests for identity at strength 0, continuity (finite-difference checks over a grid) and the Jacobian bound used for the step scale.
- A GPU parity test renders probe points to a float target and compares them with the CPU reference.

## Fusion

**Slots:** Head A and Head B. B can be "same as A". Each slot has a pose (yaw, pitch, roll and offset), a scale and its own warp stack.

**Masks**
- Mask types: height band, tilted plane or sphere, with softness in cm and edge noise.
- A fusion must show **no visible seam**: normals must stay continuous across the mask. Check this with a close-up screenshot across every mask boundary.

**Built-in presets**
- **Turning both ways:** A = B in Pose blend mode. Yaw is +30° above the brow and −30° below the mouth, the band runs from the brow to the upper lip, and the lighting is Two worlds.
- **Ripple:** a single head in front view, rippling below the eyes.
- **Two sitters:** two different heads in Morph blend mode along a diagonal plane through the nose.
- **Grown together:** Merge mode, with two heads offset sideways sharing one neck.

## UI

**Layout:** the viewport fills the window, with one collapsible right panel 320 px wide. Its sections are Heads, Fuse, Distort, Light, Look, Camera and Export. The app opens straight into the tool with a preset loaded: no landing page, splash screen or onboarding modal.

**Visual rules**
- Use one typeface: the system UI stack or one deliberate choice. Sizes are 12, 13 and 15 px, with tabular numerals for values.
- Use calm neutral greys, with one accent color reserved for focus and selection.
- Don't use gradients, glows, glassmorphism, emoji, illustrations, floating cards, heavy rounding or marketing copy.
- Write labels in plain artist language ("Twist", "Band top", "Edge softness"), not shader terms.

**Controls**
- Orbit (V) and Pull (G) work with a mouse, touch or Apple Pencil. In Pull, use right-drag or two fingers to orbit. Adjust brush size with the slider or the bracket keys.
- Distort offers all six types, starting at 50% when added from the menu. Each entry has enable, strength, duplicate, delete, reorder and Where controls. Show height guides during adjustments. Presets include Undistorted, Soft twist, Ripple, Nose pull and Half-face slice.
- Every slider shows its value with units (°, cm, %, mm) and accepts typed input. Double-click resets it to the default, and Shift-drag gives fine control.
- Keyboard: `1`–`7` camera presets, `F` frame, `Z` / `Shift+Z` undo and redo, `E` export, `L` cycle looks, `M` toggle mask, `H` hide panel.

**State**
- Every change can be undone and redone. One continuous gesture is one history step. Support Ctrl/Cmd+Z as well as Z, with Shift for redo. Switch heads without reloading.
- State is one serializable object kept in the URL hash, so a view can be shared by link. A "Copy link" button copies it.

**Other**
- Show real download progress, and do the first paint from the 128 preview.
- If WebGL2 or 3D textures are unavailable, show one clear message.
- The app must be usable on an iPad in landscape. Phones can be view-only.

## Export

- **PNG** at 1×, 2× or 4× the viewport size. Render offscreen, in tiles if needed, always at full quality, with an optional transparent background. The filename includes the preset name and date.
- **Reference sheet:** one PNG showing the same view as Plaster, Value bands and Lines side by side.
- **State:** save and load as JSON.
- **Later (M6):** export the fused, distorted surface as GLB or OBJ using marching cubes in a Web Worker.

## Performance budget

- Interaction stays at 30 fps or more at reduced scale on an integrated GPU (Apple M1 or Intel Iris Xe class).
- An idle full-resolution frame at 1920×1080 takes under 0.5 s.
- Each head downloads at 8 MB or less compressed, and first paint happens in under 3 s on a fast connection.
- Report measured sizes in every milestone summary. Cloud rendering is software-based. Never report cloud fps as real performance. Reserve performance claims for measurements on the target hardware and identify any untested target.

## Repo layout

| Path | Contents |
|---|---|
| `src/render` | Sphere tracer, lighting and camera |
| `src/sdf` | Volume loading and sampling |
| `src/warp` | Distortion operators |
| `src/fuse` | Fusion modes and masks |
| `src/looks` | Plaster, value bands and lines |
| `src/ui` | Panel and controls |
| `src/state` | State object, undo and URL |
| `src/export` | PNG, reference sheet and JSON |
| `shaders/` | GLSL, with every formula written out in a comment next to its code |
| `tools/` | Offline Python asset tools |
| `public/heads/` | Baked, served head volumes and the manifest |
| `scans/` | Committed raw scan ZIPs and landmark JSON files |
| `reference/` | Target look |
| `shots/` | Generated screenshots |
| `tests/` | Unit and screenshot tests |

## Working agreements

- The owner works entirely in the cloud and tests on the live GitHub Pages site. Include user-facing pages in the production build and verify them under `/caster/`. Do not assume a local checkout.
- End every task by opening exactly one pull request, then stop.
- Do one milestone per task, and don't start the next one unprompted.
- Before coding, write a short plan covering approach, files and risks. If something in this spec looks wrong, say so before building it.
- **Definition of done:**
  - `npm run lint`, `npm test` and `npm run build` pass.
  - `npm run shots` regenerates a screenshot of every preset and test view into `/shots`.
  - The summary says what was done, what was not, measured performance and size, and any known artifacts, with screenshot paths.
- Compare `/shots` against `/reference` and describe the differences honestly.
- Keep functions small and name things for what they mean to the artist or in the math.
- Ask before adding a dependency, changing the canonical frame or changing a file format.

## Milestones

**Every feature ships with its controls.** Include the artist-facing controls, undo, URL state and interaction tests in the same milestone as the feature. A URL-only feature is incomplete.

- **M0, scaffold.**
  - Set up Vite with strict TypeScript, lint, format, unit tests and the Playwright `shots` script.
  - Add a GitHub Actions workflow that runs lint, tests and build on every pull request and every push to `main`.
  - Build with `BASE_PATH=/caster/` and deploy `dist/` to GitHub Pages on every push to `main`.
  - The deployed page shows the viewport and an empty panel shell.
- **M1, one head.**
  - Build `bake_head.py`, `calibrate.html`, the volume loader, the sphere tracer, plaster lighting and the orbit camera.
  - Deliver screenshots of one head at resolutions 128, 256 and 320, each with a front view and close-ups of the eyes and lips.
  - Include a table of file size, GPU memory and fps for each resolution, and a recommendation.
- **M2, distortion.**
  - Build every operator, regions, per-head stacks, the CPU reference, tests and safe stepping.
  - Deliver screenshots of each operator at default and maximum strength.
  - Ship the Distort panel and Pull tool, head switching, presets, history, reset, keyboard shortcuts, share links and full-quality 2× PNG export. Test real pointer input, cursor accuracy and shader reuse, including the iPad landscape layout.
- **M3, fusion.**
  - Build the second head, the three fusion modes, masks and presets with Heads and Fuse controls.
  - Deliver seam close-ups.
- **M4, light and looks.**
  - Build the light rig including Two worlds, value bands, palettes, lines and the mask overlay with the Light and Look controls and shortcuts.
- **M5, export and interface refinement.**
  - Add the remaining PNG sizes and transparency, reference sheet and JSON save/load with their controls. Review the whole interface, shortcuts, undo and sharing together.
- **M6, polish and publish.**
  - Do a performance pass.
  - Write a README with real screenshots and a short GIF captured from the app.
  - Add a credits and licenses page and do an accessibility pass.
  - Optional: mesh export.
