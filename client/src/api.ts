import { io, Socket } from 'socket.io-client'

export const auth = {
  get: () => localStorage.getItem('wj_token'),
  set: (t: string) => localStorage.setItem('wj_token', t),
  clear: () => localStorage.removeItem('wj_token'),
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(auth.get() ? { Authorization: `Bearer ${auth.get()}` } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  })
  if (res.status === 401 && path !== '/auth/login') { auth.clear(); location.href = '/login' }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

let socket: Socket | null = null
export function getSocket() {
  if (!socket) socket = io('/', { auth: { token: auth.get() } })
  return socket
}

export const ugx = (n: number) => 'UGX ' + Number(n || 0).toLocaleString('en-US')
export const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
