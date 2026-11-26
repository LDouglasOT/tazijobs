import { manager } from '../whatsapp/manager.js'
import type { Opt } from '../whatsapp/wa.js'

/** Push a message to a user's WhatsApp from whichever linked number can reach them. */
export async function push(phone: string, text: string, buttons?: Opt[]) {
  const t = await manager.socketFor(phone)
  if (!t) return false
  try {
    if (buttons?.length) await t.wa.buttons(t.jid, text, buttons)
    else await t.wa.text(t.jid, text)
    return true
  } catch { return false }
}
