# Plasma status light: HTTP API driving a WS2812 strip from a Pico W (MicroPython).
# See README.md for wiring and the API. Animation drawing lives in effects.py.
import network, time, json
try:
    import asyncio
except ImportError:
    import uasyncio as asyncio
from machine import Pin, ADC
from neopixel import NeoPixel
import config as C
import effects
from effects import BASIC_EFFECTS, PATTERN_EFFECTS, FAST_EFFECTS, PRESETS, hsv_rgb, basic_factor

# ------------------------------------------------------------------ settings
# Optional settings fall back to defaults, so an older config.py keeps working.
LED_PIN = getattr(C, 'LED_PIN', 15)
MAX_BRIGHTNESS = getattr(C, 'MAX_BRIGHTNESS', 1.0)
WATCHDOG = getattr(C, 'WATCHDOG', False)
HOSTNAME = getattr(C, 'HOSTNAME', 'plasma-status')
NUM_LEDS = C.NUM_LEDS
MAX_CONNECTIONS = 4      # concurrent HTTP clients; more get 503
MAX_BODY = 1024
MAX_TTL = 86400
REQUEST_TIMEOUT = 5
CYCLE_SECONDS = 15       # default time per item for /cycle and /cycle/custom
MAX_CYCLE_ITEMS = 32
BLACK = (0, 0, 0)

# Priority, RGB, effect, default lifetime in seconds (0 = until cleared)
STATES = {
    'healthy': (0, (0,255,0), 'solid', 0),
    'outage': (100, (255,0,0), 'flash', 0),
    'build': (40, (0,90,255), 'pulse', 900),
    'maintenance': (80, (255,180,0), 'solid', 0),
    'deployment': (50, (160,0,255), 'pulse', 900),
    'discord': (30, (88,101,242), 'pulse', 15),
    'starting': (10, (0,220,255), 'pulse', 0),
    'pipeline_failed': (90, (255,80,0), 'flash', 0),
}
PATTERN_OVERRIDE = 30    # events at this priority or above hide background patterns
MANUAL_OVERRIDE = 80     # events at this priority or above beat /colour and /effect

# ------------------------------------------------------------------ LED output
def wire_map(order):
    # NeoPixel sends tuple items 1, 0, 2 (GRB). Return the RGB indexes to put in
    # the tuple so the strip receives its channels in `order`, e.g. 'RGB'.
    order = str(order).upper()
    if len(order) != 3 or sorted(order) != ['B', 'G', 'R']:
        raise ValueError('LED_ORDER must be RGB, GRB or another order of R, G and B')
    idx = ['RGB'.index(ch) for ch in order]
    return idx[1], idx[0], idx[2]

try:
    M0, M1, M2 = wire_map(C.LED_ORDER)
except ValueError:
    M0, M1, M2 = 0, 1, 2   # config_problem() reports it; use NeoPixel's default meanwhile

def wire(rgb, k):
    return (int(rgb[M0] * k), int(rgb[M1] * k), int(rgb[M2] * k))

# ------------------------------------------------------------------ state
leds = NeoPixel(Pin(LED_PIN), NUM_LEDS)
wlan = network.WLAN(network.STA_IF)
sensor = ADC(4)

active = {'starting': None}    # state name -> expiry ticks, None = until cleared
manual = None                  # (rgb, effect) set by /colour or /effect
pattern = None                 # background pattern from make_pattern()
retiring = None                # removed pattern still playing its exit (lightsaber retracting)
cycle = None                   # on-board cycle from /cycle or /cycle/custom
powered = True                 # False after /off: everything black
brightness = min(C.BRIGHTNESS, MAX_BRIGHTNESS)
temperature_samples = []
temperature_now = None
temperature_average = None
temperature_min = 10
temperature_max = 40
connections = 0
last_fill = None               # last colour written by show_fill()
last_write = 0

def put(i, rgb, factor):
    # Cap at full colour: a value over 255 would make NeoPixel raise.
    leds[i] = wire(rgb, brightness * min(1, factor))

def show_fill(rgb, factor):
    # Skip rewriting an unchanged colour, but refresh every second so a
    # glitched pixel can't stay wrong.
    global last_fill, last_write
    c = wire(rgb, brightness * factor)
    now = time.ticks_ms()
    if c == last_fill and time.ticks_diff(now, last_write) < 1000:
        return
    leds.fill(c)
    leds.write()
    last_fill, last_write = c, now

# ------------------------------------------------------------------ patterns
def parse_colour(v):
    if isinstance(v, str) and len(v) == 7 and v[0] == '#':
        return tuple(int(v[i:i+2], 16) for i in (1, 3, 5))
    if isinstance(v, list) and len(v) == 3 and all(type(x) is int and 0 <= x <= 255 for x in v):
        return tuple(v)
    raise ValueError('Invalid colour')

def make_pattern(body):
    colours = body['colours']
    if not isinstance(colours, list) or not 1 <= len(colours) <= 16:
        raise ValueError('1-16 colours required')
    effect = body.get('effect', 'solid')
    if effect not in PATTERN_EFFECTS:
        raise ValueError('Invalid effect')
    speed = body.get('speed_ms', 500)
    ttl = body.get('ttl', 0)
    if type(speed) is not int or not 50 <= speed <= 10000:
        raise ValueError('speed_ms must be 50-10000')
    if type(ttl) is not int or not 0 <= ttl <= MAX_TTL:
        raise ValueError('ttl must be 0-86400 seconds')
    now = time.ticks_ms()
    return {'colours': [parse_colour(v) for v in colours], 'effect': effect,
            'speed_ms': speed, 'ttl': ttl, 'start': now,
            'end': time.ticks_add(now, ttl * 1000) if ttl else None}

def stop_pattern():
    # Remove the pattern. Effects with an exit animation keep drawing until it ends.
    global pattern, retiring
    p, pattern = pattern, None
    if p and p['effect'] in effects.RETRACTING_EFFECTS:
        p['stop'] = True
        retiring = p

def current_pattern():
    # Returns the pattern, or None once it has expired. Call this often (every
    # frame): it also keeps 'start' within one animation cycle of now. Tick
    # counters wrap on the Pico, and ticks_diff() is only valid for about 6 days,
    # so without this a pattern left on indefinitely would freeze.
    global pattern
    p = pattern
    if p is None:
        return None
    now = time.ticks_ms()
    if p['end'] is not None and time.ticks_diff(now, p['end']) >= 0:
        stop_pattern()
        return None
    # Every non-chaos effect repeats after 2 * speed * colours, so moving
    # 'start' on by whole cycles leaves the animation unchanged.
    cycle = 2 * p['speed_ms'] * len(p['colours'])
    elapsed = time.ticks_diff(now, p['start'])
    if elapsed >= cycle:
        p['start'] = time.ticks_add(p['start'], elapsed - elapsed % cycle)
    return p

def temperature_colour():
    if temperature_average is None:
        return BLACK
    fraction = max(0, min(1, (temperature_average - temperature_min) / (temperature_max - temperature_min)))
    return hsv_rgb((1 - fraction) * 2 / 3)

def draw_pattern(p):
    global last_fill
    last_fill = None   # the strip no longer holds show_fill()'s colour
    temp = temperature_colour() if p['effect'] == 'temperature' else None
    effects.render_pattern(p, NUM_LEDS, put, temp)
    leds.write()

# ------------------------------------------------------------------ animation
def selected():
    # Highest-priority unexpired event. Also drops expired events.
    now = time.ticks_ms()
    for k in list(active):
        if active[k] is not None and time.ticks_diff(now, active[k]) >= 0:
            del active[k]
    return max(active, key=lambda k: STATES[k][0]) if active else None

def render_frame():
    # Draw one frame and return milliseconds until the next. Expiry checks run
    # even while powered off, so a long /off can't bring old events back.
    global retiring
    state = selected()
    p = current_pattern()
    if not powered:
        retiring = None
        show_fill(BLACK, 0)
        return 100
    priority = STATES[state][0] if state else -1
    if p and priority < PATTERN_OVERRIDE:
        draw_pattern(p)
        return 25 if p['effect'] in FAST_EFFECTS else 50
    if retiring:
        if priority < PATTERN_OVERRIDE:
            draw_pattern(retiring)
            if not effects.finished(retiring):
                return 25
        retiring = None   # exit finished, or an alert is covering it anyway
    if manual is not None and priority < MANUAL_OVERRIDE:
        rgb, effect = manual
    elif state:
        _, rgb, effect, _ = STATES[state]
    else:
        rgb, effect = BLACK, 'solid'
    show_fill(rgb, basic_factor(effect, time.ticks_ms()))
    return 50

def frame():
    global pattern, retiring, cycle
    try:
        step_cycle()
        return render_frame()
    except Exception as e:
        # Drop the pattern (and cycle) so a bad one can't hide the status display.
        print('Animation error:', repr(e))
        pattern = retiring = cycle = None
        return 500

async def animate(wdt=None):
    while True:
        if wdt:
            wdt.feed()
        await asyncio.sleep_ms(frame())

async def sample_temperature():
    global temperature_now, temperature_average
    while True:
        try:
            reading = sensor.read_u16() * (3.3 / 65535)
            temperature_now = 27 - (reading - 0.706) / 0.001721
            temperature_samples.append(temperature_now)
            if len(temperature_samples) > 10:
                temperature_samples.pop(0)
            temperature_average = sum(temperature_samples) / len(temperature_samples)
        except Exception as e:
            print('Temperature error:', repr(e))
        await asyncio.sleep_ms(500)

# ------------------------------------------------------------------ HTTP API
def token_ok(header):
    # Constant-time comparison: timing does not reveal how much of the token matched.
    expected = 'Bearer ' + C.API_TOKEN
    if header is None or len(header) != len(expected):
        return False
    diff = 0
    for a, b in zip(header, expected):
        diff |= ord(a) ^ ord(b)
    return diff == 0

def check_ttl(ttl):
    if type(ttl) is not int or not 0 <= ttl <= MAX_TTL:
        raise ValueError('ttl must be 0-86400 seconds')
    return ttl

def get_temperature(body):
    return 200, {'celsius': temperature_now, 'average_celsius': temperature_average,
                 'min': temperature_min, 'max': temperature_max, 'sensor': 'RP2040 die'}

def get_status(body):
    p = current_pattern()
    return 200, {'powered': powered, 'selected': selected(), 'active': list(active),
                 'brightness': brightness, 'manual': manual is not None,
                 'pattern': p is not None, 'pattern_effect': p['effect'] if p else None,
                 'preset': p.get('preset') if p else None,
                 'chaos_scene': p['scene']['mode'] if p and 'scene' in p else None,
                 'cycle': cycle_status()}

def preset_names():
    # Every preset once, alphabetically. Aliases such as 'random' are left out.
    names = []
    for name in sorted(PRESETS):
        if all(PRESETS[name] is not PRESETS[other] for other in names):
            names.append(name)
    return names

def preset_settings(body):
    # Pattern settings for preset body['name'], with optional overrides.
    name = body['name']
    if name not in PRESETS:
        raise ValueError('Unknown preset')
    settings = dict(PRESETS[name])
    for k in ('ttl', 'speed_ms', 'effect'):
        if k in body:
            settings[k] = body[k]
    return settings

# ------------------------------------------------------------------ cycle
# The board steps through a list of presets or patterns by itself, so no
# computer needs to stay connected. Starting a preset, pattern, colour or
# effect, or /clear, stops it. Alerts and /off hide it, but it keeps time.

def cycle_item(item):
    # Returns (label, pattern settings, preset name or None) for one cycle entry.
    if isinstance(item, str):
        return item, preset_settings({'name': item}), item
    if isinstance(item, dict):
        if 'name' in item:
            return item['name'], preset_settings(item), item['name']
        return item.get('effect', 'solid'), dict(item), None   # a custom pattern, as for /pattern
    raise ValueError('must be a preset name or an object')

def start_cycle(items, seconds, loop):
    global cycle
    if type(seconds) is not int or not 1 <= seconds <= 3600:
        raise ValueError('seconds must be a whole number from 1 to 3600')
    if not isinstance(loop, bool):
        raise ValueError('loop must be true or false')
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_CYCLE_ITEMS:
        raise ValueError('presets must be a list of 1-%d items' % MAX_CYCLE_ITEMS)
    labels, settings, presets = [], [], []
    for n, item in enumerate(items, 1):
        # Check every item now, rather than failing halfway through the cycle.
        try:
            label, s, preset = cycle_item(item)
            s['ttl'] = 0                  # the cycle decides when each item ends
            make_pattern(s)
        except KeyError as e:
            raise ValueError('Item %d: missing %s' % (n, e.args[0] if e.args else 'field'))
        except (ValueError, TypeError) as e:
            raise ValueError('Item %d: %s' % (n, e.args[0] if e.args else 'invalid'))
        labels.append(label)
        settings.append(s)
        presets.append(preset)
    cycle = {'labels': labels, 'items': settings, 'presets': presets, 'seconds': seconds, 'loop': loop,
             'index': -1, 'next': time.ticks_ms()}
    step_cycle()

def step_cycle():
    # Called every frame: moves to the next item when the current one's time is up.
    global cycle
    c = cycle
    if c is None or time.ticks_diff(time.ticks_ms(), c['next']) < 0:
        return
    i = c['index'] + 1
    if i >= len(c['items']):
        if not c['loop']:
            cycle = None
            stop_pattern()               # one round done: back to normal status
            return
        i = 0
    c['index'] = i
    c['next'] = time.ticks_add(time.ticks_ms(), c['seconds'] * 1000)
    set_pattern(c['items'][i], c['presets'][i])

def cycle_status():
    c = cycle
    if c is None:
        return None
    return {'name': c['labels'][c['index']], 'position': c['index'] + 1, 'count': len(c['items']),
            'seconds': c['seconds'], 'loop': c['loop'],
            'next_in': max(0, time.ticks_diff(c['next'], time.ticks_ms())) // 1000}

def post_cycle(body):
    start_cycle(preset_names(), body.get('seconds', CYCLE_SECONDS), body.get('loop', True))
    return 200, {'ok': True, 'cycle': cycle_status()}

def post_cycle_custom(body):
    start_cycle(body['presets'], body.get('seconds', CYCLE_SECONDS), body.get('loop', True))
    return 200, {'ok': True, 'cycle': cycle_status()}

def post_cycle_stop(body):
    global cycle
    if cycle:
        cycle = None
        stop_pattern()

def get_presets(body):
    return 200, {'presets': preset_names(), 'effects': list(PATTERN_EFFECTS)}

def post_event(body):
    global manual
    name = body['state']
    if name not in STATES:
        raise ValueError('Unknown state')
    enabled = body.get('active', True)
    if not isinstance(enabled, bool):
        raise ValueError('active must be true or false')
    ttl = check_ttl(body.get('ttl', STATES[name][3]))
    if enabled:
        active[name] = time.ticks_add(time.ticks_ms(), ttl * 1000) if ttl else None
    else:
        active.pop(name, None)
    manual = None

def post_temperature_config(body):
    global temperature_min, temperature_max
    low = body.get('min', temperature_min); high = body.get('max', temperature_max)
    if type(low) not in (int, float) or type(high) not in (int, float) or not -40 <= low < high <= 100:
        raise ValueError('Temperature range must satisfy -40 <= min < max <= 100')
    temperature_min, temperature_max = low, high

def set_pattern(settings, preset=None):
    # preset: name of the preset this came from, reported in /status.
    global pattern, manual, retiring
    pattern = make_pattern(settings)
    pattern['preset'] = preset
    manual = retiring = None

def post_temperature_on(body):
    set_pattern({'colours': ['#0000FF'], 'effect': 'temperature', 'ttl': body.get('ttl', 0)})

def post_temperature_off(body):
    global pattern
    if pattern and pattern['effect'] == 'temperature':
        pattern = None

def post_preset(body):
    set_pattern(preset_settings(body), body['name'])

def post_pattern(body):
    set_pattern(body)

def post_pattern_clear(body):
    stop_pattern()

def post_clear(body):
    global manual
    active.clear(); manual = None
    stop_pattern()

def post_off(body):
    global powered
    powered = False

def post_on(body):
    global powered
    powered = True
    if not selected() and not current_pattern() and manual is None:
        active['healthy'] = None

def post_colour(body):
    global manual
    rgb = tuple(body[k] for k in ('r', 'g', 'b'))
    if any(type(v) is not int or not 0 <= v <= 255 for v in rgb):
        raise ValueError('r, g and b must be 0-255')
    stop_pattern()
    manual = (rgb, 'solid')

def post_effect(body):
    global manual
    effect = body['effect']
    if effect not in BASIC_EFFECTS:
        raise ValueError('effect must be solid, pulse or flash')
    rgb = manual[0] if manual else STATES[selected() or 'healthy'][1]
    stop_pattern()
    manual = (rgb, effect)

def post_brightness(body):
    global brightness
    value = body['value']
    if type(value) not in (int, float) or not 0 <= value <= MAX_BRIGHTNESS:
        raise ValueError('value must be 0-%s' % MAX_BRIGHTNESS)
    brightness = value

ROUTES = {
    ('GET', '/temperature'): get_temperature,
    ('GET', '/status'): get_status,
    ('GET', '/presets'): get_presets,
    ('POST', '/event'): post_event,
    ('POST', '/temperature/config'): post_temperature_config,
    ('POST', '/temperature/on'): post_temperature_on,
    ('POST', '/temperature/off'): post_temperature_off,
    ('POST', '/preset'): post_preset,
    ('POST', '/pattern'): post_pattern,
    ('POST', '/pattern/clear'): post_pattern_clear,
    ('POST', '/clear'): post_clear,
    ('POST', '/off'): post_off,
    ('POST', '/on'): post_on,
    ('POST', '/colour'): post_colour,
    ('POST', '/effect'): post_effect,
    ('POST', '/brightness'): post_brightness,
    ('POST', '/cycle'): post_cycle,
    ('POST', '/cycle/custom'): post_cycle_custom,
    ('POST', '/cycle/stop'): post_cycle_stop,
}

# Choosing something to show by hand stops a running cycle.
STOPS_CYCLE = ('/preset', '/pattern', '/pattern/clear', '/clear', '/colour', '/effect', '/temperature/on')

def route(method, path, body):
    global cycle
    handler = ROUTES.get((method, path))
    if handler is None:
        return 404, {'error': 'Not found'}
    result = handler(body)               # raises on bad input, leaving any cycle running
    if path in STOPS_CYCLE:
        cycle = None
    return result or (200, {'ok': True, 'selected': selected()})

async def request(reader, writer):
    line = await reader.readline()
    parts = line.decode().strip().split()
    if len(parts) != 3:
        raise ValueError('Malformed request line')
    method, path = parts[0], parts[1].split('?', 1)[0]
    headers = {}
    for _ in range(32):
        line = await reader.readline()
        if not line or line == b'\r\n':
            break
        key, value = line.decode().split(':', 1)
        headers[key.strip().lower()] = value.strip()
    else:
        raise ValueError('Too many headers')
    if method == 'GET' and path == '/health':
        return 200, {'ok': True}
    if not token_ok(headers.get('authorization')):
        return 401, {'error': 'Unauthorized'}
    n = int(headers.get('content-length', '0'))
    if not 0 <= n <= MAX_BODY:
        raise ValueError('Body must be at most %d bytes' % MAX_BODY)
    if headers.get('expect', '').lower() == '100-continue':
        writer.write(b'HTTP/1.1 100 Continue\r\n\r\n')
        await writer.drain()
    body = json.loads((await reader.readexactly(n)).decode()) if n else {}
    if not isinstance(body, dict):
        raise ValueError('JSON object required')
    return route(method, path, body)

REASONS = {200: 'OK', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found',
           408: 'Request Timeout', 500: 'Internal Server Error', 503: 'Service Unavailable'}

async def handle(reader, writer):
    global connections
    connections += 1
    try:
        if connections > MAX_CONNECTIONS:
            code, result = 503, {'error': 'Busy, try again'}
        else:
            try:
                code, result = await asyncio.wait_for(request(reader, writer), REQUEST_TIMEOUT)
            # TimeoutError first: in CPython it is a subclass of OSError.
            except asyncio.TimeoutError:
                code, result = 408, {'error': 'Timeout'}
            except KeyError as e:
                code, result = 400, {'error': 'Missing or unknown field: %s' % (e.args[0] if e.args else '')}
            except ValueError as e:
                code, result = 400, {'error': str(e) or 'Invalid request'}
            except (TypeError, OSError) as e:
                print('API request error:', repr(e))
                code, result = 400, {'error': 'Invalid request'}
            except Exception as e:
                print('API internal error:', repr(e))
                code, result = 500, {'error': 'Internal error'}
        payload = json.dumps(result).encode()
        writer.write(('HTTP/1.1 %d %s\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n'
                      % (code, REASONS[code], len(payload))).encode() + payload)
        await asyncio.wait_for(writer.drain(), 3)
    except Exception as e:
        print('API response error:', repr(e))
    finally:
        connections -= 1
        writer.close()
        try:
            await writer.wait_closed()
        except Exception:
            pass

# ------------------------------------------------------------------ startup
def config_problem():
    token = C.API_TOKEN
    if not isinstance(token, str) or token == 'CHANGE_ME' or len(token) < 16:
        return 'Set a strong API_TOKEN (16+ characters) in config.py'
    if token != token.strip() or any(not 32 <= ord(ch) <= 126 for ch in token):
        return 'API_TOKEN must be printable ASCII with no leading or trailing spaces'
    try:
        wire_map(C.LED_ORDER)
    except ValueError as e:
        return str(e)
    if type(MAX_BRIGHTNESS) not in (int, float) or not 0 < MAX_BRIGHTNESS <= 1:
        return 'MAX_BRIGHTNESS must be above 0 and at most 1'
    if type(C.BRIGHTNESS) not in (int, float) or not 0 <= C.BRIGHTNESS <= 1:
        return 'BRIGHTNESS must be 0-1'
    return None

async def show_config_error():
    # Blink the first three LEDs red forever, so the problem shows without a laptop.
    on = False
    while True:
        on = not on
        leds.fill(BLACK)
        if on:
            for i in range(min(3, NUM_LEDS)):
                leds[i] = wire((255, 0, 0), 0.15)
        leds.write()
        await asyncio.sleep_ms(500)

def wifi_status():
    s = wlan.status()
    for name in ('STAT_WRONG_PASSWORD', 'STAT_NO_AP_FOUND', 'STAT_CONNECT_FAIL', 'STAT_CONNECTING', 'STAT_IDLE'):
        if getattr(network, name, None) == s:
            return name[5:].lower().replace('_', ' ')
    return 'status %s' % s

async def connect_wifi():
    active['starting'] = None
    wlan.connect(C.WIFI_SSID, C.WIFI_PASSWORD)
    for _ in range(30):
        if wlan.isconnected():
            return True
        await asyncio.sleep(1)
    print('Wi-Fi connect failed:', wifi_status())
    wlan.disconnect()
    return False

async def main():
    problem = config_problem()
    if problem:
        print('Config error:', problem)
        await show_config_error()
    wdt = None
    if WATCHDOG:
        # Resets the board if animation stalls for 8 s. Once started it can't be
        # stopped: the board also resets 8 s after you stop the program in Thonny.
        from machine import WDT
        wdt = WDT(timeout=8000)
    asyncio.create_task(animate(wdt))
    asyncio.create_task(sample_temperature())
    try:
        network.hostname(HOSTNAME)
    except Exception:
        pass
    wlan.active(True)
    try:
        wlan.config(pm=getattr(wlan, 'PM_NONE', 0xa11140))   # Wi-Fi power saving off: faster, steadier replies
    except Exception:
        pass
    server = None
    while True:
        try:
            if not wlan.isconnected() and not await connect_wifi():
                await asyncio.sleep(5)
                continue
            active.pop('starting', None)
            if server is None:
                server = await asyncio.start_server(handle, '0.0.0.0', 80)
            print('API: http://%s/' % wlan.ifconfig()[0])
            while wlan.isconnected():
                await asyncio.sleep(5)
            print('Wi-Fi lost, reconnecting')
        except Exception as e:
            print('Network error:', repr(e))
            await asyncio.sleep(5)

asyncio.run(main())
