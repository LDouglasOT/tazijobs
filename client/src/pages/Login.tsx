import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, auth } from '../api'
import SupportWidget from '../components/SupportWidget'

export default function Login() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { const r = await api('/auth/login', { method: 'POST', body: { email, password } }); auth.set(r.token); nav('/') }
    catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <form onSubmit={submit} className="panel w-full max-w-sm p-8">
        <div className="mb-1 font-display text-xl font-bold tracking-tight text-brand">TAZI<span className="text-accent">JOBS</span></div>
        <h1 className="text-2xl font-bold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Manage numbers, jobs, people and payments.</p>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" className="input mb-4" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
        <label className="label" htmlFor="pw">Password</label>
        <input id="pw" className="input mb-4" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
        {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <SupportWidget />
    </div>
  )
}
