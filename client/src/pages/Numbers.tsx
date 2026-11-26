import { FormEvent, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Plus, RefreshCw, Trash2, LogOut } from 'lucide-react'
import { api, getSocket, date } from '../api'
import { Badge, PageHead, useLoad } from '../components/ui'

interface Session { id: string; label: string; phone: string | null; status: string; connected_at: string | null }

export default function Numbers() {
  const { data, reload, setData } = useLoad<Session[]>(() => api('/sessions'))
  const [qrs, setQrs] = useState<Record<string, string>>({})
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [label, setLabel] = useState('')
  const [pairFor, setPairFor] = useState<string | null>(null)
  const [pairPhone, setPairPhone] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const s = getSocket()
    const onUpdate = (e: any) => { setData(d => (d || []).map(x => (x.id === e.id ? { ...x, status: e.status, phone: e.phone ?? x.phone } : x))); if (e.status === 'connected') setQrs(q => ({ ...q, [e.id]: '' })) }
    const onQr = (e: any) => setQrs(q => ({ ...q, [e.id]: e.qr }))
    const onPair = (e: any) => setCodes(c => ({ ...c, [e.id]: e.code }))
    s.on('session:update', onUpdate); s.on('session:qr', onQr); s.on('session:pairing', onPair)
    return () => { s.off('session:update', onUpdate); s.off('session:qr', onQr); s.off('session:pairing', onPair) }
  }, [])
  useEffect(() => { (data || []).filter(s => s.status === 'qr').forEach(s => api(`/sessions/${s.id}/qr`).then(r => r.qr && setQrs(q => ({ ...q, [s.id]: r.qr })))) }, [data?.length])

  const act = async (fn: () => Promise<any>) => { setError(''); try { await fn(); await reload() } catch (e: any) { setError(e.message) } }
  const add = (e: FormEvent) => { e.preventDefault(); if (!label.trim()) return; act(async () => { await api('/sessions', { method: 'POST', body: { label } }); setLabel('') }) }

  return (
    <>
      <PageHead title="WhatsApp numbers" hint="Link as many numbers as you need. Each one runs the same job bot, and conversations stay with the number the person messaged." />
      <form onSubmit={add} className="panel mb-6 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-56 flex-1"><label className="label" htmlFor="lbl">Name for this number</label>
          <input id="lbl" className="input" placeholder="e.g. Kampala main line" value={label} onChange={e => setLabel(e.target.value)} /></div>
        <button className="btn-primary"><Plus size={16} />Add number</button>
      </form>
      {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
      <div className="grid gap-4">
        {(data || []).map(s => {
          const needsLink = ['created', 'qr', 'pairing', 'logged_out', 'connecting'].includes(s.status)
          return (
            <div key={s.id} className="panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-3"><h2 className="text-lg font-bold">{s.label}</h2><Badge>{s.status}</Badge></div>
                  <p className="mt-1 text-sm text-muted">{s.phone ? `+${s.phone}` : 'Not linked yet'}{s.connected_at ? ` · linked ${date(s.connected_at)}` : ''}</p>
                </div>
                <div className="flex gap-2">
                  {s.status !== 'connected' && <button className="btn-ghost" onClick={() => act(() => api(`/sessions/${s.id}/start`, { method: 'POST' }))}><RefreshCw size={15} />Show new QR</button>}
                  {s.status === 'connected' && <button className="btn-ghost" onClick={() => confirm('Log this number out of WhatsApp?') && act(() => api(`/sessions/${s.id}/logout`, { method: 'POST' }))}><LogOut size={15} />Unlink</button>}
                  <button aria-label="Remove number" className="btn-danger" onClick={() => confirm('Remove this number?') && act(() => api(`/sessions/${s.id}`, { method: 'DELETE' }))}><Trash2 size={15} /></button>
                </div>
              </div>
              {needsLink && (
                <div className="mt-5 grid gap-6 border-t border-line pt-5 md:grid-cols-[220px_1fr]">
                  <div className="grid h-[220px] w-[220px] place-items-center rounded-xl border border-line bg-white p-3">
                    {qrs[s.id] ? <QRCodeSVG value={qrs[s.id]} size={190} /> : <span className="px-4 text-center text-sm text-muted">{s.status === 'logged_out' ? 'Logged out. Choose “Show new QR”.' : 'Preparing QR code…'}</span>}
                  </div>
                  <div className="text-sm">
                    <p className="mb-2 font-medium">Scan with the phone you want to use</p>
                    <ol className="list-decimal space-y-1 pl-5 text-muted">
                      <li>Open WhatsApp, then <b className="text-ink">Settings → Linked devices</b>.</li>
                      <li>Tap <b className="text-ink">Link a device</b> and scan this code.</li>
                      <li>Keep the phone online for the first minute while it syncs.</li>
                    </ol>
                    <p className="mt-4 text-muted">Camera not working? <button className="font-medium text-brand underline" onClick={() => setPairFor(pairFor === s.id ? null : s.id)}>Link with a code instead</button></p>
                    {pairFor === s.id && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input className="input max-w-56" placeholder="2567…" value={pairPhone} onChange={e => setPairPhone(e.target.value)} aria-label="Phone number to link" />
                        <button className="btn-primary" onClick={() => act(() => api(`/sessions/${s.id}/pair`, { method: 'POST', body: { phone: pairPhone } }))}>Get code</button>
                        {codes[s.id] && <div className="w-full font-display text-2xl font-bold tracking-widest">{codes[s.id]}</div>}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        {data && !data.length && <div className="panel p-10 text-center text-sm text-muted">No numbers yet. Add one above, then scan the QR code.</div>}
      </div>
    </>
  )
}
