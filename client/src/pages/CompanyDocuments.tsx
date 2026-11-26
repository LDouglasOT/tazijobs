import { api, ugx, date } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { FileText, Download, Upload, Eye, AlertCircle, CheckCircle, Clock, XCircle, MoreHorizontal } from 'lucide-react'

const statusLabels: Record<string, string> = {
  missing: 'Missing',
  uploaded: 'Uploaded',
  under_review: 'Under Review',
  verified: 'Verified',
  rejected: 'Rejected',
}

const statusColors: Record<string, string> = {
  missing: 'bg-red-100 text-red-700',
  uploaded: 'bg-blue-100 text-blue-700',
  under_review: 'bg-yellow-100 text-yellow-700',
  verified: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
}

const statusIcons: Record<string, React.ReactNode> = {
  missing: <AlertCircle className="w-4 h-4" />,
  uploaded: <FileText className="w-4 h-4" />,
  under_review: <Clock className="w-4 h-4" />,
  verified: <CheckCircle className="w-4 h-4" />,
  rejected: <XCircle className="w-4 h-4" />,
}

export default function CompanyDocuments() {
  const [candidateId, setCandidateId] = useState<string>('')
  
  const { data, error, reload } = useLoad(
    async () => {
      if (!candidateId) return []
      return api(`/overseas/company/candidates/${candidateId}/documents`)
    },
    [candidateId]
  )
  
  if (error) return <p className="text-danger">{error}</p>
  
  const handleCandidateSelect = async (id: string) => {
    setCandidateId(id)
  }
  
  return (
    <>
      <PageHead title="Documents" hint="View and manage candidate documents." />
      
      {!candidateId ? (
        <div className="panel p-8 text-center">
          <FileText className="w-16 h-16 mx-auto text-muted mb-4" />
          <h3 className="text-lg font-medium mb-2">Select a candidate</h3>
          <p className="text-muted mb-6">Choose a candidate from the Candidates page to view their documents.</p>
          <button className="btn-primary" onClick={() => window.location.href = '/company/candidates'}>
            Go to Candidates
          </button>
        </div>
      ) : (
        <>
          <div className="panel mb-6 p-4 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="font-medium">Documents for Candidate</h3>
              <p className="text-sm text-muted">Candidate ID: {candidateId}</p>
            </div>
            <button className="btn-secondary" onClick={() => window.location.href = '/company/candidates'}>
              Back to Candidates
            </button>
          </div>
          
          {data && data.length > 0 ? (
            <div className="space-y-3">
              {data.map((doc: any) => (
                <div key={doc.id} className="panel p-4 flex flex-col md:flex-row md:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className={`inline-flex items-center px-3 py-1 rounded text-sm font-medium ${statusColors[doc.status] || 'bg-gray-100 text-gray-700'}`}>
                        {statusIcons[doc.status]} {statusLabels[doc.status] || doc.status}
                      </span>
                      <span className="font-medium truncate">{doc.doc_type.replace(/_/g, ' ')}</span>
                      {doc.is_mandatory && (
                        <span className="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700">
                          Required
                        </span>
                      )}
                    </div>
                    {doc.reviewer_note && (
                      <p className="mt-2 text-sm text-muted">Note: {doc.reviewer_note}</p>
                    )}
                    <p className="mt-1 text-xs text-muted">
                      Uploaded: {doc.uploaded_at ? date(doc.uploaded_at) : '—'} | 
                      Reviewed: {doc.reviewed_at ? date(doc.reviewed_at) : '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.file_url && (
                      <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm flex items-center gap-1">
                        <Eye className="w-4 h-4" /> View
                      </a>
                    )}
                    <select
                      value={doc.status}
                      onChange={async (e) => {
                        await api(`/overseas/company/documents/${doc.id}`, {
                          method: 'PATCH',
                          body: { status: e.target.value, reviewer_note: '' }
                        })
                        reload()
                      }}
                      className="input w-auto min-w-[150px] text-sm"
                    >
                      {Object.entries(statusLabels).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="panel p-8 text-center">
              <FileText className="w-16 h-16 mx-auto text-muted mb-4" />
              <p className="text-muted">No documents found for this candidate</p>
            </div>
          )}
        </>
      )}
    </>
  )
}