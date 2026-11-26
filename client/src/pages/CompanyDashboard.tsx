import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Pie, PieChart, Cell } from 'recharts'
import { Users, ClipboardList, FileText, Smartphone } from 'lucide-react'
import { api, ugx, date } from '../api'
import { PageHead, useLoad } from '../components/ui'

const COLORS = ['#0E5C45', '#E8A317', '#7DB8A2', '#DCE5E0', '#B8960C', '#3A7D6A']

export default function CompanyDashboard() {
  const { data, error, reload } = useLoad(() => api('/overseas/company/stats'))
  
  if (error) return <p className="text-danger">{error}</p>
  if (!data) return <p className="text-muted">Loading…</p>
  
  const { stageStats, appStats, totals } = data
  
  const figures = [
    ['Total Candidates', totals.candidates, ''],
    ['Total Applications', totals.applications, totals.activeApplications ? `${totals.activeApplications} active` : ''],
    ['Unread Notifications', totals.unreadNotifications, totals.unreadNotifications > 0 ? 'needs attention' : 'all caught up'],
    ['Messages (30d)', totals.messagesThisMonth, 'candidate communications'],
  ]
  
  interface StageStat { current_stage: string; count: number }
interface AppStat { status_key: string; count: number }

  const stageData = stageStats.map((s: StageStat, i: number) => ({
    stage: s.current_stage.replace(/_/g, ' '),
    count: s.count,
    color: COLORS[i % COLORS.length]
  }))
  
  const appData = appStats.map((s: AppStat, i: number) => ({
    status: s.status_key.replace(/_/g, ' '),
    count: s.count,
    color: COLORS[i % COLORS.length]
  }))
  
  return (
    <>
      <PageHead title="Agency Dashboard" hint="Overview of your overseas recruitment pipeline." />
      
      <div className="panel mb-6 grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x [&>div]:border-b [&>div]:border-line md:[&>div:nth-last-child(-n+4)]:border-b-0">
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
          <h2 className="mb-4 font-bold">Candidates by Stage</h2>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={stageData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                fill="#8884d8"
                dataKey="count"
                nameKey="stage"
                label={({ stage, percent }) => `${stage} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {stageData.map((entry: { color: string }, index: number) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value: number) => [value, 'candidates']} />
            </PieChart>
          </ResponsiveContainer>
          {stageData.length === 0 && <p className="text-sm text-muted text-center mt-8">No candidates yet</p>}
        </div>
        
        <div className="panel p-5">
          <h2 className="mb-4 font-bold">Applications by Status</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={appData} layout="vertical">
              <CartesianGrid stroke="#DCE5E0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} width={40} allowDecimals={false} />
              <YAxis type="category" dataKey="status" tick={{ fontSize: 11 }} width={160} />
              <Tooltip formatter={(v: number) => [v, 'applications']} />
              <Bar dataKey="count" name="Applications" radius={[0, 3, 3, 0]}>
                {appData.map((entry: { color: string }, index: number) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          {appData.length === 0 && <p className="text-sm text-muted text-center mt-8">No applications yet</p>}
        </div>
      </div>
      
      <div className="grid gap-6 lg:grid-cols-2 mt-6">
        <div className="panel p-5">
          <h2 className="mb-4 font-bold">Quick Actions</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <button className="btn-secondary flex items-center gap-3 p-4 text-left hover:bg-brand-light transition-colors">
              <Users className="text-brand" size={20} />
              <div>
                <div className="font-medium">Add Candidate</div>
                <div className="text-xs text-muted">Register new candidate</div>
              </div>
            </button>
            <button className="btn-secondary flex items-center gap-3 p-4 text-left hover:bg-brand-light transition-colors">
              <ClipboardList className="text-brand" size={20} />
              <div>
                <div className="font-medium">Create Application</div>
                <div className="text-xs text-muted">Start new application</div>
              </div>
            </button>
            <button className="btn-secondary flex items-center gap-3 p-4 text-left hover:bg-brand-light transition-colors">
              <FileText className="text-brand" size={20} />
              <div>
                <div className="font-medium">Upload Documents</div>
                <div className="text-xs text-muted">Manage document templates</div>
              </div>
            </button>
            <button className="btn-secondary flex items-center gap-3 p-4 text-left hover:bg-brand-light transition-colors">
              <Smartphone className="text-brand" size={20} />
              <div>
                <div className="font-medium">Configure Menu</div>
                <div className="text-xs text-muted">Build WhatsApp menu</div>
              </div>
            </button>
          </div>
        </div>
        
        <div className="panel p-5">
          <h2 className="mb-4 font-bold">Recent Activity</h2>
          <div className="space-y-3">
            <p className="text-sm text-muted text-center py-8">Activity feed coming soon</p>
          </div>
        </div>
      </div>
    </>
  )
}