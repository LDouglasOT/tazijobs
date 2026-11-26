import { useState } from 'react'
import { BadgeCheck, Ban, Eye, EyeOff, CalendarPlus, Building2, Briefcase, Mail, MapPin, Globe, Phone, X } from 'lucide-react'
import { api, date, ugx } from '../api'
import { Badge, PageHead, Table, Tabs, useLoad, Modal } from '../components/ui'

export default function People() {
  const [tab, setTab] = useState('Employers')
  const [selectedCompany, setSelectedCompany] = useState<any>(null)
  const employers = useLoad<any[]>(() => api('/companies'))
  const seekers = useLoad<any[]>(() => api('/seekers'))

  const loadCompany = async (id: string) => {
    const data = await api(`/companies/${id}`)
    setSelectedCompany(data)
  }

  return (
    <>
      <PageHead title="Employers & seekers" hint="Verify companies, see who has an active paid profile, and remove abusive accounts." />
      <Tabs tabs={['Employers', 'Job seekers']} value={tab} onChange={setTab} />
      {tab === 'Employers' ? (
        <Table rows={employers.data || []} empty="No employers yet." cols={[
          { head: 'Company', render: c => <div><div className="font-medium">{c.name} {c.verified && <BadgeCheck size={15} className="inline text-brand" />}</div><div className="text-xs text-muted">{c.location}</div></div> },
          { head: 'WhatsApp', render: c => `+${c.phone}` },
          { head: 'Jobs', render: c => c.jobs },
          { head: 'Joined', render: c => date(c.created_at) },
          { head: '', render: c => (
            <div className="flex justify-end gap-1">
              <button className="btn-secondary btn-sm" onClick={() => loadCompany(c.id)}>View</button>
              <button className="btn-ghost" onClick={async () => { await api(`/companies/${c.id}`, { method: 'PATCH', body: { verified: !c.verified } }); employers.reload() }}>{c.verified ? 'Remove badge' : 'Verify'}</button>
              <button title={c.banned ? 'Unban' : 'Ban'} className="btn-danger !px-2" onClick={async () => { await api(`/users/${c.owner_id}/ban`, { method: 'PATCH', body: { banned: !c.banned } }); employers.reload() }}><Ban size={15} /></button>
            </div>) },
        ]} />
      ) : (
        <Table rows={seekers.data || []} empty="No job seeker profiles yet." cols={[
          { head: 'Seeker', render: s => <div><div className="font-medium">{s.full_name}</div><div className="text-xs text-muted">{s.headline} · {s.location} · {s.experience_years} yrs</div></div> },
          { head: 'WhatsApp', render: s => `+${s.phone}` },
          { head: 'Profile', render: s => <div><Badge tone={s.active ? 'green' : 'grey'}>{s.active ? 'active' : 'expired'}</Badge><div className="mt-1 text-xs text-muted">until {date(s.subscription_expires_at)}</div></div> },
          { head: 'Applied', render: s => s.applications },
          { head: '', render: s => (
            <div className="flex justify-end gap-1">
              <button title="Give 30 free days" className="btn-ghost !px-2" onClick={async () => { await api(`/seekers/${s.id}`, { method: 'PATCH', body: { grant_days: 30 } }); seekers.reload() }}><CalendarPlus size={15} /></button>
              <button title={s.is_visible ? 'Hide from employers' : 'Show to employers'} className="btn-ghost !px-2" onClick={async () => { await api(`/seekers/${s.id}`, { method: 'PATCH', body: { is_visible: !s.is_visible } }); seekers.reload() }}>{s.is_visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
              <button title={s.banned ? 'Unban' : 'Ban'} className="btn-danger !px-2" onClick={async () => { await api(`/users/${s.user_id}/ban`, { method: 'PATCH', body: { banned: !s.banned } }); seekers.reload() }}><Ban size={15} /></button>
            </div>) },
        ]} />
      )}

      {selectedCompany && (
        <Modal title={selectedCompany.company.name} onClose={() => setSelectedCompany(null)} size="lg">
          <div className="space-y-6">
            {/* Company Info */}
            <div className="panel p-4 grid gap-4 md:grid-cols-2">
              <div className="flex items-start gap-3">
                <Building2 className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <h3 className="text-lg font-bold">{selectedCompany.company.name}</h3>
                  <p className="text-sm text-muted">Owner: {selectedCompany.company.owner_name}</p>
                  <p className="text-sm text-muted">WhatsApp: +{selectedCompany.company.phone}</p>
                  {selectedCompany.company.verified && <Badge tone="green" className="mt-2 inline-block">✅ Verified Employer</Badge>}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted">Location</p>
                  <p className="font-medium">{selectedCompany.company.location || '—'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted">Email</p>
                  <p className="font-medium">{selectedCompany.company.email || '—'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Globe className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted">Website</p>
                  <p className="font-medium">{selectedCompany.company.website ? (
                    <a href={selectedCompany.company.website} target="_blank" rel="noopener noreferrer" className="text-brand underline">
                      {selectedCompany.company.website}
                    </a>
                  ) : '—'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted">WhatsApp</p>
                  <p className="font-medium">+{selectedCompany.company.phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Briefcase className="w-12 h-12 rounded-lg bg-brand/10 text-brand flex items-center justify-center flex-shrink-0" />
                <div>
                  <p className="text-sm text-muted">Description</p>
                  <p className="font-medium">{selectedCompany.company.description || '—'}</p>
                </div>
              </div>
            </div>

            {/* Jobs */}
            <div>
              <h4 className="font-bold mb-3">Jobs ({selectedCompany.jobs?.length || 0})</h4>
              {selectedCompany.jobs?.length ? (
                <div className="space-y-2">
                  {selectedCompany.jobs.map((job: any) => (
                    <div key={job.id} className="panel p-3 flex flex-col md:flex-row md:items-center gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium">{job.title}</span>
                          <Badge tone={job.status === 'active' ? 'green' : job.status === 'pending' ? 'amber' : 'grey'}>{job.status}</Badge>
                        </div>
                        <div className="text-xs text-muted flex flex-wrap gap-4 mt-1">
                          <span>{job.location}</span>
                          <span>{job.job_type}</span>
                          {job.salary && <span>{ugx(job.salary)}</span>}
                          <span>{job.category_name}</span>
                        </div>
                      </div>
                      <div className="text-sm text-muted">
                        {date(job.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="panel p-6 text-center text-muted">No jobs posted yet</div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}