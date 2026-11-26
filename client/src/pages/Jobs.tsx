import { useState } from 'react'
import { Check, Star, X, Trash2 } from 'lucide-react'
import { api, date } from '../api'
import { Badge, PageHead, Table, Tabs, useLoad } from '../components/ui'

const STATUSES = ['all', 'pending', 'active', 'closed', 'expired', 'rejected']

export default function Jobs() {
  const [status, setStatus] = useState('all')
  const { data, reload } = useLoad<any[]>(() => api('/jobs' + (status === 'all' ? '' : `?status=${status}`)), [status])
  const patch = async (id: string, body: any) => { await api(`/jobs/${id}`, { method: 'PATCH', body }); reload() }
  return (
    <>
      <PageHead title="Jobs" hint="Approve new posts when moderation is on, feature standout jobs, and review anything people have reported." />
      <Tabs tabs={STATUSES} value={status} onChange={setStatus} />
      <Table rows={data || []} empty="No jobs in this view." cols={[
        { head: 'Job', render: j => <div><div className="font-medium">{j.title} <span className="text-muted">J{j.ref_no}</span></div><div className="text-xs text-muted">{j.company} · {j.category || 'No field'}</div></div> },
        { head: 'Where', render: j => <span>{j.location || '—'}<div className="text-xs text-muted">{j.job_type}</div></span> },
        { head: 'Status', render: j => <Badge>{j.status}</Badge> },
        { head: 'Activity', render: j => <span className="text-xs text-muted">{j.views} views · {j.applications} applicants{j.reports ? <b className="text-danger"> · {j.reports} reports</b> : null}</span> },
        { head: 'Posted', render: j => date(j.created_at) },
        { head: '', render: j => (
          <div className="flex justify-end gap-1">
            {j.status === 'pending' && <button title="Approve" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'active' })}><Check size={15} /></button>}
            {j.status === 'pending' && <button title="Reject" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'rejected' })}><X size={15} /></button>}
            {j.status === 'active' && <button title={j.featured ? 'Unfeature' : 'Feature'} className={`btn-ghost !px-2 ${j.featured ? 'text-amber' : ''}`} onClick={() => patch(j.id, { featured: !j.featured })}><Star size={15} /></button>}
            {j.status === 'active' && <button title="Close" className="btn-ghost !px-2" onClick={() => patch(j.id, { status: 'closed' })}>Close</button>}
            <button title="Delete" className="btn-danger !px-2" onClick={async () => { if (confirm('Delete this job and its applications?')) { await api(`/jobs/${j.id}`, { method: 'DELETE' }); reload() } }}><Trash2 size={15} /></button>
          </div>) },
      ]} />
    </>
  )
}
