# Animation effects for the plasma status light.
# Drawing code only: no hardware, network or API state. Each renderer calls
# put(i, rgb, factor) for every LED, where factor 0-1 scales the colour before
# global brightness is applied. main.py writes the strip afterwards.
import math, random, time

BASIC_EFFECTS = ('solid', 'pulse', 'flash')
CINEMATIC_EFFECTS = ('cyberpunk', 'knight_rider', 'lightsaber', 'matrix', 'hyperspace', 'arc_reactor')
PRIMITIVE_EFFECTS = ('comet', 'bounce', 'ripple', 'sparkle', 'twinkle', 'gradient', 'fire', 'confetti',
                     'heartbeat', 'fireworks', 'wipe', 'scanner', 'theatre', 'breathing', 'noise')
PATTERN_EFFECTS = (BASIC_EFFECTS + ('chase', 'cycle', 'wave', 'rainbow', 'temperature', 'chaos')
                   + CINEMATIC_EFFECTS + PRIMITIVE_EFFECTS)
FAST_EFFECTS = ('rainbow', 'chaos') + CINEMATIC_EFFECTS + PRIMITIVE_EFFECTS   # rendered at 40 fps instead of 20
RETRACTING_EFFECTS = ('lightsaber',)   # keep drawing after removal until finished() is true
WHITE = (255, 255, 255)

# Named starting points for POST /preset. Callers may override speed_ms, ttl and effect.
PRESETS = {
    'chaos': {'colours': ['#FFFFFF'], 'effect': 'chaos', 'speed_ms': 500},
    'rainbow': {'colours': ['#FF0000'], 'effect': 'rainbow', 'speed_ms': 5000},
    'temperature': {'colours': ['#0000FF'], 'effect': 'temperature', 'speed_ms': 500},
    'christmas': {'colours': ['#FF0000','#00FF00','#FFD700'], 'effect': 'chase', 'speed_ms': 250},
    'halloween': {'colours': ['#FF6500','#8000FF','#000000'], 'effect': 'chase', 'speed_ms': 350},
    # Cinematic. Each one's speed_ms meaning is in the comment on its renderer below.
    'cyberpunk': {'colours': ['#FF1493','#40F0FF','#1A0033'], 'effect': 'cyberpunk', 'speed_ms': 1400},
    'knight_rider': {'colours': ['#FF1010'], 'effect': 'knight_rider', 'speed_ms': 1500},
    'lightsaber': {'colours': ['#2A6BFF'], 'effect': 'lightsaber', 'speed_ms': 600},
    'matrix': {'colours': ['#50FF00'], 'effect': 'matrix', 'speed_ms': 90},
    'hyperspace': {'colours': ['#FFFFFF','#2848D8'], 'effect': 'hyperspace', 'speed_ms': 1200},
    'arc_reactor': {'colours': ['#40D8F8'], 'effect': 'arc_reactor', 'speed_ms': 900},
    # Primitives. Each one's speed_ms meaning is in the comment on its renderer below.
    'comet': {'colours': ['#00C8FF','#FF2EC4','#FFD000'], 'effect': 'comet', 'speed_ms': 2000},
    'bounce': {'colours': ['#FF3030','#30FF60','#3070FF'], 'effect': 'bounce', 'speed_ms': 2500},
    'ripple': {'colours': ['#00E5FF','#7A5CFF'], 'effect': 'ripple', 'speed_ms': 2000},
    'sparkle': {'colours': ['#FFFFFF','#A0D8FF'], 'effect': 'sparkle', 'speed_ms': 80},
    'twinkle': {'colours': ['#FFD27F','#FFFFFF','#9FC8FF'], 'effect': 'twinkle', 'speed_ms': 2000},
    'gradient': {'colours': ['#FF0080','#FF8C00','#00C8FF'], 'effect': 'gradient', 'speed_ms': 6000},
    'fire': {'colours': ['#B00000','#FF5000','#FFC020','#FFF0A0'], 'effect': 'fire', 'speed_ms': 60},
    'confetti': {'colours': ['#FFFFFF'], 'effect': 'confetti', 'speed_ms': 800},
    'heartbeat': {'colours': ['#FF0020'], 'effect': 'heartbeat', 'speed_ms': 1100},
    'fireworks': {'colours': ['#FF3040','#40FF60','#4080FF','#FFD040','#D040FF'], 'effect': 'fireworks', 'speed_ms': 1500},
    'wipe': {'colours': ['#FF0000','#00FF00','#0000FF'], 'effect': 'wipe', 'speed_ms': 1500},
    'scanner': {'colours': ['#00FFC0','#FF00A0'], 'effect': 'scanner', 'speed_ms': 2000},
    'theatre': {'colours': ['#FFB000','#FFFFFF'], 'effect': 'theatre', 'speed_ms': 150},
    'breathing': {'colours': ['#00A0FF','#A000FF'], 'effect': 'breathing', 'speed_ms': 4000},
    'noise': {'colours': ['#0040FF','#00FFA0','#8000FF'], 'effect': 'noise', 'speed_ms': 2500},
}
PRESETS['random'] = PRESETS['chaos']

CHAOS_MODES = ('rainbow', 'chase', 'pulse', 'wave', 'comet', 'sparkle',
               'scanner', 'fire', 'gradient', 'twinkle', 'bounce',
               'confetti', 'ripple', 'meteor', 'blocks', 'aurora')

def hsv_rgb(h):
    # Fully saturated colour for hue h (0-1, wraps): 0 red, 1/3 green, 2/3 blue.
    h = (h % 1.0) * 6
    i = int(h)
    f = h - i
    a = int(255 * f)
    b = 255 - a
    return ((255,a,0),(b,255,0),(0,255,a),(0,b,255),(a,0,255),(255,0,b))[i % 6]

def basic_factor(effect, now):
    # Brightness factor for the status, /colour and /effect displays.
    if effect == 'flash':
        return 1 if now % 800 < 400 else 0     # 400 ms on, 400 ms off
    if effect == 'pulse':
        return 0.2 + 0.8 * (1 + math.sin(now % 2000 * math.pi / 1000)) / 2   # 2 s cycle
    return 1

def render_pattern(p, n, put, temperature_rgb=None):
    # Draw one frame of pattern p (from main.make_pattern) on n LEDs.
    # temperature_rgb is the colour used by the 'temperature' effect.
    effect = p['effect']
    if effect == 'chaos':
        render_chaos(p, n, put)
        return
    renderer = RENDERERS.get(effect)
    if renderer:
        renderer(p, n, put, frame_dt(p))
        return
    t = max(0, time.ticks_diff(time.ticks_ms(), p['start']))
    speed = p['speed_ms']; step = t // speed; colours = p['colours']; count = len(colours)
    for i in range(n):
        if effect == 'rainbow': rgb = hsv_rgb(i / n - (t % speed) / speed)
        elif effect == 'temperature': rgb = temperature_rgb or (0, 0, 0)
        elif effect == 'chase': rgb = colours[(i - step) % count]
        elif effect == 'cycle': rgb = colours[step % count]
        else: rgb = colours[i % count]
        factor = 1
        if effect == 'flash':
            factor = 1 if step % 2 == 0 else 0
        elif effect in ('pulse', 'wave'):
            phase = (t % (2 * speed)) / (2 * speed) + (i / 8 if effect == 'wave' else 0)
            factor = 0.15 + 0.85 * (1 + math.sin(phase * 2 * math.pi)) / 2
        put(i, rgb, factor)

# ------------------------------------------------------------------ cinematic
# These keep their own state in the pattern dict and move forward by dt, the
# milliseconds since their last frame. dt is capped, so an effect hidden by an
# alert resumes where it left off, and tick-counter wraparound can't upset it.

def frame_dt(p):
    now = time.ticks_ms()
    last = p.get('last')
    p['last'] = now
    return 0 if last is None else max(0, min(100, time.ticks_diff(now, last)))

def blend(a, b, k):
    # Colour between a (k=0) and b (k=1).
    return (int(a[0] + (b[0] - a[0]) * k), int(a[1] + (b[1] - a[1]) * k), int(a[2] + (b[2] - a[2]) * k))

def finished(p):
    # True once a removed pattern has played its exit animation.
    return p['effect'] not in RETRACTING_EFFECTS or (p.get('stop') and p.get('lit', 0) <= 0)

def render_cyberpunk(p, n, put, dt):
    # Bands of each colour but the last race over the last (background) colour,
    # alternate bands in opposite directions, each faster than the one before.
    # Leading edges are brightest. speed_ms: time for the first band to cross one section.
    colours = p['colours']
    bands = colours[:-1] or colours
    bg = colours[-1] if len(colours) > 1 else (0, 0, 0)
    width = 7
    section = width * (len(bands) + 2)
    p['offset'] = o = (p.get('offset', 0) + dt / p['speed_ms'] * section) % section
    for i in range(n):
        rgb, f = bg, 1
        for j, colour in enumerate(bands):
            forward = j % 2 == 0
            start = (o * (j + 1)) % section if forward else (-o * (j + 1)) % section
            d = (i - start) % section
            if d < width:
                edge = min(1, d / (width - 1))
                rgb, f = colour, .6 + .4 * (edge if forward else 1 - edge)
        put(i, rgb, f)

def render_knight_rider(p, n, put, dt):
    # A five-LED beam sweeps end to end, leaving a glow that fades behind it.
    # speed_ms: time for one sweep.
    speed = p['speed_ms']
    p['offset'] = o = (p.get('offset', 0) + dt / speed) % 2
    head = (o if o < 1 else 2 - o) * (n - 1)
    glow = p.get('glow')
    if glow is None or len(glow) != n:
        glow = p['glow'] = [0.0] * n
    fade = .5 ** (dt / (speed * .08))   # trail halves every 8% of a sweep
    colour = p['colours'][0]
    for i in range(n):
        g = 1.0 if abs(i - head) < 2.5 else glow[i] * fade
        glow[i] = g
        put(i, colour, max(.08, g))

def render_lightsaber(p, n, put, dt):
    # The blade grows from the hilt (last LED) with a white core fading to the
    # colour, and hums. Removing the pattern retracts it. speed_ms: time to
    # extend or retract fully. Optional second colour replaces the white core.
    speed = p['speed_ms']
    step = dt / speed
    lit = p.get('lit', 0)
    p['lit'] = lit = max(0, lit - step) if p.get('stop') else min(1, lit + step)
    colours = p['colours']
    colour = colours[0]
    core = colours[1] if len(colours) > 1 else WHITE
    length = lit * n
    now = time.ticks_ms()
    hum = .88 + .12 * (.6 * math.sin(now / 37) + .4 * math.sin(now / 13.3))
    for k in range(n):
        i = n - 1 - k
        if k >= length:
            put(i, (0, 0, 0), 0)
            continue
        g = k / max(1, length)          # 0 at the hilt, 1 at the tip
        f = hum * (1 - .6 * max(0, g - .6) / .4)
        put(i, blend(core, colour, min(1, g * 2.5)), f)

def render_matrix(p, n, put, dt):
    # Random streams run along the strip: a pale leading pixel, then a tail
    # that fades into a dim background. speed_ms: average time per LED moved.
    speed = p['speed_ms']
    colour = p['colours'][0]
    drops = [d for d in p.get('drops', []) if d[0] - d[2] < n]
    for d in drops:
        d[0] += dt / speed * d[1]
    if len(drops) < max(1, n // 7) and random.getrandbits(8) < 256 * dt / (speed * 4):
        drops.append([0.0, .6 + random.getrandbits(8) / 320, 3 + random.getrandbits(8) % 8])
    p['drops'] = drops
    level = [0.0] * n
    head = [False] * n
    for pos, rate, length in drops:
        h = int(pos)
        for k in range(length):
            i = h - k
            if 0 <= i < n:
                f = 1.0 if k == 0 else .85 * (1 - k / length) ** 1.5
                if f > level[i]:
                    level[i] = f
                    head[i] = k == 0
    pale = blend(colour, WHITE, .6)
    for i in range(n):
        if head[i]: put(i, pale, 1)
        else: put(i, colour, max(.05, level[i]))

def render_hyperspace(p, n, put, dt):
    # Particles burst from the centre and accelerate outwards, stretching into
    # streaks as they speed up. They use all the colours; the last colour, dimmed,
    # is the background. speed_ms: about how long a particle takes to reach the end.
    speed = p['speed_ms']
    colours = p['colours']
    half = n / 2
    accel = 2 * half / speed ** 2
    parts = [q for q in p.get('parts', []) if q[0] < half + 4]
    for q in parts:
        q[1] += accel * dt
        q[0] += q[1] * dt
    if len(parts) < 12 and random.getrandbits(8) < 256 * dt * 6 / speed:
        parts.append([0.0, random.getrandbits(8) / 256 * half / speed * .5,
                      1 if random.getrandbits(1) else -1, random.getrandbits(8) % len(colours)])
    p['parts'] = parts
    base = tuple(int(v * .12) for v in colours[-1])
    centre = (n - 1) / 2
    level = [0.0] * n
    which = [0] * n
    for dist, vel, side, c in parts:
        streak = 1 + vel * 150
        x = centre + side * dist
        bright = min(1, .3 + dist / half)
        for k in range(int(streak) + 1):
            i = int(round(x - side * k))
            if 0 <= i < n:
                f = bright * (1 - k / (streak + 1))
                if f > level[i]:
                    level[i] = f
                    which[i] = c
    for i in range(n):
        put(i, blend(base, colours[which[i]], level[i]), 1)

def render_arc_reactor(p, n, put, dt):
    # Energy pulses travel along the strip, peaking white (or the second colour)
    # over a shimmering glow. speed_ms: time for a pulse to move 24 LEDs.
    p['offset'] = o = (p.get('offset', 0) + dt / p['speed_ms']) % 1
    colours = p['colours']
    colour = colours[0]
    peak = colours[1] if len(colours) > 1 else WHITE
    now = time.ticks_ms()
    for i in range(n):
        g = (.5 + .5 * math.cos(2 * math.pi * (i / 24 - o))) ** 2
        shimmer = .9 + .1 * math.sin(now / 23 + i * 1.7)
        put(i, blend(colour, peak, g * g), (.15 + .85 * g) * shimmer)

# ------------------------------------------------------------------ primitives
# Building-block effects. All take the pattern's colours; most work with any
# number of them. Same dt rules as the cinematic effects above.

def palette_at(colours, x):
    # Smooth colour at x along the palette; wraps, so x=1 is the first colour again.
    k = len(colours)
    if k == 1:
        return colours[0]
    x = (x % 1.0) * k
    j = int(x)
    return blend(colours[j % k], colours[(j + 1) % k], x - j)

def rand():
    return random.getrandbits(16) / 65536

def rand_index(k):
    return random.getrandbits(16) % k

def buffer(p, key, n, fill=0.0):
    # Per-LED list kept in the pattern between frames.
    v = p.get(key)
    if v is None or len(v) != n:
        v = p[key] = [fill] * n
    return v

def spawn_count(p, rate):
    # How many new items to start this frame, at `rate` per frame on average.
    acc = p.get('acc', 0) + rate
    count = int(acc)
    p['acc'] = acc - count
    return count

def advance(p, dt, period, wrap):
    # Move p['offset'] on by dt / period and keep it within 0..wrap.
    p['offset'] = o = (p.get('offset', 0) + dt / period) % wrap
    return o

def draw_levels(n, put, colours, level, which):
    for i in range(n):
        put(i, colours[which[i]], level[i])

def render_comet(p, n, put, dt):
    # A bright head travels the strip with a fading tail, taking the next colour
    # each lap. speed_ms: time for one lap.
    colours = p['colours']
    o = advance(p, dt, p['speed_ms'], len(colours))
    lap = int(o)
    head = (o - lap) * n
    tail = max(4, n // 4)
    for i in range(n):
        d = (head - i) % n           # LEDs behind the head
        put(i, colours[lap], (1 - d / tail) ** 2 if d < tail else 0)

def render_bounce(p, n, put, dt):
    # One ball per colour (up to 6) bounces between the ends, each at its own
    # speed, passing through the others. speed_ms: time for the first ball to cross.
    colours = p['colours'][:6]
    k = len(colours)
    pos = p.get('balls')
    if pos is None or len(pos) != k:
        pos = p['balls'] = [2 * j / k for j in range(k)]
    level = [0.0] * n
    which = [0] * n
    for j in range(k):
        pos[j] = (pos[j] + dt / p['speed_ms'] * (1 + .37 * j)) % 2
        centre = (pos[j] if pos[j] < 1 else 2 - pos[j]) * (n - 1)
        for i in range(max(0, int(centre) - 2), min(n, int(centre) + 3)):
            f = max(0, 1 - abs(i - centre) / 1.6)
            if f > level[i]:
                level[i] = f
                which[i] = j
    draw_levels(n, put, colours, level, which)

def render_ripple(p, n, put, dt):
    # Rings spread out from random points and fade as they grow.
    # speed_ms: how long one ripple lasts.
    speed = p['speed_ms']
    colours = p['colours']
    rips = [r for r in p.get('rips', []) if r[1] < 1]
    for r in rips:
        r[1] += dt / speed
    if len(rips) < 4:
        for _ in range(1 if not rips else spawn_count(p, dt * 2 / speed)):
            rips.append([rand_index(n), 0.0, rand_index(len(colours))])
    p['rips'] = rips
    reach = max(6, n / 3)
    level = [0.0] * n
    which = [0] * n
    for centre, age, c in rips:
        radius = age * reach
        fade = max(0, 1 - age) ** 1.5
        for i in range(n):
            f = fade * max(0, 1 - abs(abs(i - centre) - radius) / 1.5)
            if f > level[i]:
                level[i] = f
                which[i] = c
    draw_levels(n, put, colours, level, which)

def render_sparkle(p, n, put, dt):
    # Random LEDs flash bright and die away fast over a faint glow.
    # speed_ms: average time between new sparkles.
    colours = p['colours']
    level = buffer(p, 'level', n)
    which = buffer(p, 'which', n, 0)
    fade = .5 ** (dt / 60)
    for i in range(n):
        level[i] *= fade
    for _ in range(spawn_count(p, dt / p['speed_ms'])):
        i = rand_index(n)
        level[i] = 1.0
        which[i] = rand_index(len(colours))
    for i in range(n):
        put(i, colours[which[i]], max(.04, level[i]))

def render_twinkle(p, n, put, dt):
    # LEDs fade gently in and out at random, about a third lit at once.
    # speed_ms: how long one twinkle lasts.
    speed = p['speed_ms']
    colours = p['colours']
    age = buffer(p, 'age', n, -1.0)
    which = buffer(p, 'which', n, 0)
    for i in range(n):
        if age[i] >= 0:
            age[i] += dt / speed
            if age[i] >= 1:
                age[i] = -1.0
    for _ in range(spawn_count(p, dt * n / (3 * speed))):
        i = rand_index(n)
        if age[i] < 0:
            age[i] = 0.0
            which[i] = rand_index(len(colours))
    for i in range(n):
        put(i, colours[which[i]], math.sin(math.pi * age[i]) ** 2 if age[i] >= 0 else 0)

def render_gradient(p, n, put, dt):
    # The colours blend smoothly along the strip and drift slowly.
    # speed_ms: time to scroll one strip length.
    o = advance(p, dt, p['speed_ms'], 1)
    colours = p['colours']
    for i in range(n):
        put(i, palette_at(colours, i / n - o), 1)

def render_fire(p, n, put, dt):
    # Flames flicker up from the first LED. Colours are the heat scale after
    # black, coolest first. speed_ms: time per flame update.
    colours = p['colours']
    heat = buffer(p, 'heat', n)
    cooling = (550 / n + 2) / 255
    for _ in range(min(3, spawn_count(p, dt / p['speed_ms']))):
        for i in range(n):
            heat[i] = max(0, heat[i] - rand() * cooling)
        for i in range(n - 1, 1, -1):
            heat[i] = (heat[i - 1] + 2 * heat[i - 2]) / 3
        if random.getrandbits(8) < 120:
            y = rand_index(min(7, n))
            heat[y] = min(1, heat[y] + .63 + rand() * .37)
    scale = [(0, 0, 0)] + colours
    top = len(scale) - 1
    for i in range(n):
        x = heat[i] * top
        j = min(int(x), top - 1)
        put(i, blend(scale[j], scale[j + 1], x - j), 1)

def render_confetti(p, n, put, dt):
    # Random LEDs light up in random colours and fade out. With one colour
    # given, the colours are random hues. speed_ms: how long a piece takes to fade.
    speed = p['speed_ms']
    colours = p['colours']
    level = buffer(p, 'level', n)
    rgb = buffer(p, 'rgb', n, (0, 0, 0))
    fade = .5 ** (dt / (speed / 4))
    for i in range(n):
        level[i] *= fade
    for _ in range(spawn_count(p, dt * n / (4 * speed))):
        i = rand_index(n)
        level[i] = 1.0
        rgb[i] = colours[rand_index(len(colours))] if len(colours) > 1 else hsv_rgb(rand())
    for i in range(n):
        put(i, rgb[i], level[i])

def render_heartbeat(p, n, put, dt):
    # A double pulse (lub-dub), then a rest, across the whole strip. Moves to the
    # next colour each beat. speed_ms: time per beat.
    colours = p['colours']
    o = advance(p, dt, p['speed_ms'], len(colours))
    beat = int(o)
    x = o - beat
    f = .05
    for start, width, peak in ((0, .13, 1), (.2, .16, .7)):
        if start <= x < start + width:
            f = max(f, peak * math.sin(math.pi * (x - start) / width) ** 2)
    for i in range(n):
        put(i, colours[beat], f)

def render_fireworks(p, n, put, dt):
    # Rockets climb from the first LED and burst into sparks that spread, slow
    # and fade. speed_ms: how long a burst takes to fade.
    speed = p['speed_ms']
    colours = p['colours']
    rocket = p.get('rocket')
    sparks = [s for s in p.get('sparks', []) if s[2] > 0]
    if rocket:
        rocket[0] += rocket[1] * dt
        if rocket[0] >= rocket[2]:
            c = rand_index(len(colours))
            for _ in range(6 + rand_index(5)):
                v = (.3 + .7 * rand()) * n / speed * (1 if random.getrandbits(1) else -1)
                sparks.append([rocket[0], v, .7 + .3 * rand(), c])
            rocket = None
    elif spawn_count(p, dt / (speed * .7)) or not sparks:
        rocket = [0.0, n / 700, n * (.4 + .5 * rand())]
    drag = .5 ** (dt / 300)
    for s in sparks:
        s[0] += s[1] * dt
        s[1] *= drag
        s[2] -= dt / speed
    p['rocket'] = rocket
    p['sparks'] = sparks
    level = [0.0] * n
    which = [0] * n
    for pos, vel, life, c in sparks:
        i = int(round(pos))
        f = max(0, life) ** 1.5 * (.7 + .3 * rand())
        if 0 <= i < n and f > level[i]:
            level[i] = f
            which[i] = c
    for i in range(n):
        put(i, colours[which[i]], level[i])
    if rocket:
        i = int(rocket[0])
        for k, f in ((0, .7), (1, .25), (2, .1)):
            if 0 <= i - k < n:
                put(i - k, (255, 200, 140), f)

def render_wipe(p, n, put, dt):
    # Each colour fills the strip in turn from the first LED, over the last
    # colour. With one colour it alternates with black. speed_ms: time to fill once.
    colours = p['colours']
    seq = colours + [(0, 0, 0)] if len(colours) == 1 else colours
    o = advance(p, dt, p['speed_ms'], len(seq))
    j = int(o)
    edge = (o - j) * n
    new, old = seq[j], seq[j - 1]
    for i in range(n):
        put(i, blend(old, new, max(0, min(1, edge - i))), 1)

def render_scanner(p, n, put, dt):
    # A soft beam glides end to end and back, slowing at the ends, taking the
    # next colour each pass. speed_ms: time for one pass.
    colours = p['colours']
    o = advance(p, dt, p['speed_ms'], 2 * len(colours))
    sweep = int(o)
    x = (1 - math.cos(math.pi * (o - sweep))) / 2
    centre = (x if sweep % 2 == 0 else 1 - x) * (n - 1)
    width = max(2, n / 12)
    colour = colours[sweep % len(colours)]
    for i in range(n):
        put(i, colour, max(0, 1 - ((i - centre) / width) ** 2))

def render_theatre(p, n, put, dt):
    # Marquee lights: every third LED lit, stepping along. Several colours
    # alternate along the lit LEDs. speed_ms: time per step.
    colours = p['colours']
    k = len(colours)
    step = int(advance(p, dt, p['speed_ms'], 3 * k))
    for i in range(n):
        put(i, colours[((i - step) // 3) % k], 1 if (i - step) % 3 == 0 else .04)

def render_breathing(p, n, put, dt):
    # The whole strip brightens and dims slowly, like breathing, changing to
    # the next colour while dark. speed_ms: time for one breath.
    colours = p['colours']
    o = advance(p, dt, p['speed_ms'], len(colours))
    j = int(o)
    e = math.e
    f = (math.exp(math.sin(2 * math.pi * (o - j) - math.pi / 2)) - 1 / e) / (e - 1 / e)
    for i in range(n):
        put(i, colours[j], max(.02, f))

NOISE = bytearray(random.getrandbits(8) for _ in range(256))

def noise_at(a, b):
    return NOISE[(NOISE[a & 255] + b) & 255]

def value_noise(x, y):
    # Smooth pseudo-random value 0-1 at (x, y); repeats every 256 in y.
    ix = int(x); iy = int(y)
    fx = x - ix; fy = y - iy
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = noise_at(ix, iy); b = noise_at(ix + 1, iy)
    c = noise_at(ix, iy + 1); d = noise_at(ix + 1, iy + 1)
    top = a + (b - a) * fx
    bottom = c + (d - c) * fx
    return (top + (bottom - top) * fy) / 255

def render_noise(p, n, put, dt):
    # Organic, slowly shifting colour clouds drawn from the palette.
    # speed_ms: time for the pattern to change completely.
    colours = p['colours']
    t = advance(p, dt, p['speed_ms'], 256)
    for i in range(n):
        v = max(0, min(1, (value_noise(i * .12, t) - .5) * 1.8 + .5))
        f = .35 + .65 * value_noise(i * .2 + 50, t * 1.3)
        put(i, palette_at(colours, v), f)

RENDERERS = {
    'cyberpunk': render_cyberpunk,
    'knight_rider': render_knight_rider,
    'lightsaber': render_lightsaber,
    'matrix': render_matrix,
    'hyperspace': render_hyperspace,
    'arc_reactor': render_arc_reactor,
    'comet': render_comet,
    'bounce': render_bounce,
    'ripple': render_ripple,
    'sparkle': render_sparkle,
    'twinkle': render_twinkle,
    'gradient': render_gradient,
    'fire': render_fire,
    'confetti': render_confetti,
    'heartbeat': render_heartbeat,
    'fireworks': render_fireworks,
    'wipe': render_wipe,
    'scanner': render_scanner,
    'theatre': render_theatre,
    'breathing': render_breathing,
    'noise': render_noise,
}

# ------------------------------------------------------------------ chaos
def chaos_scene(p, now):
    # Pick a new random scene (never the same mode twice in a row) and store it in p.
    previous = p.get('scene')
    mode = CHAOS_MODES[random.getrandbits(8) % len(CHAOS_MODES)]
    while previous and mode == previous['mode']:
        mode = CHAOS_MODES[random.getrandbits(8) % len(CHAOS_MODES)]
    base = random.getrandbits(16) / 65536
    count = 2 + random.getrandbits(8) % 4
    palette = [hsv_rgb(base + j / count + random.getrandbits(8) / 1024) for j in range(count)]
    scene = {'mode': mode, 'start': now, 'duration': 2000 + random.getrandbits(16) % 6001,
             'palette': palette, 'base': base,
             'direction': 1 if random.getrandbits(1) else -1,
             'rate': 0.5 + random.getrandbits(8) / 100,
             'width': 2 + random.getrandbits(8) % 9,
             'seed': random.getrandbits(16)}
    p['scene'] = scene
    return scene

def render_chaos(p, n, put):
    now = time.ticks_ms()
    s = p.get('scene')
    # A negative age means the scene is stale (hidden by an alert for days), so start a new one.
    if s is None or not 0 <= time.ticks_diff(now, s['start']) < s['duration']:
        s = chaos_scene(p, now)
    elapsed = time.ticks_diff(now, s['start'])
    t = elapsed / max(100, p['speed_ms']) * s['rate']
    mode = s['mode']; palette = s['palette']; width = s['width']
    direction = s['direction']; base = s['base']
    # Fade through scene changes; never exceed the global brightness setting.
    fade = min(1, elapsed / 450, max(0, (s['duration'] - elapsed) / 450))
    for i in range(n):
        x = i / max(1, n - 1)
        pos = i if direction == 1 else n - 1 - i
        rgb = palette[(i // width) % len(palette)]
        f = 1.0
        if mode == 'rainbow': rgb = hsv_rgb(base + x - t / 8 * direction)
        elif mode == 'chase': rgb = palette[((pos - int(t * 4)) // width) % len(palette)]
        elif mode == 'pulse': f = .08 + .92 * (1 + math.sin(t * 2)) / 2
        elif mode == 'wave': f = .08 + .92 * (1 + math.sin(x * 18 - t * 3 * direction)) / 2
        elif mode in ('comet', 'meteor'):
            d = (int(t * 6) - pos) % n
            f = max(.015, 1 - d / max(3, width * 2)) ** 2
            rgb = palette[int(t / 4) % len(palette)]
            if mode == 'meteor' and d < width * 2: f *= .5 + random.getrandbits(8) / 510
        elif mode in ('scanner', 'bounce'):
            head = (1 - abs((t / 3) % 2 - 1)) * max(1, n - 1)
            if mode == 'bounce': head = n - 1 - head
            f = max(.03, 1 - abs(i - head) / width)
            rgb = palette[int(t / 3) % len(palette)]
        elif mode in ('sparkle', 'twinkle', 'confetti'):
            # Stable per-pixel pseudo-random phases avoid harsh frame flicker.
            h = (i * 7919 + s['seed']) % 997 / 997
            f = max(.025, (1 + math.sin(t * 2 + h * 29)) / 2) ** (8 if mode == 'sparkle' else 3)
            rgb = hsv_rgb(base + h + int(t / 3) * .17) if mode == 'confetti' else palette[i % len(palette)]
        elif mode == 'fire':
            heat = .4 + .6 * (1 + math.sin(pos * .63 - t * 3 + math.sin(pos * .3 + t))) / 2
            rgb = (255, int(160 * heat * heat), int(25 * heat ** 4)); f = heat * (1 - .55 * x)
        elif mode == 'gradient': rgb = hsv_rgb(base + x * .35 + math.sin(t / 3) * .2)
        elif mode == 'ripple': f = .04 + .96 * (1 + math.sin(abs(x - .5) * 35 - t * 4)) / 2
        elif mode == 'blocks':
            rgb = palette[((pos // width) + int(t)) % len(palette)]
            f = .25 + .75 * (1 + math.sin(t * 2 + pos // width)) / 2
        elif mode == 'aurora':
            rgb = hsv_rgb(base + .16 * math.sin(x * 9 + t / 2) + .12 * math.sin(x * 17 - t / 3))
            f = .15 + .85 * (1 + math.sin(x * 12 + t)) / 2
        put(i, rgb, f * fade)
