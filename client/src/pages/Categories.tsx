import { FormEvent, useMemo, useState } from 'react'
import { ChevronRight, Plus, Pencil, Trash2 } from 'lucide-react'
import { api } from '../api'
import { Field, Modal, PageHead, useLoad } from '../components/ui'

interface Cat { id: number; parent_id: number | null; name: string; emoji: string | null; is_active: boolean }
interface FF { id?: number; category_id: number | null; key: string; label: string; prompt: string | null; type: string; options: string[]; required: boolean; position: number; is_active: boolean }

export default function Categories() {
  const cats = useLoad<Cat[]>(() => api('/categories'))
  const fields = useLoad<FF[]>(() => api('/form-fields'))
  const [sel, setSel] = useState<number | null>(null)      // null = questions asked for every job
  const [open, setOpen] = useState<Record<number, boolean>>({})
  const [catModal, setCatModal] = useState<{ parent: number | null; edit?: Cat } | null>(null)
  const [ffModal, setFfModal] = useState<FF | null>(null)

  const kids = useMemo(() => {
    const m: Record<string, Cat[]> = {}
    for (const c of cats.data || []) (m[String(c.parent_id)] ||= []).push(c)
    return m
  }, [cats.data])
  const current = (cats.data || []).find(c => c.id === sel)
  const shown = (fields.data || []).filter(f => f.category_id === sel)

  const Node = ({ c, depth }: { c: Cat; depth: number }) => {
    const children = kids[String(c.id)] || []
    return (
      <div>
        <div className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${sel === c.id ? 'bg-brand-soft font-medium' : 'hover:bg-canvas'} ${c.is_active ? '' : 'opacity-50'}`} style={{ paddingLeft: 8 + depth * 16 }}>
          <button aria-label="Expand" className="p-0.5" onClick={() => setOpen({ ...open, [c.id]: !open[c.id] })}><ChevronRight size={14} className={`transition-transform ${open[c.id] ? 'rotate-90' : ''} ${children.length ? '' : 'opacity-20'}`} /></button>
          <button className="flex-1 truncate text-left" onClick={() => setSel(c.id)}>{c.emoji} {c.name}</button>
          <span className="hidden gap-0.5 group-hover:flex">
            <button title="Add sub-field" className="p-1" onClick={() => setCatModal({ parent: c.id })}><Plus size={14} /></button>
            <button title="Edit" className="p-1" onClick={() => setCatModal({ parent: c.parent_id, edit: c })}><Pencil size={13} /></button>
            <button title="Delete" className="p-1 text-danger" onClick={async () => { if (confirm(`Delete “${c.name}” and everything under it?`)) { await api(`/categories/${c.id}`, { method: 'DELETE' }); if (sel === c.id) setSel(null); cats.reload(); fields.reload() } }}><Trash2 size={13} /></button>
          </span>
        </div>
        {open[c.id] && children.map(k => <Node key={k.id} c={k} depth={depth + 1} />)}
      </div>
    )
  }

  async function saveCat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body = { name: String(f.get('name')), emoji: String(f.get('emoji') || '') || null, parent_id: catModal!.parent }
    if (catModal!.edit) await api(`/categories/${catModal!.edit.id}`, { method: 'PUT', body: { ...body, is_active: f.get('active') === 'on' } })
    else await api('/categories', { method: 'POST', body })
    setCatModal(null); cats.reload()
  }
  async function saveField(e: FormEvent) {
    e.preventDefault()
    const ff = ffModal!
    const body = { ...ff, options: ff.options.filter(Boolean) }
    if (ff.id) await api(`/form-fields/${ff.id}`, { method: 'PUT', body }); else await api('/form-fields', { method: 'POST', body })
    setFfModal(null); fields.reload()
  }

  return (
    <>
      <PageHead title="Fields & forms" hint="Fields and sub-fields can go as deep as you like. Each one can ask its own extra questions when an employer posts a job under it.">
        <button className="btn-primary" onClick={() => setCatModal({ parent: null })}><Plus size={15} />New field</button>
      </PageHead>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="panel p-2">
          <button className={`mb-1 w-full rounded-lg px-3 py-2 text-left text-sm ${sel === null ? 'bg-brand-soft font-medium' : 'hover:bg-canvas'}`} onClick={() => setSel(null)}>Questions for every job</button>
          <div className="my-1 border-t border-line" />
          {(kids['null'] || []).map(c => <Node key={c.id} c={c} depth={0} />)}
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div><h2 className="text-lg font-bold">{current ? `${current.emoji || ''} ${current.name}` : 'Questions for every job'}</h2>
              <p className="text-sm text-muted">{current ? 'Also asked for every sub-field underneath.' : 'Asked first, whatever field the job is in.'}</p></div>
            <button className="btn-ghost" onClick={() => setFfModal({ category_id: sel, key: '', label: '', prompt: '', type: 'text', options: [], required: true, position: 100, is_active: true })}><Plus size={15} />Add question</button>
          </div>
          <div className="panel divide-y divide-line">
            {shown.length ? shown.map(f => (
              <div key={f.id} className={`flex items-center gap-3 p-4 ${f.is_active ? '' : 'opacity-50'}`}>
                <div className="flex-1"><div className="font-medium">{f.label} <span className="text-xs font-normal text-muted">{f.type}{f.required ? '' : ' · optional'}</span></div>
                  <div className="text-sm text-muted">{f.prompt}{f.options?.length ? ` — ${f.options.join(', ')}` : ''}</div></div>
                <button className="btn-ghost !px-2" onClick={() => setFfModal(f)}><Pencil size={14} /></button>
                <button className="btn-danger !px-2" onClick={async () => { if (confirm('Delete this question?')) { await api(`/form-fields/${f.id}`, { method: 'DELETE' }); fields.reload() } }}><Trash2 size={14} /></button>
              </div>
            )) : <p className="p-8 text-center text-sm text-muted">No extra questions here yet.</p>}
          </div>
        </div>
      </div>

      {catModal && (
        <Modal title={catModal.edit ? 'Edit field' : catModal.parent ? 'New sub-field' : 'New field'} onClose={() => setCatModal(null)}>
          <form onSubmit={saveCat}>
            <Field label="Name"><input name="name" className="input" defaultValue={catModal.edit?.name} required autoFocus /></Field>
            <Field label="Emoji (optional)"><input name="emoji" className="input" maxLength={4} defaultValue={catModal.edit?.emoji || ''} /></Field>
            {catModal.edit && <label className="mb-4 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={catModal.edit.is_active} />Show in the bot</label>}
            <button className="btn-primary">Save</button>
          </form>
        </Modal>
      )}
      {ffModal && (
        <Modal title={ffModal.id ? 'Edit question' : 'New question'} onClose={() => setFfModal(null)}>
          <form onSubmit={saveField}>
            <Field label="Label" hint="Shown to employers in the job summary."><input className="input" value={ffModal.label} onChange={e => setFfModal({ ...ffModal, label: e.target.value, key: ffModal.id ? ffModal.key : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') })} required autoFocus /></Field>
            <Field label="What the bot asks"><input className="input" value={ffModal.prompt || ''} onChange={e => setFfModal({ ...ffModal, prompt: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Answer type"><select className="input" value={ffModal.type} onChange={e => setFfModal({ ...ffModal, type: e.target.value })}>
                <option value="text">Text</option><option value="number">Number</option><option value="date">Date</option><option value="choice">Pick one</option><option value="multichoice">Pick several</option></select></Field>
              <Field label="Order" hint="Lower comes first."><input className="input" type="number" value={ffModal.position} onChange={e => setFfModal({ ...ffModal, position: Number(e.target.value) })} /></Field>
            </div>
            {['choice', 'multichoice'].includes(ffModal.type) && <Field label="Choices" hint="Separate with commas."><input className="input" value={ffModal.options.join(', ')} onChange={e => setFfModal({ ...ffModal, options: e.target.value.split(',').map(s => s.trim()) })} /></Field>}
            <div className="mb-4 flex gap-6 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={ffModal.required} onChange={e => setFfModal({ ...ffModal, required: e.target.checked })} />Required</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={ffModal.is_active} onChange={e => setFfModal({ ...ffModal, is_active: e.target.checked })} />Show in the bot</label>
            </div>
            <button className="btn-primary">Save question</button>
          </form>
        </Modal>
      )}
    </>
  )
}
