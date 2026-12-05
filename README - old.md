# Plasma status light

A Raspberry Pi Pico W drives a WS2812 LED strip and shows service status that your monitors, CI and bots send over a small HTTP API.

## Setup

1. Flash Raspberry Pi Pico W MicroPython firmware, or Pimoroni firmware that includes `neopixel`.
2. Connect a 5 V WS2812 strip to the marked terminals. Check polarity, and make sure your power supply can handle the current (see `MAX_BRIGHTNESS` below).
3. Edit `config.py`: Wi-Fi details, LED count, and a random `API_TOKEN` of at least 16 printable ASCII characters.
4. Upload `config.py`, `main.py` and `effects.py` to the board with Thonny, reboot it, and read the IP address from the console. Reserve that IP in your router's DHCP settings.

When upgrading, keep your working `config.py` and replace `main.py` and `effects.py`. The new settings are optional.

`main.py` handles the API, the status logic and Wi-Fi. `effects.py` holds the animations and presets, so new looks only need changes there.

If the first three LEDs blink red, there's a problem with `config.py`, such as the token is missing or too short, or `LED_ORDER` isn't valid. The console shows the exact message.

### config.py

| Setting | Default | Meaning |
|---|---|---|
| `WIFI_SSID`, `WIFI_PASSWORD` | required | Wi-Fi network |
| `API_TOKEN` | required | Bearer token; 16+ printable ASCII characters |
| `NUM_LEDS` | required | Number of LEDs on the strip |
| `BRIGHTNESS` | required | Starting brightness, 0–1 |
| `LED_ORDER` | required | Channel order your strip expects, e.g. `RGB` or `GRB`. If red shows as green, swap it. |
| `MAX_BRIGHTNESS` | `1.0` | Highest brightness `/brightness` accepts. At 1.0, 50 LEDs on full white draw about 3 A. |
| `WATCHDOG` | `False` | `True` reboots the board if it hangs. Enable it once deployed: with it on, the board also reboots 8 s after you stop the program in Thonny. |
| `HOSTNAME` | `plasma-status` | Name the board gives your router |
| `LED_PIN` | `15` | GPIO pin for the strip's data line |

## Security

HTTP is unencrypted, so keep the board on a trusted private network. `GET /health` is public. Every other endpoint needs `Authorization: Bearer <API_TOKEN>`. Request bodies are JSON objects of at most 1024 bytes. The board serves up to 4 requests at a time and answers `503` beyond that.

## How the display decides what to show

The highest item on this list wins:

1. **Off** (`POST /off`): everything is black, even alerts. `POST /on` resumes.
2. **Events at priority 80 or higher** (`outage`, `pipeline_failed`, `maintenance`).
3. **Manual colour or effect** (`/colour`, `/effect`). Any new event clears it.
4. **Events at priority 30–79** (`deployment`, `build`, `discord`).
5. **Background pattern** (preset or custom). Starting one clears the manual colour, and the reverse.
6. **Events below priority 30** (`starting`, `healthy`).
7. Otherwise black. No status is assumed to be healthy until a monitor reports it.

A hidden pattern keeps its timer running and comes back if it hasn't expired. Everything is held in RAM and is lost on reboot.

## Status events

`POST /event {"state":"build","ttl":600}` turns a state on. `{"state":"build","active":false}` turns it off. `ttl` is in seconds (0–86400); 0 means until cleared. Sending the same state again restarts its timer. Several builds share one timer, so if you need exact tracking of concurrent builds, count them upstream.

| State | Priority | Look | Default TTL |
|---|---|---|---|
| `outage` | 100 | red flash | until cleared |
| `pipeline_failed` | 90 | orange flash | until cleared |
| `maintenance` | 80 | amber | until cleared |
| `deployment` | 50 | purple pulse | 900 s |
| `build` | 40 | blue pulse | 900 s |
| `discord` | 30 | blurple pulse | 15 s |
| `starting` | 10 | cyan pulse | while Wi-Fi connects |
| `healthy` | 0 | green | until cleared |

## Endpoints

Send a JSON object with `POST` requests. Use `{}` when there are no settings to send. Successful POST requests return `{"ok":true,"selected":"<event name>"}`. In POST responses and `GET /status`, `selected` is the highest-priority active event, or `null` when no events are active. Power, manual output and patterns also affect what the strip shows. Errors return `{"error":"<what was wrong>"}`.

| Request | Body | Effect |
|---|---|---|
| `GET /health` | | `{"ok":true}`, no token needed |
| `GET /status` | | Power, highest-priority event, active events, brightness, manual output, pattern and chaos scene |
| `GET /temperature` | | Chip temperature now and averaged, and the colour range |
| `GET /presets` | | `{"presets":[...],"effects":[...]}`. Alias names such as `random` are omitted. |
| `POST /cycle` | `{"seconds":15}` | Show every preset in turn, on the board (see Cycles) |
| `POST /cycle/custom` | `{"presets":["fire","noise"],"seconds":10}` | Show your own list in turn |
| `POST /cycle/stop` | | Stop the cycle and go back to normal status |
| `POST /event` | see above | Turn a status on or off |
| `POST /clear` | | Clear all events, patterns and manual colours |
| `POST /off` / `POST /on` | | Blackout; resume (shows `healthy` if nothing else is active) |
| `POST /colour` | `{"r":255,"g":0,"b":0}` | Manual solid colour; cancels the pattern |
| `POST /effect` | `{"effect":"pulse"}` | `solid`, `pulse` or `flash` on the current colour; cancels the pattern |
| `POST /brightness` | `{"value":0.15}` | Global brightness, 0 to `MAX_BRIGHTNESS` |
| `POST /preset` | `{"name":"christmas","ttl":3600}` | Start a preset (below); optional `speed_ms`, `ttl` and `effect` override it |
| `POST /pattern` | see below | Start a custom pattern |
| `POST /pattern/clear` | | Remove the pattern |
| `POST /temperature/on` | `{"ttl":0}` | Show chip temperature from blue (cold) to red (hot) |
| `POST /temperature/off` | | Remove the temperature pattern |
| `POST /temperature/config` | `{"min":10,"max":40}` | Temperature colour range, -40 to 100 °C |

The temperature is the RP2040 chip's own temperature, not the room's.

### Presets

| Name | Look |
|---|---|
| `christmas` | red, green and gold chase |
| `halloween` | orange, purple and black chase |
| `rainbow` | smooth full-spectrum rotation; `speed_ms` is one rotation (3000–10000 looks best) |
| `temperature` | same as `/temperature/on` |
| `chaos` (alias `random`) | a random choice of 16 animations every 2–8 s, with new colours, direction and speed and a fade between scenes. Lower `speed_ms` is faster. Never strobes the whole strip. |

Starting a preset replaces the current one.

#### Cinematic presets

| Name | Look | `speed_ms` means (default) |
|---|---|---|
| `cyberpunk` | neon pink and cyan bands racing in opposite directions through dark purple | time for the pink band to cross one section (1400) |
| `knight_rider` | a red beam sweeping end to end with a fading trail | time for one sweep (1500) |
| `lightsaber` | a blade extends from the last LED, white core to blue tip, and hums. Retracts when the pattern is cleared, expires or is replaced by `/colour` or `/effect`. | time to extend or retract fully (600) |
| `matrix` | random green streams with pale leading pixels and fading tails | average time per LED a stream moves (90) |
| `hyperspace` | white and blue particles bursting from the centre and accelerating outwards | about how long a particle takes to reach the end (1200) |
| `arc_reactor` | cyan energy pulses peaking white, travelling along the strip over a shimmering glow | time for a pulse to move 24 LEDs (900) |

The same names work as `effect` in `/pattern`, with your own colours:

- `cyberpunk`: every colour but the last races over the last.
- `knight_rider`, `lightsaber`, `matrix`, `arc_reactor`: use the first colour. For `lightsaber` and `arc_reactor`, an optional second colour replaces the white.
- `hyperspace`: particles use all the colours; the last, dimmed, is the background.

These effects pause while an alert hides them and carry on from the same point afterwards.

#### Effect presets

Simple building blocks. Each has a preset with the same name, and works as an `effect` in `/pattern` with your own colours.

| Name | Look | `speed_ms` means (default) |
|---|---|---|
| `comet` | a bright head with a fading tail travels the strip, next colour each lap | time for one lap (2000) |
| `bounce` | one ball per colour (up to 6) bounces between the ends at different speeds | time for the first ball to cross (2500) |
| `ripple` | rings spread out from random points and fade | how long one ripple lasts (2000) |
| `sparkle` | random LEDs flash bright and die away fast | average time between sparkles (80) |
| `twinkle` | random LEDs fade gently in and out | how long one twinkle lasts (2000) |
| `gradient` | the colours blend smoothly along the strip and drift | time to scroll one strip length (6000) |
| `fire` | flickering flames rising from the first LED; colours are the heat scale, coolest first | time per flame update (60) |
| `confetti` | random LEDs light in random colours and fade; one colour given means random hues | how long a piece takes to fade (800) |
| `heartbeat` | a double pulse (lub-dub) then a rest, next colour each beat | time per beat (1100) |
| `fireworks` | rockets climb and burst into sparks that spread and fade | how long a burst takes to fade (1500) |
| `wipe` | each colour fills the strip in turn from the first LED; one colour alternates with black | time to fill once (1500) |
| `scanner` | a soft beam glides end to end, slowing at the ends, next colour each pass | time for one pass (2000) |
| `theatre` | marquee lights: every third LED lit, stepping along | time per step (150) |
| `breathing` | the whole strip brightens and dims slowly, changing colour while dark | one breath (4000) |
| `noise` | organic, slowly shifting colour clouds from the palette | time for the pattern to change completely (2500) |

Chaos mode has its own, randomised versions of several of these.

### Custom patterns

```json
{"colours":["#FF0000","#00FF00",[0,0,255]],"effect":"wave","speed_ms":500,"ttl":60}
```

- `colours`: 1–16 colours, as `#RRGGBB` or `[r,g,b]`.
- `effect`: `solid` (palette repeated along the strip), `pulse`, `flash`, `chase`, `cycle` (whole strip changes colour), `wave` (offset pulse), `rainbow`, `temperature`, `chaos`, or one of the cinematic effects above.
- `speed_ms`: 50–10000, the step interval or half a pulse.
- `ttl`: 0–86400 seconds; 0 means until cleared.

Avoid fast flashing if anyone nearby is sensitive to it.

### Cycles

The board steps through presets by itself, so no computer has to stay connected.

```json
POST /cycle         {"seconds": 15, "loop": true}
POST /cycle/custom  {"presets": ["fire", {"name": "comet", "speed_ms": 800},
                                 {"colours": ["#FF0000", "#0000FF"], "effect": "wipe"}],
                     "seconds": 10, "loop": false}
```

- `/cycle` shows every preset, alphabetically. `/cycle/custom` shows the `presets` list you send, in that order: 1–32 items, each a preset name, a preset with overrides (`{"name": ..., "speed_ms": ...}`), or a custom pattern as for `/pattern`.
- `seconds`: time per item, 1–3600 (default 15). `loop`: `true` (default) repeats until stopped; `false` runs once, then goes back to normal status.
- Every item is checked before the cycle starts; an error names the item, e.g. `Item 2: Unknown preset`.
- `GET /status` shows the cycle: current `name`, `position` of `count`, `seconds`, `loop`, and `next_in` (seconds until the next item). It's `null` when no cycle is running.
- Choosing something by hand (`/preset`, `/pattern`, `/pattern/clear`, `/colour`, `/effect`, `/temperature/on` or `/clear`) stops the cycle, as does `/cycle/stop`. Alerts and `/off` hide it but it keeps time, like a pattern.
- A new cycle replaces any running one. Cycles are lost on reboot.

## React dashboard

The dashboard runs on a computer that can reach the Pico W. It displays the strip status and chip temperature and lets you control power, brightness, colours, effects and events.

1. Use Node.js 20.19+ or 22.12+ on the computer running the dashboard.
2. Copy `frontend/.env.example` to `frontend/.env.local`. Set `PLASMA_API_URL` to the Pico's HTTP origin, using the IP address printed in its console.
3. Install dependencies and start the frontend.

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

4. Open the URL printed by Vite. The health badge in the top-right checks the public health endpoint on page load and every 160 seconds. Enter the board's `API_TOKEN` and click **Connect** to read status, temperature and the effect catalog. The token stays in the current tab's memory until you disconnect or reload. The dashboard uses its built-in catalog with firmware that predates `GET /presets`.

The **Preset cycle** panel starts a cycle of every preset, or of presets you pick (click them in the order you want them shown). Set the seconds per preset and whether it repeats, and stop it from the same panel. While a cycle runs, the panel shows the current preset, its position and the time until the next. With firmware that predates `/cycle`, the panel says so and its buttons are disabled.

Vite forwards same-origin `/api/*` requests to the board, so the browser does not need direct access to the Pico or CORS support in the firmware. To check the built app locally, use `npm run build` followed by `npm run preview`. For other hosting, configure a same-origin reverse proxy that strips `/api` from requests and forwards the Authorization header to the Pico.

## Examples

```sh
curl -X POST http://192.168.1.210/preset -H 'Authorization: Bearer YOUR_TOKEN' \
  -H 'Content-Type: application/json' -d '{"name":"christmas","ttl":3600}'
```

From a Discord bot (Node.js 18+), called without waiting on it so the command isn't held up:

```js
fetch(`${process.env.LED_API}/event`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.LED_TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ state: 'discord', ttl: 15 }),
  signal: AbortSignal.timeout(2000)
}).catch(console.error);
```

## Showing every effect

`cycle-effects.ps1` shows each preset in turn. It asks the board for the list, so new presets are included automatically.

```powershell
$env:LED_TOKEN = 'YOUR_TOKEN'
.\cycle-effects.ps1 -Address 192.168.1.152                          # every preset once, 15 s each
.\cycle-effects.ps1 -Address 192.168.1.152 -Loop -Seconds 30        # repeat until Ctrl+C
.\cycle-effects.ps1 -Address 192.168.1.152 -Presets fire,noise,wipe # just these
```

When it finishes, or you press Ctrl+C, it clears the pattern. If Windows refuses to run it, first run `Set-ExecutionPolicy -Scope Process Bypass` in that window.

## Testing

```sh
python -m unittest discover tests
```

The tests run on a normal computer, with stand-ins for the Pico hardware and the tick counter. They cover the API, display priority, LED channel order, every effect, and running for more than a week (the Pico's millisecond counter wraps after about 12 days). The code hasn't been tested on a real board, Wi-Fi or strip yet.
