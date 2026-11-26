import { makeVoidExtrasSocket } from '@sasa-dev/void-baileys'

export interface Opt { id: string; title: string; desc?: string }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Outbound wrapper for one linked number: paces messages and falls back to numbered text. */
export class Wa {
  private chain: Promise<any> = Promise.resolve()
  private x: any
  constructor(public sock: any, public sessionId: string) {
    this.x = makeVoidExtrasSocket(sock)
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      await sleep(350 + Math.random() * 500)
      return fn()
    })
    this.chain = run.catch(() => {})
    return run
  }

  async typing(jid: string) {
    try { await this.sock.sendPresenceUpdate('composing', jid) } catch {}
  }

  text(jid: string, text: string) {
    return this.enqueue(async () => {
      await this.typing(jid)
      return this.sock.sendMessage(jid, { text })
    })
  }

  /** Up to 3 quick-reply buttons. Falls back to a numbered list if the client can't render them. */
  buttons(jid: string, text: string, opts: Opt[], footer?: string) {
    return this.enqueue(async () => {
      try {
        await this.typing(jid)
        return await this.x.sendButton(jid, {
          text, footer,
          buttons: opts.slice(0, 3).map(o => ({ id: o.id, text: clip(o.title, 20) })),
        })
      } catch {
        return this.sock.sendMessage(jid, { text: numbered(text, opts) })
      }
    })
  }

  /** Single-select list (max 10 rows). */
  list(jid: string, o: { title?: string; text: string; button?: string; section?: string; footer?: string; options: Opt[] }) {
    return this.enqueue(async () => {
      try {
        await this.typing(jid)
        return await this.x.sendList(jid, {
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
      } catch {
        return this.sock.sendMessage(jid, { text: numbered(o.text, o.options) })
      }
    })
  }
}

function numbered(text: string, opts: Opt[]) {
  return `${text}\n\n` + opts.map((o, i) => `*${i + 1}.* ${o.title}${o.desc ? ` — ${o.desc}` : ''}`).join('\n') + '\n\n_Reply with a number._'
}
