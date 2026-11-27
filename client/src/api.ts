import { io, Socket } from 'socket.io-client'

export const auth = {
  get: () => localStorage.getItem('wj_token'),
  set: (t: string) => localStorage.setItem('wj_token', t),
  clear: () => localStorage.removeItem('wj_token'),
}

let pending = 0
let overlay: HTMLDivElement | null = null

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay
  const style = document.createElement('style')
  style.textContent = '@keyframes wj-spin{to{transform:rotate(360deg)}}'
  document.head.appendChild(style)
  overlay = document.createElement('div')
  overlay.id = 'wj-loading'
  overlay.setAttribute('role', 'status')
  overlay.setAttribute('aria-label', 'Loading')
  Object.assign(overlay.style, {
    position: 'fixed', inset: '0', zIndex: '9999', display: 'none',
    alignItems: 'center', justifyContent: 'center',
    background: 'rgba(16,34,27,0.25)', backdropFilter: 'blur(1px)',
  } as CSSStyleDeclaration)
  const ring = document.createElement('div')
  Object.assign(ring.style, {
    width: '44px', height: '44px', borderRadius: '50%',
    border: '4px solid rgba(30,91,184,0.25)',
    borderTopColor: '#1E5BB8', borderRightColor: '#0E9F6E',
    animation: 'wj-spin 0.8s linear infinite',
  } as CSSStyleDeclaration)
  overlay.appendChild(ring)
  document.body.appendChild(overlay)
  return overlay
}
function startLoading() { pending++; ensureOverlay().style.display = 'flex' }
function stopLoading() { pending = Math.max(0, pending - 1); if (pending === 0 && overlay) overlay.style.display = 'none' }

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  startLoading()
  try {
    const res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(auth.get() ? { Authorization: `Bearer ${auth.get()}` } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    })
    if (res.status === 401 && path !== '/auth/login') { auth.clear(); location.href = '/login' }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Request failed')
    return data
  } finally {
    stopLoading()
  }
}

let socket: Socket | null = null
export function getSocket() {
  if (!socket) socket = io('/', { auth: { token: auth.get() } })
  return socket
}

export const ugx = (n: number) => 'UGX ' + Number(n || 0).toLocaleString('en-US')
export const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
