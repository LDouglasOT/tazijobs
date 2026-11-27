import { useState } from 'react'
import { Check, Star, X, Trash2, Settings2, Plus } from 'lucide-react'
import { api, date, ugx } from '../api'
import { Badge, PageHead, Table, Tabs, Field, Modal, useLoad } from '../components/ui'

const STATUSES = ['all', 'pending', 'active', 'closed', 'expired', 'rejected']
const SKILLS = ['all', 'skilled', 'unskilled']

type Doc = { key: string; label: string; description?: string }

export default function Jobs() {
  const [status, setStatus] = useState('all')
  const [skill, setSkill] = useState('all')
  const { data, reload } = useLoad<any[]>(() => {
    const p = new URLSearchParams()
    if (status !== 'all') p.set('status', status)
    return api('/jobs' + (p.toString() ? `?${p}` : ''))
  }, [status])
  const [edit, setEdit] = useState<any>(null)
  const [creating, setCreating] = useState(false)

  const patch = async (id: string, body: any) => { await api(`/jobs/${id}`, { method: 'PATCH', body }); reload() }
  const openEdit = async (id: string) => { setEdit(await api(`/jobs/${id}`)) }

  const rows = (data || []).filter(j => skill === 'all' || (j.skill_level || 'skilled') === skill)

  return (
    <>
      <PageHead title="Jobs" hint="Approve posts, set the application fee, choose skilled/unskilled, and attach required documents. The fee is what a seeker pays to unlock and apply.">
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} className="mr-1" />New job</button>
      </PageHead>
      <div className="mb-4 flex flex-wrap gap-3">
        <Tabs tabs={STATUSES} value={status} onChange={setStatus} />
        <Tabs tabs={SKILLS} value={skill} onChange={setSkill} />
      </div>
      <Table rows={rows} empty="No jobs in this view." cols={[
        { head: 'Job', render: j => <div><div className="font-medium">{j.title} <span className="text-muted">J{j.ref_no}</span></div><div className="text-xs text-muted">{j.company} · {j.category || 'No field'} · {j.skill_level || 'skilled'}</div></div> },
        { head: 'Where', render: j => <span>{j.location || '—'}<div className="text-xs text-muted">{j.job_type}</div></span> },
        { head: 'Fee', render: j => ugx(j.application_fee || 0) },
        { head: 'Status', render: j => <Badge>{j.status}</Badge> },
        { head: 'Activity', render: j => <span className="text-xs text-muted">{j.views} views · {j.applications} applicants{j.reports ? <b className="text-danger"> · {j.reports} reports</b> : null}</span> },
        { head: 'Posted', render: j => date(j.created_at) },
        { head: '', render: j => (
          <div className="flex justify-end gap-1">
            <button title="Edit fee, skill, documents" className="btn-ghost !px-2" onClick={() => openEdit(j.id)}><Settings2 size={15} /></button>
            {j.status === 'pending' && <button title="Approve" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'active' })}><Check size={15} /></button>}
            {j.status === 'pending' && <button title="Reject" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'rejected' })}><X size={15} /></button>}
            {j.status === 'active' && <button title={j.featured ? 'Unfeature' : 'Feature'} className={`btn-ghost !px-2 ${j.featured ? 'text-amber' : ''}`} onClick={() => patch(j.id, { featured: !j.featured })}><Star size={15} /></button>}
            {j.status === 'active' && <button title="Close" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'closed' })}>Close</button>}
            <button title="Delete" className="btn-danger !px-2" onClick={async () => { if (confirm('Delete this job and its applications?')) { await api(`/jobs/${j.id}`, { method: 'DELETE' }); reload() } }}><Trash2 size={15} /></button>
          </div>) },
      ]} />

      {edit && <JobEditor job={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload() }} />}
      {creating && <NewJob onClose={() => setCreating(false)} onSaved={() => { setCreating(false); reload() }} />}
    </>
  )
}

function NewJob({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { data: categories } = useLoad<any[]>(() => api('/categories'))
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [location, setLocation] = useState('')
  const [jobType, setJobType] = useState('Full-time')
  const [salary, setSalary] = useState('')
  const [fee, setFee] = useState('0')
  const [skill, setSkill] = useState('skilled')
  const [docs, setDocs] = useState<Doc[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const addDoc = () => setDocs([...docs, { key: `doc_${docs.length + 1}`, label: '' }])
  const updateDoc = (i: number, patch: Partial<Doc>) => setDocs(docs.map((d, n) => n === i ? { ...d, ...patch } : d))
  const removeDoc = (i: number) => setDocs(docs.filter((_, n) => n !== i))

  const save = async () => {
    setSaving(true); setError('')
    try {
      await api('/jobs', {
        method: 'POST',
        body: {
          title, description,
          category_id: categoryId || null, location: location || null,
          job_type: jobType, salary: salary || null,
          application_fee: Number(fee || 0), skill_level: skill,
          required_documents: docs.filter(d => d.label.trim()),
        },
      })
      onSaved()
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  return (
    <Modal title="New job" onClose={onClose} size="lg">
      <div className="space-y-4">
        {error && <div className="rounded-lg bg-danger-soft text-danger p-3 text-sm">{error}</div>}
        <Field label="Job title"><input className="input w-full" value={title} onChange={e => setTitle(e.target.value)} disabled={saving} /></Field>
        <Field label="Description"><textarea className="input w-full" rows={3} value={description} onChange={e => setDescription(e.target.value)} disabled={saving} /></Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Field"><select className="input w-full" value={categoryId} onChange={e => setCategoryId(e.target.value)} disabled={saving}>
            <option value="">No field</option>
            {(categories || []).filter(c => !c.parent_id).map(c => <option key={c.id} value={c.id}>{c.emoji ? c.emoji + ' ' : ''}{c.name}</option>)}
          </select></Field>
          <Field label="Location"><input className="input w-full" value={location} onChange={e => setLocation(e.target.value)} disabled={saving} /></Field>
          <Field label="Job type"><select className="input w-full" value={jobType} onChange={e => setJobType(e.target.value)} disabled={saving}>
            {['Full-time', 'Part-time', 'Contract', 'Internship', 'Casual'].map(t => <option key={t}>{t}</option>)}
          </select></Field>
          <Field label="Salary (optional)"><input className="input w-full" value={salary} onChange={e => setSalary(e.target.value)} disabled={saving} /></Field>
          <Field label="Application fee (UGX)" hint="0 = free."><input type="number" min="0" className="input w-full" value={fee} onChange={e => setFee(e.target.value)} disabled={saving} /></Field>
          <Field label="Skill level"><select className="input w-full" value={skill} onChange={e => setSkill(e.target.value)} disabled={saving}>
            <option value="skilled">Skilled</option><option value="unskilled">Unskilled / casual</option>
          </select></Field>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Required documents (optional)</span>
            <button onClick={addDoc} className="btn-ghost !px-2 text-brand"><Plus size={15} className="mr-1" />Add document</button>
          </div>
          {docs.length === 0 && <p className="text-xs text-muted">None. Seekers will simply confirm they have each item you add.</p>}
          <div className="space-y-2">
            {docs.map((d, i) => (
              <div key={i} className="rounded-lg border border-line p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input className="input" placeholder="Label (e.g. CV)" value={d.label} onChange={e => updateDoc(i, { label: e.target.value })} disabled={saving} />
                  <input className="input" placeholder="Description (optional)" value={d.description || ''} onChange={e => updateDoc(i, { description: e.target.value })} disabled={saving} />
                  <button className="btn-danger !px-2" onClick={() => removeDoc(i)} disabled={saving}><Trash2 size={15} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className="btn-secondary" disabled={saving}>Cancel</button>
          <button onClick={save} className="btn-primary" disabled={saving}>{saving ? 'Posting…' : 'Post job'}</button>
        </div>
      </div>
    </Modal>
  )
}

function JobEditor({ job, onClose, onSaved }: { job: any; onClose: () => void; onSaved: () => void }) {
  const [fee, setFee] = useState(String(job.application_fee ?? 0))
  const [skill, setSkill] = useState(job.skill_level || 'skilled')
  const [preview, setPreview] = useState(job.preview_summary || '')
  const [docs, setDocs] = useState<Doc[]>(job.required_documents || [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const addDoc = () => setDocs([...docs, { key: `doc_${docs.length + 1}`, label: '' }])
  const updateDoc = (i: number, patch: Partial<Doc>) => setDocs(docs.map((d, n) => n === i ? { ...d, ...patch } : d))
  const removeDoc = (i: number) => setDocs(docs.filter((_, n) => n !== i))

  const save = async () => {
    setSaving(true); setError('')
    try {
      await api(`/jobs/${job.id}`, {
        method: 'PATCH',
        body: {
          application_fee: Number(fee || 0),
          skill_level: skill,
          preview_summary: preview || null,
          required_documents: docs.filter(d => d.label.trim()),
        },
      })
      onSaved()
    } catch (e: any) { setError(e.message) } finally { setSaving(false) }
  }

  return (
    <Modal title={`Edit job — ${job.title}`} onClose={onClose} size="lg">
      <div className="space-y-4">
        {error && <div className="rounded-lg bg-danger-soft text-danger p-3 text-sm">{error}</div>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Application fee (UGX)" hint="What a seeker pays to unlock & apply. 0 = free.">
            <input type="number" min="0" className="input w-full" value={fee} onChange={e => setFee(e.target.value)} disabled={saving} />
          </Field>
          <Field label="Skill level">
            <select className="input w-full" value={skill} onChange={e => setSkill(e.target.value)} disabled={saving}>
              <option value="skilled">Skilled</option>
              <option value="unskilled">Unskilled / casual</option>
            </select>
          </Field>
        </div>
        <Field label="Limited preview text" hint="Shown to seekers before they pay. Keep it short.">
          <textarea className="input w-full" rows={2} value={preview} onChange={e => setPreview(e.target.value)} disabled={saving} />
        </Field>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Required documents</span>
            <button onClick={addDoc} className="btn-ghost !px-2 text-brand"><Plus size={15} className="mr-1" />Add document</button>
          </div>
          {docs.length === 0 && <p className="text-xs text-muted">No documents required. Seekers apply without uploading anything.</p>}
          <div className="space-y-2">
            {docs.map((d, i) => (
              <div key={i} className="rounded-lg border border-line p-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input className="input" placeholder="Label (e.g. CV)" value={d.label} onChange={e => updateDoc(i, { label: e.target.value })} disabled={saving} />
                  <input className="input" placeholder="Description (optional)" value={d.description || ''} onChange={e => updateDoc(i, { description: e.target.value })} disabled={saving} />
                  <button className="btn-danger !px-2" onClick={() => removeDoc(i)} disabled={saving}><Trash2 size={15} /></button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button onClick={onClose} className="btn-secondary" disabled={saving}>Cancel</button>
          <button onClick={save} className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </div>
    </Modal>
  )
}