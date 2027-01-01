# Caster

Distorted plaster heads for drawing reference

M0 provides an empty WebGL2 viewport and a right panel. Click the panel icon or press H to toggle it. There are no scans or rendering tools yet.

## Development

Use Node.js 24 and run `npm ci` followed by `npm run dev`.

- `npm run lint` checks ESLint and Prettier. Use `npm run format` to format files.
- `npm test` runs Vitest.
- `npm run build` checks strict TypeScript and builds the static site into `dist/`.
- Run `npx playwright install chromium` once, then `npm run shots` to check the shell and regenerate the views in `shots/`. To use installed Chromium, set `CHROMIUM_PATH` to its executable instead.

GitHub Actions checks pull requests and pushes to main. On pushes to `main`, the Pages workflow builds with `BASE_PATH=/caster/` and publishes `dist/` to https://justky1e.github.io/caster/. Select GitHub Actions as the deployment source in Settings → Pages. Local builds default to `/`. Keep raw scans in the ignored `assets/raw/` directory.
