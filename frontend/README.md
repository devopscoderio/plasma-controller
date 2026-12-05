# Plasma Controller frontend

Web UI for the Plasma Controller firmware in the parent directory (`../main.py`, `../effects.py`). The firmware's API is documented in [`../README.md`](../README.md). Demo mode works with no hardware.

## Run it

Needs Node.js 20 or newer.

```bash
cp .env.example .env   # add your controller(s): host, token, LED count
npm install            # .npmrc sets legacy-peer-deps, which npm 10 needs here
npm run dev
```

`.env` is read by the server-side proxy only (see `vite.config.ts`); Git ignores it.

| Variable | Purpose |
| --- | --- |
| `PLASMA_DEVICES` | JSON list of controllers: `id`, `name`, `host`, `token`, `leds`. Tokens never reach the browser. |
| `PLASMA_ALLOWED_HOSTS` | Optional, comma separated: hosts that profiles saved in the browser may reach. |
| `PLASMA_ACCESS_KEY` | Optional: require this key (entered on the Devices page) for proxy calls. |

Other scripts: `npm test` (vitest), `npm run build`, `npm run lint`.

## Self-hosting

```bash
docker compose up -d --build
# open http://localhost:3000
```

Kubernetes: build/push the image, then edit and apply `deploy/k8s/plasma-controller.yaml`.

## Keeping in step with the firmware

`src/test/api-contract.test.ts` reads `../main.py` and `../effects.py` and fails if the presets, their colours, speeds and effects, the pattern effects, the endpoints or the event table differ from `src/lib/plasma/catalog.ts`. After changing the firmware, run `npm test` and update the catalog, the simulator (`src/lib/plasma/demo.ts`) and, for new effects, the previews (`src/lib/plasma/render.ts`).

## Security

The browser only talks to `/api/proxy` on the same origin. The proxy contacts only controllers in `PLASMA_DEVICES` (tokens stay server-side) or hosts in `PLASMA_ALLOWED_HOSTS`, and only documented API paths. Never expose the controller or this app to the public internet.

Built with TanStack Start, React, TypeScript and Tailwind CSS.
