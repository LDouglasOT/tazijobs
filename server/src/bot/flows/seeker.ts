import { q, one, getSettings } from '../../db.js'
import { register, onGlobal, states, pickCategories, startForm, type FormField, type Ctx } from '../core.js'
import { searchJobs, getJob, categoryPath } from '../../services/jobsvc.js'
import { jobCard, jobPreview, profileCard, ugx, dmy, normalizeMsisdn } from '../../services/fmt.js'
import { startPayment } from '../../services/payments.js'
import { push } from '../../services/notify.js'

const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Casual']

// ─────────────────────────── SEARCH (single-tap field → jobs) ───────────────────────────
register('s_search', {
  async enter(c) {
    const roots = await q(
      `SELECT c.id, c.name, c.emoji,
         (SELECT count(*) FROM jobs j
           WHERE j.category_id=c.id AND j.status='active'
             AND (j.expires_at IS NULL OR j.expires_at > now())
             AND (j.deadline IS NULL OR j.deadline >= current_date))::int n
       FROM categories c WHERE c.parent_id IS NULL AND c.is_active ORDER BY c.position, c.name`)
    if (!roots.length) { await c.say('No fields are set up yet. Please check back soon.'); return c.go('menu') }
    return c.menu({
      text: '🔎 *Search jobs*\nTap a field to see the available jobs.',
      button: 'Choose a field',
      options: roots.map(r => ({ id: 'c:' + r.id, title: `${r.emoji || '▫️'} ${r.name} (${r.n})` })),
    })
  },
  async on(c, i) {
    if (i.id?.startsWith('c:')) {
      c.data.cats = [Number(i.id.slice(2))]
      delete c.data.filters
      return c.go('s_results')
    }
    if (i.id === 'home') return c.go('menu')
    return states.s_search.enter!(c)
  },
})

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
  const unlocked = await one('SELECT 1 FROM applications WHERE job_id=$1 AND seeker_id=$2 AND fee_paid', [jobId, c.user.id])
  const fee = j.application_fee || 0
  if (fee > 0 && !unlocked) {
    await c.wa.text(c.jid, jobPreview(j))
    return c.menu({ text: 'Unlock this job?', options: [{ id: 'apply', title: `💳 Pay ${ugx(fee)} & apply` }, { id: 'save', title: '💾 Save job' }, { id: 'home', title: '🏠 Main menu' }] })
  }
  await c.wa.text(c.jid, jobCard(j))
  await c.menu({ text: 'What next?', options: [{ id: 'apply', title: '📨 Apply now' }, { id: 'callback', title: '📞 Request a callback' }, { id: 'save', title: '💾 Save job' }, { id: 'more', title: '⋯ More' }, { id: 'home', title: '🏠 Main menu' }] })
}

register('s_job', {
  async on(c, i) {
    const jobId = c.data.job
    if (i.id === 'apply') return c.go('s_apply')
    if (i.id === 'callback') { c.data.job = jobId; return c.go('s_callback') }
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
    const j = await getJob(c.data.job)
    if (!j) { await c.say('That job is no longer available.'); return c.go('menu') }
    const existing = await one('SELECT * FROM applications WHERE job_id=$1 AND seeker_id=$2', [c.data.job, c.user.id])
    const docs = (j.required_documents as any[]) || []
    if (existing && (existing.documents_complete || (!docs.length && existing.fee_paid))) {
      await c.say('You have already applied to this job. ✅'); return c.go('menu')
    }
    const fee = j.application_fee || 0
    if (fee > 0 && !existing?.fee_paid) {
      return c.go('s_pay', { payRef: j.id, payPurpose: 'application_fee', payAmount: fee })
    }
    if (existing?.fee_paid) {
      // already unlocked & (maybe) created at payment time — go straight to note/docs
      c.data.appId = existing.id
    }
    return c.menu({
      text: 'Add a short note for the employer (why you are a good fit), or skip:',
      options: [{ id: 'skip', title: '⏭️ Skip' }, { id: 'home', title: '🏠 Menu' }],
      button: 'Choose',
    })
  },
  async on(c, i) {
    if (i.id === 'home') return c.go('menu')
    if (i.id === 'skip') return finishApplication(c, null)
    const t = (i.text || '').trim()
    if (!t) return
    if (/^menu$/i.test(t)) return c.go('menu')
    const note = /^skip$/i.test(t) ? null : t.slice(0, 600)
    return finishApplication(c, note)
  },
})

/** Create the application, notify the employer, then ask the seeker to confirm each required document. */
async function finishApplication(c: Ctx, note: string | null) {
  const a = await one(
    `INSERT INTO applications(job_id, seeker_id, note, fee_paid, unlocked_at)
     VALUES($1,$2,$3, true, now())
     ON CONFLICT (job_id, seeker_id) DO UPDATE SET note=COALESCE(EXCLUDED.note, applications.note)
     RETURNING id`,
    [c.data.job, c.user.id, note])
  if (!a) { await c.say('Could not send your application. Try again.'); return c.go('menu') }
  c.data.appId = a.id
  const j = await getJob(c.data.job)
  const owner = await one('SELECT phone FROM users WHERE id=$1', [j.owner_id])
  await push(owner.phone, `📨 *New applicant for ${j.title}*\n\n👤 ${c.user.name || 'Applicant'}\n📞 +${c.user.phone}${note ? `\n\n💬 “${note}”` : ''}`, [
    { id: `app:shortlisted:${a.id}`, title: '⭐ Shortlist' }, { id: `app:rejected:${a.id}`, title: '✖️ Decline' },
  ])
  const docs = (j.required_documents as any[]) || []
  if (docs.length) {
    c.data.docIndex = 0
    c.conv.state = 's_docs'; await c.save()
    return askDoc(c)
  }
  await c.say('✅ *Application sent!* The employer has been notified. You will hear back here.')
  await c.go('menu')
}

async function askDoc(c: Ctx) {
  const j = await getJob(c.data.job)
  const docs = (j.required_documents as any[]) || []
  const idx = c.data.docIndex
  const d = docs[idx]
  await c.menu({
    text: `📋 *Requirement ${idx + 1}/${docs.length}: ${d.label}*\n${d.description ? d.description + '\n' : ''}Do you have this?`,
    options: [{ id: 'yes', title: '✅ Yes, I have it' }, { id: 'no', title: '❌ No' }],
    button: 'Choose',
  })
}

register('s_docs', {
  async on(c, i) {
    const j = await getJob(c.data.job)
    const docs = (j.required_documents as any[]) || []
    const idx = c.data.docIndex
    const d = docs[idx]
    if (i.id !== 'yes' && i.id !== 'no') return askDoc(c)
    await q(
      `INSERT INTO application_documents(application_id, doc_key, doc_label, note)
       VALUES($1,$2,$3,$4)`,
      [c.data.appId, d.key, d.label, i.id === 'yes' ? 'Has it' : 'Missing'])
    c.data.docIndex = idx + 1
    if (c.data.docIndex >= docs.length) {
      await q('UPDATE applications SET documents_complete=true WHERE id=$1', [c.data.appId])
      await c.say('✅ *Application complete!* The employer has your details. You will hear back here.')
      return c.go('menu')
    }
    return askDoc(c)
  },
})

// ─────────────────────────── PAYMENT ───────────────────────────
// pay with Mobile Money
register('s_pay', {
  async enter(c) {
    const s = await getSettings()
    if (!c.data.payRef) { c.data.payAmount = s.seeker_fee; c.data.payPurpose = 'profile_subscription' }
    const feeText = c.data.payPurpose === 'application_fee' ? 'this job application'
      : c.data.payRef ? 'this job posting' : `${s.seeker_period_days} days of profile access`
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
    await q(`UPDATE invites SET status='accepted' WHERE id=$1`, [id])
    await push(inv.employer_phone, `✅ *${c.user.name || 'A candidate'}* accepted your invitation for *${inv.title}*.\n\n📞 +${c.user.phone}\nhttps://wa.me/${c.user.phone}`)
    await c.say(`✅ Accepted. *${inv.company}* now has your contact and will reach out. You can also apply to the job directly.`)
    return c.menu({ text: 'Apply now?', options: [{ id: `job:${inv.jid}`, title: '📨 View & apply' }, { id: 'home', title: '🏠 Main menu' }] })
  }
  if (action === 'decline') {
    await q(`UPDATE invites SET status='declined' WHERE id=$1`, [id])
    await push(inv.employer_phone, `ℹ️ A candidate declined your invitation for *${inv.title}*.`)
    return c.say('Declined. No problem!')
  }
})

register('s_callback', {
  async enter(c) {
    const j = c.data.job ? await getJob(c.data.job) : null
    await c.menu({
      text: `📞 *Request a callback*\nOur team will call you on *+${c.user.phone}*${j ? ` about *${j.title}*` : ''}. Shall we have someone call you?`,
      options: [{ id: 'yes', title: '✅ Yes, call me' }, { id: 'home', title: '🏠 Cancel' }],
      button: 'Choose',
    })
  },
  async on(c, i) {
    if (i.id !== 'yes') return c.go('menu')
    const j = c.data.job ? await getJob(c.data.job) : null
    const op = j?.field_operator_id ? await one('SELECT * FROM field_operators WHERE id=$1', [j.field_operator_id]) : null
    await one(
      `INSERT INTO callback_requests(user_id, phone, name, job_id, operator_id, message)
       VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [c.user.id, c.user.phone, c.user.name, j?.id || null, op?.id || null, j ? `Callback about ${j.title}` : 'General callback'])
    const s = await getSettings()
    const nums = String(s.admin_callback_numbers || '')
      .split(',').map(x => normalizeMsisdn(x.trim())).filter((x): x is string => !!x)
    for (const n of nums) {
      await push(n, `📞 *Callback requested*\n👤 ${c.user.name || 'User'} • +${c.user.phone}${j ? `\n💼 ${j.title}` : ''}${op ? `\n👷 Operator: ${op.name}` : ''}`)
    }
    if (op) await push(op.phone, `📞 *New callback request* (assigned to you)\n👤 ${c.user.name || 'User'} • +${c.user.phone}${j ? `\n💼 ${j.title}` : ''}`)
    await c.say(`✅ *Callback requested.* Our team will call you shortly on +${c.user.phone}.`)
    return c.go('menu')
  },
})

register('s_alerts', {
  async enter(c) {
    const sub = await one('SELECT * FROM field_subscriptions WHERE user_id=$1', [c.user.id])
    const on = sub?.enabled ?? false
    const n = sub?.category_ids?.length || 0
    await c.menu({
      text: `🔔 *Field subscriptions*\n${on ? `You are subscribed to *${n}* field${n === 1 ? '' : 's'}.` : 'You are not subscribed yet.'}\nWe message you whenever a job is posted in your chosen fields — no profile needed.`,
      options: [{ id: 'pick', title: '🎯 Choose fields' }, { id: 'toggle', title: on ? '🔕 Turn off' : '🔔 Turn on' }, { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'pick') return pickCategories(c, { key: 'acats', next: 's_alerts_save', intro: 'Which *fields* should notify you when jobs are posted?' })
    if (i.id === 'toggle') {
      await q(
        `INSERT INTO field_subscriptions(user_id, enabled) VALUES($1, NOT COALESCE((SELECT enabled FROM field_subscriptions WHERE user_id=$1), false))
         ON CONFLICT (user_id) DO UPDATE SET enabled = NOT field_subscriptions.enabled, updated_at=now()`, [c.user.id])
      return c.go('s_alerts')
    }
    if (i.id === 'home') return c.go('menu')
  },
})
register('s_alerts_save', {
  async enter(c) {
    await q(
      `INSERT INTO field_subscriptions(user_id, category_ids, enabled) VALUES($1,$2,true)
       ON CONFLICT (user_id) DO UPDATE SET category_ids=$2, enabled=true, updated_at=now()`, [c.user.id, c.data.acats || []])
    await c.say('✅ You are subscribed. We will notify you here when matching jobs are posted.')
    await c.go('s_alerts')
  },
})
