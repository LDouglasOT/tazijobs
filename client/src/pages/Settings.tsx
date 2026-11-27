import { FormEvent, useEffect, useState } from 'react'
import { api } from '../api'
import { Field, PageHead } from '../components/ui'

export default function Settings() {
  const [s, setS] = useState<any>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { api('/settings').then(setS) }, [])
  if (!s) return <p className="text-muted">Loading…</p>
  const num = (k: string) => (e: any) => setS({ ...s, [k]: Number(e.target.value) })
  async function save(e: FormEvent) { e.preventDefault(); try { setS(await api('/settings', { method: 'PUT', body: s })); setMsg('Saved.') } catch (err: any) { setMsg(err.message) } }
  return (
    <>
      <PageHead title="Settings" hint="Prices, limits and moderation. Changes apply to the next WhatsApp conversation." />
      <form onSubmit={save} className="panel max-w-2xl p-6">
        <Field label="Brand name shown in the bot"><input className="input" value={s.brand} onChange={e => setS({ ...s, brand: e.target.value })} /></Field>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <Field label="Profile fee (UGX)" hint="Charged to job seekers. Capped at 10,000."><input className="input" type="number" min={0} max={10000} value={s.seeker_fee} onChange={num('seeker_fee')} /></Field>
          <Field label="Profile length (days)"><input className="input" type="number" min={1} value={s.seeker_period_days} onChange={num('seeker_period_days')} /></Field>
          <Field label="Job posting fee (UGX)" hint="0 makes posting free for employers."><input className="input" type="number" min={0} value={s.job_post_fee} onChange={num('job_post_fee')} /></Field>
          <Field label="Job stays live (days)"><input className="input" type="number" min={1} value={s.job_duration_days} onChange={num('job_duration_days')} /></Field>
          <Field label="Open jobs per employer"><input className="input" type="number" min={1} value={s.max_active_jobs} onChange={num('max_active_jobs')} /></Field>
          <Field label="Invitations per employer per day"><input className="input" type="number" min={1} value={s.invites_per_day} onChange={num('invites_per_day')} /></Field>
          <Field label="Max people alerted per new job" hint="Keeps numbers safe from spam flags."><input className="input" type="number" min={0} value={s.alert_max_recipients} onChange={num('alert_max_recipients')} /></Field>
        </div>
        <Field label="Admin callback WhatsApp numbers" hint="Comma-separated numbers (e.g. 0772123456, 0701234567). These receive a WhatsApp message whenever someone requests a callback."><input className="input" value={s.admin_callback_numbers || ''} onChange={e => setS({ ...s, admin_callback_numbers: e.target.value })} /></Field>
        <label className="mb-5 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={s.require_moderation} onChange={e => setS({ ...s, require_moderation: e.target.checked })} />
          <span><b>Approve jobs before they go live</b><br /><span className="text-muted">New jobs wait on the Jobs page until you approve them.</span></span></label>
        <div className="flex items-center gap-3"><button className="btn-primary">Save settings</button>{msg && <span className="text-sm text-muted">{msg}</span>}</div>
      </form>
    </>
  )
}
