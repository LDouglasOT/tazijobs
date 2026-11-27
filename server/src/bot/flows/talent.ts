import { q, one, getSettings } from '../../db.js'
import { register, states, pickCategories, startForm, type FormField } from '../core.js'
import { searchProfiles } from '../../services/jobsvc.js'
import { profileCard, dmy } from '../../services/fmt.js'
import { push } from '../../services/notify.js'

// Employers search active job-seeker profiles and invite them to one of their jobs.
register('t_start', {
  async enter(c) {
    const co = await one('SELECT id FROM companies WHERE owner_id=$1', [c.user.id])
    if (!co) { await c.say('Set up your company profile first so candidates know who is inviting them.'); return c.go('e_company') }
    return pickCategories(c, { key: 'tcats', next: 't_filters', intro: 'Which *fields* should the candidates work in? Pick several if you like.' })
  },
})

register('t_filters', {
  enter: c => startForm(c, {
    title: 'Talent search', key: 'tfilters', next: 't_results',
    fields: [
      { key: 'location', label: 'Location', prompt: 'Preferred location? (town / district, or skip)', type: 'text', required: false },
      { key: 'minExp', label: 'Experience', prompt: 'Minimum *years of experience*? (number, or skip)', type: 'number', required: false },
    ] as FormField[],
  }),
})

register('t_results', {
  async enter(c) {
    const f = c.data.tfilters || {}
    const rows = await searchProfiles({ cats: c.data.tcats || [], location: f.location, minExp: f.minExp })
    if (!rows.length) {
      await c.say('😕 No active profiles match yet. Try fewer filters or a broader field.')
      return c.menu({ text: 'What next?', options: [{ id: 'again', title: '🔍 New search' }, { id: 'home', title: '🏠 Main menu' }] })
    }
    await c.menu({
      text: `Found *${rows.length}* candidate${rows.length > 1 ? 's' : ''}. Tap to view a profile.`, button: 'View candidates',
      options: [...rows.map(r => ({ id: 'p:' + r.user_id, title: r.full_name, desc: `${r.headline || ''} • ${r.location || '—'} • ${r.experience_years}y` })), { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'again') return c.go('t_start')
    if (i.id === 'home') return c.go('menu')
    if (i.id?.startsWith('p:')) {
      const p = await one(`SELECT * FROM seeker_profiles WHERE user_id=$1 AND subscription_expires_at > now() AND is_visible`, [i.id.slice(2)])
      if (!p) { await c.say('That profile is no longer available.'); return states.t_results.enter!(c) }
      c.data.cand = p.user_id
      c.conv.state = 't_profile'; await c.save()
      await c.wa.text(c.jid, profileCard(p) + '\n\n_Contact details are shared once they accept your invitation._')
      return c.menu({ text: 'Interested?', options: [{ id: 'invite', title: '💌 Invite to a job' }, { id: 'back', title: '⬅️ Back to results' }, { id: 'home', title: '🏠 Main menu' }] })
    }
    return states.t_results.enter!(c)
  },
})

register('t_profile', {
  async on(c, i) {
    if (i.id === 'back') return c.go('t_results')
    if (i.id === 'home') return c.go('menu')
    if (i.id === 'invite') {
      const jobs = await q(
        `SELECT j.id, j.title, j.location FROM jobs j JOIN companies co ON co.id=j.company_id
         WHERE co.owner_id=$1 AND j.status='active' ORDER BY j.published_at DESC LIMIT 30`, [c.user.id])
      if (!jobs.length) {
        await c.say('You need an *active job* to invite someone to.')
        return c.menu({ text: 'Post one now?', options: [{ id: 'post', title: '➕ Post a job' }, { id: 'back', title: '⬅️ Back' }, { id: 'home', title: '🏠 Main menu' }] })
      }
      c.conv.state = 't_pick_job'; await c.save()
      return c.menu({ text: 'Invite them to which job?', button: 'Choose job', options: [...jobs.map(j => ({ id: 'j:' + j.id, title: j.title, desc: j.location || '' })), { id: 'home', title: '🏠 Main menu' }] })
    }
    if (i.id === 'post') return c.go('e_post')
  },
})

register('t_pick_job', {
  async on(c, i) {
    if (!i.id?.startsWith('j:')) return
    const s = await getSettings()
    const today = await one(`SELECT count(*)::int n FROM invites WHERE employer_id=$1 AND created_at > now() - interval '1 day'`, [c.user.id])
    if (today.n >= s.invites_per_day) { await c.say(`You have reached today’s limit of ${s.invites_per_day} invitations. Try again tomorrow.`); return c.go('menu') }
    const dup = await one('SELECT 1 FROM invites WHERE job_id=$1 AND seeker_id=$2', [i.id.slice(2), c.data.cand])
    if (dup) { await c.say('You already invited this person to that job.'); return c.go('t_results') }
    c.data.inviteJob = i.id.slice(2)
    c.conv.state = 't_note'; c.data._opts = []; await c.save()
    return c.menu({
      text: 'Add a short personal message for the candidate, or skip:',
      options: [{ id: 'skip', title: '⏭️ Skip' }, { id: 'home', title: '🏠 Main menu' }],
      button: 'Choose',
    })
  },
})

register('t_note', {
  async on(c, i) {
    if (i.id === 'home') return c.go('menu')
    if (i.id === 'skip') {
      const inv = await one(
        `INSERT INTO invites(job_id, employer_id, seeker_id, message) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`,
        [c.data.inviteJob, c.user.id, c.data.cand, null])
      if (!inv) { await c.say('Already invited.'); return c.go('t_results') }
      const j = await one(`SELECT j.title, j.location, j.job_type, j.salary, co.name AS company FROM jobs j JOIN companies co ON co.id=j.company_id WHERE j.id=$1`, [c.data.inviteJob])
      const seeker = await one('SELECT phone FROM users WHERE id=$1', [c.data.cand])
      await push(seeker.phone,
        `💌 *${j.company}* invited you to apply for *${j.title}*\n📍 ${j.location || '—'} • ${j.job_type || ''}${j.salary ? ` • ${j.salary}` : ''}`,
        [{ id: `inv:accept:${inv.id}`, title: '✅ Accept' }, { id: `inv:decline:${inv.id}`, title: '✖️ Decline' }, { id: `job:${c.data.inviteJob}`, title: 'View job' }])
      await c.say('✅ Invitation sent. You will be notified when they respond.')
      await c.menu({ text: 'What next?', options: [{ id: 'back', title: '⬅️ More candidates' }, { id: 'home', title: '🏠 Main menu' }] })
      c.conv.state = 't_after'; await c.save()
      return
    }
    const t = (i.text || '').trim()
    if (!t) return
    if (/^menu$/i.test(t)) return c.go('menu')
    const note = /^skip$/i.test(t) ? null : t.slice(0, 400)
    const inv = await one(
      `INSERT INTO invites(job_id, employer_id, seeker_id, message) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`,
      [c.data.inviteJob, c.user.id, c.data.cand, note])
    if (!inv) { await c.say('Already invited.'); return c.go('t_results') }
    const j = await one(`SELECT j.title, j.location, j.job_type, j.salary, co.name AS company FROM jobs j JOIN companies co ON co.id=j.company_id WHERE j.id=$1`, [c.data.inviteJob])
    const seeker = await one('SELECT phone FROM users WHERE id=$1', [c.data.cand])
    await push(seeker.phone,
      `💌 *${j.company}* invited you to apply for *${j.title}*\n📍 ${j.location || '—'} • ${j.job_type || ''}${j.salary ? ` • ${j.salary}` : ''}${note ? `\n\n“${note}”` : ''}`,
      [{ id: `inv:accept:${inv.id}`, title: '✅ Accept' }, { id: `inv:decline:${inv.id}`, title: '✖️ Decline' }, { id: `job:${c.data.inviteJob}`, title: 'View job' }])
    await c.say('✅ Invitation sent. You will be notified when they respond.')
    await c.menu({ text: 'What next?', options: [{ id: 'back', title: '⬅️ More candidates' }, { id: 'home', title: '🏠 Main menu' }] })
    c.conv.state = 't_after'; await c.save()
  },
})
register('t_after', { async on(c, i) { return c.go(i.id === 'back' ? 't_results' : 'menu') } })

register('t_sent', {
  async enter(c) {
    const rows = await q(
      `SELECT i.status, i.created_at, j.title, p.full_name FROM invites i JOIN jobs j ON j.id=i.job_id LEFT JOIN seeker_profiles p ON p.user_id=i.seeker_id
       WHERE i.employer_id=$1 ORDER BY i.created_at DESC LIMIT 15`, [c.user.id])
    if (!rows.length) await c.say('You have not sent any invitations yet. Use *Find talent*.')
    else {
      const icon: any = { pending: '🕒 Pending', accepted: '✅ Accepted', declined: '✖️ Declined' }
      await c.say('*Invitations sent*\n\n' + rows.map(r => `• *${r.full_name || 'Candidate'}* → ${r.title}\n   ${icon[r.status]} • ${dmy(r.created_at)}`).join('\n\n'))
    }
    await c.go('menu')
  },
})
