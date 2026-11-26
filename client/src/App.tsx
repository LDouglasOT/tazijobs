import { Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Smartphone, 
  Briefcase, 
  Users, 
  Inbox, 
  Wallet, 
  FolderTree, 
  Megaphone, 
  Settings as Cog, 
  LogOut,
  Building2,
  Shield
} from 'lucide-react'
import { auth } from './api'
import Login from './pages/Login'
import Overview from './pages/Overview'
import Numbers from './pages/Numbers'
import Jobs from './pages/Jobs'
import People from './pages/People'
import Applications from './pages/Applications'
import Payments from './pages/Payments'
import Categories from './pages/Categories'
import Broadcast from './pages/Broadcast'
import Settings from './pages/Settings'
import { CompanyAdminShell } from './pages/CompanyAdminShell'
import CompanyDashboard from './pages/CompanyDashboard'
import CompanyCandidates from './pages/CompanyCandidates'
import CompanyCandidateDetail from './pages/CompanyCandidateDetail'
import CompanyApplications from './pages/CompanyApplications'
import CompanyDocuments from './pages/CompanyDocuments'
import CompanyMessages from './pages/CompanyMessages'
import CompanyNotifications from './pages/CompanyNotifications'
import CompanyMenu from './pages/CompanyMenu'
import CompanyTemplates from './pages/CompanyTemplates'
import CompanyStatuses from './pages/CompanyStatuses'
import CompanyPayments from './pages/CompanyPayments'
import CompanySettings from './pages/CompanySettings'

const superAdminNav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/numbers', label: 'WhatsApp numbers', icon: Smartphone },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/people', label: 'Employers & seekers', icon: Users },
  { to: '/applications', label: 'Applications', icon: Inbox },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/categories', label: 'Fields & forms', icon: FolderTree },
  { to: '/broadcast', label: 'Broadcast', icon: Megaphone },
  { to: '/settings', label: 'Settings', icon: Cog },
]

function SuperAdminShell() {
  const navigate = useNavigate()
  if (!auth.get()) return <Navigate to="/login" replace />
  
  // Check if user is super_admin
  const token = auth.get()
  if (token) {
    try {
      const payload = JSON.parse(atob(token.split('.')[1]))
      if (payload.role !== 'super_admin') {
        return <Navigate to="/company" replace />
      }
    } catch (e) {
      console.error('Failed to parse token', e)
    }
  }
  
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-brand-dark text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center justify-between px-5 py-5 lg:block">
          <div className="font-display text-xl font-bold tracking-tight">JobLink</div>
          <div className="text-xs text-white/60 flex items-center gap-2">
            <Shield className="w-3 h-3" /> Super Admin
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {superAdminNav.map(n => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-white/15 font-medium' : 'text-white/75 hover:bg-white/10'}`}>
              <n.icon size={17} />{n.label}
            </NavLink>
          ))}
          <button onClick={() => { auth.clear(); navigate('/login') }} className="flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/75 hover:bg-white/10 lg:mt-6">
            <LogOut size={17} />Sign out
          </button>
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8"><Outlet /></main>
    </div>
  )
}

// Company admin routes
const companyRoutes = [
  { path: '/company', element: <CompanyDashboard /> },
  { path: '/company/candidates', element: <CompanyCandidates /> },
  { path: '/company/candidates/:id', element: <CompanyCandidateDetail /> },
  { path: '/company/applications', element: <CompanyApplications /> },
  { path: '/company/applications/:id', element: <CompanyApplications /> },
  { path: '/company/documents', element: <CompanyDocuments /> },
  { path: '/company/messages', element: <CompanyMessages /> },
  { path: '/company/notifications', element: <CompanyNotifications /> },
  { path: '/company/menu', element: <CompanyMenu /> },
  { path: '/company/templates', element: <CompanyTemplates /> },
  { path: '/company/statuses', element: <CompanyStatuses /> },
  { path: '/company/payments', element: <CompanyPayments /> },
  { path: '/company/settings', element: <CompanySettings /> },
]

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<SuperAdminShell />}>
        <Route index element={<Overview />} />
        <Route path="numbers" element={<Numbers />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="people" element={<People />} />
        <Route path="applications" element={<Applications />} />
        <Route path="payments" element={<Payments />} />
        <Route path="categories" element={<Categories />} />
        <Route path="broadcast" element={<Broadcast />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route element={<CompanyAdminShell />}>
        {companyRoutes.map(route => (
          <Route key={route.path} path={route.path} element={route.element} />
        ))}
      </Route>
    </Routes>
  )
}