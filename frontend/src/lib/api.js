import { supabase } from './supabase'

export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
const DEMO_TOKEN_KEY = 'medipilot_demo_token'

export function setDemoToken(token) {
  if (token) {
    localStorage.setItem(DEMO_TOKEN_KEY, token)
  } else {
    localStorage.removeItem(DEMO_TOKEN_KEY)
  }
}

export function getDemoToken() {
  return localStorage.getItem(DEMO_TOKEN_KEY) || ''
}

export async function getAccessToken() {
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    if (data?.session?.access_token) {
      return data.session.access_token
    }
  }
  return getDemoToken()
}

export async function api(path, options = {}) {
  const token = await getAccessToken()
  const isFormData = options.body instanceof FormData
  const controller = new AbortController()
  const timeoutMs = options.timeoutMs ?? 8000
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Request timed out. Please check if the MediPilot backend is responding.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    let message = res.statusText
    try {
      const payload = await res.json()
      message = payload.detail || payload.message || JSON.stringify(payload)
    } catch {
      const txt = await res.text()
      if (txt) message = txt
    }
    throw new Error(message)
  }

  return res.json()
}

export async function streamChat({ message, history = [], language = 'en', onToken, onToolResult, onDone }) {
  const token = await getAccessToken()
  const res = await fetch(`${API_URL}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ message, history, language }),
  })

  if (!res.ok) {
    let errText = res.statusText
    try {
      const j = await res.json()
      errText = j.detail || errText
    } catch {
      errText = (await res.text()) || errText
    }
    throw new Error(errText)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() || ''

    for (const part of parts) {
      const lines = part.split('\n')
      for (const line of lines) {
        if (line.startsWith('event: done')) {
          onDone?.()
          continue
        }
        if (line.startsWith('data: ')) {
          const raw = line.slice(6).trim()
          if (!raw || raw === '{}') continue
          try {
            const payload = JSON.parse(raw)
            if (payload.token) onToken?.(payload.token)
            if (payload.tool_result) onToolResult?.(payload.tool_result)
          } catch {
            // ignore partial/malformed frame
          }
        }
      }
    }
  }
  onDone?.()
}
