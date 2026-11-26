import { api, date, ugx } from '../api'
import { Badge, PageHead, Table, useLoad } from '../components/ui'

export default function Payments() {
  const { data } = useLoad<any[]>(() => api('/payments'))
  const paid = (data || []).filter(p => p.status === 'success')
  const total = paid.reduce((n, p) => n + p.amount, 0)
  return (
    <>
      <PageHead title="Payments" hint="Mobile Money collections through MarzPay. Pending payments are re-checked every minute if a callback is missed." />
      <div className="panel mb-6 flex flex-wrap gap-x-10 gap-y-2 p-5">
        <div><div className="text-sm text-muted">Collected (latest 300)</div><div className="font-display text-3xl font-bold">{ugx(total)}</div></div>
        <div><div className="text-sm text-muted">Successful</div><div className="font-display text-3xl font-bold">{paid.length}</div></div>
        <div><div className="text-sm text-muted">Waiting or failed</div><div className="font-display text-3xl font-bold">{(data || []).length - paid.length}</div></div>
      </div>
      <Table rows={data || []} cols={[
        { head: 'Payer', render: p => <div>{p.name || '—'}<div className="text-xs text-muted">charged +{p.msisdn}</div></div> },
        { head: 'For', render: p => (p.purpose === 'profile_subscription' ? 'Profile, 1 month' : 'Job posting') },
        { head: 'Amount', render: p => ugx(p.amount) },
        { head: 'Status', render: p => <Badge>{p.status}</Badge> },
        { head: 'When', render: p => date(p.created_at) },
      ]} />
    </>
  )
}
