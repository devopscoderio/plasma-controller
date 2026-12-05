# 🌈 Plasma Controller

**Your lights. Your API. Your imagination.**

A Wi-Fi-enabled, API-first LED controller for the **Pimoroni Plasma Stick 2040 W** and WS2812 addressable LEDs. Turn a strip of lights into a cinematic ambient display, a seasonal decoration or a real-time status indicator for your infrastructure.

![MicroPython](https://img.shields.io/badge/MicroPython-1.27.0-2C3E50?logo=python&logoColor=white) ![Hardware](https://img.shields.io/badge/Hardware-RP2040-CE0058) ![API](https://img.shields.io/badge/API-REST%20%2F%20JSON-009688) ![Connectivity](https://img.shields.io/badge/Connectivity-Wi--Fi-0078D4) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

No cloud account, desktop application or additional server is required. The controller hosts its own HTTP API and runs animations independently once instructed. Use PowerShell, curl, Python, JavaScript, automation pipelines or your own application.

> **Frontend:** An optional web control panel (TanStack Start/React, with a built-in simulator) lives in `frontend/`. The REST API is the primary interface and works independently of any frontend.

## Contents

- [Quick start: use the API](#quick-start-use-the-api)
- [Lighting presets](#lighting-presets)
- [Custom patterns](#custom-patterns)
- [Animation playlists](#animation-playlists)
- [Infrastructure and bot events](#infrastructure-and-bot-events)
- [Temperature monitoring](#temperature-monitoring)
- [Complete API reference](#complete-api-reference)
- [Installation and configuration](#installation-and-configuration)
- [Integration examples](#integration-examples)
- [Troubleshooting](#troubleshooting)
- [Architecture and roadmap](#architecture-and-roadmap)
- [Licence](#licence)

## Quick start: use the API

Already installed? Skip straight to these commands. Otherwise, follow [installation](#installation-and-configuration) first.

### 1. Connect to your controller

The device prints its IP address to the MicroPython console on startup. Replace `192.168.1.100` in the examples with your own address.

**PowerShell (Windows)**

```powershell
$api = 'http://192.168.1.100'
$token = Read-Host 'Enter your API token'
$headers = @{ Authorization = "Bearer $token" }

function Send-LedRequest {
    param(
        [string]$Endpoint,
        [hashtable]$Body = @{}
    )
    Invoke-RestMethod -Uri "$api/$Endpoint" -Method Post `
        -Headers $headers -ContentType 'application/json' `
        -Body ($Body | ConvertTo-Json -Depth 10 -Compress)
}

Invoke-RestMethod "$api/health"
```

**curl (Linux/macOS)**

```bash
API=http://192.168.1.100
read -rs -p 'API token: ' TOKEN; echo
curl "$API/health"
```

Expected response:

```json
{"ok": true}
```

All endpoints except `GET /health` require `Authorization: Bearer <token>`. POST bodies are JSON objects. Use `Content-Type: application/json`.

### 2. Start your first animation

```powershell
Send-LedRequest 'preset' @{name='rainbow'}
```

Or with curl:

```bash
curl -X POST "$API/preset" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"rainbow"}'
```

### 3. Try something different

```powershell
Send-LedRequest 'preset' @{name='chaos'}
Send-LedRequest 'preset' @{name='christmas'}
Send-LedRequest 'preset' @{name='matrix'}
Send-LedRequest 'preset' @{name='lightsaber'}
```

Run each command separately to enjoy its animation. Each new preset replaces the previous background effect.

### 4. Control your lights

```powershell
Send-LedRequest 'brightness' @{value=0.15}  # 15%
Send-LedRequest 'off'                     # all LEDs dark
Send-LedRequest 'on'                      # resume display
Invoke-RestMethod "$api/status" -Headers $headers
```

`/off` overrides everything, including critical alerts. It does not disconnect Wi-Fi or stop timers. A new preset does not automatically turn the LEDs back on.

## Lighting presets

Discover the available presets and animation names dynamically:

```powershell
Invoke-RestMethod "$api/presets" -Headers $headers
```

There are **26 unique named presets, 30 pattern effects and 16 internal Chaos scene types** in the current source. `random` is an alias for `chaos` and is intentionally omitted from the discovery list.

### Seasonal and dynamic

| Preset | Description |
|---|---|
| `christmas` | Red, green and gold chase |
| `halloween` | Orange, purple and dark sections |
| `rainbow` | Continuous full-spectrum colour rotation |
| `temperature` | Blue-to-red colour based on chip temperature |
| `chaos` / `random` | Randomly generated scenes with changing palettes, speed and direction |

### Cinematic

| Preset | Description |
|---|---|
| `cyberpunk` | Neon bands racing in opposing directions |
| `knight_rider` | Sweeping beam with a fading trail |
| `lightsaber` | Blade extends from the last LED, shimmers and retracts when cleared |
| `matrix` | Green streams with glowing leading pixels |
| `hyperspace` | Accelerating particles burst outwards from the centre |
| `arc_reactor` | Travelling energy pulses with a luminous core |

### Animation primitives

| Preset / effect | Description |
|---|---|
| `comet` | Moving head with a fading tail |
| `bounce` | Multiple coloured balls bouncing independently |
| `ripple` | Expanding waves from random points |
| `sparkle` | Brief random highlights |
| `twinkle` | Gentle individual fades |
| `gradient` | Smooth drifting palette |
| `fire` | Simulated heat and rising flames |
| `confetti` | Random colourful particles |
| `heartbeat` | Repeating double pulse |
| `fireworks` | Rockets followed by expanding bursts |
| `wipe` | Colours progressively fill the strip |
| `scanner` | Soft sweeping beam |
| `theatre` | Moving marquee lights |
| `breathing` | Slow whole-strip brightness transitions |
| `noise` | Organic, shifting colour clouds |

Additional pattern-only effects: `solid`, `pulse`, `flash`, `chase`, `cycle`, `wave`.

### Adjust speed and duration

```powershell
Send-LedRequest 'preset' @{name='rainbow'; speed_ms=5000; ttl=60}
```

| Field | Required? | Meaning |
|---|---|---|
| `name` | Yes | Named preset |
| `speed_ms` | No | 50–10000 ms; default depends on preset |
| `ttl` | No | 0–86400 seconds; 0 means no expiry (default) |
| `effect` | No | Override the animation algorithm while retaining the preset palette |

Speed is effect-specific: for rainbow it is the full rotation time, for chase it is the step interval, and for comet it is one lap. Chaos uses it as a base speed, with random modifiers. Smaller values generally mean faster movement. Chaos changes scenes every 2–8 seconds, with short fades; its internal modes include meteor, blocks and aurora, which are not standalone public pattern names.

## Custom patterns

Mix up to 16 colours with any supported pattern effect. Use `#RRGGBB` strings or RGB arrays such as `[255,0,128]`.

**POST `/pattern`**

```json
{
  "colours": ["#FF0080", "#00FFFF", "#8000FF"],
  "effect": "comet",
  "speed_ms": 2000,
  "ttl": 0
}
```

```powershell
Send-LedRequest 'pattern' @{
    colours = @('#FF0080', '#00FFFF', '#8000FF')
    effect = 'comet'
    speed_ms = 2000
    ttl = 0
}
```

| Field | Required? | Default / validation |
|---|---|---|
| `colours` | Yes | 1–16 valid colours |
| `effect` | No | `solid`; must be a supported pattern name |
| `speed_ms` | No | 500; integer 50–10000 |
| `ttl` | No | 0; integer 0–86400 seconds |

Some effects generate their own colours (e.g. rainbow and chaos), and others use only part of the supplied palette. The global brightness is set separately via `/brightness`.

**More examples**

```powershell
# Warm ambient lighting
Send-LedRequest 'pattern' @{colours=@('#FF5500','#FFD080'); effect='breathing'; speed_ms=6000}
# Neon waves
Send-LedRequest 'pattern' @{colours=@('#FF00FF','#00FFFF'); effect='wave'; speed_ms=1200}
# Solid white at the current brightness
Send-LedRequest 'colour' @{r=255; g=255; b=255}
# Apply a basic effect to the manual colour
Send-LedRequest 'effect' @{effect='pulse'}
# Clear a pattern (lightsaber plays its exit animation when visible)
Send-LedRequest 'pattern/clear'
```

## Animation playlists

Let the controller cycle through animations without a computer remaining connected. The API calls this a **cycle**.

### Cycle all presets

```powershell
Send-LedRequest 'cycle' @{seconds=15; loop=$true}
```

`POST /cycle` plays all unique named presets in alphabetical order.

### Build your own playlist

**POST `/cycle/custom`**

```json
{
  "seconds": 30,
  "loop": true,
  "presets": [
    "rainbow",
    {"name":"knight_rider","speed_ms":2500},
    {"colours":["#FF0080","#00FFFF"],"effect":"gradient","speed_ms":6000},
    "chaos"
  ]
}
```

```powershell
Send-LedRequest 'cycle/custom' @{
    seconds = 30
    loop = $true
    presets = @(
        'rainbow',
        @{name='knight_rider'; speed_ms=2500},
        @{colours=@('#FF0080','#00FFFF'); effect='gradient'; speed_ms=6000},
        'chaos'
    )
}
```

- `seconds`: duration of each entry, 1–3600; default 15.
- `loop`: boolean, default `true`; `false` stops after one round.
- `presets`: 1–32 entries for a custom cycle, subject to the 1024-byte request body limit.
- Entries can be preset names, preset override objects or full custom patterns. Individual TTL values are ignored; the cycle controls duration.
- Alerts and master-off hide the animation but do not pause the playlist clock. A manually selected preset, pattern, colour, basic effect or temperature mode stops the playlist. Clearing the pattern or all events also stops it.

```powershell
(Invoke-RestMethod "$api/status" -Headers $headers).cycle
Send-LedRequest 'cycle/stop'
```

Example cycle status:

```json
{"name":"rainbow","position":1,"count":4,"seconds":30,"loop":true,"next_in":24}
```

## Infrastructure and bot events

Use `/event` to temporarily override ambient lighting with meaningful activity. The highest-priority active event wins.

| State | Priority | Display | Default TTL (seconds) |
|---|---:|---|---:|
| `outage` | 100 | Red flash | 0 |
| `pipeline_failed` | 90 | Orange flash | 0 |
| `maintenance` | 80 | Amber solid | 0 |
| `deployment` | 50 | Purple pulse | 900 |
| `build` | 40 | Blue pulse | 900 |
| `discord` | 30 | Blurple pulse | 15 |
| `starting` | 10 | Cyan pulse | 0 |
| `healthy` | 0 | Green solid | 0 |

TTL 0 means active until explicitly cleared. Startup is managed internally during Wi-Fi connection.

```powershell
# Report a build running
Send-LedRequest 'event' @{state='build'; ttl=300}
# Clear it when complete
Send-LedRequest 'event' @{state='build'; active=$false}
# Report a critical outage until recovery
Send-LedRequest 'event' @{state='outage'; ttl=0}
# Recover
Send-LedRequest 'event' @{state='outage'; active=$false}
Send-LedRequest 'event' @{state='healthy'}
```

**Try the automatic override:**

```powershell
Send-LedRequest 'preset' @{name='christmas'}
Send-LedRequest 'event' @{state='discord'; ttl=15}
```

The strip pulses Discord blurple for 15 seconds, then returns to Christmas if the background is still active and no higher-priority event is present.

Display rules:

1. Master off always wins.
2. Events with priority 30 or above override background patterns.
3. Manual colour/basic effect overrides events below priority 80, but posting an event clears any manual override.
4. Expired events are removed automatically. Background pattern TTLs continue running while hidden.

`/clear` removes all active events, manual colour and the background pattern/playlist. It does not reset brightness or the master power flag. With no selected display, the LEDs are dark (except a possible lightsaber exit animation).

## Temperature monitoring

The RP2040 internal sensor is sampled every 500 ms and averaged over up to ten readings. This measures **chip temperature, not calibrated room temperature**.

```powershell
Invoke-RestMethod "$api/temperature" -Headers $headers
Send-LedRequest 'temperature/config' @{min=10; max=40}
Send-LedRequest 'temperature/on'
Send-LedRequest 'temperature/off'
```

The display maps blue at the minimum through green to red at the maximum, clamping readings outside the range. Configure `-40 <= min < max <= 100` in Celsius. Either threshold can be supplied individually. Temperature mode accepts an optional TTL. Reading the sensor works regardless of the active display.

Example response (illustrative):

```json
{"celsius":28.1,"average_celsius":27.8,"min":10,"max":40,"sensor":"RP2040 die"}
```

## Complete API reference

Base URL: `http://<device-ip>` (port 80). All endpoints except health require bearer authentication.

| Method | Path | JSON body / purpose |
|---|---|---|
| GET | `/health` | Unauthenticated liveness check |
| GET | `/status` | Current state and cycle details |
| GET | `/presets` | Discover named presets and supported effects |
| GET | `/temperature` | Current and averaged chip temperature |
| POST | `/on` | `{}` — enable display |
| POST | `/off` | `{}` — master off |
| POST | `/brightness` | `{"value":0.15}` — 0 to configured maximum |
| POST | `/colour` | `{"r":255,"g":0,"b":0}` — integers 0–255 |
| POST | `/effect` | `{"effect":"pulse"}` — solid, pulse or flash only |
| POST | `/preset` | `{"name":"rainbow"}` — optional speed, TTL, effect |
| POST | `/pattern` | `{"colours":["#FF0000"],"effect":"wave"}` |
| POST | `/pattern/clear` | `{}` — clear pattern and cycle |
| POST | `/cycle` | `{"seconds":15,"loop":true}` |
| POST | `/cycle/custom` | `{"presets":["rainbow","chaos"],"seconds":20,"loop":true}` |
| POST | `/cycle/stop` | `{}` — stop running cycle |
| POST | `/event` | `{"state":"discord","ttl":15,"active":true}` |
| POST | `/temperature/config` | `{"min":10,"max":40}` |
| POST | `/temperature/on` | `{}` or `{"ttl":60}` |
| POST | `/temperature/off` | `{}` — remove temperature pattern if active |
| POST | `/clear` | `{}` — clear events, pattern and cycle |

### Status response

```json
{
  "powered": true,
  "selected": "discord",
  "active": ["healthy", "discord"],
  "brightness": 0.15,
  "manual": false,
  "pattern": true,
  "pattern_effect": "rainbow",
  "preset": "rainbow",
  "chaos_scene": null,
  "cycle": null
}
```

`selected` identifies the highest-priority active event, not necessarily the effect physically displayed. `pattern_effect` describes the configured background pattern's effect, and `preset` names the preset that started it (for example `christmas`, whose effect is `chase`), or is null for a custom pattern or when no pattern is set. `cycle` is null when no playlist is running. `chaos_scene` reports the current generated scene when available. Most successful POSTs return `{"ok":true,"selected":null}` or an active state in `selected`; starting a cycle returns cycle details instead.

### HTTP responses and limits

| Code | Meaning |
|---|---|
| 200 | Success |
| 400 | Invalid request, missing field or validation error |
| 401 | Missing or invalid bearer token |
| 404 | Unknown method/path combination |
| 408 | Request timeout |
| 500 | Internal error |
| 503 | Too many concurrent clients; retry later |

The server allows four concurrent requests, a 1024-byte JSON body and a five-second request timeout. It supports Content-Length requests and `Expect: 100-continue`; do not send chunked request bodies. Keep client polling modest and use retry/backoff for transient failures.

## Installation and configuration

### Hardware

- Pimoroni Plasma Stick 2040 W (RP2040 with Wi-Fi).
- Compatible WS2812 addressable LED strip; the reference setup uses 50 LEDs.
- Suitable USB power supply and cable, and a 2.4 GHz Wi-Fi network.
- Computer with [Thonny](https://thonny.org/) for first installation.

Connect the strip's **5V, GND and data input** to the corresponding board terminals with power disconnected. Follow the board and strip documentation and check power ratings before increasing brightness. The reference configuration uses GPIO 15 and RGB wire order; other strips may require a different order.

### Install MicroPython

The reference firmware is MicroPython 1.27.0. Use the firmware intended for your exact hardware, available from [Pimoroni's Plasma releases](https://github.com/pimoroni/plasma/releases). Back up existing device files before flashing.

1. Put the board into BOOTSEL mode (from Thonny, run `import machine; machine.bootloader()` after stopping the running program).
2. Copy the compatible `.uf2` file to the `RPI-RP2` drive.
3. Reconnect in Thonny and confirm `import network`, `import asyncio` and `from neopixel import NeoPixel` work.

### Create `config.py`

Generate a unique token on your computer (requires Python):

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Create a local `config.py`:

```python
WIFI_SSID = 'YOUR_WIFI_NAME'
WIFI_PASSWORD = 'YOUR_WIFI_PASSWORD'
API_TOKEN = 'REPLACE_WITH_GENERATED_ASCII_TOKEN'
NUM_LEDS = 50
LED_ORDER = 'RGB'
BRIGHTNESS = 0.15

# Optional settings
LED_PIN = 15
MAX_BRIGHTNESS = 0.30
HOSTNAME = 'plasma-status'
WATCHDOG = False
```

The example maximum of 30% is a conservative choice, not a hardware power guarantee. The code defaults to 100% maximum if `MAX_BRIGHTNESS` is omitted. API tokens must be at least 16 printable ASCII characters with no leading or trailing spaces; replace the example with a real random token. All requests use logical RGB colours regardless of wire order.

### Upload the application

1. Open Thonny and select the MicroPython device interpreter.
2. Stop the current script and enable **View → Files**.
3. Upload `main.py`, `effects.py` and your local `config.py` to the device root (`/`).
4. Restart with Ctrl+D in the shell or reconnect USB power.
5. Wait for the console to print `API: http://<device-ip>/` and run the quick-start commands.

The device automatically attempts to reconnect after Wi-Fi loss. Reserve its IP in your router if you want a stable address; `HOSTNAME` does not guarantee a resolvable DNS record.

For automated USB deployment you can also use [mpremote](https://docs.micropython.org/en/latest/reference/mpremote.html):

```bash
python -m pip install mpremote
mpremote connect auto fs cp main.py :main.py
mpremote connect auto fs cp effects.py :effects.py
# Initial setup only; preserve an existing working config on future deployments.
mpremote connect auto fs cp config.py :config.py
mpremote connect auto reset
```

**Security:** Add `config.py` to `.gitignore` and never commit real credentials. HTTP is unencrypted; keep the device on a trusted private network and do not expose port 80 to the internet. Runtime lighting settings, events and playlists are in memory and do not survive a reboot.

## Integration examples

### JavaScript / Discord bot (Node.js 18+)

Call this helper from your existing Discord command handler. Lighting failure should not stop your bot from responding.

```javascript
async function notifyDiscordActivity() {
  try {
    const response = await fetch(`${process.env.LED_API}/event`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.LED_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({state: 'discord', ttl: 15}),
      signal: AbortSignal.timeout(2000)
    });
    if (!response.ok) throw new Error(`LED API: ${response.status}`);
  } catch (error) {
    console.warn('LED notification failed:', error.message);
  }
}
```

Set `LED_API` to the device base URL and `LED_TOKEN` through your application's secret configuration.

### Python

```python
import os
import requests

api = os.environ['LED_API']
headers = {'Authorization': 'Bearer ' + os.environ['LED_TOKEN']}
r = requests.post(f'{api}/preset', headers=headers,
                  json={'name': 'chaos'}, timeout=5)
r.raise_for_status()
print(r.json())
```

Install `requests` on the client, not on the controller.

### Monitoring and CI/CD

| System | Suggested integration |
|---|---|
| Uptime Kuma | HTTP monitor on `/health`; use a notification adapter to translate down/up into outage events |
| Azure DevOps | Send `build` when a job starts, clear it in an always-run completion step, send `pipeline_failed` on failure |
| Argo CD | Notification webhook or adapter sends `deployment` during sync and clears on completion |
| Grafana / Prometheus | Use an external adapter to poll temperature or translate alert payloads into `/event` requests |

These are integration patterns, not built-in third-party connectors. Any client or agent needs network access to the device. For example, a self-hosted Azure DevOps agent can call the API using the PowerShell helper above with a secret pipeline variable instead of `Read-Host`.

## Troubleshooting

| Symptom | What to check |
|---|---|
| API unreachable | Console IP, Wi-Fi credentials, 2.4 GHz network, client isolation and local routing |
| 401 Unauthorized | Exact token and `Bearer ` prefix; ASCII token; restart after changing config |
| 400 Bad Request | JSON object, supported names, valid ranges, Content-Length and body size; check Thonny console |
| LEDs remain dark | `/status`, power flag, brightness, active state, strip power and wiring |
| Red and green swapped | Set `LED_ORDER` to the correct wire order; reference setup uses `RGB` |
| Animation not visible | Higher-priority event, `/off`, expired TTL or zero brightness |
| Playlist seems to skip | Alerts and master-off do not pause the cycle timer |
| Three LEDs blinking red at startup | Configuration validation failed; inspect the console |
| Flickering | Test a steady colour and zero brightness; check ground, data direction, connection and power before changing firmware |
| Import error | Confirm compatible firmware and all three Python files are on the device |

Optional watchdog: enabling `WATCHDOG` resets the board if the animation task stops feeding it for eight seconds. It can also reset the device after stopping the program in Thonny, so leave it disabled during development.

## Architecture and roadmap

```mermaid
flowchart LR
    A[PowerShell / curl / scripts] --> API[HTTP REST API]
    B[Monitoring / CI / Discord] --> API
    F[Optional React frontend] -.-> API
    API --> S[Events / patterns / cycles]
    T[RP2040 temperature sensor] --> S
    S --> E[Animation engine]
    E --> L[NeoPixel LED strip]
```

Minimum device filesystem:

```text
/
├── main.py      # Wi-Fi, REST API, priorities and animation scheduling
├── effects.py   # Animation renderers, palettes and presets
└── config.py    # Local settings and secrets; do not commit
```

The animation engine targets approximately 20 FPS for basic effects and 40 FPS for fast effects, subject to rendering cost and device load. The asynchronous server handles API requests while animations and temperature sampling run.

### Optional frontend

The web UI can use the API to discover effects through `/presets`, show state via `/status`, and expose brightness, power, palette selection, playlists and temperature. The current API does not implement CORS or OPTIONS handling; a separately hosted browser frontend should use a same-origin backend proxy that stores the device token server-side. Do not embed the token in publicly served JavaScript.

### Running the optional frontend

The `frontend/` directory holds a TanStack Start (React) application: a dashboard, an effects library with animated previews of every preset, custom patterns, playlists (on-board `/cycle`), events and temperature. It needs Node.js 20 or newer. The browser only talks to the app's same-origin `/api/proxy`, which forwards documented API paths to your controller and keeps the token server-side.

1. Describe your controller in `frontend/.env` (Git ignores this file):

   ```bash
   cd frontend
   cp .env.example .env
   ```

   ```dotenv
   PLASMA_DEVICES='[{"id":"desk","name":"Desk strip","host":"192.168.1.152","token":"YOUR_API_TOKEN","leds":50}]'
   ```

   `PLASMA_ALLOWED_HOSTS` (optional) lists extra hosts that profiles saved in the browser may reach. `PLASMA_ACCESS_KEY` (optional) makes the proxy require a key that you enter on the Devices page.

2. Install and run:

   ```bash
   npm install
   npm run dev      # development server; the URL is printed on start
   ```

   `npm install` relies on `frontend/.npmrc` (`legacy-peer-deps=true`); without it npm 10 fails with `Cannot read properties of null (reading 'edgesOut')`.

3. Or self-host it with Docker: `docker compose up -d --build`, then open <http://localhost:3000>. Compose reads the same `.env`.

With no controller configured, choose **Demo controller**: an in-browser simulator that follows this API's validation and responses. `npm test` in `frontend/` checks the presets, palettes, speeds, effects, endpoints and events against `main.py` and `effects.py`, so the two stay in step. Never expose the controller or the frontend to the public internet.

### Roadmap

- Secure application OTA updates with version checking and rollback.
- More animation presets and layered effects.
- Persistent settings, saved playlists and schedules.

These are future ideas, not current API features. Contributions and hardware test reports are welcome.

## Licence

Plasma Controller is released under the [MIT License](LICENSE). Copyright (c) 2026 DevOpsCoder.io. Third-party dependencies and any reused code retain their respective licences.

