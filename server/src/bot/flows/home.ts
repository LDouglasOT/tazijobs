import { q, one, getSettings } from '../../db.js'
import { register, onGlobal, states } from '../core.js'

register('start', { enter: c => c.go(c.user.active_role ? 'menu' : 'role') })

register('role', {
  async enter(c) {
    await c.menu({
      text: 'Who are you today?',
      options: [{ id: 'seeker', title: '🔎 I need a job' }, { id: 'employer', title: '🏢 I am hiring' }, { id: 'home', title: '🏠 Main menu' }],
    })
  },
  async on(c, i) {
    if (i.id !== 'seeker' && i.id !== 'employer') return states.role.enter!(c)
    await q('UPDATE users SET active_role=$2 WHERE id=$1', [c.user.id, i.id])
    c.user.active_role = i.id
    await c.go('menu')
  },
})

register('menu', {
  async enter(c) {
    const s = await getSettings()
    if (c.user.active_role === 'employer') {
      return c.menu({
        title: 'Employer menu', text: `*${s.brand}* — what would you like to do?`, button: 'Open menu',
        options: [
          { id: 'post', title: '➕ Post a job', desc: 'Choose a field, answer a few questions' },
          { id: 'myjobs', title: '📋 My jobs', desc: 'Applicants, close or renew' },
          { id: 'talent', title: '🔍 Find talent', desc: 'Search profiles and send invites' },
          { id: 'company', title: '🏢 Company profile' },
          { id: 'sent', title: '📨 Invitations sent' },
          { id: 'overseas', title: '🌍 Overseas recruitment', desc: 'Licensed overseas placement services' },
          { id: 'switch', title: '🔁 Switch to job seeker' },
        ],
      })
    }
    return c.menu({
      title: 'Job seeker menu', text: `*${s.brand}* — what would you like to do?`, button: 'Open menu',
      options: [
        { id: 'search', title: '🔎 Search jobs', desc: 'Pick several fields at once' },
        { id: 'profile', title: '👤 My profile', desc: 'Create, renew or edit' },
        { id: 'apps', title: '📨 My applications' },
        { id: 'saved', title: '💾 Saved jobs' },
        { id: 'invites', title: '💌 Invitations', desc: 'From employers' },
        { id: 'alerts', title: '🔔 Job alerts' },
        { id: 'overseas', title: '🌍 Overseas recruitment', desc: 'Licensed overseas placement services' },
        { id: 'switch', title: '🔁 Switch to employer' },
      ],
    })
  },
  async on(c, i) {
    const map: Record<string, string> = {
      post: 'e_post', myjobs: 'e_jobs', talent: 't_start', company: 'e_company', sent: 't_sent',
      search: 's_search', profile: 's_profile', apps: 's_apps', saved: 's_saved', invites: 's_invites', alerts: 's_alerts',
      overseas: 'or_start',
    }
    if (i.id === 'switch') {
      const role = c.user.active_role === 'employer' ? 'seeker' : 'employer'
      await q('UPDATE users SET active_role=$2 WHERE id=$1', [c.user.id, role])
      c.user.active_role = role
      return c.go('menu')
    }
    if (i.id && map[i.id]) return c.go(map[i.id])
    return states.menu.enter!(c)
  },
})

onGlobal('nav', async (c, [where]) => {
  const map: Record<string, string> = { menu: 'menu', search: 's_search', profile: 's_profile' }
  await c.go(map[where] || 'menu')
})
