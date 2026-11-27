import { useState } from 'react'
import { api, date, ugx } from '../api'
import { Badge, PageHead, Table, Field, Modal, useLoad } from '../components/ui'
import { Wallet, Send, AlertCircle, Loader2, CheckCircle, XCircle } from 'lucide-react'

interface Withdrawal {
  id: string
  amount: number
  method: 'mobile_money' | 'bank_transfer'
  account: string
  status: 'pending' | 'completed' | 'failed'
  reference: string | null
  created_at: string
  completed_at: string | null
}

export default function Withdraw() {
  const { data: balance, reload: reloadBalance } = useLoad(() => api('/withdrawals/balance'))
  const { data: withdrawals, reload: reloadWithdrawals } = useLoad<Withdrawal[]>(() => api('/withdrawals'))

  const [showModal, setShowModal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ amount: '', method: 'mobile_money', account: '', notes: '' })
  const [error, setError] = useState('')

  const available = balance?.available || 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api('/withdrawals', {
        method: 'POST',
        body: {
          amount: Number(form.amount),
          method: form.method,
          account: form.account,
          notes: form.notes,
        },
      })
      setShowModal(false)
      setForm({ amount: '', method: 'mobile_money', account: '', notes: '' })
      reloadBalance()
      reloadWithdrawals()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateStatus = async (id: string, status: 'completed' | 'failed') => {
    try {
      await api(`/withdrawals/${id}`, { method: 'PATCH', body: { status } })
      reloadWithdrawals()
      reloadBalance()
    } catch (e: any) {
      alert(e.message)
    }
  }

  return (
    <>
      <PageHead title="Withdrawals" hint="Withdraw system revenue from profile subscriptions and job posting fees. Only money made by the system is withdrawable." />

      <div className="panel mb-6 flex flex-wrap gap-x-10 gap-y-2 p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-brand-soft p-3"><Wallet className="w-6 h-6 text-brand" /></div>
          <div>
            <div className="text-sm text-muted">Available Balance</div>
            <div className="font-display text-3xl font-bold text-brand">{ugx(available)}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-amber-soft p-3"><Wallet className="w-6 h-6 text-amber-600" /></div>
          <div>
            <div className="text-sm text-muted">Total Revenue</div>
            <div className="font-display text-3xl font-bold">{ugx(balance?.totalRevenue || 0)}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-emerald-soft p-3"><Send className="w-6 h-6 text-emerald-600" /></div>
          <div>
            <div className="text-sm text-muted">Total Withdrawn</div>
            <div className="font-display text-3xl font-bold">{ugx(balance?.totalWithdrawn || 0)}</div>
          </div>
        </div>
      </div>

      {available === 0 && (
        <div className="panel mb-6 p-5 text-center text-muted">
          <AlertCircle className="w-8 h-8 mx-auto mb-2 text-amber-500" />
          <p>No funds available for withdrawal. System revenue comes from successful profile subscriptions and job posting payments.</p>
        </div>
      )}

      <div className="panel mb-6">
        <div className="flex items-center justify-between p-4 border-b border-line">
          <h2 className="text-lg font-semibold">Withdrawal History</h2>
          <button
            onClick={() => setShowModal(true)}
            disabled={available === 0}
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4 mr-2" />New Withdrawal
          </button>
        </div>
        <Table
          rows={withdrawals || []}
          cols={[
            { head: 'Amount', render: w => ugx(w.amount) },
            { head: 'Method', render: w => w.method === 'mobile_money' ? 'Mobile Money' : 'Bank Transfer' },
            { head: 'Account', render: w => w.account },
            { head: 'Status', render: w => <Badge>{w.status}</Badge> },
            { head: 'Reference', render: w => w.reference || '—' },
            { head: 'Requested', render: w => date(w.created_at) },
            { head: 'Completed', render: w => date(w.completed_at) },
            { head: 'Actions', render: w => w.status === 'pending' ? (
              <div className="flex gap-2">
                <button
                  onClick={() => handleUpdateStatus(w.id, 'completed')}
                  className="text-xs text-emerald-600 hover:underline"
                >
                  <CheckCircle className="w-3 h-3 inline mr-1" />Complete
                </button>
                <button
                  onClick={() => handleUpdateStatus(w.id, 'failed')}
                  className="text-xs text-danger hover:underline"
                >
                  <XCircle className="w-3 h-3 inline mr-1" />Fail
                </button>
              </div>
            ) : (
              <span className="text-xs text-muted">—</span>
            )},
          ]}
        />
      </div>

      {showModal && (
        <Modal
          title="New Withdrawal"
          onClose={() => setShowModal(false)}
          size="md"
        >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-danger-soft text-danger p-3 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}

          <Field label="Amount (UGX)">
            <input
              type="number"
              min="1"
              max={available}
              value={form.amount}
              onChange={e => setForm({ ...form, amount: e.target.value })}
              className="input w-full"
              required
              disabled={loading}
              placeholder={available > 0 ? `Max: ${ugx(available)}` : 'No funds available'}
            />
          </Field>

          <Field label="Withdrawal Method">
            <select
              value={form.method}
              onChange={e => setForm({ ...form, method: e.target.value })}
              className="input w-full"
              disabled={loading}
            >
              <option value="mobile_money">Mobile Money (MTN, Airtel, etc.)</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </Field>

          <Field
            label={form.method === 'mobile_money' ? 'Phone Number' : 'Bank Account Details'}
            hint={form.method === 'mobile_money'
              ? 'Enter the phone number to receive the mobile money (e.g., 2567xxxxxxxx)'
              : 'Enter bank name, account number, and account name'}
          >
            <textarea
              value={form.account}
              onChange={e => setForm({ ...form, account: e.target.value })}
              className="input w-full"
              rows={2}
              required
              disabled={loading}
              placeholder={form.method === 'mobile_money' ? '2567xxxxxxxx' : 'Bank: Stanbic\nAccount: 903000xxxx\nName: John Doe'}
            />
          </Field>

          <Field label="Notes (Optional)">
            <textarea
              value={form.notes}
              onChange={e => setForm({ ...form, notes: e.target.value })}
              className="input w-full"
              rows={2}
              disabled={loading}
              placeholder="Any additional notes for this withdrawal"
            />
          </Field>

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => setShowModal(false)} className="btn-secondary" disabled={loading}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={loading || available === 0 || !form.amount || !form.account}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}Submit Withdrawal
            </button>
          </div>
        </form>
        </Modal>
      )}
    </>
  )
}