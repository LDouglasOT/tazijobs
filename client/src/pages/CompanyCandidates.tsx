import { api, date } from '../api'
import { PageHead, useLoad, Table, Col } from '../components/ui'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Users, FileText, MessageSquare, ArrowRight, MoreHorizontal, AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react'

const stageLabels: Record<string, string> = {
  REGISTERED: 'Registered',
  PROFILE_COMPLETE: 'Profile Complete',
  DOCUMENTS_SUBMITTED: 'Documents Submitted',
  DOCUMENTS_VERIFIED: 'Documents Verified',
  PAYMENT_PENDING: 'Payment Pending',
  PAYMENT_COMPLETED: 'Payment Completed',
  INTERVIEW_SCHEDULED: 'Interview Scheduled',
  INTERVIEW_COMPLETED: 'Interview Completed',
  MEDICAL_PENDING: 'Medical Pending',
  MEDICAL_CLEARED: 'Medical Cleared',
  VISA_PROCESSING: 'Visa Processing',
  VISA_ISSUED: 'Visa Issued',
  DEPLOYED: 'Deployed',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
}

const stageColors: Record<string, string> = {
  REGISTERED: 'bg-gray-100 text-gray-700',
  PROFILE_COMPLETE: 'bg-blue-100 text-blue-700',
  DOCUMENTS_SUBMITTED: 'bg-yellow-100 text-yellow-700',
  DOCUMENTS_VERIFIED: 'bg-green-100 text-green-700',
  PAYMENT_PENDING: 'bg-orange-100 text-orange-700',
  PAYMENT_COMPLETED: 'bg-emerald-100 text-emerald-700',
  INTERVIEW_SCHEDULED: 'bg-purple-100 text-purple-700',
  INTERVIEW_COMPLETED: 'bg-indigo-100 text-indigo-700',
  MEDICAL_PENDING: 'bg-rose-100 text-rose-700',
  MEDICAL_CLEARED: 'bg-teal-100 text-teal-700',
  VISA_PROCESSING: 'bg-amber-100 text-amber-700',
  VISA_ISSUED: 'bg-lime-100 text-lime-700',
  DEPLOYED: 'bg-sky-100 text-sky-700',
  COMPLETED: 'bg-gray-100 text-gray-700',
  REJECTED: 'bg-red-100 text-red-700',
  WITHDRAWN: 'bg-slate-100 text-slate-700',
}

interface Candidate {
  id: string
  ref_code: string
  full_name: string
  phone: string
  region: string
  skill_category: string
  current_stage: string
  created_at: string
}

export default function CompanyCandidates() {
  const [filters, setFilters] = useState({ stage: '', search: '' })
  
  const { data, error, reload } = useLoad(
    async () => api(`/overseas/company/candidates?stage=${filters.stage}&limit=50`),
    [filters]
  )
  
  if (error) return <p className="text-danger">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>
  
  const cols: Col<Candidate>[] = [
    { head: 'Ref', render: (v) => <span className="font-mono text-sm">{v.ref_code}</span> },
    { head: 'Name', render: (v) => v.full_name },
    { head: 'Phone', render: (v) => <span className="font-mono text-sm">{v.phone}</span> },
    { head: 'Region', render: (v) => <span className="capitalize">{v.region}</span> },
    { head: 'Category', render: (v) => <span className="capitalize">{v.skill_category}</span> },
    { 
      head: 'Stage', 
      render: (v) => (
        <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${stageColors[v.current_stage] || 'bg-gray-100 text-gray-700'}`}>
          {stageLabels[v.current_stage] || v.current_stage}
        </span>
      ) 
    },
    { head: 'Registered', render: (v) => date(v.created_at) },
    { 
      head: 'Actions', 
      render: (v) => (
        <div className="flex items-center gap-2">
          <NavLink to={`/company/candidates/${v.id}`} className="btn-secondary btn-sm">View</NavLink>
        </div>
      ) 
    },
  ]
  
  return (
    <>
      <PageHead title="Candidates" hint="Manage your overseas recruitment candidates." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <select
          value={filters.stage}
          onChange={e => setFilters({ ...filters, stage: e.target.value })}
          className="input w-auto min-w-[200px]"
        >
          <option value="">All Stages</option>
          {Object.entries(stageLabels).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search by name, phone, ref…"
          value={filters.search}
          onChange={e => setFilters({ ...filters, search: e.target.value })}
          className="input flex-1 min-w-[250px]"
        />
      </div>
      
      <Table rows={data} cols={cols} empty="No candidates found" />
    </>
  )
}