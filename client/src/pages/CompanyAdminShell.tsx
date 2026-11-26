import { useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Users, 
  FileText, 
  MessageSquare, 
  Bell, 
  Settings as Cog, 
  LogOut,
  Smartphone,
  DollarSign,
  ClipboardList,
  BarChart2
} from 'lucide-react'
import { api, auth, ugx, date } from '../api'
import { useLoad } from '../components/ui'

const companyNav = [
  { to: '/company', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/company/candidates', label: 'Candidates', icon: Users },
  { to: '/company/applications', label: 'Applications', icon: ClipboardList },
  { to: '/company/documents', label: 'Documents', icon: FileText },
  { to: '/company/messages', label: 'Messages', icon: MessageSquare },
  { to: '/company/notifications', label: 'Notifications', icon: Bell },
  { to: '/company/menu', label: 'Menu Builder', icon: Smartphone },
  { to: '/company/templates', label: 'Templates', icon: FileText },
  { to: '/company/statuses', label: 'Status Pipeline', icon: BarChart2 },
  { to: '/company/payments', label: 'Payments', icon: DollarSign },
  { to: '/company/settings', label: 'Settings', icon: Cog },
]

export function CompanyAdminShell() {
  const navigate = useNavigate()
  const [agency, setAgency] = useState<{ id: string; name: string } | null>(null)
  
  if (!auth.get()) return <Navigate to="/login" replace />
  
  useEffect(() => {
    // Try to get agency from token or fetch it
    const token = auth.get()
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]))
        if (payload.agency_id) {
          setAgency({ id: payload.agency_id, name: '' })
        }
      } catch (e) {
        console.error('Failed to parse token', e)
      }
    }
  }, [])
  
  const handleLogout = () => {
    auth.clear()
    navigate('/login')
  }
  
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-brand-dark text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center justify-between px-5 py-5 lg:block">
          <div className="font-display text-xl font-bold tracking-tight">JobLink</div>
          <div className="text-xs text-white/60">Agency Portal</div>
        </div>
        {agency && (
          <div className="px-5 py-3 border-b border-white/10 text-sm text-white/80">
            Agency: <span className="font-medium">{agency.name || agency.id}</span>
          </div>
        )}
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {companyNav.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/15 font-medium' : 'text-white/75 hover:bg-white/10'}`}>
              <n.icon size={17} />{n.label}
            </NavLink>
          ))}
          <button onClick={handleLogout} className="flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/75 hover:bg-white/10 lg:mt-6">
            <LogOut size={17} />Sign out
          </button>
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8"><Outlet /></main>
    </div>
  )
}