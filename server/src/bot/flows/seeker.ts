import { q, one, getSettings } from '../../db.js'
import { register, onGlobal, states, pickCategories, startForm, type FormField, type Ctx } from '../core.js'
import { searchJobs, getJob, hasActiveProfile, categoryPath } from '../../services/jobsvc.js'
import { jobCard, profileCard, ugx, dmy, normalizeMsisdn } from '../../services/fmt.js'
import { startPayment } from '../../services/payments.js'
import { push } from '../../services/notify.js'

const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Casual']

// ─────────────────────────── SEARCH (multi-select fields + filters) ───────────────────────────
register('s_search', { enter: c => pickCategories(c, { key: 'cats', next: 's_filters', intro: 'Which *fields* should I search? Pick as many as you like.' }) })

register('s_filters', {
  enter: c => startForm(c, {
    title: 'Refine search', key: 'filters', next: 's_results',
    fields: [
      { key: 'location', label: 'Location', prompt: 'Where? Send a town or district (or skip for anywhere).', type: 'text', required: false },
      { key: 'types', label: 'Job type', prompt: 'Which job types? Pick one or more, then Done.', type: 'multichoice', options: JOB_TYPES, required: false },
    ] as FormField[],
  }),
})

register('s_results', {
  async enter(c) {
    const f = c.data.filters || {}
    const jobs = await searchJobs({ cats: c.data.cats || [], location: f.location, types: f.types })
    c.data.results = jobs.map(j => j.id)
    if (!jobs.length) {
      return c.menu({ text: '😕 No open jobs match that yet. Turn on *job alerts* and I will message you when one appears.', options: [{ id: 'alerts', title: '🔔 Set alerts' }, { id: 'again', title: '🔎 New search' }, { id: 'home', title: '🏠 Menu' }] })
    }
    await c.menu({
      text: `Found *${jobs.length}* job${jobs.length > 1 ? 's' : ''}. Tap one to see details.`,
      button: 'View jobs', section: 'Matching jobs',
      options: [...jobs.map(j => ({ id: 'j:' + j.id, title: j.title, desc: `${j.company_name} • ${j.location || '—'}` })), { id: 'home', title: '🏠 Main menu' }].slice(0, 51),
    })
  },
  async on(c, i) {
    if (i.id?.startsWith('j:')) return showJob(c, i.id.slice(2), 's_results')
    if (i.id === 'alerts') return c.go('s_alerts')
    if (i.id === 'again') return c.go('s_search')
    if (i.id === 'home') return c.go('menu')
    return states.s_results.enter!(c)
  },
})

async function showJob(c: Ctx, jobId: string, back: string) {
  const j = await getJob(jobId)
  if (!j || j.status !== 'active') { await c.say('That job is no longer available.'); return c.go(back === 's_results' ? 'menu' : back) }
  await q('UPDATE jobs SET views = views + 1 WHERE id=$1', [jobId])
  c.data.job = jobId; c.data.back = back
  c.conv.state = 's_job'
  await c.save()
  await c.wa.text(c.jid, jobCard(j))
  await c.menu({ text: 'What next?', options: [{ id: 'apply', title: '📨 Apply now' }, { id: 'save', title: '💾 Save job' }, { id: 'more', title: '⋯ More' }, { id: 'home', title: '🏠 Main menu' }] })
}

register('s_job', {
  async on(c, i) {
    const jobId = c.data.job
    if (i.id === 'apply') return c.go('s_apply')
    if (i.id === 'save') {
      await q('INSERT INTO saved_jobs(user_id, job_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [c.user.id, jobId])
      await c.say('💾 Saved. Find it under *Saved jobs*.')
      return c.menu({ text: 'What next?', options: [{ id: 'apply', title: '📨 Apply now' }, { id: 'more', title: '⋯ More' }, { id: 'home', title: '🏠 Main menu' }] })
    }
    if (i.id === 'more') {
      return c.menu({ text: 'More options', options: [{ id: 'back', title: '⬅️ Back to results' }, { id: 'report', title: '🚩 Report this job' }, { id: 'home', title: '🏠 Main menu' }] })
    }
    if (i.id === 'back') return c.go(c.data.back === 's_saved' ? 's_saved' : c.data.back === 's_invites' ? 's_invites' : 's_results')
    if (i.id === 'report') {
      await q('INSERT INTO job_reports(job_id, user_id, reason) VALUES($1,$2,$3)', [jobId, c.user.id, 'Reported from WhatsApp'])
      await c.say('🚩 Thanks — our team will review this job.')
      return c.go('menu')
    }
    if (i.id === 'home') return c.go('menu')
  },
})

onGlobal('job', async (c, [id]) => showJob(c, id, 's_results'))

// ─────────────────────────── APPLY ───────────────────────────
register('s_apply', {
  async enter(c) {
    if (!(await hasActiveProfile(c.user.id))) {
      const s = await getSettings()
      return c.menu({
        text: `To apply you need an active profile (${ugx(s.seeker_fee)} per month). It also lets employers find and invite you.`,
        options: [{ id: 'profile', title: '👤 Create / renew profile' }, { id: 'home', title: '🏠 Main menu' }],
      })
    }
    const dup = await one('SELECT 1 FROM applications WHERE job_id=$1 AND seeker_id=$2', [c.data.job, c.user.id])
    if (dup) { await c.say('You have already applied to this job. ✅'); return c.go('menu') }
    return c.menu({
      text: 'Add a short note for the employer (why you are a good fit), or skip:',
      options: [{ id: 'skip', title: '⏭️ Skip' }, { id: 'home', title: '🏠 Menu' }],
      button: 'Choose',
    })
  },
  async on(c, i) {
    if (i.id === 'profile') return c.go('s_profile')
    if (i.id === 'home') return c.go('menu')
    if (i.id === 'skip') {
      const a = await one(
        `INSERT INTO applications(job_id, seeker_id, note) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`, [c.data.job, c.user.id, null])
      if (!a) { await c.say('You have already applied to this job. ✅'); return c.go('menu') }
      const j = await getJob(c.data.job)
      const owner = await one('SELECT phone FROM users WHERE id=$1', [j.owner_id])
      const p = await one('SELECT * FROM seeker_profiles WHERE user_id=$1', [c.user.id])
      await push(owner.phone, `📨 *New applicant for ${j.title}*\n\n${profileCard({ ...p, phone: c.user.phone }, true)}`, [
        { id: `app:shortlisted:${a.id}`, title: '⭐ Shortlist' }, { id: `app:rejected:${a.id}`, title: '✖️ Decline' },
      ])
      await c.say('✅ *Application sent!* The employer has been notified. You will hear back here.')
      await c.go('menu')
      return
    }
    const t = (i.text || '').trim()
    if (!t) return
    if (/^menu$/i.test(t)) return c.go('menu')
    const note = /^skip$/i.test(t) ? null : t.slice(0, 600)
    const a = await one(
      `INSERT INTO applications(job_id, seeker_id, note) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id`, [c.data.job, c.user.id, note])
    if (!a) { await c.say('You have already applied to this job. ✅'); return c.go('menu') }
    const j = await getJob(c.data.job)
    const owner = await one('SELECT phone FROM users WHERE id=$1', [j.owner_id])
    const p = await one('SELECT * FROM seeker_profiles WHERE user_id=$1', [c.user.id])
    await push(owner.phone, `📨 *New applicant for ${j.title}*\n\n${profileCard({ ...p, phone: c.user.phone }, true)}${note ? `\n\n💬 “${note}”` : ''}`, [
      { id: `app:shortlisted:${a.id}`, title: '⭐ Shortlist' }, { id: `app:rejected:${a.id}`, title: '✖️ Decline' },
    ])
    await c.say('✅ *Application sent!* The employer has been notified. You will hear back here.')
    await c.go('menu')
  },
})

// ─────────────────────────── PROFILE + PAYMENT ───────────────────────────
const PROFILE_FIELDS: FormField[] = [
  { key: 'full_name', label: 'Name', prompt: 'What is your *full name*?', type: 'text' },
  { key: 'headline', label: 'Headline', prompt: 'Your *job title or headline*? e.g. “Civil Engineer” or “Waiter”', type: 'text' },
  { key: 'location', label: 'Location', prompt: 'Where are you based? (town / district)', type: 'text' },
  { key: 'experience_years', label: 'Experience', prompt: 'How many *years of experience* do you have? (0 if none)', type: 'number' },
  { key: 'education', label: 'Education', prompt: 'Highest education, e.g. “Diploma in Procurement”', type: 'text', required: false },
  { key: 'skills', label: 'Skills', prompt: 'List your key *skills*, separated by commas.', type: 'text' },
  { key: 'expected_salary', label: 'Expected pay', prompt: 'Expected pay? e.g. UGX 600,000 / month', type: 'text', required: false },
  { key: 'bio', label: 'About', prompt: 'A short line *about you* (or skip).', type: 'text', required: false },
]

register('s_profile', {
  async enter(c) {
    const s = await getSettings()
    const p = await one('SELECT *, subscription_expires_at > now() AS active FROM seeker_profiles WHERE user_id=$1', [c.user.id])
    if (!p) {
      return c.menu({
        text: `👤 *Create your profile*\nEmployers search profiles and invite people to apply. Your profile costs *${ugx(s.seeker_fee)} per ${s.seeker_period_days} days*, paid by Mobile Money. It takes about 2 minutes.`,
        options: [{ id: 'create', title: '✨ Create profile' }, { id: 'home', title: '🏠 Main menu' }],
      })
    }
    await c.say(profileCard(p) + `\n\n${p.active ? `✅ Active until *${dmy(p.subscription_expires_at)}*` : '⚠️ *Not active* — renew to apply and be found by employers.'}`)
    await c.menu({
      text: 'Manage your profile', button: 'Options',
      options: [
        { id: 'renew', title: p.active ? '🔄 Extend by 1 month' : '💳 Activate profile' },
        { id: 'edit', title: '✏️ Edit details' },
        { id: 'vis', title: p.is_visible ? '🙈 Hide from employers' : '👀 Show to employers' },
        { id: 'delete', title: '🗑️ Delete my profile' },
        { id: 'home', title: '🏠 Main menu' },
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'create' || i.id === 'edit') return startForm(c, { title: 'Your profile', fields: PROFILE_FIELDS, key: 'profile', next: 's_profile_cats' })
    if (i.id === 'renew') return c.go('s_pay', { payRef: null })
    if (i.id === 'vis') { await q('UPDATE seeker_profiles SET is_visible = NOT is_visible WHERE user_id=$1', [c.user.id]); return c.go('s_profile') }
    if (i.id === 'delete') return c.menu({ text: 'Delete your profile permanently?', options: [{ id: 'yes_del', title: 'Yes, delete' }, { id: 'no', title: 'Keep it' }] })
    if (i.id === 'yes_del') { await q('DELETE FROM seeker_profiles WHERE user_id=$1', [c.user.id]); await c.say('Your profile was deleted.'); return c.go('menu') }
    if (i.id === 'no') return c.go('s_profile')
    if (i.id === 'home') return c.go('menu')
    return states.s_profile.enter!(c)
  },
})

register('s_profile_cats', {
  enter: c => pickCategories(c, { key: 'pcats', next: 's_profile_save', required: true, intro: 'Which *fields* do you work in? Employers find you by these. Pick one or more.' }),
})

register('s_profile_save', {
  async enter(c) {
    const a = c.data.profile || {}
    const existing = await one('SELECT 1 FROM seeker_profiles WHERE user_id=$1', [c.user.id])
    await q(
      `INSERT INTO seeker_profiles(user_id, full_name, headline, location, experience_years, education, skills, expected_salary, bio, category_ids)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (user_id) DO UPDATE SET full_name=$2, headline=$3, location=$4, experience_years=$5, education=$6, skills=$7, expected_salary=$8, bio=$9, category_ids=$10, updated_at=now()`,
      [c.user.id, a.full_name, a.headline || null, a.location || null, a.experience_years ?? 0, a.education || null, a.skills || null, a.expected_salary || null, a.bio || null, c.data.pcats || []])
    await q('UPDATE users SET name=COALESCE(name,$2) WHERE id=$1', [c.user.id, a.full_name])
    await c.say('✅ Profile saved.')
    const active = await hasActiveProfile(c.user.id)
    return existing && active ? c.go('menu') : c.go('s_pay', { payRef: null })
  },
})

// pay with Mobile Money
register('s_pay', {
  async enter(c) {
    const s = await getSettings()
    if (!c.data.payRef) { c.data.payAmount = s.seeker_fee; c.data.payPurpose = 'profile_subscription' }
    const feeText = c.data.payRef ? 'this job posting' : `${s.seeker_period_days} days of profile access`
    await c.menu({
      text: `💳 *Pay ${ugx(c.data.payAmount)}* for ${feeText}.\n\nUse your WhatsApp number (*+${c.user.phone}*) for Mobile Money, or enter a different one?`,
      options: [{ id: 'same', title: 'Use this number' }, { id: 'other', title: 'Another number' }, { id: 'home', title: 'Pay later' }],
    })
  },
  async on(c, i) {
    if (i.id === 'home') return c.go('menu')
    if (i.id === 'same') return charge(c, c.user.phone)
    if (i.id === 'other') { c.data._opts = []; await c.save(); return c.wa.text(c.jid, 'Send the *MTN or Airtel number* to charge, e.g. 0772123456') }
    const t = (i.text || '').trim()
    if (!t) return
    return charge(c, t)
  },
})

export async function charge(c: Ctx, number: string) {
  const msisdn = normalizeMsisdn(number)
  if (!msisdn) { await c.say('That does not look like a valid Ugandan MTN/Airtel number. Try again, e.g. 0772123456.'); return }
  try {
    await startPayment({
      userId: c.user.id, phone: c.user.phone, sessionId: c.sessionId, msisdn,
      purpose: c.data.payPurpose, refId: c.data.payRef, amount: c.data.payAmount,
    })
  } catch (e: any) {
    await c.say(`❌ Could not start the payment: ${e.message}`)
    return c.go('menu')
  }
  await c.say(`📲 Check your phone for the Mobile Money prompt on *+${msisdn}* and enter your PIN to approve *${ugx(c.data.payAmount)}*. I will confirm here as soon as it goes through.`)
  c.data.payRef = null; c.data.payPurpose = null
  c.conv.state = 'menu'
  await c.save()
}

onGlobal('pay', async c => { await c.go(c.user.active_role === 'employer' ? 'menu' : 's_pay', { payRef: null }) })

// ─────────────────────────── APPLICATIONS / SAVED / INVITES / ALERTS ───────────────────────────
register('s_apps', {
  async enter(c) {
    const rows = await q(
      `SELECT a.status, a.created_at, j.title, co.name AS company FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id
       WHERE a.seeker_id=$1 ORDER BY a.created_at DESC LIMIT 15`, [c.user.id])
    if (!rows.length) { await c.say('You have not applied to any jobs yet. Send *menu* then *Search jobs*.'); return c.go('menu') }
    const icon: any = { applied: '🕒 Sent', shortlisted: '⭐ Shortlisted', rejected: '✖️ Not selected', hired: '🎉 Hired' }
    await c.say('*Your applications*\n\n' + rows.map(r => `• *${r.title}* — ${r.company}\n   ${icon[r.status]} • ${dmy(r.created_at)}`).join('\n\n'))
    await c.go('menu')
  },
})

register('s_saved', {
  async enter(c) {
    const rows = await q(
      `SELECT j.id, j.title, j.location, co.name AS company FROM saved_jobs s JOIN jobs j ON j.id=s.job_id JOIN companies co ON co.id=j.company_id
       WHERE s.user_id=$1 AND j.status='active' ORDER BY s.created_at DESC LIMIT 30`, [c.user.id])
    if (!rows.length) { await c.say('No saved jobs yet.'); return c.go('menu') }
    await c.menu({ text: 'Your saved jobs', button: 'View', options: [...rows.map(r => ({ id: 'j:' + r.id, title: r.title, desc: `${r.company} • ${r.location || '—'}` })), { id: 'home', title: '🏠 Main menu' }] })
  },
  async on(c, i) {
    if (i.id?.startsWith('j:')) return showJob(c, i.id.slice(2), 's_saved')
    return c.go('menu')
  },
})

register('s_invites', {
  async enter(c) {
    const rows = await q(
      `SELECT i.id, i.status, j.title, co.name AS company FROM invites i JOIN jobs j ON j.id=i.job_id JOIN companies co ON co.id=j.company_id
       WHERE i.seeker_id=$1 ORDER BY i.created_at DESC LIMIT 20`, [c.user.id])
    if (!rows.length) { await c.say('No invitations yet. A complete, active profile gets you noticed. 💡'); return c.go('menu') }
    await c.menu({
      text: 'Your invitations', button: 'View',
      options: [...rows.map(r => ({ id: 'inv:view:' + r.id, title: r.title, desc: `${r.company} • ${r.status}` })), { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) { if (i.id === 'home') return c.go('menu'); return states.s_invites.enter!(c) },
})

onGlobal('inv', async (c, [action, id]) => {
  const inv = await one(
    `SELECT i.*, j.title, j.id AS jid, co.name AS company, eu.phone AS employer_phone FROM invites i JOIN jobs j ON j.id=i.job_id
     JOIN companies co ON co.id=j.company_id JOIN users eu ON eu.id=i.employer_id WHERE i.id=$1 AND i.seeker_id=$2`, [id, c.user.id])
  if (!inv) return c.say('That invitation could not be found.')
  if (action === 'view') {
    c.data.job = inv.jid; c.data.back = 's_invites'
    await c.wa.text(c.jid, `💌 *${inv.company}* invited you to apply for *${inv.title}*${inv.message ? `\n\n“${inv.message}”` : ''}`)
    return c.menu({ text: inv.status === 'pending' ? 'Would you like to accept?' : `You already responded: ${inv.status}.`, options: inv.status === 'pending'
      ? [{ id: `inv:accept:${id}`, title: '✅ Accept' }, { id: `inv:decline:${id}`, title: '✖️ Decline' }, { id: `job:${inv.jid}`, title: 'View job' }, { id: 'home', title: '🏠 Main menu' }]
      : [{ id: `job:${inv.jid}`, title: 'View job' }, { id: 'home', title: '🏠 Main menu' }] })
  }
  if (inv.status !== 'pending') return c.say(`You already responded to this invitation (${inv.status}).`)
  if (action === 'accept') {
    if (!(await hasActiveProfile(c.user.id))) {
      await c.say('Your profile subscription has expired — renew it so the employer can reach you.')
      return c.go('s_pay', { payRef: null })
    }
    await q(`UPDATE invites SET status='accepted' WHERE id=$1`, [id])
    const p = await one('SELECT * FROM seeker_profiles WHERE user_id=$1', [c.user.id])
    await push(inv.employer_phone, `✅ *${p.full_name}* accepted your invitation for *${inv.title}*.\n\n📞 +${c.user.phone}\nhttps://wa.me/${c.user.phone}`)
    await c.say(`✅ Accepted. *${inv.company}* now has your contact and will reach out. You can also apply to the job directly.`)
    return c.menu({ text: 'Apply now?', options: [{ id: `job:${inv.jid}`, title: '📨 View & apply' }, { id: 'home', title: '🏠 Main menu' }] })
  }
  if (action === 'decline') {
    await q(`UPDATE invites SET status='declined' WHERE id=$1`, [id])
    await push(inv.employer_phone, `ℹ️ A candidate declined your invitation for *${inv.title}*.`)
    return c.say('Declined. No problem!')
  }
})

register('s_alerts', {
  async enter(c) {
    const p = await one('SELECT alerts_enabled FROM seeker_profiles WHERE user_id=$1', [c.user.id])
    if (!p) { await c.say('Alerts come with your profile. Create one first.'); return c.go('s_profile') }
    await c.menu({
      text: `🔔 Job alerts are *${p.alerts_enabled ? 'ON' : 'OFF'}*. We message you when a job matching your chosen fields is posted.`,
      options: [{ id: 'pick', title: '🎯 Choose fields' }, { id: 'toggle', title: p.alerts_enabled ? '🔕 Turn off' : '🔔 Turn on' }, { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'pick') return pickCategories(c, { key: 'acats', next: 's_alerts_save', intro: 'Which *fields* should trigger alerts?' })
    if (i.id === 'toggle') { await q('UPDATE seeker_profiles SET alerts_enabled = NOT alerts_enabled WHERE user_id=$1', [c.user.id]); return c.go('s_alerts') }
    if (i.id === 'home') return c.go('menu')
  },
})
register('s_alerts_save', {
  async enter(c) {
    await q('UPDATE seeker_profiles SET alert_category_ids=$2, alerts_enabled=true WHERE user_id=$1', [c.user.id, c.data.acats || []])
    await c.say('✅ Alerts are on.')
    await c.go('s_alerts')
  },
})
