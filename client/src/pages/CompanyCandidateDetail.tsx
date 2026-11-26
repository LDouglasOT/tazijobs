import { api, date } from '../api'
import { PageHead, useLoad, Badge } from '../components/ui'
import { useParams, useNavigate } from 'react-router-dom'
import { useState, useEffect, useRef } from 'react'
import { 
  ArrowLeft, MessageSquare, FileText, CreditCard, Activity, 
  Send, ChevronDown, ChevronUp, MoreVertical, Edit, CheckCircle,
  XCircle, Clock, AlertCircle, Eye, Download, Users
} from 'lucide-react'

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

const STAGE_ENUM_VALUES = [
  'REGISTERED', 'PROFILE_COMPLETE', 'DOCUMENTS_SUBMITTED', 'DOCUMENTS_VERIFIED',
  'PAYMENT_PENDING', 'PAYMENT_COMPLETED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED',
  'MEDICAL_PENDING', 'MEDICAL_CLEARED', 'VISA_PROCESSING', 'VISA_ISSUED',
  'DEPLOYED', 'COMPLETED', 'REJECTED', 'WITHDRAWN'
]

interface Candidate {
  id: string
  ref_code: string
  full_name: string
  phone: string
  email?: string
  region: string
  skill_category: string
  experience_years: number
  current_stage: string
  created_at: string
  passport_number?: string
  passport_expiry?: string
  nationality?: string
  education_level?: string
  languages?: string
  medical_status?: string
  emergency_contact?: string
  notes?: string
  agency_id?: string
  user_id?: string
}

interface Document {
  id: string
  template_name: string
  template_key: string
  status: string
  file_url?: string
  file_name?: string
  file_size?: number
  mime_type?: string
  uploaded_at?: string
  reviewed_at?: string
  reviewer_notes?: string
  is_required: boolean
}

interface Payment {
  id: string
  purpose: string
  amount: number
  currency: string
  status: string
  reference?: string
  paid_at?: string
  created_at: string
  marzpay_ref?: string
}

interface Message {
  id: string
  sender_type: string
  sender_name?: string
  content: string
  media_url?: string
  media_type?: string
  is_read: boolean
  read_at?: string
  whatsapp_sent: boolean
  whatsapp_sent_at?: string
  created_at: string
}

interface ProgressStep {
  step: string
  label: string
  status: 'completed' | 'current' | 'pending'
  completed_at?: string
  note?: string
}

interface CandidateDetailData {
  candidate: Candidate
  documents: Document[]
  payments: Payment[]
  progress: ProgressStep[]
}

export default function CompanyCandidateDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'profile' | 'documents' | 'payments' | 'messages' | 'progress'>('profile')
  const [newMessage, setNewMessage] = useState('')
  const [stageDropdownOpen, setStageDropdownOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [advancingStage, setAdvancingStage] = useState(false)
  const [stageNote, setStageNote] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const { data, error, reload } = useLoad(
    async () => api(`/overseas/company/candidates/${id}`),
    [id]
  )

  const { data: messagesData } = useLoad(
    async () => api(`/overseas/company/candidates/${id}/messages`),
    [id]
  )

  useEffect(() => {
    if (error) console.error('Error loading candidate:', error)
  }, [error])

  if (error) return <p className="text-danger">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>

  const { candidate, documents, payments, progress } = data as CandidateDetailData
  const messages = (messagesData as Message[]) || []

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSendMessage = async () => {
    if (!newMessage.trim()) return
    setSending(true)
    try {
      await api(`/overseas/company/candidates/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: newMessage.trim(), sender_type: 'agency' })
      })
      setNewMessage('')
      reload()
    } catch (e) {
      console.error('Failed to send message:', e)
      alert('Failed to send message')
    } finally {
      setSending(false)
    }
  }

  const handleAdvanceStage = async (newStage: string) => {
    if (!stageNote.trim() && ['REJECTED', 'WITHDRAWN'].includes(newStage)) {
      alert('Please provide a note for this stage change')
      return
    }
    setAdvancingStage(true)
    try {
      await api(`/overseas/company/candidates/${id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: newStage, note: stageNote || undefined })
      })
      setStageNote('')
      setStageDropdownOpen(false)
      reload()
    } catch (e) {
      console.error('Failed to advance stage:', e)
      alert('Failed to advance stage')
    } finally {
      setAdvancingStage(false)
    }
  }

  const handleMarkMessagesRead = async () => {
    try {
      await api(`/overseas/company/candidates/${id}/messages/read`, { method: 'POST' })
      reload()
    } catch (e) {
      console.error('Failed to mark read:', e)
    }
  }

  const getStageProgress = (currentStage: string) => {
    const idx = STAGE_ENUM_VALUES.indexOf(currentStage)
    return idx >= 0 ? ((idx + 1) / STAGE_ENUM_VALUES.length) * 100 : 0
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/company/candidates')} className="btn-ghost btn-sm">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-bold">{candidate.full_name}</h1>
            <p className="text-sm text-muted">{candidate.ref_code} • {candidate.region} • {candidate.skill_category}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={stageColors[candidate.current_stage]?.replace('bg-', '').replace(' text-', '') || 'grey'}>
            {stageLabels[candidate.current_stage] || candidate.current_stage}
          </Badge>
          <div className="relative">
            <button 
              onClick={() => setStageDropdownOpen(!stageDropdownOpen)}
              className="btn-secondary btn-sm flex items-center gap-2"
            >
              Change Stage <ChevronDown size={16} />
            </button>
            {stageDropdownOpen && (
              <div className="absolute right-0 top-full mt-1 z-10 panel shadow-lg min-w-[200px]">
                {STAGE_ENUM_VALUES.map(stage => (
                  <button
                    key={stage}
                    onClick={() => handleAdvanceStage(stage)}
                    disabled={advancingStage || stage === candidate.current_stage}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-brand-soft flex items-center gap-2"
                  >
                    {stage === candidate.current_stage && <CheckCircle size={16} className="text-brand" />}
                    {stageLabels[stage]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="panel p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="font-medium">Pipeline Progress</span>
          <span className="text-sm text-muted">{getStageProgress(candidate.current_stage).toFixed(0)}% Complete</span>
        </div>
        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
          <div 
            className="h-full bg-brand transition-all duration-500" 
            style={{ width: `${getStageProgress(candidate.current_stage)}%` }}
          />
        </div>
        <div className="flex justify-between mt-2 text-xs text-muted">
          {STAGE_ENUM_VALUES.slice(0, 5).map((stage, i) => (
            <span key={stage} className={i <= STAGE_ENUM_VALUES.indexOf(candidate.current_stage) ? 'font-medium text-brand' : ''}>
              {stageLabels[stage].split(' ')[0]}
            </span>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-divider">
        {[
          { id: 'profile', label: 'Profile', icon: Users },
          { id: 'documents', label: 'Documents', icon: FileText, count: documents.length },
          { id: 'payments', label: 'Payments', icon: CreditCard, count: payments.length },
          { id: 'messages', label: 'Messages', icon: MessageSquare, count: messages.length },
          { id: 'progress', label: 'Progress', icon: Activity, count: progress.filter(p => p.status === 'completed').length },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-2 text-sm border-b-2 transition-colors ${
              activeTab === tab.id 
                ? 'border-brand text-brand font-medium' 
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            <tab.icon size={16} />
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-xs bg-brand-soft text-brand rounded-full">{tab.count}</span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'profile' && (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Personal Info */}
          <div className="panel p-6">
            <h3 className="font-medium mb-4 flex items-center gap-2"><Users size={18} /> Personal Information</h3>
            <dl className="space-y-4">
              <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="text-sm text-muted">Full Name</dt>
                <dd className="font-medium">{candidate.full_name}</dd>
                <dt className="text-sm text-muted">Reference</dt>
                <dd className="font-mono text-sm">{candidate.ref_code}</dd>
                <dt className="text-sm text-muted">Phone</dt>
                <dd className="font-mono text-sm">{candidate.phone}</dd>
                <dt className="text-sm text-muted">Email</dt>
                <dd className="text-sm">{candidate.email || '—'}</dd>
                <dt className="text-sm text-muted">Region</dt>
                <dd className="capitalize">{candidate.region}</dd>
                <dt className="text-sm text-muted">Skill Category</dt>
                <dd className="capitalize">{candidate.skill_category}</dd>
                <dt className="text-sm text-muted">Experience</dt>
                <dd>{candidate.experience_years} years</dd>
                <dt className="text-sm text-muted">Registered</dt>
                <dd>{date(candidate.created_at)}</dd>
              </div>
            </dl>
          </div>

          {/* Additional Info */}
          <div className="panel p-6">
            <h3 className="font-medium mb-4 flex items-center gap-2"><FileText size={18} /> Additional Details</h3>
            <dl className="space-y-4">
              <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                {candidate.passport_number && (
                  <>
                    <dt className="text-sm text-muted">Passport</dt>
                    <dd className="font-mono text-sm">{candidate.passport_number}</dd>
                  </>
                )}
                {candidate.passport_expiry && (
                  <>
                    <dt className="text-sm text-muted">Passport Expiry</dt>
                    <dd>{date(candidate.passport_expiry)}</dd>
                  </>
                )}
                {candidate.nationality && (
                  <>
                    <dt className="text-sm text-muted">Nationality</dt>
                    <dd className="capitalize">{candidate.nationality}</dd>
                  </>
                )}
                {candidate.education_level && (
                  <>
                    <dt className="text-sm text-muted">Education</dt>
                    <dd className="capitalize">{candidate.education_level.replace('_', ' ')}</dd>
                  </>
                )}
                {candidate.languages && (
                  <>
                    <dt className="text-sm text-muted">Languages</dt>
                    <dd>{candidate.languages}</dd>
                  </>
                )}
                {candidate.medical_status && (
                  <>
                    <dt className="text-sm text-muted">Medical Status</dt>
                    <dd className="capitalize">{candidate.medical_status.replace('_', ' ')}</dd>
                  </>
                )}
                {candidate.emergency_contact && (
                  <>
                    <dt className="text-sm text-muted">Emergency Contact</dt>
                    <dd>{candidate.emergency_contact}</dd>
                  </>
                )}
              </div>
            </dl>
          </div>

          {/* Notes */}
          {candidate.notes && (
            <div className="panel p-6 md:col-span-2">
              <h3 className="font-medium mb-3 flex items-center gap-2"><FileText size={18} /> Notes</h3>
              <p className="text-sm whitespace-pre-wrap">{candidate.notes}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="panel p-6">
          <h3 className="font-medium mb-4">Documents ({documents.length})</h3>
          {documents.length === 0 ? (
            <p className="text-muted text-center py-8">No documents uploaded yet</p>
          ) : (
            <div className="space-y-3">
              {documents.map(doc => (
                <div key={doc.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <FileText size={20} className="text-muted" />
                    <div>
                      <p className="font-medium">{doc.template_name}</p>
                      <p className="text-sm text-muted capitalize">{doc.template_key}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={doc.status === 'verified' ? 'green' : doc.status === 'uploaded' ? 'amber' : doc.status === 'rejected' ? 'red' : 'grey'}>
                      {doc.status.replace('_', ' ')}
                    </Badge>
                    {doc.file_url && (
                      <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm flex items-center gap-1">
                        <Download size={14} /> View
                      </a>
                    )}
                    {doc.reviewer_notes && (
                      <span className="text-sm text-muted" title={doc.reviewer_notes}>💬</span>
                    )}
                  </div>
                  {doc.uploaded_at && (
                    <p className="text-xs text-muted sm:hidden">Uploaded: {date(doc.uploaded_at)}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="panel p-6">
          <h3 className="font-medium mb-4">Payments ({payments.length})</h3>
          {payments.length === 0 ? (
            <p className="text-muted text-center py-8">No payments recorded</p>
          ) : (
            <div className="space-y-3">
              {payments.map(payment => (
                <div key={payment.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <CreditCard size={20} className="text-muted" />
                    <div>
                      <p className="font-medium">{payment.purpose}</p>
                      <p className="text-sm text-muted">{date(payment.created_at)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={payment.status === 'success' ? 'green' : payment.status === 'pending' ? 'amber' : 'red'}>
                      {payment.status}
                    </Badge>
                    <span className="font-medium">{payment.currency} {payment.amount.toLocaleString()}</span>
                    {payment.paid_at && (
                      <span className="text-sm text-muted">Paid: {date(payment.paid_at)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'messages' && (
        <div className="panel p-6 flex flex-col h-[600px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-medium">Messages ({messages.length})</h3>
            {messages.some(m => !m.is_read && m.sender_type === 'candidate') && (
              <button onClick={handleMarkMessagesRead} className="btn-secondary btn-sm">
                Mark all read
              </button>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto space-y-4">
            {messages.length === 0 ? (
              <p className="text-muted text-center py-8">No messages yet</p>
            ) : (
              <>
                {messages.map(msg => (
                  <div key={msg.id} className={`flex gap-3 ${msg.sender_type === 'agency' ? 'flex-row-reverse' : ''}`}>
                    <div className={`flex-1 max-w-[70%] ${msg.sender_type === 'agency' ? 'text-right' : ''}`}>
                      <div className={`inline-block px-4 py-2 rounded-2xl ${
                        msg.sender_type === 'agency' 
                          ? 'bg-brand text-white rounded-tr-none' 
                          : 'bg-gray-100 text-text rounded-tl-none'
                      }`}>
                        <p className="text-sm">{msg.content}</p>
                        <p className={`text-xs mt-1 ${msg.sender_type === 'agency' ? 'text-white/70' : 'text-muted'}`}>
                          {date(msg.created_at)}
                          {msg.whatsapp_sent && ' ✓'}
                          {!msg.is_read && msg.sender_type === 'candidate' && ' 🔴'}
                        </p>
                      </div>
                      {msg.sender_name && (
                        <p className={`text-xs text-muted mt-1 ${msg.sender_type === 'agency' ? 'text-right' : ''}`}>
                          {msg.sender_name} ({msg.sender_type})
                        </p>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {/* Send Message */}
          <div className="border-t border-divider pt-4 mt-4">
            <div className="flex gap-3">
              <input
                type="text"
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
                placeholder="Type a message..."
                className="input flex-1"
                disabled={sending}
              />
              <button onClick={handleSendMessage} disabled={sending || !newMessage.trim()} className="btn-primary">
                {sending ? 'Sending...' : <Send size={18} />}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'progress' && (
        <div className="panel p-6">
          <h3 className="font-medium mb-4">Pipeline Progress</h3>
          <div className="space-y-4">
            {progress.map((step, idx) => (
              <div key={step.step} className="flex items-start gap-4">
                <div className={`flex flex-col items-center ${idx < progress.length - 1 ? 'relative' : ''}`}>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium z-10 ${
                    step.status === 'completed' ? 'bg-brand text-white' :
                    step.status === 'current' ? 'bg-brand text-white ring-4 ring-brand/20' :
                    'bg-gray-100 text-muted'
                  }`}>
                    {step.status === 'completed' ? <CheckCircle size={18} /> : <Activity size={18} />}
                  </div>
                  {idx < progress.length - 1 && (
                    <div className="absolute top-10 bottom-0 left-5 w-0.5 bg-gray-200" />
                  )}
                </div>
                <div className="flex-1 pt-1">
                  <p className={`font-medium ${step.status === 'current' ? 'text-brand' : ''}`}>{step.label}</p>
                  {step.completed_at && (
                    <p className="text-sm text-muted">Completed: {date(step.completed_at)}</p>
                  )}
                  {step.note && (
                    <p className="text-sm text-muted mt-1 italic">"{step.note}"</p>
                  )}
                  {step.status === 'pending' && (
                    <p className="text-sm text-muted mt-1">Pending</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}