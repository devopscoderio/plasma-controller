"""Desktop tests for main.py. Run from the project folder: python -m unittest discover tests

The Pico hardware (machine, network, neopixel), MicroPython's ticks functions
and asyncio are replaced by small stubs, so this runs on normal Python 3.
"""
import importlib, json, os, random, sys, time, types, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN = 'test-token-0123456789'
DAY = 24 * 3600 * 1000

# ---- MicroPython tick counter (wraps at 2**30 ms, like the rp2 port)
PERIOD = 1 << 30
clock = [0]
time.ticks_ms = lambda: clock[0] % PERIOD
time.ticks_add = lambda t, d: (t + d) % PERIOD
time.ticks_diff = lambda a, b: ((a - b + PERIOD // 2) % PERIOD) - PERIOD // 2

def advance(ms):
    clock[0] += ms

# ---- hardware stubs
class FakeStrip:
    def __init__(self, pin, n):
        self.pixels = [(0, 0, 0)] * n
        self.writes = 0
    def __setitem__(self, i, v): self.pixels[i] = v
    def __getitem__(self, i): return self.pixels[i]
    def fill(self, v): self.pixels = [v] * len(self.pixels)
    def write(self): self.writes += 1

class FakeWLAN:
    def __init__(self, *a): pass
    def isconnected(self): return False

def stub(name, **attrs):
    m = types.ModuleType(name)
    m.__dict__.update(attrs)
    sys.modules[name] = m

class FakeTimeout(Exception): pass

async def _wait_for(coro, timeout): return await coro
async def _sleep(*a): pass

stub('machine', Pin=lambda n: n, ADC=lambda n: types.SimpleNamespace(read_u16=lambda: 14025))
stub('network', WLAN=FakeWLAN, STA_IF=0)
stub('neopixel', NeoPixel=FakeStrip)
stub('asyncio', run=lambda coro: coro.close(), wait_for=_wait_for, sleep=_sleep,
     sleep_ms=_sleep, TimeoutError=FakeTimeout)
stub('config', WIFI_SSID='x', WIFI_PASSWORD='x', API_TOKEN=TOKEN, NUM_LEDS=10,
     BRIGHTNESS=0.5, LED_ORDER='RGB', MAX_BRIGHTNESS=0.8)

sys.path.insert(0, ROOT)

def drive(coro):
    # Run a coroutine that never really suspends (all stubs return at once).
    try:
        while True:
            coro.send(None)
    except StopIteration as e:
        return e.value

class Reader:
    def __init__(self, raw):
        head, _, self.body = raw.partition(b'\r\n\r\n')
        self.lines = [l + b'\r\n' for l in head.split(b'\r\n')] + [b'\r\n']
    async def readline(self): return self.lines.pop(0) if self.lines else b''
    async def readexactly(self, n): return self.body[:n]

class Writer:
    def __init__(self): self.data = b''
    def write(self, b): self.data += b
    async def drain(self): pass
    def close(self): pass
    async def wait_closed(self): pass

class Base(unittest.TestCase):
    def setUp(self):
        clock[0] = 0
        random.seed(1234)   # effects use random numbers; keep each test repeatable
        sys.modules.pop('main', None)
        sys.modules.pop('effects', None)
        self.m = importlib.import_module('main')

    def call(self, method, path, body=None, token=TOKEN):
        data = json.dumps(body).encode() if body is not None else b''
        head = '%s %s HTTP/1.1\r\nContent-Length: %d\r\n' % (method, path, len(data))
        if token:
            head += 'Authorization: Bearer %s\r\n' % token
        w = Writer()
        drive(self.m.handle(Reader(head.encode() + b'\r\n' + data), w))
        status = int(w.data.split(b' ')[1])
        return status, json.loads(w.data.split(b'\r\n\r\n', 1)[1])

    def run_for(self, ms, step=60_000):
        # Advance time, drawing a frame every `step` ms as the animate loop would.
        for _ in range(ms // step):
            advance(step)
            self.m.frame()

class TickWrapTests(Base):
    def test_indefinite_pattern_keeps_animating_after_a_week(self):
        self.m.post_preset({'name': 'rainbow', 'speed_ms': 5000})
        self.run_for(7 * DAY)
        self.m.frame(); before = list(self.m.leds.pixels)
        advance(500)
        self.m.frame(); after = list(self.m.leds.pixels)
        self.assertNotEqual(before, after)

    def test_expired_event_stays_expired_after_long_off(self):
        self.m.active.clear()
        self.m.post_event({'state': 'discord', 'ttl': 15})
        self.m.post_off({})
        self.run_for(7 * DAY)
        self.m.post_on({})
        self.assertNotIn('discord', self.m.active)
        self.assertEqual(self.m.selected(), 'healthy')

    def test_chaos_starts_new_scene_after_long_override(self):
        self.m.post_preset({'name': 'chaos'})
        self.m.frame()
        self.m.post_event({'state': 'outage'})
        self.run_for(7 * DAY)
        self.m.post_event({'state': 'outage', 'active': False})
        self.m.frame()
        age = time.ticks_diff(time.ticks_ms(), self.m.pattern['scene']['start'])
        self.assertTrue(0 <= age < 1000)

    def test_timed_pattern_still_expires(self):
        self.m.post_preset({'name': 'christmas', 'ttl': 60})
        self.run_for(59_000, step=1000)
        self.assertIsNotNone(self.m.current_pattern())
        self.run_for(2000, step=1000)
        self.assertIsNone(self.m.current_pattern())

class RenderTests(Base):
    def test_animation_error_drops_pattern_and_recovers(self):
        self.m.pattern = {'effect': 'solid', 'colours': [], 'speed_ms': 100, 'start': 0, 'end': None}
        self.assertEqual(self.m.frame(), 500)
        self.assertIsNone(self.m.pattern)
        self.assertEqual(self.m.frame(), 50)

    def test_led_order_rgb_swaps_red_and_green(self):
        self.m.active.clear()
        self.m.post_colour({'r': 200, 'g': 0, 'b': 0})
        self.m.frame()
        self.assertEqual(self.m.leds[0], (0, 100, 0))   # brightness 0.5; NeoPixel sends item 1 first

    def test_wire_map_orders(self):
        self.assertEqual(self.m.wire_map('GRB'), (0, 1, 2))
        self.assertEqual(self.m.wire_map('rgb'), (1, 0, 2))
        with self.assertRaises(ValueError):
            self.m.wire_map('RGW')

    def test_unchanged_solid_colour_is_not_rewritten(self):
        self.m.active.clear()
        self.m.post_colour({'r': 1, 'g': 2, 'b': 3})
        self.m.frame(); writes = self.m.leds.writes
        for _ in range(5):
            advance(50); self.m.frame()
        self.assertEqual(self.m.leds.writes, writes)
        advance(1000); self.m.frame()
        self.assertEqual(self.m.leds.writes, writes + 1)

    def test_flash_is_regular(self):
        on = [self.m.basic_factor('flash', t) for t in range(0, 4000, 100)]
        self.assertEqual(on, ([1] * 4 + [0] * 4) * 5)

class EffectsTests(Base):
    def frames(self, count, step=25):
        # Draw `count` frames; return the strip after each as (r, g, b) brightness lists.
        out = []
        for _ in range(count):
            advance(step)
            self.m.frame()
            out.append(list(self.m.leds.pixels))
        return out

    def brightest(self, pixels):
        # Centre of the brightest LEDs (a beam's core is several LEDs wide).
        top = max(sum(c) for c in pixels)
        lit = [i for i, c in enumerate(pixels) if sum(c) == top]
        return round(sum(lit) / len(lit))

    def test_effects_module_uses_no_hardware(self):
        with open(os.path.join(ROOT, 'effects.py'), encoding='utf-8') as f:
            src = f.read()
        for name in ('machine', 'network', 'neopixel', 'config'):
            self.assertNotIn('import ' + name, src)

    def test_every_preset_draws_every_led_in_range(self):
        import effects
        for name in effects.PRESETS:
            self.m.active.clear()
            self.m.post_preset({'name': name})
            for pixels in self.frames(80):
                self.assertEqual(len(pixels), 10, name)
                for c in pixels:
                    self.assertTrue(all(0 <= v <= 255 for v in c), (name, c))

    def test_cinematic_effects_animate(self):
        import effects
        for name in effects.CINEMATIC_EFFECTS + effects.PRIMITIVE_EFFECTS:
            self.m.active.clear()
            self.m.post_preset({'name': name})
            shots = self.frames(200)
            self.assertGreater(len({tuple(s) for s in shots}), 5, name)

    def test_knight_rider_sweeps_and_leaves_a_trail(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'knight_rider', 'speed_ms': 1000})
        shots = self.frames(80)        # 2 s = one sweep out and back
        heads = [self.brightest(s) for s in shots]
        self.assertLessEqual(min(heads), 1)
        self.assertGreaterEqual(max(heads), 8)
        mid = shots[10]                # moving up: LEDs below the beam glow more than those above
        h = self.brightest(mid)
        self.assertGreater(sum(mid[max(0, h - 4)]), sum(mid[min(9, h + 4)]))

    def test_lightsaber_ignites_then_retracts_when_cleared(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'lightsaber', 'speed_ms': 500})
        lit = lambda px: sum(1 for c in px if sum(c) > 0)
        shots = self.frames(30)        # 750 ms
        self.assertLess(lit(shots[2]), 5)
        self.assertEqual(lit(shots[-1]), 10)
        self.assertEqual(lit(shots[-1][-1:]), 1)     # hilt end lit
        self.m.post_pattern_clear({})
        shots = self.frames(10)        # 250 ms: half retracted
        self.assertTrue(0 < lit(shots[-1]) < 10)
        self.assertIsNotNone(self.m.retiring)
        shots = self.frames(20)
        self.assertEqual(lit(shots[-1]), 0)
        self.assertIsNone(self.m.retiring)

    def test_lightsaber_retracts_when_ttl_expires(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'lightsaber', 'ttl': 1})
        self.frames(45)                # past the 1 s ttl
        self.assertIsNone(self.m.pattern)
        self.assertIsNotNone(self.m.retiring)
        self.frames(40)
        self.assertIsNone(self.m.retiring)

    def test_alert_cancels_retraction(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'lightsaber'})
        self.frames(40)
        self.m.post_pattern_clear({})
        self.m.post_event({'state': 'outage'})
        self.frames(2)
        self.assertIsNone(self.m.retiring)

    def test_matrix_streams_run_along_the_strip(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'matrix'})
        for _ in range(200):
            self.frames(1)
            if self.m.pattern['drops']:
                break
        drop = self.m.pattern['drops'][0]   # follow one stream
        start = drop[0]
        self.frames(2)
        self.assertGreater(drop[0], start)

    def test_hyperspace_particles_accelerate_outwards(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'hyperspace'})
        for _ in range(200):
            self.frames(1)
            if self.m.pattern['parts']:
                break
        particle = self.m.pattern['parts'][0]   # follow one particle
        dist, speed = particle[0], particle[1]
        self.frames(2)
        self.assertGreater(particle[0], dist)
        self.assertGreater(particle[1], speed)

    def test_effects_resume_smoothly_after_an_alert(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'arc_reactor'})
        self.frames(10)
        offset = self.m.pattern['offset']
        self.m.post_event({'state': 'outage'})
        self.run_for(7 * DAY)
        self.m.post_event({'state': 'outage', 'active': False})
        self.frames(1)
        self.assertLess(abs(self.m.pattern['offset'] - offset), .2)

    def test_effects_stay_in_range_on_any_strip(self):
        # Tiny strips, one or two colours, fastest speed: indexes valid, values 0-255.
        import effects
        for name in effects.RENDERERS:
            for n in (1, 2, 50):
                for colours in ([(255, 0, 0)], [(255, 0, 0), (0, 0, 255)]):
                    p = {'colours': list(colours), 'effect': name, 'speed_ms': 50, 'start': 0}
                    def put(i, rgb, f):
                        self.assertTrue(0 <= i < n, (name, n, i))
                        self.assertTrue(all(0 <= v * f <= 255.0001 for v in rgb), (name, rgb, f))
                    for _ in range(300):
                        advance(25)
                        effects.render_pattern(p, n, put)

    def test_wipe_fills_from_the_start(self):
        self.m.active.clear()
        self.m.post_pattern({'colours': ['#FF0000', '#0000FF'], 'effect': 'wipe', 'speed_ms': 1000})
        px = self.frames(20)[-1]            # 500 ms: half of the strip covered by the new colour
        new_colour = px[0]
        self.assertEqual(px[1], new_colour)
        self.assertNotEqual(px[-1], new_colour)

    def test_theatre_lights_every_third_led(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'theatre'})
        px = self.frames(1)[-1]
        lit = [i for i, c in enumerate(px) if sum(c) > 30]
        self.assertTrue(lit)
        self.assertTrue(all((i - lit[0]) % 3 == 0 for i in lit))
        self.assertGreaterEqual(len(lit), 3)

    def test_breathing_changes_colour_while_dark(self):
        self.m.active.clear()
        self.m.post_pattern({'colours': ['#FF0000', '#0000FF'], 'effect': 'breathing', 'speed_ms': 1000})
        shots = self.frames(80)             # 2 s: two breaths
        # The swap from one colour to the other happens only at the dim point.
        for a, b in zip(shots, shots[1:]):
            if (a[0][0] > a[0][2]) != (b[0][0] > b[0][2]) and sum(a[0]) and sum(b[0]):
                self.assertLess(sum(b[0]), 30)

    def test_heartbeat_has_two_pulses_per_beat(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'heartbeat', 'speed_ms': 1000})
        levels = [sum(s[0]) for s in self.frames(40)]   # one beat
        peaks = [i for i in range(1, len(levels) - 1) if levels[i - 1] < levels[i] >= levels[i + 1] and levels[i] > 20]
        self.assertEqual(len(peaks), 2)

    def test_fireworks_launch_and_burst(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'fireworks'})
        self.frames(2)
        self.assertIsNotNone(self.m.pattern['rocket'])
        self.frames(60)
        self.assertTrue(self.m.pattern['sparks'] or self.m.pattern['rocket'])

    def test_fire_is_hottest_near_the_start(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'fire'})
        shots = self.frames(200)
        near = sum(sum(sum(c) for c in s[:3]) for s in shots)
        far = sum(sum(sum(c) for c in s[-3:]) for s in shots)
        self.assertGreater(near, far)

    def test_noise_changes_smoothly(self):
        self.m.active.clear()
        self.m.post_preset({'name': 'noise'})
        shots = self.frames(40)
        for a, b in zip(shots, shots[1:]):
            self.assertLess(max(abs(x - y) for ca, cb in zip(a, b) for x, y in zip(ca, cb)), 25)

    def test_custom_colours_work_with_cinematic_effects(self):
        code, _ = self.call('POST', '/pattern', {'colours': ['#FF0000', '#00FF00', '#000010'], 'effect': 'cyberpunk'})
        self.assertEqual(code, 200)
        self.frames(5)

class ApiTests(Base):
    def test_health_is_public(self):
        self.assertEqual(self.call('GET', '/health', token=None), (200, {'ok': True}))

    def test_auth_required(self):
        self.assertEqual(self.call('GET', '/status', token=None)[0], 401)
        self.assertEqual(self.call('GET', '/status', token='wrong')[0], 401)
        self.assertEqual(self.call('GET', '/status', token=TOKEN + 'x')[0], 401)

    def test_status_ignores_query_string(self):
        code, body = self.call('GET', '/status?verbose=1')
        self.assertEqual(code, 200)
        self.assertEqual(body['selected'], 'starting')

    def test_event_and_clear(self):
        self.assertEqual(self.call('POST', '/event', {'state': 'outage'})[1]['selected'], 'outage')
        self.assertEqual(self.call('POST', '/clear', {})[1]['selected'], None)

    def test_errors_explain_the_problem(self):
        self.assertEqual(self.call('POST', '/event', {'state': 'nope'}), (400, {'error': 'Unknown state'}))
        self.assertEqual(self.call('POST', '/event', {}), (400, {'error': 'Missing or unknown field: state'}))
        self.assertEqual(self.call('POST', '/preset', {'name': 'easter'}), (400, {'error': 'Unknown preset'}))
        self.assertEqual(self.call('POST', '/nope', {})[0], 404)
        self.assertEqual(self.call('PUT', '/event', {})[0], 404)

    def test_presets_endpoint_lists_every_preset_once(self):
        import effects
        code, body = self.call('GET', '/presets')
        self.assertEqual(code, 200)
        self.assertEqual(len(body['presets']), len(set(body['presets'])))
        self.assertEqual(set(body['presets']) | {'random'}, set(effects.PRESETS))
        self.assertIn('noise', body['effects'])
        for name in body['presets']:
            self.assertEqual(self.call('POST', '/preset', {'name': name})[0], 200, name)

    def run_seconds(self, seconds):
        for _ in range(seconds * 10):
            advance(100)
            self.m.frame()

    def test_cycle_goes_through_every_preset_and_loops(self):
        code, body = self.call('POST', '/cycle', {'seconds': 2})
        self.assertEqual(code, 200)
        names = self.m.preset_names()
        self.assertEqual(body['cycle'], {'name': names[0], 'position': 1, 'count': len(names),
                                         'seconds': 2, 'loop': True, 'next_in': 2})
        seen = []
        for _ in range(len(names) + 1):
            seen.append(self.call('GET', '/status')[1]['cycle']['name'])
            self.run_seconds(2)
        self.assertEqual(seen, names + names[:1])

    def test_cycle_with_empty_body_uses_defaults(self):
        code, body = self.call('POST', '/cycle', {})
        self.assertEqual(code, 200)
        self.assertEqual(body['cycle']['seconds'], 15)
        self.assertTrue(body['cycle']['loop'])

    def test_custom_cycle_shows_chosen_items_then_stops(self):
        items = ['fire', {'name': 'comet', 'speed_ms': 800},
                 {'colours': ['#FF0000', '#0000FF'], 'effect': 'wipe'}]
        code, body = self.call('POST', '/cycle/custom', {'presets': items, 'seconds': 3, 'loop': False})
        self.assertEqual(code, 200)
        effects_seen = []
        for _ in items:
            effects_seen.append((self.m.pattern['effect'], self.m.pattern['speed_ms']))
            self.run_seconds(3)
        self.assertEqual(effects_seen, [('fire', 60), ('comet', 800), ('wipe', 500)])
        self.assertIsNone(self.m.cycle)            # loop false: one round only
        self.assertIsNone(self.m.pattern)
        self.assertIsNone(self.call('GET', '/status')[1]['cycle'])

    def test_custom_cycle_rejects_bad_items_up_front(self):
        self.assertEqual(self.call('POST', '/cycle/custom', {'presets': ['fire', 'nope']}),
                         (400, {'error': 'Item 2: Unknown preset'}))
        self.assertEqual(self.call('POST', '/cycle/custom', {'presets': [{'effect': 'wipe'}]}),
                         (400, {'error': 'Item 1: missing colours'}))
        self.assertEqual(self.call('POST', '/cycle/custom', {'presets': ['fire'], 'seconds': 0})[0], 400)
        self.assertEqual(self.call('POST', '/cycle/custom', {'presets': []})[0], 400)
        self.assertEqual(self.call('POST', '/cycle/custom', {'seconds': 5}),
                         (400, {'error': 'Missing or unknown field: presets'}))
        self.assertIsNone(self.m.cycle)

    def test_choosing_something_by_hand_stops_the_cycle(self):
        for path, body in (('/preset', {'name': 'fire'}), ('/colour', {'r': 1, 'g': 2, 'b': 3}),
                           ('/clear', {}), ('/pattern/clear', {})):
            self.call('POST', '/cycle', {})
            self.assertEqual(self.call('POST', path, body)[0], 200)
            self.assertIsNone(self.m.cycle, path)

    def test_failed_request_and_alerts_leave_the_cycle_running(self):
        self.call('POST', '/cycle', {'seconds': 2})
        self.assertEqual(self.call('POST', '/preset', {'name': 'nope'})[0], 400)
        self.assertIsNotNone(self.m.cycle)
        self.call('POST', '/event', {'state': 'outage'})
        first = self.m.cycle['index']
        self.run_seconds(2)
        self.assertEqual(self.m.cycle['index'], first + 1)   # keeps time behind the alert

    def test_cycle_stop_returns_to_status(self):
        self.call('POST', '/cycle/custom', {'presets': ['lightsaber']})
        self.run_seconds(1)
        self.assertEqual(self.call('POST', '/cycle/stop', {})[0], 200)
        self.assertIsNone(self.m.cycle)
        self.assertIsNotNone(self.m.retiring)       # the lightsaber retracts first

    def test_status_names_the_preset(self):
        self.call('POST', '/preset', {'name': 'christmas'})
        body = self.call('GET', '/status')[1]
        self.assertEqual((body['preset'], body['pattern_effect']), ('christmas', 'chase'))
        self.call('POST', '/pattern', {'colours': ['#FF0000'], 'effect': 'wave'})
        self.assertIsNone(self.call('GET', '/status')[1]['preset'])
        self.call('POST', '/cycle/custom', {'presets': ['halloween', {'colours': ['#00FF00'], 'effect': 'fire'}], 'seconds': 1})
        self.assertEqual(self.call('GET', '/status')[1]['preset'], 'halloween')
        self.run_seconds(1)
        self.assertIsNone(self.call('GET', '/status')[1]['preset'])

    def test_brightness_capped_by_config(self):
        self.assertEqual(self.call('POST', '/brightness', {'value': 0.8})[0], 200)
        self.assertEqual(self.call('POST', '/brightness', {'value': 0.9})[0], 400)

    def test_presets_and_chaos_status(self):
        self.assertEqual(self.call('POST', '/preset', {'name': 'random', 'ttl': 30})[0], 200)
        self.m.frame()
        body = self.call('GET', '/status')[1]
        self.assertEqual(body['pattern_effect'], 'chaos')
        self.assertIn(body['chaos_scene'], self.m.effects.CHAOS_MODES)
        self.assertEqual(self.call('POST', '/pattern', {'colours': ['#FF0000', [0, 0, 255]], 'effect': 'wave'})[0], 200)
        self.assertEqual(self.call('POST', '/pattern', {'colours': ['#GG0000']})[0], 400)

    def test_busy_server_returns_503(self):
        self.m.connections = self.m.MAX_CONNECTIONS
        self.assertEqual(self.call('GET', '/status')[0], 503)
        self.assertEqual(self.m.connections, self.m.MAX_CONNECTIONS)

    def test_config_problem(self):
        self.assertIsNone(self.m.config_problem())
        self.m.C.API_TOKEN = 'CHANGE_ME'
        try:
            self.assertIn('API_TOKEN', self.m.config_problem())
        finally:
            self.m.C.API_TOKEN = TOKEN

if __name__ == '__main__':
    unittest.main()
