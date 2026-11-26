import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, ugx } from '../api'
import { PageHead, useLoad } from '../components/ui'

export default function Overview() {
  const { data, error } = useLoad(() => api('/stats'))
  if (error) return <p className="text-danger">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>
  const t = data.totals
  const figures = [
    ['Active jobs', t.active_jobs, t.pending_jobs ? `${t.pending_jobs} awaiting approval` : 'all reviewed'],
    ['Paid profiles', t.active_profiles, `${t.seekers} job seekers in total`],
    ['Employers', t.employers, `${t.invites} invitations sent`],
    ['Applications', t.applications, 'through WhatsApp'],
    ['Revenue, 30 days', ugx(t.revenue_30d), `${ugx(t.revenue)} all time`],
    ['Numbers online', t.numbers_online, t.numbers_online ? 'bot is answering' : 'link a number to start'],
  ]
  return (
    <>
      <PageHead title="Overview" hint="What happened on WhatsApp over the last two weeks." />
      <div className="panel mb-6 grid grid-cols-2 divide-line md:grid-cols-3 md:divide-x [&>div]:border-b [&>div]:border-line md:[&>div:nth-last-child(-n+3)]:border-b-0">
        {figures.map(([label, value, sub]) => (
          <div key={label as string} className="p-5">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-1 font-display text-3xl font-bold tracking-tight">{value}</div>
            <div className="mt-1 text-xs text-muted">{sub}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="mb-4 font-bold">Revenue per day</h2>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data.daily}><CartesianGrid stroke="#DCE5E0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} interval={2} /><YAxis tick={{ fontSize: 11 }} width={48} />
              <Tooltip formatter={(v: number) => ugx(v)} /><Area dataKey="revenue" stroke="#0E5C45" fill="#E3F1EA" strokeWidth={2} /></AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="panel p-5">
          <h2 className="mb-4 font-bold">Sign-ups, jobs and applications</h2>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data.daily}><CartesianGrid stroke="#DCE5E0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} interval={2} /><YAxis tick={{ fontSize: 11 }} width={32} allowDecimals={false} /><Tooltip />
              <Bar dataKey="signups" name="Sign-ups" fill="#0E5C45" radius={[3, 3, 0, 0]} />
              <Bar dataKey="jobs" name="Jobs" fill="#E8A317" radius={[3, 3, 0, 0]} />
              <Bar dataKey="applications" name="Applications" fill="#7DB8A2" radius={[3, 3, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="panel mt-6 p-5">
        <h2 className="mb-3 font-bold">Fields with the most open jobs</h2>
        {data.topFields.length ? data.topFields.map((f: any) => (
          <div key={f.name} className="mb-2 flex items-center gap-3 text-sm">
            <div className="w-48 shrink-0 truncate">{f.name}</div>
            <div className="h-2 flex-1 rounded bg-canvas"><div className="h-2 rounded bg-brand" style={{ width: `${(f.jobs / data.topFields[0].jobs) * 100}%` }} /></div>
            <div className="w-6 text-right text-muted">{f.jobs}</div>
          </div>
        )) : <p className="text-sm text-muted">Jobs will appear here once employers start posting.</p>}
      </div>
    </>
  )
}
