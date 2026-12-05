## Project rules
- No database or Supabase: device profiles, playlists and temperature history live in browser localStorage; server devices come from env (PLASMA_DEVICES). Why: self-hosted, zero paid backend.
- All hardware calls go through `src/routes/api/proxy.ts`, which allows only paths in `ENDPOINTS` (src/lib/plasma/catalog.ts) and configured hosts. Why: the device has no CORS and tokens must stay server-side.
- The API is the firmware in the parent directory: `../main.py` (routes, events, /status) and `../effects.py` (presets, effects), documented in `../README.md`. Don't add endpoints the firmware doesn't implement. `src/test/api-contract.test.ts` checks catalog.ts against the firmware source; keep it passing.
- `src/lib/plasma/demo.ts` simulates the API in-browser; keep its validation, error messages and status fields in step with `../main.py`. `sim` in status is simulator-only.
- LED previews render through `renderFrame` (src/lib/plasma/render.ts) on canvas via `LedStrip`.
- Docker builds with NITRO_PRESET=node-server.
- `npm install` needs `.npmrc` (legacy-peer-deps); npm 10 crashes on this dependency tree without it.
- Dev mode loads PLASMA_* from `.env` in vite.config.ts; Vite itself only exposes VITE_* variables.
