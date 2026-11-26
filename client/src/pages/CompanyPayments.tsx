import { api, ugx, date } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Plus, DollarSign, CreditCard, MoreHorizontal, AlertCircle, CheckCircle, Clock, XCircle, Download } from 'lucide-react'

const statusLabels: Record<string, string> = {
  pending: 'Pending',
  success: 'Success',
  failed: 'Failed',
  refunded: 'Refunded',
}

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  success: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  refunded: 'bg-gray-100 text-gray-700',
}

const statusIcons: Record<string, React.ReactNode> = {
  pending: <Clock className="w-4 h-4" />,
  success: <CheckCircle className="w-4 h-4" />,
  failed: <XCircle className="w-4 h-4" />,
  refunded: <AlertCircle className="w-4 h-4" />,
}

export default function CompanyPayments() {
  const [payments, setPayments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingPayment, setEditingPayment] = useState<any | null>(null)
  const [formData, setFormData] = useState({
    candidateId: '',
    itemType: 'visa_fee',
    description: '',
    amountUgx: 0,
    msisdn: '',
    paymentSessionId: '',
  })
  
  const { data, error, reload } = useLoad(
    async () => {
      // We need to fetch payments for all candidates
      // For now, let's fetch from a general endpoint
      const res = await api('/overseas/company/payments') // This endpoint doesn't exist yet
      setPayments(res)
      setLoading(false)
      return res
    },
    []
  )
  
  if (error) return <p className="text-danger">{error}</p>
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingPayment) {
        // Update payment - not implemented
        alert('Update payment not yet implemented')
      } else {
        await api('/overseas/company/payments', {
          method: 'POST',
          body: formData,
        })
      }
      setShowForm(false)
      setEditingPayment(null)
      resetForm()
      reload()
    } catch (e) {
      console.error('Failed to create payment', e)
      alert('Failed to create payment')
    }
  }
  
  const handleDelete = async (id: string) => {
    if (!confirm('Delete this payment?')) return
    try {
      alert('Delete endpoint not yet implemented')
    } catch (e) {
      console.error('Failed to delete payment', e)
    }
  }
  
  const resetForm = () => {
    setFormData({
      candidateId: '',
      itemType: 'visa_fee',
      description: '',
      amountUgx: 0,
      msisdn: '',
      paymentSessionId: '',
    })
  }
  
  const handleEdit = (payment: any) => {
    setEditingPayment(payment)
    setFormData({
      candidateId: payment.candidate_id,
      itemType: payment.item_type,
      description: payment.description || '',
      amountUgx: payment.amount_ugx,
      msisdn: payment.msisdn,
      paymentSessionId: payment.payment_session_id || '',
    })
    setShowForm(true)
  }
  
  const handleAdd = () => {
    setEditingPayment(null)
    resetForm()
    setShowForm(true)
  }
  
  return (
    <>
      <PageHead title="Payments" hint="Manage candidate payment requests." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4">
        <button className="btn-primary" onClick={handleAdd}>
          <Plus className="w-4 h-4 mr-2" /> Create Payment Request
        </button>
      </div>
      
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="panel w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">{editingPayment ? 'Edit Payment' : 'Create Payment Request'}</h3>
                <button type="button" onClick={() => { setShowForm(false); setEditingPayment(null); resetForm() }} className="text-muted hover:text-foreground">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
              
              <div>
                <label className="label" htmlFor="candidateId">Candidate ID *</label>
                <input id="candidateId" className="input" value={formData.candidateId} onChange={e => setFormData({ ...formData, candidateId: e.target.value })} required placeholder="UUID of candidate" />
              </div>
              
              <div>
                <label className="label" htmlFor="itemType">Item Type *</label>
                <select id="itemType" value={formData.itemType} onChange={e => setFormData({ ...formData, itemType: e.target.value })} className="input" required>
                  <option value="visa_fee">Visa Fee</option>
                  <option value="medical_fee">Medical Fee</option>
                  <option value="processing_fee">Processing Fee</option>
                  <option value="airfare">Airfare</option>
                  <option value="training_fee">Training Fee</option>
                  <option value="other">Other</option>
                </select>
              </div>
              
              <div>
                <label className="label" htmlFor="description">Description</label>
                <input id="description" className="input" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
              </div>
              
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="label" htmlFor="amountUgx">Amount (UGX) *</label>
                  <input id="amountUgx" type="number" className="input" value={formData.amountUgx} onChange={e => setFormData({ ...formData, amountUgx: Number(e.target.value) })} min={1} required />
                </div>
                <div>
                  <label className="label" htmlFor="msisdn">Phone Number (MSISDN) *</label>
                  <input id="msisdn" className="input" value={formData.msisdn} onChange={e => setFormData({ ...formData, msisdn: e.target.value })} required placeholder="2567XXXXXXXX" />
                </div>
              </div>
              
              <div>
                <label className="label" htmlFor="paymentSessionId">Payment Session ID</label>
                <input id="paymentSessionId" className="input" value={formData.paymentSessionId} onChange={e => setFormData({ ...formData, paymentSessionId: e.target.value })} placeholder="Optional: existing payment session ID" />
              </div>
              
              <div className="flex gap-3 justify-end pt-4 border-t border-line">
                <button type="button" onClick={() => { setShowForm(false); setEditingPayment(null); resetForm() }} className="btn-secondary">Cancel</button>
                <button type="submit" className="btn-primary">{editingPayment ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <div className="space-y-3">
        {payments.length === 0 ? (
          <div className="panel p-12 text-center">
            <DollarSign className="w-16 h-16 mx-auto text-muted mb-4" />
            <h3 className="text-lg font-medium mb-2">No payments yet</h3>
            <p className="text-muted mb-6">Create payment requests for candidates.</p>
            <button className="btn-primary" onClick={handleAdd}>
              <Plus className="w-4 h-4 mr-2" /> Create Payment Request
            </button>
          </div>
        ) : (
          payments.map((payment: any) => (
            <div key={payment.id} className="panel p-4 flex flex-col md:flex-row md:items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-medium">{payment.item_type.replace(/_/g, ' ')}</span>
                  <span className={`inline-flex items-center px-3 py-1 rounded text-sm font-medium ${statusColors[payment.status] || 'bg-gray-100 text-gray-700'}`}>
                    {statusIcons[payment.status]} {statusLabels[payment.status] || payment.status}
                  </span>
                  <span className="font-mono text-lg font-bold text-brand">{ugx(payment.amount_ugx)}</span>
                </div>
                <div className="mt-1 text-sm text-muted flex flex-wrap gap-4">
                  <span>Candidate: <span className="font-mono">{payment.candidate_id.slice(0, 8)}…</span></span>
                  <span>Phone: {payment.msisdn}</span>
                  <span>Created: {date(payment.created_at)}</span>
                  {payment.paid_at && <span>Paid: {date(payment.paid_at)}</span>}
                </div>
                {payment.description && <p className="mt-1 text-xs text-muted">{payment.description}</p>}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => handleEdit(payment)} className="btn-secondary btn-sm">Edit</button>
                <button onClick={() => handleDelete(payment.id)} className="btn-secondary btn-sm text-danger hover:bg-red-50">Delete</button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}