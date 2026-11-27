import { useState } from 'react'
import { api, date, ugx } from '../api'
import { Badge, PageHead, Table, Field, Modal, useLoad } from '../components/ui'
import { UserPlus, Trash2, BarChart2, Loader2, AlertCircle } from 'lucide-react'

interface Operator {
  id: string
  name: string
  phone: string
  region: string | null
  status: 'active' | 'suspended'
  jobs: number
  active_jobs: number
  views: number
  applicants: number
  created_at: string
}

export default function Operators() {
  const { data, reload } = useLoad<Operator[]>(() => api('/operators'))
  const [showModal, setShowModal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', phone: '', region: '' })
  const [perf, setPerf] = useState<any>(null)

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(''); setLoading(true)
    try {
      await api('/operators', { method: 'POST', body: form })
      setShowModal(false)
      setForm({ name: '', phone: '', region: '' })
      reload()
    } catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this field operator? Their jobs stay but are unassigned.')) return
    try { await api(`/operators/${id}`, { method: 'DELETE' }); reload() } catch (e: any) { alert(e.message) }
  }

  const showPerf = async (id: string) => {
    try { setPerf(await api(`/operators/${id}/performance`)) } catch (e: any) { alert(e.message) }
  }

  return (
    <>
      <PageHead title="Field operators" hint="Phone-recognised operators post jobs straight from WhatsApp. Add their number here and they get a dedicated operator menu.">
        <button onClick={() => setShowModal(true)} className="btn-primary"><UserPlus className="w-4 h-4 mr-2" />Add operator</button>
      </PageHead>

      <Table rows={data || []} empty="No field operators yet. Add one to get started." cols={[
        { head: 'Operator', render: o => <div><div className="font-medium">{o.name}</div><div className="text-xs text-muted">+{o.phone}{o.region ? ` · ${o.region}` : ''}</div></div> },
        { head: 'Status', render: o => <Badge>{o.status}</Badge> },
        { head: 'Jobs', render: o => <span className="text-xs text-muted">{o.jobs} posted · {o.active_jobs} active</span> },
        { head: 'Reach', render: o => <span className="text-xs text-muted">{o.views} views · {o.applicants} applicants</span> },
        { head: 'Added', render: o => date(o.created_at) },
        { head: '', render: o => (
          <div className="flex justify-end gap-2">
            <button title="Performance" className="btn-ghost !px-2" onClick={() => showPerf(o.id)}><BarChart2 size={15} /></button>
            <button title="Remove" className="btn-danger !px-2" onClick={() => handleDelete(o.id)}><Trash2 size={15} /></button>
          </div>) },
      ]} />

      {showModal && (
        <Modal title="Add field operator" onClose={() => setShowModal(false)} size="md">
          <form onSubmit={handleAdd} className="space-y-4">
            {error && <div className="rounded-lg bg-danger-soft text-danger p-3 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</div>}
            <Field label="Full name"><input className="input w-full" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} disabled={loading} /></Field>
            <Field label="WhatsApp phone number" hint="The operator messages this number on WhatsApp to post jobs."><input className="input w-full" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="2567xxxxxxxx" disabled={loading} /></Field>
            <Field label="Region (optional)"><input className="input w-full" value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} disabled={loading} /></Field>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn-secondary" disabled={loading}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={loading}>{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4 mr-2" />}Add operator</button>
            </div>
          </form>
        </Modal>
      )}

      {perf && (
        <Modal title="Operator performance" onClose={() => setPerf(null)} size="md">
          <div className="grid grid-cols-2 gap-4">
            {[
              ['Jobs posted', perf.jobs], ['Active jobs', perf.active],
              ['Total views', perf.views], ['Applicants', perf.applicants],
              ['Paid applications', perf.paid], ['Hired', perf.hired],
            ].map(([label, val]) => (
              <div key={label as string} className="panel p-4">
                <div className="text-sm text-muted">{label}</div>
                <div className="font-display text-2xl font-bold text-brand">{val}</div>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}