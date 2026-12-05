import { useState } from 'react'
import {
  Activity, ArrowUpRight, Cable, ChevronRight, CircleAlert, Gauge, Layers3,
  Lightbulb, Palette, Power, Radio, Repeat, SlidersHorizontal, Thermometer, Zap,
} from 'lucide-react'
import { apiHost, useDevice, useHealth } from './device'

const healthLabels = {
  unconfigured: 'API unconfigured',
  checking: 'Checking API',
  online: 'API online',
  offline: 'API offline',
}

const events = {
  outage: ['Outage', '#ff525c', 100],
  pipeline_failed: ['Pipeline failed', '#ff804b', 90],
  maintenance: ['Maintenance', '#ffc55f', 80],
  deployment: ['Deployment', '#bd8cff', 50],
  build: ['Build', '#70aaff', 40],
  discord: ['Discord', '#9d9eff', 30],
  starting: ['Starting', '#71e6ff', 10],
  healthy: ['Healthy', '#c3f780', 0],
}

const featured = [
  { name: 'rainbow', description: 'Full-spectrum rotation', colours: ['#bc68eb', '#7d83f6', '#69e4d0', '#f5da80', '#ff898e'] },
  { name: 'cyberpunk', description: 'Racing neon bands', colours: ['#4d276f', '#e94eae', '#f7a2df', '#4c7edb', '#7ff4ef'] },
  { name: 'matrix', description: 'Falling green streams', colours: ['#18553a', '#36734a', '#93e48e', '#d1f8b5', '#317454'] },
  { name: 'arc_reactor', description: 'Pulses of cyan energy', colours: ['#213d70', '#376fb4', '#54badf', '#bef7ff', '#5d9eda'] },
]
const basicEffects = ['solid', 'pulse', 'flash']
const otherPresets = [
  'chaos', 'temperature', 'christmas', 'halloween', 'knight_rider', 'lightsaber',
  'hyperspace', 'comet', 'bounce', 'ripple', 'sparkle', 'twinkle', 'gradient', 'fire',
  'confetti', 'heartbeat', 'fireworks', 'wipe', 'scanner', 'theatre', 'breathing', 'noise',
]
// Firmware releases before GET /presets use this built-in catalog.
const legacyPresets = [...featured.map(({ name }) => name), ...otherPresets].sort()
const legacyEffects = [...basicEffects, 'chase', 'cycle', 'wave',
  ...legacyPresets.filter((name) => !['christmas', 'halloween'].includes(name))]

const label = (name) => events[name]?.[0] ??
  (name ? name.replaceAll('_', ' ').replace(/^./, (first) => first.toUpperCase()) : 'None')
const degrees = (value) => Number.isFinite(value) ? `${value.toFixed(1)} °C` : '—'
const formData = (event) => {
  event.preventDefault()
  return new FormData(event.currentTarget)
}

function NumberField({ label: title, name, min, max, step = 1, defaultValue, placeholder, required }) {
  return (
    <label className="field">
      <span>{title}</span>
      <input type="number" name={name} min={min} max={max} step={step}
        defaultValue={defaultValue} placeholder={placeholder} required={required} />
    </label>
  )
}

function SelectField({ label: title, name, options, value, defaultValue, onChange, placeholder }) {
  return (
    <label className="field">
      <span>{title}</span>
      <select name={name} value={value} defaultValue={defaultValue} onChange={onChange}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option} value={option}>{label(option)}</option>)}
      </select>
    </label>
  )
}

function Panel({ icon: Icon, title, children, id }) {
  return (
    <section className="panel control-panel" id={id}>
      <div className="panel-heading"><span className="panel-icon"><Icon size={18} /></span><h2>{title}</h2></div>
      {children}
    </section>
  )
}

function Connection({ device }) {
  const [key, setKey] = useState('')

  return (
    <section className="panel connection" aria-labelledby="connection-title">
      <div className="panel-heading">
        <span className="panel-icon"><Cable size={18} /></span>
        <h2 id="connection-title">Device connection</h2>
      </div>
      <dl className="connection-details">
        <div><dt>Controller</dt><dd>Raspberry Pi Pico W</dd></div>
        <div><dt>API host</dt><dd>{apiHost || 'Unconfigured'}</dd></div>
        {device.snapshot && <div><dt>Last update</dt><dd>{device.snapshot.updatedAt.toLocaleTimeString()}</dd></div>}
      </dl>
      {!apiHost ? (
        <div className="setup-note"><CircleAlert size={17} /><span>Set <code>PLASMA_API_URL</code> in <code>frontend/.env.local</code>, then restart Vite.</span></div>
      ) : device.connected ? (
        <button className="button secondary" type="button" disabled={device.busy} onClick={device.disconnect}>Disconnect</button>
      ) : (
        <form className="connect-form" onSubmit={async (event) => {
          event.preventDefault()
          if (await device.connect(key.trim())) setKey('')
        }}>
          <label className="field">
            <span>API token</span>
            <input type="password" autoComplete="off" spellCheck={false} placeholder="Enter your API token"
              value={key} onChange={(event) => setKey(event.target.value)} required />
          </label>
          <button className="button primary" disabled={device.busy || !key.trim()}>{device.busy ? 'Connecting…' : 'Connect'}<ArrowUpRight size={16} /></button>
        </form>
      )}
    </section>
  )
}

function Overview({ device }) {
  const status = device.snapshot?.status
  const temperature = device.snapshot?.temperature
  const event = events[status?.selected]
  const priority = event?.[2] ?? -1
  const mode = !device.connected ? 'Awaiting connection'
    : !status.powered ? 'Blackout'
      : status.manual && priority < 80 ? 'Manual colour'
        : status.pattern && priority < 30 ? label(status.cycle?.name ?? status.pattern_effect)
          : status.selected ? label(status.selected) : 'Idle'
  const indicator = device.connected && status.powered && mode !== 'Idle'
    ? (mode === label(status.selected) ? event?.[1] : '#b8ef74')
    : undefined

  return (
    <div className="overview-grid" id="overview">
      <section className="hero" style={indicator ? { '--indicator': indicator } : undefined} aria-labelledby="output-title">
        <div className="hero-top">
          <div><div className="eyebrow"><Activity size={15} /> Strip output</div><h2 id="output-title">{mode}</h2></div>
          <button className="power-button" type="button" disabled={!device.connected || device.busy}
            onClick={() => device.command(status.powered ? '/off' : '/on', {},
              status.powered ? 'Strip powered off.' : 'Strip powered on.')}
            aria-label={status?.powered ? 'Turn strip off' : 'Turn strip on'} title={status?.powered ? 'Turn strip off' : 'Turn strip on'}>
            <Power size={22} />
          </button>
        </div>
        <figure className="strip-figure" aria-hidden="true">
          <div className="strip">
            {Array.from({ length: 32 }, (_, index) => <span className="pixel" key={index} />)}
          </div>
        </figure>
        <dl className="metrics">
          <div><dt><Power size={15} /> Power</dt><dd>{status ? (status.powered ? 'On' : 'Off') : '—'}</dd></div>
          <div><dt><Gauge size={16} /> Brightness</dt><dd>{status ? `${Math.round(status.brightness * 100)}%` : '—'}</dd></div>
          <div><dt><Thermometer size={16} /> Chip temperature</dt><dd>{degrees(temperature?.celsius)}</dd></div>
        </dl>
        {status && !device.connected && <p className="stale">Showing last known readings</p>}
      </section>
      <Connection device={device} />
    </div>
  )
}

function Presets({ device, disabled }) {
  const { presets, effects } = device.catalog ?? { presets: legacyPresets, effects: legacyEffects }
  const [selection, setSelection] = useState('rainbow')
  const preset = presets.includes(selection) ? selection : presets[0] ?? ''
  const cards = featured.filter(({ name }) => presets.includes(name))

  function submit(event) {
    const form = formData(event)
    if (!preset) return
    const body = { name: preset }
    if (form.get('ttl') !== '') body.ttl = Number(form.get('ttl'))
    if (form.get('speed_ms') !== '') body.speed_ms = Number(form.get('speed_ms'))
    if (form.get('effect')) body.effect = form.get('effect')
    device.command('/preset', body, `${label(preset)} preset started.`)
  }

  return (
    <section id="presets" className="presets-section">
      <div className="section-heading"><div><h2>Effect library</h2><p>Choose an animation for the strip.</p></div><Layers3 size={23} /></div>
      <form onSubmit={submit}>
        {cards.length > 0 && <div className="preset-grid">
          {cards.map(({ name, description, colours }) => (
            <button type="button" key={name} className="panel preset" aria-pressed={name === preset} onClick={() => setSelection(name)}>
              <span aria-hidden="true" className="preset-art" style={{
                '--palette': `linear-gradient(105deg, ${colours.join(', ')})`,
              }}><span /></span>
              <span className="preset-info"><span><strong>{label(name)}</strong><small>{description}</small></span><ChevronRight size={18} /></span>
            </button>
          ))}
        </div>}
        <div className="panel preset-settings">
          <SelectField label="Preset" name="preset" options={presets} value={preset}
            placeholder={presets.length ? undefined : 'No presets available'} onChange={(event) => setSelection(event.target.value)} />
          <NumberField label="Duration (s)" name="ttl" min={0} max={86400} placeholder="0 · until cleared" />
          <NumberField label="Speed (ms)" name="speed_ms" min={50} max={10000} placeholder="Preset default" />
          <details className="preset-overrides">
            <summary>Effect override</summary>
            <SelectField key={effects.join(',')} label="Override effect" name="effect" options={effects}
              placeholder="Preset default" defaultValue="" />
          </details>
          <button className="button primary" disabled={disabled || !preset}><Zap size={16} /> Apply preset</button>
        </div>
      </form>
    </section>
  )
}

function ManualControls({ device, disabled }) {
  const [colour, setColour] = useState('#b8ef74')
  const brightness = device.snapshot?.status.brightness
  const [draft, setDraft] = useState(null)
  const percent = draft ?? Math.round((brightness ?? 0) * 100)
  return (
    <Panel icon={SlidersHorizontal} title="Manual output">
      <form onSubmit={async (event) => {
        event.preventDefault()
        await device.command('/brightness', { value: draft === null ? brightness : draft / 100 }, 'Brightness updated.')
        setDraft(null)
      }}>
        <label className="field range-field">
          <span>Brightness <output>{percent}%</output></span>
          <input type="range" min={0} max={100} value={percent} onChange={(event) => setDraft(Number(event.target.value))} />
        </label>
        <button className="button secondary" disabled={disabled}>Set brightness</button>
      </form>
      <form className="form-divider" onSubmit={(event) => {
        event.preventDefault()
        const [r, g, b] = [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16))
        device.command('/colour', { r, g, b }, 'Manual colour set.')
      }}>
        <label className="field"><span>Solid colour</span><span className="colour-field">
          <input type="color" value={colour} onChange={(event) => setColour(event.target.value)} />{colour.toUpperCase()}
        </span></label>
        <button className="button secondary" disabled={disabled}>Set colour</button>
      </form>
      <form className="form-divider" onSubmit={(event) => {
        const form = formData(event)
        device.command('/effect', { effect: form.get('effect') }, 'Manual effect set.')
      }}>
        <SelectField label="Manual effect" name="effect" options={basicEffects} />
        <button className="button secondary" disabled={disabled}>Set effect</button>
      </form>
    </Panel>
  )
}

function CustomPattern({ device, disabled }) {
  const [colours, setColours] = useState(['#45e1ab', '#9278f2', '#ff8f89'])
  const status = device.snapshot?.status
  const effects = device.catalog?.effects ?? legacyEffects
  const defaultEffect = effects.includes('wave') ? 'wave' : effects[0] ?? ''
  return (
    <Panel icon={Palette} title="Custom pattern">
      <form onSubmit={(event) => {
        const form = formData(event)
        if (!form.get('effect')) return
        device.command('/pattern', {
          colours, effect: form.get('effect'), speed_ms: Number(form.get('speed_ms')), ttl: Number(form.get('ttl')),
        }, 'Custom pattern started.')
      }}>
        <div className="field">
          <span>Palette</span>
          <div className="swatches">
            {colours.map((colour, index) => <div className="swatch" key={index}>
              <input aria-label={`Colour ${index + 1}`} type="color" value={colour}
                onChange={(event) => setColours(colours.map((value, position) => position === index ? event.target.value : value))} />
              <button type="button" aria-label={`Remove colour ${index + 1}`} disabled={colours.length === 1}
                onClick={() => setColours(colours.filter((_, position) => position !== index))}>×</button>
            </div>)}
            <button type="button" className="swatch-add" aria-label="Add colour" disabled={colours.length === 16}
              onClick={() => setColours([...colours, '#ffffff'])}>+</button>
          </div>
        </div>
        <SelectField key={effects.join(',')} label="Pattern effect" name="effect" options={effects}
          defaultValue={defaultEffect} placeholder={effects.length ? undefined : 'No effects available'} />
        <div className="field-row">
          <NumberField label="Speed (ms)" name="speed_ms" defaultValue={500} min={50} max={10000} required />
          <NumberField label="Duration (s)" name="ttl" defaultValue={0} min={0} max={86400} required />
        </div>
        {status?.pattern && <p className="hint">Current pattern · {label(status.pattern_effect)}{status.chaos_scene ? ` / ${label(status.chaos_scene)}` : ''}</p>}
        <div className="actions">
          <button className="button primary" disabled={disabled || !effects.length}>Start pattern</button>
          <button className="button secondary" type="button" disabled={disabled}
            onClick={() => device.command('/pattern/clear', {}, 'Pattern cleared.')}>Clear pattern</button>
        </div>
      </form>
    </Panel>
  )
}

const MAX_CYCLE_ITEMS = 32

function CycleControls({ device, disabled }) {
  const status = device.snapshot?.status
  const cycle = status?.cycle
  // Firmware before /cycle has no `cycle` field in its status.
  const supported = !status || 'cycle' in status
  const presets = device.catalog?.presets ?? legacyPresets
  const [mode, setMode] = useState('all')
  const [picks, setPicks] = useState([])
  const [error, setError] = useState('')
  const chosen = picks.filter((name) => presets.includes(name))
  const off = disabled || !supported

  function toggle(name) {
    setError('')
    setPicks(chosen.includes(name) ? chosen.filter((pick) => pick !== name) : [...chosen, name])
  }

  function submit(event) {
    const form = formData(event)
    const body = { seconds: Number(form.get('seconds')), loop: form.get('loop') === 'on' }
    if (mode === 'all') {
      device.command('/cycle', body, `Cycling through all ${presets.length} presets.`)
      return
    }
    if (!chosen.length) {
      setError('Pick at least one preset.')
      return
    }
    setError('')
    device.command('/cycle/custom', { ...body, presets: chosen }, `Cycling through ${chosen.length} presets.`)
  }

  return (
    <Panel icon={Repeat} title="Preset cycle" id="cycle">
      <div className="cycle-now" aria-live="polite">
        {cycle ? <>
          <span className="eyebrow">Now showing</span>
          <strong>{label(cycle.name)}</strong>
          <span className="hint">
            {cycle.position} of {cycle.count} · next in {cycle.next_in} s · {cycle.loop ? 'repeats until stopped' : 'stops after this round'}
          </span>
        </> : <span className="hint">
          {!supported ? 'This firmware has no cycle support. Upload the latest main.py to the board.'
            : status ? 'No cycle running' : 'Awaiting device data'}
        </span>}
      </div>
      <form onSubmit={submit}>
        <label className="field">
          <span>Show</span>
          <select value={mode} onChange={(event) => { setMode(event.target.value); setError('') }}>
            <option value="all">Every preset</option>
            <option value="custom">Presets I choose</option>
          </select>
        </label>
        {mode === 'custom' && <div className="field">
          <span>Presets, in order <small className="hint">{chosen.length} of {MAX_CYCLE_ITEMS}</small></span>
          <div className="cycle-picks">
            {presets.map((name) => {
              const position = chosen.indexOf(name)
              return <button type="button" key={name} className="pick" aria-pressed={position >= 0}
                disabled={position < 0 && chosen.length >= MAX_CYCLE_ITEMS} onClick={() => toggle(name)}>
                {position >= 0 && <b>{position + 1}</b>}{label(name)}
              </button>
            })}
          </div>
          {chosen.length > 0 && <button type="button" className="text-button" onClick={() => setPicks([])}>Clear selection</button>}
        </div>}
        <div className="field-row">
          <NumberField label="Seconds each" name="seconds" defaultValue={15} min={1} max={3600} required />
          <label className="check-field"><input type="checkbox" name="loop" defaultChecked />Repeat until stopped</label>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="actions">
          <button className="button primary" disabled={off}><Repeat size={16} /> Start cycle</button>
          <button className="button secondary" type="button" disabled={off || !cycle}
            onClick={() => device.command('/cycle/stop', {}, 'Cycle stopped.')}>Stop cycle</button>
        </div>
      </form>
    </Panel>
  )
}

function EventControls({ device, disabled }) {
  const active = device.snapshot?.status.active
  const [state, setState] = useState('healthy')
  return (
    <Panel icon={Radio} title="Status events" id="events">
      <div className="field">
        <span>Active events</span>
        <div className="event-list">{active?.length ? [...active]
          .sort((a, b) => (events[b]?.[2] ?? -1) - (events[a]?.[2] ?? -1))
          .map((name) => <span className="event-chip" key={name}>
            <i style={{ background: events[name]?.[1] }} />{label(name)}
          </span>) : <span className="hint">{active ? 'No active events' : 'Awaiting device data'}</span>}</div>
      </div>
      <form onSubmit={(event) => {
        const form = formData(event)
        const ttl = form.get('ttl')
        const body = { state, active: true }
        if (ttl !== '') body.ttl = Number(ttl)
        device.command('/event', body, `${label(state)} activated.`)
      }}>
        <div className="field-row">
          <SelectField label="Event" name="state" options={Object.keys(events)} value={state} onChange={(event) => setState(event.target.value)} />
          <NumberField label="Duration (s)" name="ttl" min={0} max={86400} placeholder="Event default" />
        </div>
        <div className="actions">
          <button className="button primary" disabled={disabled}>Activate</button>
          <button className="button secondary" type="button" disabled={disabled}
            onClick={() => device.command('/event', { state, active: false }, `${label(state)} cleared.`)}>Clear event</button>
        </div>
        <button className="button danger" type="button" disabled={disabled}
          onClick={() => device.command('/clear', {}, 'Events, pattern and manual output cleared.')}>Clear all output</button>
      </form>
    </Panel>
  )
}

function TemperatureControls({ device, disabled }) {
  const temperature = device.snapshot?.temperature
  const [rangeError, setRangeError] = useState('')
  return (
    <Panel icon={Thermometer} title="Chip temperature">
      <dl className="temperature-readings">
        <div><dt>Current</dt><dd>{degrees(temperature?.celsius)}</dd></div>
        <div><dt>Average</dt><dd>{degrees(temperature?.average_celsius)}</dd></div>
      </dl>
      <form key={`${temperature?.min}:${temperature?.max}`} onSubmit={(event) => {
        const form = formData(event)
        const min = Number(form.get('min'))
        const max = Number(form.get('max'))
        if (min >= max) {
          setRangeError('Minimum must be below maximum.')
          return
        }
        setRangeError('')
        device.command('/temperature/config', { min, max }, 'Temperature range updated.')
      }}>
        <div className="field-row">
          <NumberField label="Minimum (°C)" name="min" defaultValue={temperature?.min ?? 10} min={-40} max={100} step="any" required />
          <NumberField label="Maximum (°C)" name="max" defaultValue={temperature?.max ?? 40} min={-40} max={100} step="any" required />
        </div>
        {rangeError && <p className="error-text" role="alert">{rangeError}</p>}
        <button className="button secondary" disabled={disabled}>Save colour range</button>
      </form>
      <form className="form-divider" onSubmit={(event) => {
        const form = formData(event)
        device.command('/temperature/on', { ttl: Number(form.get('ttl')) }, 'Temperature pattern started.')
      }}>
        <NumberField label="Pattern duration (s)" name="ttl" min={0} max={86400} defaultValue={0} required />
        <div className="actions">
          <button className="button primary" disabled={disabled}>Show temperature</button>
          <button className="button secondary" type="button" disabled={disabled}
            onClick={() => device.command('/temperature/off', {}, 'Temperature pattern stopped.')}>Stop</button>
        </div>
      </form>
    </Panel>
  )
}

export default function App() {
  const device = useDevice()
  const health = useHealth()
  const disabled = !device.connected || device.busy
  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a className="wordmark" href="#top"><span className="brand-icon"><Lightbulb size={21} /></span>Plasma<span>Control</span></a>
          <nav aria-label="Dashboard"><a href="#overview">Overview</a><a href="#presets">Presets</a><a href="#controls">Controls</a></nav>
          <span className="connection-badge" data-health={health} role="status"><i />{healthLabels[health]}</span>
        </div>
      </header>
      <main id="top">
        <div className="page-heading"><h1>Light dashboard</h1><p>Monitor and control your Plasma status light.</p></div>
        <Overview device={device} />
        <Presets device={device} disabled={disabled} />
        <section id="controls" className="controls-section">
          <div className="section-heading"><div><h2>Device controls</h2><p>Adjust the output and manage status events.</p></div><SlidersHorizontal size={23} /></div>
          <div className="controls-grid">
            <ManualControls device={device} disabled={disabled} />
            <CustomPattern device={device} disabled={disabled} />
            <CycleControls device={device} disabled={disabled} />
            <EventControls device={device} disabled={disabled} />
            <TemperatureControls device={device} disabled={disabled} />
          </div>
        </section>
      </main>
      <div className="notice-region" role="status" aria-live="polite">
        {device.notice && <p className={`notice ${device.notice.error ? 'notice-error' : ''}`}>{device.notice.text}</p>}
      </div>
    </>
  )
}
