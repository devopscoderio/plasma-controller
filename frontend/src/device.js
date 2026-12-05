import { useEffect, useRef, useState } from 'react'

export const apiHost = __PLASMA_API_HOST__

async function request(path, token, body) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let response
  try {
    response = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('Could not reach the Pico W. Check its address and network connection.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error = new Error(
      response.status === 401 ? 'The Pico W rejected this API token.'
        : data?.error ?? 'Could not reach the Pico W. Check its address and network connection.',
    )
    error.status = response.status
    throw error
  }
  return data
}

export function useHealth() {
  const [health, setHealth] = useState(apiHost ? 'checking' : 'unconfigured')

  useEffect(() => {
    if (!apiHost) return
    let active = true

    async function refresh() {
      let online
      try {
        const result = await request('/health')
        online = result.ok === true
      } catch {
        online = false
      }
      if (active) setHealth(online ? 'online' : 'offline')
    }

    void refresh()
    const interval = setInterval(refresh, 160_000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [])

  return health
}

async function readCatalog(key) {
  try {
    const { presets, effects } = await request('/presets', key)
    if (![presets, effects].every((list) => Array.isArray(list) && list.every((name) => typeof name === 'string' && name))) {
      throw new Error('The Pico W returned an invalid effect catalog.')
    }
    return { presets, effects }
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

export function useDevice() {
  const token = useRef('')
  const pending = useRef(false)
  const poll = useRef(null)
  const [snapshot, setSnapshot] = useState(null)
  const [catalog, setCatalog] = useState(null)
  const [connected, setConnected] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  async function read(key, loadCatalog = false) {
    const status = await request('/status', key)
    const temperature = await request('/temperature', key)
    if (loadCatalog) setCatalog(await readCatalog(key))
    setSnapshot({ status, temperature, updatedAt: new Date() })
    setConnected(true)
  }

  async function refresh() {
    if (!token.current || pending.current || poll.current) return
    poll.current = read(token.current)
    try {
      await poll.current
      setNotice((current) => current?.poll ? null : current)
    } catch (error) {
      setConnected(false)
      if (error.status === 401) token.current = ''
      setNotice({ error: true, text: error.message, poll: error.status !== 401 })
    } finally {
      poll.current = null
    }
  }

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!notice || notice.error) return
    const timeout = setTimeout(() => setNotice(null), 4500)
    return () => clearTimeout(timeout)
  }, [notice])

  async function connect(key) {
    if (pending.current || !apiHost) return false
    pending.current = true
    setBusy(true)
    try {
      await poll.current?.catch(() => {})
      setNotice(null)
      await read(key, true)
      token.current = key
      return true
    } catch (error) {
      token.current = ''
      setConnected(false)
      setNotice({ error: true, text: error.message })
      return false
    } finally {
      setBusy(false)
      pending.current = false
    }
  }

  async function disconnect() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    await poll.current?.catch(() => {})
    token.current = ''
    setConnected(false)
    setSnapshot(null)
    setCatalog(null)
    setNotice(null)
    setBusy(false)
    pending.current = false
  }

  async function command(path, body, message) {
    if (!connected || !token.current || pending.current) return
    pending.current = true
    setBusy(true)
    let accepted = false
    try {
      await poll.current?.catch(() => {})
      if (!token.current) return
      setNotice(null)
      await request(path, token.current, body)
      accepted = true
      await read(token.current)
      setNotice({ error: false, text: message })
    } catch (error) {
      if (accepted || error.status === 401 || error.status === undefined || error.status >= 500) {
        setConnected(false)
      }
      if (error.status === 401) token.current = ''
      setNotice({ error: true, text: accepted ? `${message} Refresh failed. ${error.message}` : error.message })
    } finally {
      setBusy(false)
      pending.current = false
    }
  }

  return { snapshot, catalog, connected, busy, notice, connect, disconnect, command }
}
