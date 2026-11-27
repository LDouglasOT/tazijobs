import { q, one, getSettings, ancestry } from '../../db.js'
import { register, states, startForm, drillCategory, type FormField, type Ctx } from '../core.js'
import { getJob, categoryPath, publishJob } from '../../services/jobsvc.js'
import { jobCard, ugx } from '../../services/fmt.js'

const operator = (userId: string) => one('SELECT * FROM field_operators WHERE user_id=$1', [userId])
const company = (userId: string) => one('SELECT * FROM companies WHERE owner_id=$1', [userId])

/** Make sure an operator has a company to post under (their own name/region). */
async function ensureCompany(c: Ctx) {
  const existing = await company(c.user.id)
  if (existing) return existing
  const op = await operator(c.user.id)
  return one(
    `INSERT INTO companies(owner_id, name, location) VALUES($1,$2,$3)
     ON CONFLICT (owner_id) DO UPDATE SET name=COALESCE(companies.name, EXCLUDED.name) RETURNING *`,
    [c.user.id, op?.name || c.user.name || 'Field Operator', op?.region || null])
}

// ─────────────────────────── OPERATOR MENU ───────────────────────────
register('op_menu', {
  async enter(c) {
    const s = await getSettings()
    const op = await operator(c.user.id)
    await c.menu({
      title: 'Field operator menu', text: `*${s.brand}* — Operator hub\n👷 ${op?.name || c.user.name || 'Operator'}${op?.region ? ` • 📍 ${op.region}` : ''}`, button: 'Open menu',
      options: [
        { id: 'post', title: '➕ Post a job', desc: 'Skilled or unskilled — choose fields' },
        { id: 'myjobs', title: '📋 My posted jobs', desc: 'Views, applicants, performance' },
        { id: 'callbacks', title: '📞 Callback requests', desc: 'People who asked you to call' },
        { id: 'perf', title: '📊 My performance' },
        { id: 'switch', title: '🔁 Switch to job seeker' },
      ],
    })
  },
  async on(c, i) {
    const map: Record<string, string> = { post: 'op_post', myjobs: 'op_jobs', callbacks: 'op_callbacks', perf: 'op_perf' }
    if (i.id === 'switch') {
      await q('UPDATE users SET active_role=$2 WHERE id=$1', [c.user.id, 'seeker'])
      c.user.active_role = 'seeker'
      return c.go('menu')
    }
    if (i.id && map[i.id]) return c.go(map[i.id])
    return states.op_menu.enter!(c)
  },
})

// ─────────────────────────── POST A JOB ───────────────────────────
register('op_post', {
  async enter(c) {
    await ensureCompany(c)
    const s = await getSettings()
    const n = await one(`SELECT count(*)::int n FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND j.status IN ('active','pending')`, [c.user.id])
    if (n.n >= s.max_active_jobs) { await c.say(`You already have ${n.n} open jobs. Close one before posting another.`); return c.go('op_menu') }
    return c.menu({
      text: 'What kind of job is this? (both are posted the same way)',
      options: [
        { id: 'skilled', title: '🛠️ Skilled job', desc: 'e.g. technician, accountant, driver' },
        { id: 'unskilled', title: '🧹 Unskilled / casual', desc: 'e.g. cleaner, porter, garden work' },
      ],
    })
  },
  async on(c, i) {
    if (i.id !== 'skilled' && i.id !== 'unskilled') return states.op_post.enter!(c)
    c.data.skillLevel = i.id
    return drillCategory(c, { key: 'jobCat', next: 'op_post_form' })
  },
})

register('op_post_form', {
  async enter(c) {
    const path = await ancestry(c.data.jobCat)
    const ids = path.map(p => p.id)
    const rows = await q(
      `SELECT * FROM form_fields WHERE is_active AND (category_id IS NULL OR category_id = ANY($1::int[])) ORDER BY (category_id IS NOT NULL), position, id`, [ids])
    const fields: FormField[] = rows.map(r => ({
      key: r.key, label: r.label, prompt: r.prompt || r.label, type: r.type, options: r.options, required: r.required,
    }))
    // application fee is set on first entry of the job, then editable by the admin
    fields.push({ key: 'application_fee', label: 'Application fee', prompt: `What *application fee* should a seeker pay to apply? (UGX, send 0 for free)`, type: 'number', required: false } as FormField)
    const docs = c.data.jobDocs || []
    await c.say(`📂 *${path.map(p => p.name).join(' › ')}*\nLet's describe the job.`)
    return startForm(c, { title: 'New job', fields, key: 'jobAnswers', next: 'op_post_preview' })
  },
})

const CORE = new Set(['title', 'job_type', 'location', 'salary', 'description', 'deadline', 'application_fee'])

register('op_post_preview', {
  async enter(c) {
    const a = c.data.jobAnswers || {}
    const co = await company(c.user.id)
    const op = await operator(c.user.id)
    const labels = await q('SELECT key, label FROM form_fields')
    const label = (k: string) => labels.find(l => l.key === k)?.label || k
    const extra: Record<string, any> = {}
    for (const [k, v] of Object.entries(a)) if (!CORE.has(k)) extra[label(k)] = v
    c.data.jobDraft = {
      ...Object.fromEntries([...CORE].map(k => [k, k === 'application_fee' ? Number(a[k] || 0) : (a[k] ?? null)])),
      extra, skill_level: c.data.skillLevel || 'skilled', field_operator_id: op?.id || null,
    }
    await c.wa.text(c.jid, '👀 *Preview*\n\n' + jobCard({
      ...c.data.jobDraft, ref_no: '—', company_name: co.name, verified: co.verified, path: await categoryPath(c.data.jobCat),
    }) + `\n\n💳 Application fee: *${ugx(c.data.jobDraft.application_fee)}*`)
    await c.menu({
      text: 'Publish this job?',
      options: [{ id: 'go', title: '✅ Publish' }, { id: 'redo', title: '✏️ Start over' }, { id: 'cancel', title: '✖️ Cancel' }],
    })
  },
  async on(c, i) {
    if (i.id === 'redo') return c.go('op_post')
    if (i.id === 'cancel') return c.go('op_menu')
    if (i.id !== 'go') return states.op_post_preview.enter!(c)
    const d = c.data.jobDraft
    const co = await company(c.user.id)
    const s = await getSettings()
    const job = await one(
      `INSERT INTO jobs(company_id, category_id, title, description, location, job_type, salary, deadline, extra, status, application_fee, skill_level, field_operator_id, preview_summary)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [co.id, c.data.jobCat, d.title, d.description, d.location, d.job_type, d.salary, d.deadline, JSON.stringify(d.extra),
       s.job_post_fee > 0 ? 'awaiting_payment' : 'draft', d.application_fee, d.skill_level, d.field_operator_id, d.description?.slice(0, 160) || null])
    if (s.job_post_fee > 0) {
      return c.go('s_pay', { payRef: job.id, payPurpose: 'job_posting', payAmount: s.job_post_fee })
    }
    const status = await publishJob(job.id)
    await c.say(status === 'active' ? '🎉 *Your job is live!* Seekers can find it now.' : '✅ Submitted — it will go live once our team approves it.')
    await c.menu({ text: 'What next?', options: [{ id: 'post', title: '➕ Post another' }, { id: 'myjobs', title: '📋 My jobs' }, { id: 'home', title: '🏠 Menu' }] })
    c.conv.state = 'op_after_post'; await c.save()
  },
})
register('op_after_post', { async on(c, i) { return c.go(i.id === 'post' ? 'op_post' : i.id === 'myjobs' ? 'op_jobs' : 'op_menu') } })

// ─────────────────────────── MY JOBS + PERFORMANCE ───────────────────────────
register('op_jobs', {
  async enter(c) {
    const rows = await q(
      `SELECT j.id, j.title, j.status, j.ref_no, j.views, j.application_fee, j.skill_level,
        (SELECT count(*) FROM applications a WHERE a.job_id=j.id)::int AS apps
       FROM jobs j JOIN companies co ON co.id=j.company_id
       WHERE co.owner_id=$1 AND j.status NOT IN ('draft','awaiting_payment') ORDER BY j.created_at DESC LIMIT 40`, [c.user.id])
    if (!rows.length) { await c.say('You have not posted any jobs yet.'); return c.menu({ text: 'Post your first job?', options: [{ id: 'post', title: '➕ Post a job' }, { id: 'home', title: '🏠 Menu' }] }) }
    await c.menu({
      text: '📋 *Your posted jobs*', button: 'Choose a job',
      options: [...rows.map(r => ({ id: 'm:' + r.id, title: r.title, desc: `${r.status} • ${r.skill_level} • ${r.apps} applicants • ${ugx(r.application_fee)}` })), { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'post') return c.go('op_post')
    if (i.id === 'home') return c.go('op_menu')
    if (i.id?.startsWith('m:')) return manage(c, i.id.slice(2))
    return states.op_jobs.enter!(c)
  },
})

async function manage(c: Ctx, jobId: string) {
  const j = await getJob(jobId)
  if (!j || j.owner_id !== c.user.id) return c.go('op_jobs')
  c.data.manageJob = jobId
  c.conv.state = 'op_manage'; await c.save()
  const apps = await one('SELECT count(*)::int n FROM applications WHERE job_id=$1', [jobId])
  const paid = await one(`SELECT count(*)::int n FROM applications WHERE job_id=$1 AND fee_paid`, [jobId])
  await c.wa.text(c.jid, `*${j.title}* _(J${j.ref_no})_\nStatus: *${j.status}* • ${j.skill_level}\n💳 Fee ${ugx(j.application_fee)}\n👁️ ${j.views} views • 📨 ${apps.n} applicants • 💰 ${paid.n} paid`)
  const open = j.status === 'active'
  await c.menu({ text: 'Manage this job', options: [{ id: 'apps', title: '👥 Applicants' }, { id: open ? 'close' : 'reopen', title: open ? '🔒 Close job' : '🔓 Reopen job' }, { id: 'back', title: '⬅️ My jobs' }, { id: 'home', title: '🏠 Main menu' }] })
}

register('op_manage', {
  async on(c, i) {
    const id = c.data.manageJob
    if (i.id === 'back') return c.go('op_jobs')
    if (i.id === 'close') { await q(`UPDATE jobs SET status='closed' WHERE id=$1`, [id]); await c.say('🔒 Job closed.'); return manage(c, id) }
    if (i.id === 'reopen') {
      const s = await getSettings()
      await q(`UPDATE jobs SET status='active', expires_at=now() + ($2 || ' days')::interval WHERE id=$1 AND status IN ('closed','expired')`, [id, String(s.job_duration_days)])
      await c.say('🔓 Job is open again.'); return manage(c, id)
    }
    if (i.id === 'apps') {
      const rows = await q(
        `SELECT a.id, a.status, a.fee_paid, p.full_name, p.headline FROM applications a JOIN seeker_profiles p ON p.user_id=a.seeker_id
         WHERE a.job_id=$1 ORDER BY a.created_at DESC LIMIT 40`, [id])
      if (!rows.length) { await c.say('No applicants yet.'); return manage(c, id) }
      return c.menu({
        text: '👥 Applicants', button: 'View',
        options: [...rows.map(r => ({ id: 'app:view:' + r.id, title: r.full_name, desc: `${r.headline || ''} • ${r.status}${r.fee_paid ? ' • paid' : ''}` })), { id: 'back', title: '⬅️ Back' }, { id: 'home', title: '🏠 Main menu' }],
      })
    }
    return manage(c, id)
  },
})

register('op_callbacks', {
  async enter(c) {
    const op = await operator(c.user.id)
    if (!op) { await c.say('No operator profile.'); return c.go('op_menu') }
    const rows = await q(
      `SELECT cr.id, cr.phone, cr.name, cr.message, cr.status, cr.created_at, j.title
         FROM callback_requests cr LEFT JOIN jobs j ON j.id=cr.job_id
        WHERE cr.operator_id=$1 ORDER BY cr.created_at DESC LIMIT 40`, [op.id])
    if (!rows.length) { await c.say('No callback requests yet.'); return c.go('op_menu') }
    return c.menu({
      text: '📞 *Callback requests*', button: 'Open',
      options: [...rows.map(r => ({ id: 'cb:' + r.id, title: `${r.name || 'User'} • +${r.phone}`, desc: `${r.title || 'General'} • ${r.status}` })), { id: 'back', title: '⬅️ Menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'back') return c.go('op_menu')
    if (i.id?.startsWith('cb:')) {
      const id = i.id.slice(3)
      const r = await one('SELECT * FROM callback_requests WHERE id=$1', [id])
      if (!r) return c.go('op_callbacks')
      await c.wa.text(c.jid, `📞 *Callback request*\n👤 ${r.name || 'User'} • +${r.phone}\n💼 ${r.message || '—'}\nStatus: *${r.status}*`)
      return c.menu({ text: 'Update status', options: [
        { id: 'done:' + id, title: '✅ Mark as done' },
        { id: 'contacted:' + id, title: '📲 Mark contacted' },
        { id: 'back', title: '⬅️ Back' },
      ] })
    }
    if (i.id?.startsWith('done:') || i.id?.startsWith('contacted:')) {
      const [act, id] = i.id.split(':')
      await q('UPDATE callback_requests SET status=$2 WHERE id=$1', [id, act])
      await c.say('Updated.')
      return c.go('op_callbacks')
    }
    return c.go('op_callbacks')
  },
})

register('op_perf', {
  async enter(c) {
    const row = await one(
      `SELECT
        (SELECT count(*) FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1)::int jobs,
        (SELECT count(*) FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND j.status='active')::int active,
        (SELECT COALESCE(sum(j.views),0) FROM jobs j JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1)::int views,
        (SELECT count(*) FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1)::int applicants,
        (SELECT count(*) FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND a.fee_paid)::int paid,
        (SELECT count(*) FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id WHERE co.owner_id=$1 AND a.status='hired')::int hired`,
      [c.user.id])
    await c.say(`📊 *Your performance*\n\n💼 Jobs posted: *${row.jobs}* (active ${row.active})\n👁️ Total views: *${row.views}*\n📨 Applicants: *${row.applicants}*\n💰 Paid applications: *${row.paid}*\n🎉 Hired: *${row.hired}*`)
    await c.go('op_menu')
  },
})