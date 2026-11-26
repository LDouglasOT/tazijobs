import { api } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Plus, Edit2, Trash2, ChevronUp, ChevronDown, BarChart2, MoreHorizontal, Palette, Bell, FileText } from 'lucide-react'

interface Status {
  id: string
  agency_id: string
  status_key: string
  label: string
  description: string | null
  icon: string | null
  display_order: number
  color: string | null
  is_terminal: boolean
  notify_candidate: boolean
  notification_template: string | null
  requires_document: string[]
}

export default function CompanyStatuses() {
  const [statuses, setStatuses] = useState<Status[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingStatus, setEditingStatus] = useState<Status | null>(null)
  const [formData, setFormData] = useState({
    statusKey: '',
    label: '',
    description: '',
    icon: '',
    displayOrder: 0,
    color: '#0E5C45',
    isTerminal: false,
    notifyCandidate: true,
    notificationTemplate: '',
    requiresDocument: [] as string[],
  })
  
  const { data, error, reload } = useLoad(
    async () => {
      const res = await api('/overseas/company/statuses')
      res.sort((a: any, b: any) => a.display_order - b.display_order)
      setStatuses(res)
      setLoading(false)
      return res
    },
    []
  )
  
  if (error) return <p className="text-danger">{error}</p>
  
  const PLACEHOLDER_TEXT = "Your application status has been updated to: {{label}}. Ref: {{ref_code}"
const PLACEHOLDER_HINT = "Use {{label}}, {{ref_code}}, {{candidate_name}} as placeholders"

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingStatus) {
        // Note: We need an update endpoint
        alert('Update endpoint not yet implemented')
      } else {
        await api('/overseas/company/statuses', {
          method: 'POST',
          body: formData,
        })
      }
      setShowForm(false)
      setEditingStatus(null)
      resetForm()
      reload()
    } catch (e) {
      console.error('Failed to save status', e)
      alert('Failed to save status')
    }
  }
  
  const handleDelete = async (statusKey: string) => {
    if (!confirm('Delete this status?')) return
    try {
      await api(`/overseas/company/statuses/${statusKey}`, { method: 'DELETE' })
      reload()
    } catch (e) {
      console.error('Failed to delete status', e)
      alert('Failed to delete status')
    }
  }
  
  const resetForm = () => {
    setFormData({
      statusKey: '',
      label: '',
      description: '',
      icon: '',
      displayOrder: 0,
      color: '#0E5C45',
      isTerminal: false,
      notifyCandidate: true,
      notificationTemplate: '',
      requiresDocument: [],
    })
  }
  
  const handleEdit = (status: Status) => {
    setEditingStatus(status)
    setFormData({
      statusKey: status.status_key,
      label: status.label,
      description: status.description || '',
      icon: status.icon || '',
      displayOrder: status.display_order,
      color: status.color || '#0E5C45',
      isTerminal: status.is_terminal,
      notifyCandidate: status.notify_candidate,
      notificationTemplate: status.notification_template || '',
      requiresDocument: status.requires_document || [],
    })
    setShowForm(true)
  }
  
  const handleAdd = () => {
    setEditingStatus(null)
    resetForm()
    setShowForm(true)
  }
  
  const handleMoveUp = async (status: Status) => {
    if (status.display_order === 0) return
    try {
      // Need update endpoint
      alert('Move up not yet implemented')
    } catch (e) {
      console.error('Failed to move status up', e)
    }
  }
  
  const handleMoveDown = async (status: Status) => {
    try {
      // Need update endpoint
      alert('Move down not yet implemented')
    } catch (e) {
      console.error('Failed to move status down', e)
    }
  }
  
  return (
    <>
      <PageHead title="Status Pipeline" hint="Define your custom application status pipeline." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <button className="btn-primary" onClick={handleAdd}>
          <Plus className="w-4 h-4 mr-2" /> Add Status
        </button>
        <div className="text-sm text-muted self-center">
          Drag to reorder (coming soon). Terminal statuses mark application completion.
        </div>
      </div>
      
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">{editingStatus ? 'Edit Status' : 'Add Status'}</h3>
                <button type="button" onClick={() => { setShowForm(false); setEditingStatus(null); resetForm() }} className="text-muted hover:text-foreground">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
              
              <div>
                <label className="label" htmlFor="statusKey">Status Key *</label>
                <input id="statusKey" className="input" maxLength={50} value={formData.statusKey} onChange={e => setFormData({ ...formData, statusKey: e.target.value })} required disabled={!!editingStatus} />
                <p className="text-xs text-muted">Unique identifier (e.g., "screening", "offer_extended")</p>
              </div>
              
              <div>
                <label className="label" htmlFor="label">Label *</label>
                <input id="label" className="input" maxLength={50} value={formData.label} onChange={e => setFormData({ ...formData, label: e.target.value })} required />
              </div>
              
              <div>
                <label className="label" htmlFor="description">Description</label>
                <textarea id="description" className="input" rows={3} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
              </div>
              
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="label" htmlFor="icon">Icon (emoji)</label>
                  <input id="icon" className="input" maxLength={10} value={formData.icon} onChange={e => setFormData({ ...formData, icon: e.target.value })} placeholder="📋" />
                </div>
                <div>
                  <label className="label" htmlFor="color">Color</label>
                  <input id="color" type="color" className="input h-10 cursor-pointer" value={formData.color} onChange={e => setFormData({ ...formData, color: e.target.value })} />
                </div>
              </div>
              
              <div>
                <label className="label" htmlFor="displayOrder">Display Order</label>
                <input id="displayOrder" type="number" className="input" value={formData.displayOrder} onChange={e => setFormData({ ...formData, displayOrder: Number(e.target.value) })} min={0} />
              </div>
              
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="label flex items-center gap-2">
                    <input type="checkbox" checked={formData.isTerminal} onChange={e => setFormData({ ...formData, isTerminal: e.target.checked })} />
                    Terminal status (completes application)
                  </label>
                </div>
                <div>
                  <label className="label flex items-center gap-2">
                    <input type="checkbox" checked={formData.notifyCandidate} onChange={e => setFormData({ ...formData, notifyCandidate: e.target.checked })} />
                    Notify candidate on status change
                  </label>
                </div>
              </div>
              
              <div>
                <label className="label" htmlFor="notificationTemplate">Notification Template</label>
                <textarea id="notificationTemplate" className="input" rows={3} value={formData.notificationTemplate} onChange={e => setFormData({ ...formData, notificationTemplate: e.target.value })} placeholder={PLACEHOLDER_TEXT} />
                <p className="text-xs text-muted">{PLACEHOLDER_HINT}</p>
              </div>
              
              <div>
                <label className="label">Required Documents</label>
                <p className="text-xs text-muted">Document types required for this status (comma-separated)</p>
                <input className="input" value={formData.requiresDocument.join(', ')} onChange={e => setFormData({ ...formData, requiresDocument: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />
              </div>
              
              <div className="flex gap-3 justify-end pt-4 border-t border-line">
                <button type="button" onClick={() => { setShowForm(false); setEditingStatus(null); resetForm() }} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">{editingStatus ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <div className="space-y-3">
        {statuses.length === 0 ? (
          <div className="panel p-12 text-center">
            <BarChart2 className="w-16 h-16 mx-auto text-muted mb-4" />
            <h3 className="text-lg font-medium mb-2">No custom statuses yet</h3>
            <p className="text-muted mb-6">Create your first status to build your pipeline.</p>
            <button className="btn-primary" onClick={handleAdd}>
              <Plus className="w-4 h-4 mr-2" /> Add Status
            </button>
          </div>
        ) : (
          statuses.map((status: Status) => (
            <div key={status.id} className="panel p-4 flex flex-col md:flex-row md:items-center gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: status.color + '20' }}>
                  {status.icon ? <span className="text-xl">{status.icon}</span> : <BarChart2 className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">{status.label}</span>
                    <span className="px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-700 font-mono">{status.status_key}</span>
                    {status.is_terminal && <span className="px-2 py-0.5 text-xs rounded bg-red-100 text-red-700">Terminal</span>}
                    {status.notify_candidate && <span className="px-2 py-0.5 text-xs rounded bg-green-100 text-green-700">Notifies</span>}
                  </div>
                  {status.description && <p className="mt-1 text-sm text-muted">{status.description}</p>}
                  {status.notification_template && <p className="mt-1 text-xs text-muted">Template: {status.notification_template}</p>}
                  {status.requires_document && status.requires_document.length > 0 && (
                    <p className="mt-1 text-xs text-muted">Requires: {status.requires_document.join(', ')}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => handleMoveUp(status)} className="btn-secondary btn-sm" title="Move up" disabled={status.display_order === 0}>
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button onClick={() => handleMoveDown(status)} className="btn-secondary btn-sm" title="Move down">
                  <ChevronDown className="w-4 h-4" />
                </button>
                <button onClick={() => handleEdit(status)} className="btn-secondary btn-sm">Edit</button>
                <button onClick={() => handleDelete(status.status_key)} className="btn-secondary btn-sm text-danger hover:bg-red-50">Delete</button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}