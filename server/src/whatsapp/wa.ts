import { makeVoidExtrasSocket } from '@sasa-dev/void-baileys'

export interface Opt { id: string; title: string; desc?: string; call?: string }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/**
 * Outbound wrapper for one linked number: paces messages, waits for the socket to
 * (re)connect, retries on transient "Connection Closed" drops, and falls back to
 * numbered text. The socket is resolved lazily via `getSock` so an in-flight send
 * survives a reconnect (the manager swaps in a fresh socket on the same session id).
 */
export class Wa {
  private chain: Promise<any> = Promise.resolve()
  private getSock: () => any
  private isOpen: () => boolean
  private onDead: () => void
  constructor(
    getSock: (() => any) | any,
    public sessionId: string,
    isOpen: () => boolean = () => true,
    onDead: () => void = () => {},
  ) {
    this.getSock = typeof getSock === 'function' ? getSock : () => getSock
    this.isOpen = isOpen
    this.onDead = onDead
  }

  private extras(sock: any) { return makeVoidExtrasSocket(sock) }

  /** Wait until the session is open (connected), up to ~20s. */
  private async waitForOpen(timeoutMs = 20000): Promise<any> {
    const start = Date.now()
    for (;;) {
      const sock = this.getSock()
      if (sock && this.isOpen()) return sock
      if (Date.now() - start > timeoutMs) return this.getSock()
      await sleep(300)
    }
  }

  private isClosed(e: any): boolean {
    const code = e?.output?.statusCode ?? e?.statusCode
    return code === 428 || /connection closed|precondition|not open|connection error|socket close|connection replaced/i.test(String(e?.message || ''))
  }

  private enqueue<T>(fn: (sock: any) => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const ATTEMPTS = 6
      for (let attempt = 0; ; attempt++) {
        const sock = await this.waitForOpen()
        if (!sock) { this.onDead(); throw new Error('WhatsApp socket unavailable') }
        try {
          await sleep(350 + Math.random() * 500)
          return await fn(sock)
        } catch (e: any) {
          if (this.isClosed(e) && attempt < ATTEMPTS) {
            // Connection dropped mid-send: wait for the manager to reconnect, then retry.
            await sleep(2000)
            continue
          }
          // Exhausted retries on a dead socket — ask the manager to force a fresh session.
          if (this.isClosed(e)) this.onDead()
          throw e
        }
      }
    })
    this.chain = run.catch(() => {})
    return run
  }

  async typing(jid: string, sock?: any) {
    try { await (sock || this.getSock())?.sendPresenceUpdate('composing', jid) } catch {}
  }

  text(jid: string, text: string) {
    return this.enqueue(async (sock) => {
      await this.typing(jid, sock)
      return sock.sendMessage(jid, { text })
    })
  }

  /** Up to 3 quick-reply buttons plus an optional call button. Falls back to a numbered list if the client can't render them. */
  buttons(jid: string, text: string, opts: Opt[], footer?: string) {
    return this.enqueue(async (sock) => {
      const quick = opts.filter(o => !o.call).slice(0, 3)
      const call = opts.find(o => o.call)
      const flow: any[] = [
        ...quick.map(o => ({ id: o.id, text: clip(o.title, 20) })),
        ...(call ? [{ call: call.call, text: clip(call.title, 20) }] : []),
      ]
      try {
        await this.typing(jid, sock)
        return await this.extras(sock).sendButton(jid, { text, footer, buttons: flow })
      } catch (e) {
        if (this.isClosed(e)) throw e
        return sock.sendMessage(jid, { text: numbered(text, quick) })
      }
    })
  }

  /** Single-select list (max 10 rows). */
  list(jid: string, o: { title?: string; text: string; button?: string; section?: string; footer?: string; options: Opt[] }) {
    return this.enqueue(async (sock) => {
      try {
        await this.typing(jid, sock)
        return await this.extras(sock).sendList(jid, {
          title: clip(o.title || ' ', 24),
          text: o.text,
          footer: o.footer,
          buttonText: clip(o.button || 'Choose', 20),
          sections: [{
            title: clip(o.section || 'Options', 24),
            rows: o.options.slice(0, 10).map(r => ({
              title: clip(r.title, 24), rowId: r.id, ...(r.desc ? { description: clip(r.desc, 72) } : {}),
            })),
          }],
        })
      } catch (e) {
        if (this.isClosed(e)) throw e
        return sock.sendMessage(jid, { text: numbered(o.text, o.options) })
      }
    })
  }
}

function numbered(text: string, opts: Opt[]) {
  return `${text}\n\n` + opts.map((o, i) => `*${i + 1}.* ${o.title}${o.desc ? ` — ${o.desc}` : ''}`).join('\n') + '\n\n_Reply with a number._'
}