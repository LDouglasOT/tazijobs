import { config } from '../config.js'

const auth = () => 'Basic ' + Buffer.from(`${config.marz.key}:${config.marz.secret}`).toString('base64')
export const marzConfigured = () => !!(config.marz.key && config.marz.secret)

/**
 * MarzPay mobile-money collection.
 * NOTE: endpoint paths and response fields below follow MarzPay's public SDKs; confirm them against
 * https://wallet.wearemarz.com/documentation before going live (everything is isolated in this file).
 */
export async function collect(o: { amount: number; msisdn: string; reference: string; description: string }) {
  const res = await fetch(`${config.marz.base}/collect-money`, {
    method: 'POST',
    headers: { Authorization: auth(), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      amount: o.amount,
      phone_number: `+${o.msisdn}`,
      country: 'UG',
      reference: o.reference,
      description: o.description,
      callback_url: `${config.publicUrl}/api/webhooks/marzpay`,
    }),
  })
  const body: any = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.message || `MarzPay error ${res.status}`)
  const d = body.data || body
  return { providerRef: String(d?.transaction?.uuid || d?.uuid || d?.id || ''), raw: body }
}

export async function status(providerRef: string): Promise<'success' | 'failed' | 'pending'> {
  const res = await fetch(`${config.marz.base}/collect-money/${providerRef}`, { headers: { Authorization: auth(), Accept: 'application/json' } })
  const body: any = await res.json().catch(() => ({}))
  return mapStatus(body?.data?.transaction?.status ?? body?.data?.status ?? body?.status)
}

export function mapStatus(s: any): 'success' | 'failed' | 'pending' {
  const v = String(s || '').toLowerCase()
  if (['success', 'successful', 'completed', 'paid'].includes(v)) return 'success'
  if (['failed', 'cancelled', 'canceled', 'rejected', 'expired', 'declined'].includes(v)) return 'failed'
  return 'pending'
}

export function parseWebhook(body: any) {
  const t = body?.data?.transaction ?? body?.data ?? body ?? {}
  return { reference: String(t.reference ?? body?.reference ?? ''), status: mapStatus(t.status ?? body?.status), providerRef: String(t.uuid ?? t.id ?? '') }
}
