import { api, ugx, date } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Plus, Edit2, Trash2, FileText, Eye, Download, MoreHorizontal, AlertCircle, CheckCircle, Clock, XCircle } from 'lucide-react'

const docTypeLabels: Record<string, string> = {
  passport: 'Passport',
  visa: 'Visa',
  medical: 'Medical Certificate',
  police_clearance: 'Police Clearance',
  employment_contract: 'Employment Contract',
  offer_letter: 'Offer Letter',
  education_certificate: 'Education Certificate',
  experience_letter: 'Experience Letter',
  cv: 'CV/Resume',
  photo: 'Passport Photo',
  other: 'Other',
}

export default function CompanyTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null)
  const [formData, setFormData] = useState({
    docType: 'passport',
    templateName: '',
    description: '',
    templateFileUrl: '',
    instructions: '',
    isMandatory: true,
  })
  
  const { data, error, reload } = useLoad(
    async () => {
      const res = await api('/overseas/company/templates')
      setTemplates(res)
      setLoading(false)
      return res
    },
    []
  )
  
  if (error) return <p className="text-danger">{error}</p>
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingTemplate) {
        await api(`/overseas/company/templates/${editingTemplate.id}`, {
          method: 'PATCH',
          body: formData,
        })
      } else {
        await api('/overseas/company/templates', {
          method: 'POST',
          body: formData,
        })
      }
      setShowForm(false)
      setEditingTemplate(null)
      resetForm()
      reload()
    } catch (e) {
      console.error('Failed to save template', e)
      alert('Failed to save template')
    }
  }
  
  const handleDelete = async (id: string) => {
    if (!confirm('Delete this template?')) return
    try {
      // Note: We need a delete endpoint - for now just alert
      alert('Delete endpoint not yet implemented')
    } catch (e) {
      console.error('Failed to delete template', e)
    }
  }
  
  const resetForm = () => {
    setFormData({
      docType: 'passport',
      templateName: '',
      description: '',
      templateFileUrl: '',
      instructions: '',
      isMandatory: true,
    })
  }
  
  const handleEdit = (template: any) => {
    setEditingTemplate(template)
    setFormData({
      docType: template.doc_type,
      templateName: template.template_name,
      description: template.description || '',
      templateFileUrl: template.template_file_url || '',
      instructions: template.instructions || '',
      isMandatory: template.is_mandatory,
    })
    setShowForm(true)
  }
  
  const handleAdd = () => {
    setEditingTemplate(null)
    resetForm()
    setShowForm(true)
  }
  
  return (
    <>
      <PageHead title="Document Templates" hint="Manage document templates for candidates." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <button className="btn-primary" onClick={handleAdd}>
          <Plus className="w-4 h-4 mr-2" /> Add Template
        </button>
      </div>
      
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">{editingTemplate ? 'Edit Template' : 'Add Template'}</h3>
                <button type="button" onClick={() => { setShowForm(false); setEditingTemplate(null); resetForm() }} className="text-muted hover:text-foreground">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
              
              <div>
                <label className="label" htmlFor="docType">Document Type *</label>
                <select id="docType" value={formData.docType} onChange={e => setFormData({ ...formData, docType: e.target.value })} className="input" required>
                  {Object.entries(docTypeLabels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="label" htmlFor="templateName">Template Name *</label>
                <input id="templateName" className="input" value={formData.templateName} onChange={e => setFormData({ ...formData, templateName: e.target.value })} required />
              </div>
              
              <div>
                <label className="label" htmlFor="description">Description</label>
                <textarea id="description" className="input" rows={3} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
              </div>
              
              <div>
                <label className="label" htmlFor="templateFileUrl">Template File URL</label>
                <input id="templateFileUrl" className="input" value={formData.templateFileUrl} onChange={e => setFormData({ ...formData, templateFileUrl: e.target.value })} placeholder="https://example.com/template.pdf" />
              </div>
              
              <div>
                <label className="label" htmlFor="instructions">Instructions for Candidate</label>
                <textarea id="instructions" className="input" rows={4} value={formData.instructions} onChange={e => setFormData({ ...formData, instructions: e.target.value })} />
              </div>
              
              <div>
                <label className="label flex items-center gap-2">
                  <input type="checkbox" checked={formData.isMandatory} onChange={e => setFormData({ ...formData, isMandatory: e.target.checked })} />
                  Mandatory document
                </label>
              </div>
              
              <div className="flex gap-3 justify-end pt-4 border-t border-line">
                <button type="button" onClick={() => { setShowForm(false); setEditingTemplate(null); resetForm() }} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">{editingTemplate ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <div className="space-y-3">
        {templates.length === 0 ? (
          <div className="panel p-12 text-center">
            <FileText className="w-16 h-16 mx-auto text-muted mb-4" />
            <h3 className="text-lg font-medium mb-2">No templates yet</h3>
            <p className="text-muted mb-6">Create your first document template.</p>
            <button className="btn-primary" onClick={handleAdd}>
              <Plus className="w-4 h-4 mr-2" /> Add Template
            </button>
          </div>
        ) : (
          templates.map((template: any) => (
            <div key={template.id} className="panel p-4 flex flex-col md:flex-row md:items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-medium">{template.template_name}</span>
                  <span className="px-2 py-0.5 text-xs rounded bg-brand/10 text-brand">{docTypeLabels[template.doc_type] || template.doc_type}</span>
                  {template.is_mandatory && <span className="px-2 py-0.5 text-xs rounded bg-red-100 text-red-700">Required</span>}
                </div>
                {template.description && <p className="mt-1 text-sm text-muted">{template.description}</p>}
                {template.instructions && <p className="mt-1 text-xs text-muted">Instructions: {template.instructions}</p>}
              </div>
              <div className="flex items-center gap-2">
                {template.template_file_url && (
                  <a href={template.template_file_url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm flex items-center gap-1">
                    <Eye className="w-4 h-4" /> View
                  </a>
                )}
                <button onClick={() => handleEdit(template)} className="btn-secondary btn-sm">Edit</button>
                <button onClick={() => handleDelete(template.id)} className="btn-secondary btn-sm text-danger hover:bg-red-50">Delete</button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}