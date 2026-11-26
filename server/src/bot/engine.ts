import { q, one, getSettings } from '../db.js'
import type { Wa } from '../whatsapp/wa.js'
import { Ctx, states, globals, resolve, type Input } from './core.js'
import './flows/home.js'
import './flows/seeker.js'
import './flows/employer.js'
import './flows/talent.js'
import './flows/overseas/index.js'

export type { Input }
export interface Origin { sessionId: string; jid: string; phone: string; pushName?: string }

const STALE_MS = 2 * 60 * 60 * 1000
const GREETING = /^(hi|hello|hey|hola|jambo|oli otya|good (morning|afternoon|evening))\b/i
const MENU_WORD = /^(menu|home|start|main menu)$/i

export async function handleMessage(wa: Wa, o: Origin, raw: Input) {
  console.log('[ENGINE DEBUG] handleMessage start:', { sessionId: o.sessionId, jid: o.jid, phone: o.phone, raw })
  const user = await one(
    `INSERT INTO users(phone, name) VALUES($1,$2)
     ON CONFLICT (phone) DO UPDATE SET last_seen_at = now(), name = COALESCE(users.name, EXCLUDED.name) RETURNING *`,
    [o.phone, o.pushName || null])
  console.log('[ENGINE DEBUG] user:', { id: user.id, phone: user.phone, active_role: user.active_role, banned: user.banned })
  if (user.banned) { console.log('[ENGINE DEBUG] user banned, returning'); return }

  // Let the contact know the request is being processed right away.
  await wa.typing(o.jid).catch(() => {})

  const row = await one('SELECT state, data, updated_at FROM conversations WHERE session_id=$1 AND jid=$2', [o.sessionId, o.jid])
  console.log('[ENGINE DEBUG] conversation row:', row)
  const c = new Ctx(wa, o.sessionId, o.jid, user, row || { state: 'start', data: {}, updated_at: new Date() })
  const input = resolve(c, raw)
  console.log('[ENGINE DEBUG] resolved input:', input)
  const text = (input.text || '').trim()
  console.log('[ENGINE DEBUG] text:', text)

  // opt-out / opt-in
  if (/^(stop|unsubscribe)$/i.test(text)) {
    await q('UPDATE users SET opted_out=true WHERE id=$1', [user.id])
    return c.say('You will no longer receive messages from us. Send *START* any time to come back.')
  }
  if (user.opted_out) {
    if (!/^(start|menu|hi|hello)$/i.test(text)) return
    await q('UPDATE users SET opted_out=false WHERE id=$1', [user.id])
  }

  // global ids from pushed messages (job alerts, invitations, payment buttons, nav shortcuts)
  if (input.id) {
    console.log('[ENGINE DEBUG] global id detected:', input.id)
    const [prefix, ...rest] = input.id.split(':')
    const g = globals[prefix]
    if (g) return g(c, rest)
  }

  // paging a long menu
  if (input.id === '__next' || input.id === '__prev') {
    const spec = c.data._menu
    if (spec) return c.menu(spec, Math.max(0, (c.data._page || 0) + (input.id === '__next' ? 1 : -1)))
  }

  const stale = Date.now() - new Date(c.conv.updated_at).getTime() > STALE_MS
  const restart = MENU_WORD.test(text) || /^cancel$/i.test(text) || (GREETING.test(text) && ['start', 'menu', 'role'].includes(c.conv.state)) || stale
  console.log('[ENGINE DEBUG] stale/restart:', { stale, restart, state: c.conv.state, text })
  if (restart || !states[c.conv.state]) {
    const s = await getSettings()
    if (!row) await c.say(`👋 Welcome to *${s.brand}* — find work or hire talent, right here on WhatsApp.`)
    return c.go(user.active_role ? 'menu' : 'role')
  }
  console.log('[ENGINE DEBUG] calling state handler:', c.conv.state)
  await states[c.conv.state].on?.(c, input)
  console.log('[ENGINE DEBUG] handleMessage end')
}
