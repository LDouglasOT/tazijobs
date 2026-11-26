import { api, date } from '../api'
import { Badge, PageHead, Table, useLoad } from '../components/ui'

export default function Applications() {
  const { data } = useLoad<any[]>(() => api('/applications'))
  return (
    <>
      <PageHead title="Applications" hint="Every application sent through the bot. Employers update the status on WhatsApp and candidates are notified automatically." />
      <Table rows={data || []} cols={[
        { head: 'Applicant', render: a => <div><div className="font-medium">{a.applicant || 'Unknown'}</div><div className="text-xs text-muted">+{a.phone}</div></div> },
        { head: 'Job', render: a => <div>{a.job}<div className="text-xs text-muted">{a.company}</div></div> },
        { head: 'Status', render: a => <Badge>{a.status}</Badge> },
        { head: 'Sent', render: a => date(a.created_at) },
      ]} />
    </>
  )
}
