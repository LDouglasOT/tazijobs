import { api, date } from '../api'
import { PageHead, useLoad, Table, Col } from '../components/ui'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'

const statusColors: Record<string, string> = {
  applied: 'bg-blue-100 text-blue-700',
  screening: 'bg-yellow-100 text-yellow-700',
  shortlisted: 'bg-purple-100 text-purple-700',
  interview_scheduled: 'bg-indigo-100 text-indigo-700',
  interview_completed: 'bg-pink-100 text-pink-700',
  offer_extended: 'bg-emerald-100 text-emerald-700',
  offer_accepted: 'bg-green-100 text-green-700',
  documents_pending: 'bg-orange-100 text-orange-700',
  medical_pending: 'bg-rose-100 text-rose-700',
  medical_cleared: 'bg-teal-100 text-teal-700',
  visa_processing: 'bg-amber-100 text-amber-700',
  visa_issued: 'bg-lime-100 text-lime-700',
  deployed: 'bg-sky-100 text-sky-700',
  completed: 'bg-gray-100 text-gray-700',
  rejected: 'bg-red-100 text-red-700',
  withdrawn: 'bg-slate-100 text-slate-700',
}

const statusLabels: Record<string, string> = {
  applied: 'Applied',
  screening: 'Screening',
  shortlisted: 'Shortlisted',
  interview_scheduled: 'Interview Scheduled',
  interview_completed: 'Interview Completed',
  offer_extended: 'Offer Extended',
  offer_accepted: 'Offer Accepted',
  documents_pending: 'Documents Pending',
  medical_pending: 'Medical Pending',
  medical_cleared: 'Medical Cleared',
  visa_processing: 'Visa Processing',
  visa_issued: 'Visa Issued',
  deployed: 'Deployed',
  completed: 'Completed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}

interface Application {
  id: string
  ref_code: string
  full_name: string
  region: string
  skill_category: string
  status_key: string
  priority: string
  assigned_recruiter: string | null
  applied_at: string
}

export default function CompanyApplications() {
  const [filters, setFilters] = useState({ statusKey: '', search: '' })
  
  const { data, error, reload } = useLoad(
    async () => api(`/overseas/company/applications?statusKey=${filters.statusKey}&limit=50`),
    [filters]
  )
  
  if (error) return <p className="text-danger">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>
  
  const cols: Col<Application>[] = [
    { head: 'ID', render: (v) => <span className="font-mono text-xs">{v.id.slice(0, 8)}…</span> },
    { head: 'Candidate Ref', render: (v) => <span className="font-mono text-sm">{v.ref_code}</span> },
    { head: 'Candidate', render: (v) => v.full_name },
    { head: 'Region', render: (v) => <span className="capitalize">{v.region}</span> },
    { head: 'Category', render: (v) => <span className="capitalize">{v.skill_category}</span> },
    { 
      head: 'Status', 
      render: (v) => (
        <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${statusColors[v.status_key] || 'bg-gray-100 text-gray-700'}`}>
          {statusLabels[v.status_key] || v.status_key}
        </span>
      ) 
    },
    { head: 'Priority', render: (v) => (
      <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
        v.priority === 'urgent' ? 'bg-red-100 text-red-700' :
        v.priority === 'high' ? 'bg-orange-100 text-orange-700' :
        v.priority === 'normal' ? 'bg-blue-100 text-blue-700' :
        'bg-gray-100 text-gray-700'
      }`}>
        {v.priority}
      </span>
    )},
    { head: 'Recruiter', render: (v) => v.assigned_recruiter || '—' },
    { head: 'Applied', render: (v) => date(v.applied_at) },
    { 
      head: 'Actions', 
      render: (v) => (
        <div className="flex items-center gap-2">
          <NavLink to={`/company/applications/${v.id}`} className="btn-secondary btn-sm">View</NavLink>
        </div>
      ) 
    },
  ]
  
  return (
    <>
      <PageHead title="Applications" hint="Track and manage candidate applications." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <select
          value={filters.statusKey}
          onChange={e => setFilters({ ...filters, statusKey: e.target.value })}
          className="input w-auto min-w-[200px]"
        >
          <option value="">All Statuses</option>
          {Object.entries(statusLabels).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search by candidate name, ref…"
          value={filters.search}
          onChange={e => setFilters({ ...filters, search: e.target.value })}
          className="input flex-1 min-w-[250px]"
        />
      </div>
      
      <Table rows={data} cols={cols} empty="No applications found" />
    </>
  )
}