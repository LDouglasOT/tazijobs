import { EventEmitter } from 'node:events'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import pino from 'pino'
import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, normalizeMessageContent, Browsers,
} from '@sasa-dev/void-baileys'
import { config } from '../config.js'
import { q, one } from '../db.js'
import { Wa } from './wa.js'
import { handleMessage, type Input } from '../bot/engine.js'

const log = pino({ level: process.env.LOG_LEVEL || 'info' })

function extractInput(raw: any): Input | null {
  const m: any = normalizeMessageContent(raw?.message) || raw?.message
  if (!m) return null
  const id =
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.templateButtonReplyMessage?.selectedId ||
    (() => {
      const p = m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
      if (!p) return undefined
      try { return JSON.parse(p).id } catch { return undefined }
    })()
  if (id) return { id: String(id) }
  const text = m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.documentMessage?.caption
  return text ? { text: String(text) } : null
}

class SessionManager extends EventEmitter {
  private socks = new Map<string, Wa>()
  private raw = new Map<string, any>()
  private open = new Set<string>()
  private lastKick = new Map<string, number>()
  private timers = new Map<string, NodeJS.Timeout>()
  private seen = new Set<string>()
  private locks = new Map<string, Promise<any>>()
  readonly lastQr = new Map<string, string>()

  get(id: string) { return this.socks.get(id) }
  connected(): Wa[] { return [...this.socks.values()] }

  async bootAll() {
    const rows = await q('SELECT id FROM wa_sessions WHERE is_active AND status NOT IN ($1,$2)', ['created', 'logged_out'])
    for (const r of rows) this.start(r.id).catch(e => log.error(e, 'boot failed'))
  }

  private async setStatus(id: string, status: string, extra: Record<string, any> = {}) {
    await q(
      `UPDATE wa_sessions SET status=$2, phone=COALESCE($3, phone), connected_at=CASE WHEN $2='connected' THEN now() ELSE connected_at END WHERE id=$1`,
      [id, status, extra.phone ?? null],
    )
    this.emit('update', { id, status, ...extra })
  }

  /** Start (or restart) a session. If `pairPhone` is set, a pairing code is requested instead of a QR. */
  async start(id: string, pairPhone?: string) {
    this.stopSocket(id)
    const { state, saveCreds } = await useMultiFileAuthState(join(config.authDir, id))
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined as any }))
    const sock: any = makeWASocket({
      auth: state, version, printQRInTerminal: false, browser: Browsers.macOS('Chrome'),
      logger: pino({ level: 'silent' }) as any, markOnlineOnConnect: false, syncFullHistory: false,
    })
    const wa = new Wa(
      () => this.raw.get(id),
      id,
      () => this.open.has(id),
      () => this.kick(id),
    )
    this.socks.set(id, wa)
    this.raw.set(id, sock)
    await this.setStatus(id, 'connecting')

    if (pairPhone && !sock.authState.creds.registered) {
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(pairPhone.replace(/\D/g, ''))
          this.emit('pairing', { id, code: String(code).match(/.{1,4}/g)?.join('-') })
          await this.setStatus(id, 'pairing')
        } catch (e: any) { log.error(e, 'pairing failed') }
      }, 2500)
    }

    sock.ev.on('creds.update', saveCreds)
    sock.ev.on('connection.update', async (u: any) => {
      if (u.qr) { this.lastQr.set(id, u.qr); this.emit('qr', { id, qr: u.qr }); await this.setStatus(id, 'qr') }
      if (u.connection === 'open') {
        this.lastQr.delete(id)
        this.open.add(id)
        const phone = String(sock.user?.id || '').split(':')[0].split('@')[0]
        await this.setStatus(id, 'connected', { phone })
        log.info({ id, phone }, 'whatsapp connected')
      }
      if (u.connection === 'close') {
        const code = u.lastDisconnect?.error?.output?.statusCode
        log.warn({ id, code }, 'whatsapp connection closed')
        this.open.delete(id)
        this.socks.delete(id)
        this.raw.delete(id)
        if (code === DisconnectReason.loggedOut) {
          rmSync(join(config.authDir, id), { recursive: true, force: true })
          await this.setStatus(id, 'logged_out')
        } else {
          await this.setStatus(id, 'reconnecting')
          clearTimeout(this.timers.get(id))
          this.timers.set(id, setTimeout(() => this.start(id).catch(() => {}), 4000))
        }
      }
    })

    sock.ev.on('messages.upsert', async ({ messages, type }: any) => {
      if (type !== 'notify') return
      for (const raw of messages) {
        try {
          const jid: string = raw.key.remoteJid
          if (!jid || raw.key.fromMe || jid.endsWith('@g.us') || jid.includes('broadcast') || jid.endsWith('@newsletter')) continue
          if (this.seen.has(raw.key.id)) continue
          this.seen.add(raw.key.id)
          if (this.seen.size > 5000) this.seen.clear()
          const input = extractInput(raw)
          console.log('[BOT DEBUG] message received:', { jid, input, msgId: raw.key.id, fromMe: raw.key.fromMe, alt: raw.key.remoteJidAlt, participantAlt: raw.key.participantAlt })
          if (!input) continue
          const alt: string | undefined = raw.key.remoteJidAlt || raw.key.participantAlt
          // Use alt JID if available (real phone number), otherwise fallback to jid
          // LIDs (Linked IDs) are privacy IDs that don't contain real phone numbers
          const phoneJid = alt || jid
          const phone = phoneJid.split('@')[0].split(':')[0]
          // Validate phone format (should be digits only, 8-15 chars)
          if (!/^\d{8,15}$/.test(phone)) {
            console.log('[BOT DEBUG] Invalid phone from JID, skipping:', { phone, phoneJid, jid, alt })
            continue
          }
          const key = `${id}:${jid}`
          const prev = this.locks.get(key) || Promise.resolve()
          const run = prev.then(() => handleMessage(wa, { sessionId: id, jid, phone, pushName: raw.pushName }, input)).catch(e => { console.error('[BOT ERROR]', e); log.error(e, 'bot error') })
          this.locks.set(key, run)
          run.finally(() => { if (this.locks.get(key) === run) this.locks.delete(key) })
        } catch (e) { log.error(e, 'upsert error') }
      }
    })
  }

  private stopSocket(id: string) {
    clearTimeout(this.timers.get(id))
    const raw = this.raw.get(id)
    if (raw) { try { raw.end(undefined) } catch {} }
    this.open.delete(id)
    this.raw.delete(id)
    this.socks.delete(id)
  }

  /** Force a fresh session for an id whose socket is wedged (throttled to avoid storms). */
  private kick(id: string) {
    const now = Date.now()
    if (now - (this.lastKick.get(id) || 0) < 15000) return
    this.lastKick.set(id, now)
    log.warn({ id }, 'socket dead after retries — restarting session')
    this.start(id).catch(e => log.error(e, 'kick restart failed'))
  }

  async logout(id: string) {
    const raw = this.raw.get(id)
    try { await raw?.logout() } catch {}
    this.stopSocket(id)
    rmSync(join(config.authDir, id), { recursive: true, force: true })
    await this.setStatus(id, 'logged_out')
  }

  /** Pick a connected number to reach a user: the one they last chatted on, else any. */
  async socketFor(phone: string): Promise<{ wa: Wa; jid: string } | null> {
    const c = await one(
      `SELECT c.session_id, c.jid FROM conversations c JOIN users u ON u.id = c.user_id
       WHERE u.phone = $1 ORDER BY c.updated_at DESC LIMIT 1`, [phone])
    const wa = (c && this.socks.get(c.session_id)) || this.connected()[0]
    if (!wa) return null
    return { wa, jid: c?.jid || `${phone}@s.whatsapp.net` }
  }
}

export const manager = new SessionManager()
