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
  Shield,
  Banknote,
  UserCheck
} from 'lucide-react'
import { auth } from './api'
import SupportWidget from './components/SupportWidget'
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
import Withdraw from './pages/Withdraw'
import Operators from './pages/Operators'

const nav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/numbers', label: 'WhatsApp numbers', icon: Smartphone },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/people', label: 'Employers & seekers', icon: Users },
  { to: '/operators', label: 'Field operators', icon: UserCheck },
  { to: '/applications', label: 'Applications', icon: Inbox },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/withdraw', label: 'Withdraw', icon: Banknote },
  { to: '/categories', label: 'Fields & forms', icon: FolderTree },
  { to: '/broadcast', label: 'Broadcast', icon: Megaphone },
  { to: '/settings', label: 'Settings', icon: Cog },
]

function Shell() {
  const navigate = useNavigate()
  if (!auth.get()) return <Navigate to="/login" replace />

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-gradient-to-br from-[#1E5BB8] via-[#1668B0] to-[#0E9F6E] text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center justify-between px-5 py-5 lg:block">
          <div className="font-display text-xl font-bold tracking-tight">TAZI<span className="text-accent-soft">JOBS</span></div>
          <div className="text-xs text-white/60 flex items-center gap-2">
            <Shield className="w-3 h-3" /> Admin
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {nav.map(n => (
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
      <SupportWidget />
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="numbers" element={<Numbers />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="people" element={<People />} />
        <Route path="operators" element={<Operators />} />
        <Route path="applications" element={<Applications />} />
        <Route path="payments" element={<Payments />} />
        <Route path="withdraw" element={<Withdraw />} />
        <Route path="categories" element={<Categories />} />
        <Route path="broadcast" element={<Broadcast />} />
        <Route path="settings" element={<Settings />} />
      </Route>
    </Routes>
  )
}