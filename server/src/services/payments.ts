import { q, one, getSettings } from '../db.js'
import { collect, status as marzStatus, marzConfigured } from './marzpay.js'
import { push } from './notify.js'
import { publishJob } from './jobsvc.js'
import { dmy, ugx } from './fmt.js'

export async function startPayment(o: { userId: string; phone: string; purpose: 'profile_subscription' | 'job_posting' | 'application_fee'; refId?: string; amount: number; msisdn: string; sessionId: string }) {
  const p = await one(
    `INSERT INTO payments(user_id, purpose, ref_id, session_id, amount, msisdn) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
    [o.userId, o.purpose, o.refId || null, o.sessionId, o.amount, o.msisdn])
  const description = o.purpose === 'profile_subscription' ? 'Job seeker profile - 1 month'
    : o.purpose === 'application_fee' ? 'Job application fee' : 'Job posting fee'

  if (!marzConfigured()) {
    // Local development: no keys set, so pretend the customer approves after a few seconds.
    console.warn('[payments] MarzPay keys missing - simulating a successful payment')
    setTimeout(() => settle(p.id, 'success', { mock: true }), 8000)
    return p
  }
  try {
    const r = await collect({ amount: o.amount, msisdn: o.msisdn, reference: p.id, description })
    await q('UPDATE payments SET provider_ref=$2, raw=$3 WHERE id=$1', [p.id, r.providerRef, JSON.stringify(r.raw)])
  } catch (e: any) {
    await settle(p.id, 'failed', { error: e.message })
    throw e
  }
  return p
}

/** Idempotent: only the first transition away from "pending" does anything. */
export async function settle(paymentId: string, outcome: 'success' | 'failed', raw?: any) {
  const p = await one(
    `UPDATE payments SET status=$2, paid_at=CASE WHEN $2='success' THEN now() END, raw=COALESCE($3::jsonb, raw)
     WHERE id=$1 AND status='pending' RETURNING *`,
    [paymentId, outcome, raw ? JSON.stringify(raw) : null])
  if (!p) return null
  const u = await one('SELECT phone FROM users WHERE id=$1', [p.user_id])

  if (outcome === 'failed') {
    await push(u.phone, `❌ The ${ugx(p.amount)} payment didn't go through. No money was taken. You can try again any time.`, [{ id: 'pay:retry', title: 'Try again' }, { id: 'nav:menu', title: 'Menu' }])
    return p
  }
  if (p.purpose === 'profile_subscription') {
    const s = await getSettings()
    const row = await one(
      `UPDATE seeker_profiles SET subscription_expires_at = GREATEST(COALESCE(subscription_expires_at, now()), now()) + ($2 || ' days')::interval, is_visible = true
       WHERE user_id=$1 RETURNING subscription_expires_at`, [p.user_id, String(s.seeker_period_days)])
    await push(u.phone, `✅ *Payment received — ${ugx(p.amount)}*\nYour profile is live until *${dmy(row?.subscription_expires_at)}*. Employers can now find and invite you, and you can apply to jobs.`, [
      { id: 'nav:search', title: 'Find jobs' }, { id: 'nav:menu', title: 'Menu' }])
  } else if (p.purpose === 'job_posting' && p.ref_id) {
    const status = await publishJob(p.ref_id)
    await push(u.phone, status === 'active' ? `✅ *Payment received.* Your job is now live!` : `✅ *Payment received.* Your job is awaiting admin approval and will go live shortly.`, [{ id: 'nav:menu', title: 'Menu' }])
  } else if (p.purpose === 'application_fee' && p.ref_id) {
    // Unlock the job for this seeker and create the application, then ask for documents.
    await one(
      `INSERT INTO applications(job_id, seeker_id, fee_paid, unlocked_at)
       VALUES($1,$2,true, now()) ON CONFLICT (job_id, seeker_id)
       DO UPDATE SET fee_paid=true, unlocked_at=now() RETURNING id`, [p.ref_id, p.user_id])
    const j = await one('SELECT title, required_documents FROM jobs WHERE id=$1', [p.ref_id])
    const docs = (j?.required_documents as any[]) || []
    const docLines = docs.map((d, i) => `${i + 1}. ${d.label}`).join('\n')
    await push(u.phone,
      `✅ *Payment received — ${ugx(p.amount)}*\nFull details for *${j?.title || 'the job'}* are now unlocked.${docs.length ? `\n\n📎 Please send these documents:\n${docLines}` : ''}`,
      [{ id: `job:${p.ref_id}`, title: '📨 View & apply' }, { id: 'nav:menu', title: 'Menu' }])
  }
  return p
}

/** Safety net for missed webhooks: poll MarzPay for payments still pending. */
export async function reconcile() {
  const rows = await q(`SELECT * FROM payments WHERE status='pending' AND provider_ref IS NOT NULL AND provider_ref <> '' AND created_at > now() - interval '30 minutes' AND created_at < now() - interval '20 seconds'`)
  for (const p of rows) {
    try {
      const s = await marzStatus(p.provider_ref)
      if (s !== 'pending') await settle(p.id, s)
    } catch {}
  }
  await q(`UPDATE payments SET status='failed' WHERE status='pending' AND created_at < now() - interval '30 minutes'`)
}
