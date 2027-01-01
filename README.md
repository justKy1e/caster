# Caster

Distorted plaster heads for drawing reference

The main page is a viewport shell. Use [Calibration](https://justky1e.github.io/caster/calibrate.html) to mark a scan.

## Mark a head

1. Extract the scan ZIP on your device. Choose the STL, OBJ, PLY or self-contained GLB in Calibration. The file stays in your browser. Keep the original filenames `NAPOLEON_fix.OBJ` and `Womans_Head.stl` to open these scans facing forward.
2. Drag to orbit and scroll or pinch to zoom. Click the five points in order, starting with the head’s own left eye. Use Undo to correct a point.
3. Download the JSON. In [scans/](https://github.com/justKy1e/caster/tree/main/scans), choose **Add file → Upload files** on GitHub and commit the JSON alongside the original ZIP. Keep extracted meshes out of Git.

## Development

Use Node.js 24 and run `npm ci` followed by `npm run dev`.

- `npm run lint` checks ESLint and Prettier. Use `npm run format` to format files.
- `npm test` runs Vitest.
- `npm run build` checks strict TypeScript and builds the static site into `dist/`.
- Run `npx playwright install chromium` once, then `npm run shots` to check the shell and calibration and regenerate the views in `shots/`. The calibration check uses `unzip` to temporarily extract the two scans. To use installed Chromium, set `CHROMIUM_PATH` to its executable instead.

GitHub Actions checks pull requests and pushes to main. On pushes to `main`, the Pages workflow builds with `BASE_PATH=/caster/` and publishes `dist/` to https://justky1e.github.io/caster/. Select GitHub Actions as the deployment source in Settings → Pages. Local builds default to `/`.
