import { q, one, getSettings, ancestry } from '../../db.js'
import { register, onGlobal, states, startForm, drillCategory, type FormField, type Ctx } from '../core.js'
import { getJob, categoryPath, publishJob } from '../../services/jobsvc.js'
import { jobCard, profileCard, dmy, ugx } from '../../services/fmt.js'
import { push } from '../../services/notify.js'

const company = (userId: string) => one('SELECT * FROM companies WHERE owner_id=$1', [userId])

// ─────────────────────────── COMPANY PROFILE ───────────────────────────
const COMPANY_FIELDS: FormField[] = [
  { key: 'name', label: 'Name', prompt: 'What is your *company or business name*?', type: 'text' },
  { key: 'description', label: 'About', prompt: 'Describe what the company does (1–3 lines).', type: 'text' },
  { key: 'location', label: 'Location', prompt: 'Where are you based? (town / district)', type: 'text' },
  { key: 'website', label: 'Website', prompt: 'Website or social page (or skip).', type: 'text', required: false },
  { key: 'email', label: 'Email', prompt: 'Contact email (or skip).', type: 'text', required: false },
]

register('e_company', {
  async enter(c) {
    const co = await company(c.user.id)
    if (!co) return startForm(c, { title: 'Company profile', fields: COMPANY_FIELDS, key: 'company', next: 'e_company_industry' })
    await c.say(`🏢 *${co.name}*${co.verified ? ' ✅ Verified' : ''}\n${co.description || ''}\n📍 ${co.location || '—'}${co.website ? `\n🔗 ${co.website}` : ''}${co.email ? `\n✉️ ${co.email}` : ''}`)
    await c.menu({ text: 'Company profile', options: [{ id: 'edit', title: '✏️ Edit' }, { id: 'home', title: '🏠 Main menu' }] })
  },
  async on(c, i) {
    if (i.id === 'edit') return startForm(c, { title: 'Company profile', fields: COMPANY_FIELDS, key: 'company', next: 'e_company_industry' })
    return c.go('menu')
  },
})
register('e_company_industry', {
  enter: c => drillCategory(c, { key: 'industry', next: 'e_company_save', intro: 'Pick your company’s main *industry*:' }),
})
register('e_company_save', {
  async enter(c) {
    const a = c.data.company || {}
    await q(
      `INSERT INTO companies(owner_id, name, description, category_id, location, website, email) VALUES($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (owner_id) DO UPDATE SET name=$2, description=$3, category_id=$4, location=$5, website=$6, email=$7`,
      [c.user.id, a.name, a.description || null, c.data.industry || null, a.location || null, a.website || null, a.email || null])
    await c.say('✅ Company profile saved.')
    await c.menu({ text: 'Ready to hire?', options: [{ id: 'post', title: '➕ Post a job' }, { id: 'home', title: '🏠 Main menu' }] })
    c.conv.state = 'e_after_company'; await c.save()
  },
})
register('e_after_company', { async on(c, i) { return c.go(i.id === 'post' ? 'e_post' : 'menu') } })

// ─────────────────────────── POST A JOB (field → sub-field → dynamic form) ───────────────────────────
register('e_post', {
  async enter(c) {
    if (!(await company(c.user.id))) { await c.say('First, let’s set up your company profile — employers see this on every job.'); return c.go('e_company') }
    const s = await getSettings()
    const n = await one(`SELECT count(*)::int n FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND j.status IN ('active','pending')`, [c.user.id])
    if (n.n >= s.max_active_jobs) { await c.say(`You already have ${n.n} open jobs. Close one before posting another.`); return c.go('menu') }
    return drillCategory(c, { key: 'jobCat', next: 'e_post_form' })
  },
})

register('e_post_form', {
  async enter(c) {
    const path = await ancestry(c.data.jobCat)
    const ids = path.map(p => p.id)
    const rows = await q(
      `SELECT * FROM form_fields WHERE is_active AND (category_id IS NULL OR category_id = ANY($1::int[])) ORDER BY (category_id IS NOT NULL), position, id`, [ids])
    const fields: FormField[] = rows.map(r => ({
      key: r.key, label: r.label, prompt: r.prompt || r.label, type: r.type, options: r.options, required: r.required,
    }))
    await c.say(`📂 *${path.map(p => p.name).join(' › ')}*\nLet’s describe the job — a few quick questions.`)
    return startForm(c, { title: 'New job', fields, key: 'jobAnswers', next: 'e_post_preview' })
  },
})

const CORE = new Set(['title', 'job_type', 'location', 'salary', 'description', 'deadline'])

register('e_post_preview', {
  async enter(c) {
    const a = c.data.jobAnswers || {}
    const co = await company(c.user.id)
    const labels = await q('SELECT key, label FROM form_fields')
    const label = (k: string) => labels.find(l => l.key === k)?.label || k
    const extra: Record<string, any> = {}
    for (const [k, v] of Object.entries(a)) if (!CORE.has(k)) extra[label(k)] = v
    c.data.jobDraft = { ...Object.fromEntries([...CORE].map(k => [k, a[k] ?? null])), extra }
    await c.wa.text(c.jid, '👀 *Preview*\n\n' + jobCard({
      ...c.data.jobDraft, ref_no: '—', company_name: co.name, verified: co.verified, path: await categoryPath(c.data.jobCat),
    }))
    const s = await getSettings()
    await c.menu({
      text: s.job_post_fee > 0 ? `Publish this job? Posting costs *${ugx(s.job_post_fee)}*.` : 'Publish this job?',
      options: [{ id: 'go', title: '✅ Publish' }, { id: 'redo', title: '✏️ Start over' }, { id: 'cancel', title: '✖️ Cancel' }],
    })
  },
  async on(c, i) {
    if (i.id === 'redo') return c.go('e_post')
    if (i.id === 'cancel') return c.go('menu')
    if (i.id !== 'go') return states.e_post_preview.enter!(c)
    const d = c.data.jobDraft
    const co = await company(c.user.id)
    const s = await getSettings()
    const job = await one(
      `INSERT INTO jobs(company_id, category_id, title, description, location, job_type, salary, deadline, extra, status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [co.id, c.data.jobCat, d.title, d.description, d.location, d.job_type, d.salary, d.deadline, JSON.stringify(d.extra), s.job_post_fee > 0 ? 'awaiting_payment' : 'draft'])
    if (s.job_post_fee > 0) {
      return c.go('s_pay', { payRef: job.id, payPurpose: 'job_posting', payAmount: s.job_post_fee })
    }
    const status = await publishJob(job.id)
    await c.say(status === 'active' ? '🎉 *Your job is live!* Job seekers can find it now, and matching alert subscribers were notified.' : '✅ Submitted — it will go live once our team approves it.')
    await c.menu({ text: 'What next?', options: [{ id: 'talent', title: '🔍 Find talent' }, { id: 'post', title: '➕ Post another' }, { id: 'home', title: '🏠 Menu' }] })
    c.conv.state = 'e_after_post'; await c.save()
  },
})
register('e_after_post', { async on(c, i) { return c.go(i.id === 'talent' ? 't_start' : i.id === 'post' ? 'e_post' : 'menu') } })

// ─────────────────────────── MY JOBS / APPLICANTS ───────────────────────────
register('e_jobs', {
  async enter(c) {
    const rows = await q(
      `SELECT j.id, j.title, j.status, j.ref_no, (SELECT count(*) FROM applications a WHERE a.job_id=j.id)::int AS apps
       FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND j.status NOT IN ('draft','awaiting_payment') ORDER BY j.created_at DESC LIMIT 40`, [c.user.id])
    if (!rows.length) { await c.say('You have not posted any jobs yet.'); return c.menu({ text: 'Post your first job?', options: [{ id: 'post', title: '➕ Post a job' }, { id: 'home', title: '🏠 Menu' }] }) }
    await c.menu({
      text: '📋 *Your jobs*', button: 'Choose a job',
      options: [...rows.map(r => ({ id: 'm:' + r.id, title: r.title, desc: `${r.status} • ${r.apps} applicant${r.apps === 1 ? '' : 's'}` })), { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'post') return c.go('e_post')
    if (i.id === 'home') return c.go('menu')
    if (i.id?.startsWith('m:')) return manage(c, i.id.slice(2))
    return states.e_jobs.enter!(c)
  },
})

async function manage(c: Ctx, jobId: string) {
  const j = await getJob(jobId)
  if (!j || j.owner_id !== c.user.id) return c.go('e_jobs')
  c.data.manageJob = jobId
  c.conv.state = 'e_manage'; await c.save()
  const apps = await one('SELECT count(*)::int n FROM applications WHERE job_id=$1', [jobId])
  const inv = await one('SELECT count(*)::int n FROM invites WHERE job_id=$1', [jobId])
  await c.wa.text(c.jid, `*${j.title}* _(J${j.ref_no})_\nStatus: *${j.status}*${j.expires_at ? ` • expires ${dmy(j.expires_at)}` : ''}\n👁️ ${j.views} views • 📨 ${apps.n} applicants • 💌 ${inv.n} invites`)
  const open = j.status === 'active'
  await c.menu({ text: 'Manage this job', options: [{ id: 'apps', title: '👥 Applicants' }, { id: open ? 'close' : 'reopen', title: open ? '🔒 Close job' : '🔓 Reopen job' }, { id: 'back', title: '⬅️ My jobs' }, { id: 'home', title: '🏠 Main menu' }] })
}

register('e_manage', {
  async on(c, i) {
    console.log('[E_MANAGE DEBUG] on:', { input: i, hasId: !!i.id, text: i.text })
    const id = c.data.manageJob
    if (i.id === 'back') return c.go('e_jobs')
    if (i.id === 'close') { await q(`UPDATE jobs SET status='closed' WHERE id=$1`, [id]); await c.say('🔒 Job closed.'); return manage(c, id) }
    if (i.id === 'reopen') {
      const s = await getSettings()
      await q(`UPDATE jobs SET status='active', expires_at=now() + ($2 || ' days')::interval WHERE id=$1 AND status IN ('closed','expired')`, [id, String(s.job_duration_days)])
      await c.say('🔓 Job is open again.'); return manage(c, id)
    }
    if (i.id === 'apps') {
      const rows = await q(
        `SELECT a.id, a.status, p.full_name, p.headline FROM applications a JOIN seeker_profiles p ON p.user_id=a.seeker_id
         WHERE a.job_id=$1 ORDER BY a.created_at DESC LIMIT 40`, [id])
      if (!rows.length) { await c.say('No applicants yet. Try *Find talent* to invite people.'); return manage(c, id) }
      return c.menu({
        text: '👥 Applicants', button: 'View',
        options: [...rows.map(r => ({ id: 'app:view:' + r.id, title: r.full_name, desc: `${r.headline || ''} • ${r.status}` })), { id: 'back', title: '⬅️ Back' }, { id: 'home', title: '🏠 Main menu' }],
      })
    }
    // No button clicked - re-show the menu
    console.log('[E_MANAGE DEBUG] free text input, re-showing menu')
    return manage(c, id)
  },
})

onGlobal('app', async (c, [action, id]) => {
  const a = await one(
    `SELECT a.*, j.title, co.name AS company, co.owner_id, u.phone AS seeker_phone, p.*, a.status AS app_status, a.id AS app_id
     FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id
     JOIN users u ON u.id=a.seeker_id LEFT JOIN seeker_profiles p ON p.user_id=a.seeker_id WHERE a.id=$1`, [id])
  if (!a || a.owner_id !== c.user.id) return c.say('That applicant could not be found.')
  if (action === 'view') {
    const docs = await q('SELECT doc_label, file_name, note, status FROM application_documents WHERE application_id=$1', [id])
    const docText = docs.length ? `\n\n📎 *Documents*\n` + docs.map(d => `• ${d.doc_label}: ${d.file_name || d.note || '—'} (${d.status})`).join('\n') : ''
    await c.wa.text(c.jid, `*Applicant for ${a.title}*\n\n${profileCard({ ...a, phone: a.seeker_phone }, true)}${a.note ? `\n\n💬 “${a.note}”` : ''}${docText}\n\nStatus: *${a.app_status}*${a.fee_paid ? ' • 💰 fee paid' : ''}`)
    return c.menu({
      text: 'Update status', options: a.app_status === 'shortlisted'
        ? [{ id: `app:hired:${id}`, title: '🎉 Mark hired' }, { id: `app:rejected:${id}`, title: '✖️ Decline' }, { id: 'nav:menu', title: '🏠 Menu' }]
        : [{ id: `app:shortlisted:${id}`, title: '⭐ Shortlist' }, { id: `app:rejected:${id}`, title: '✖️ Decline' }, { id: 'nav:menu', title: '🏠 Menu' }],
    })
  }
  if (!['shortlisted', 'rejected', 'hired'].includes(action)) return
  await q('UPDATE applications SET status=$2 WHERE id=$1', [id, action])
  const msg = {
    shortlisted: `⭐ *Good news!* ${a.company} shortlisted you for *${a.title}*. They may contact you soon.`,
    hired: `🎉 *Congratulations!* ${a.company} selected you for *${a.title}*.`,
    rejected: `Update: ${a.company} did not move forward with your application for *${a.title}*. Keep going — more jobs are waiting.`,
  }[action as 'shortlisted' | 'hired' | 'rejected']
  await push(a.seeker_phone, msg, [{ id: 'nav:search', title: 'Find more jobs' }])
  await c.say(`Done — ${a.full_name} marked as *${action}* and notified.`)
})
