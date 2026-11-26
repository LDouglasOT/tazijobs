import { FormEvent, useState } from 'react'
import { Send } from 'lucide-react'
import { api, date } from '../api'
import { Field, PageHead, Table, useLoad } from '../components/ui'

export default function Broadcast() {
  const { data, reload } = useLoad<any[]>(() => api('/broadcasts'))
  const [audience, setAudience] = useState('seekers')
  const [message, setMessage] = useState('')
  const [note, setNote] = useState('')
  async function send(e: FormEvent) {
    e.preventDefault()
    if (!confirm('Send this message now?')) return
    try { const r = await api('/broadcasts', { method: 'POST', body: { audience, message } }); setNote(`Queued for ${r.queued} people. Messages go out slowly to protect your numbers.`); setMessage(''); reload() }
    catch (err: any) { setNote(err.message) }
  }
  return (
    <>
      <PageHead title="Broadcast" hint="Announce something to everyone on a list. People who sent STOP are skipped, and every message includes how to opt out." />
      <form onSubmit={send} className="panel mb-6 max-w-2xl p-5">
        <Field label="Send to"><select className="input" value={audience} onChange={e => setAudience(e.target.value)}><option value="seekers">Job seekers</option><option value="employers">Employers</option><option value="all">Everyone</option></select></Field>
        <Field label="Message" hint={`${message.length}/1000 characters. WhatsApp bold: *like this*.`}><textarea className="input min-h-32" maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} required /></Field>
        {note && <p className="mb-3 text-sm text-brand">{note}</p>}
        <button className="btn-primary"><Send size={15} />Send broadcast</button>
      </form>
      <Table rows={data || []} empty="No broadcasts sent yet." cols={[
        { head: 'Audience', render: b => b.audience }, { head: 'Message', render: b => <span className="line-clamp-2 max-w-md">{b.message}</span> },
        { head: 'People', render: b => b.recipients }, { head: 'Sent', render: b => date(b.created_at) },
      ]} />
    </>
  )
}
