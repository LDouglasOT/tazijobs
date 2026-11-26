import { ReactNode, useEffect, useState } from 'react'
import { X } from 'lucide-react'

export function PageHead({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {hint && <p className="mt-1 max-w-xl text-sm text-muted">{hint}</p>}
      </div>
      <div className="flex gap-2">{children}</div>
    </div>
  )
}

const tones: Record<string, string> = {
  green: 'bg-brand-soft text-brand', amber: 'bg-amber-soft text-[#8A5D00]', red: 'bg-danger-soft text-danger', grey: 'bg-canvas text-muted',
}
const statusTone: Record<string, string> = {
  active: 'green', connected: 'green', success: 'green', accepted: 'green', hired: 'green', shortlisted: 'green',
  pending: 'amber', qr: 'amber', pairing: 'amber', connecting: 'amber', reconnecting: 'amber', awaiting_payment: 'amber', applied: 'amber',
  rejected: 'red', failed: 'red', declined: 'red', logged_out: 'red', expired: 'grey', closed: 'grey', created: 'grey',
}
export function Badge({ children, tone, className }: { children: string; tone?: string; className?: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone || statusTone[children] || 'grey']} ${className || ''}`}>{children.replace('_', ' ')}</span>
}

export interface Col<T> { head: string; render: (r: T) => ReactNode; className?: string }
export function Table<T extends { id?: string | number }>({ rows, cols, empty = 'Nothing here yet.' }: { rows: T[]; cols: Col<T>[]; empty?: string }) {
  if (!rows.length) return <div className="panel p-10 text-center text-sm text-muted">{empty}</div>
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-line text-muted">{cols.map(c => <th key={c.head} className="px-4 py-3 font-medium">{c.head}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={(r.id as any) ?? i} className="border-b border-line/60 last:border-0 hover:bg-canvas/60">
              {cols.map(c => <td key={c.head} className={`px-4 py-3 align-top ${c.className || ''}`}>{c.render(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Modal({ title, onClose, children, size }: { title: string; onClose: () => void; children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  const sizeClasses = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-label={title} className={`panel w-full ${sizeClasses[size || 'md']} p-6 shadow-xl`} onMouseDown={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2>
          <button aria-label="Close" onClick={onClose} className="rounded p-1 hover:bg-canvas"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="mb-4 block"><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>
}

export function useLoad<T>(fn: () => Promise<T>, deps: any[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const reload = () => fn().then(setData).catch(e => setError(e.message))
  useEffect(() => { reload() }, deps) // eslint-disable-line
  return { data, error, reload, setData }
}

export function Tabs({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) {
  return (
    <div className="mb-4 inline-flex rounded-lg border border-line bg-white p-1">
      {tabs.map(t => <button key={t} onClick={() => onChange(t)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${t === value ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}>{t}</button>)}
    </div>
  )
}
