import { q, one, getSettings } from '../../db.js'
import { config } from '../../config.js'
import { register, onGlobal, states } from '../core.js'

// Fallback for clients that can't render the dialer button: still surface the number.
onGlobal('support', async (c) => {
  const digits = config.supportPhone.replace(/\D/g, '')
  await c.say(`📞 *Contact support*\nCall: tel:${config.supportPhone}\nWhatsApp: https://wa.me/${digits}`)
})

register('start', {
  async enter(c) {
    // Field operators are recognised by phone and land straight in their hub.
    const op = await one('SELECT 1 FROM field_operators WHERE user_id=$1', [c.user.id])
    if (op && !c.user.active_role) {
      await q('UPDATE users SET active_role=$2 WHERE id=$1', [c.user.id, 'operator'])
      c.user.active_role = 'operator'
    }
    return c.go(c.user.active_role ? 'menu' : 'role')
  },
})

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
    if (c.user.active_role === 'operator') {
      return c.menu({
        title: 'Field operator menu', text: `*${s.brand}* — Operator hub`, button: 'Open menu',
        options: [
          { id: 'post', title: '➕ Post a job', desc: 'Skilled or unskilled' },
          { id: 'myjobs', title: '📋 My posted jobs' },
          { id: 'perf', title: '📊 My performance' },
          { id: 'switch', title: '🔁 Switch to job seeker' },
        ],
      })
    }
    if (c.user.active_role === 'employer') {
      return c.menu({
        title: 'Employer menu', text: `*${s.brand}* — what would you like to do?`, button: 'Open menu',
        options: [
          { id: 'post', title: '➕ Post a job', desc: 'Choose a field, answer a few questions' },
          { id: 'myjobs', title: '📋 My jobs', desc: 'Applicants, close or renew' },
          { id: 'company', title: '🏢 Company profile' },
          { id: 'switch', title: '🔁 Switch to job seeker' },
        ],
      })
    }
return c.menu({
      title: 'Job seeker menu', text: `*${s.brand}* — what would you like to do?`, button: 'Open menu',
      options: [
        { id: 'search', title: '🔎 Search jobs', desc: 'Pick several fields at once' },
        { id: 'apps', title: '📨 My applications' },
        { id: 'saved', title: '💾 Saved jobs' },
        { id: 'invites', title: '💌 Invitations', desc: 'From employers' },
        { id: 'alerts', title: '🔔 Subscribe to fields', desc: 'Get notified when jobs are posted' },
        { id: 'callback', title: '📞 Request a callback', desc: 'Our team calls you back' },
        { id: 'switch', title: '🔁 Switch to employer' },
      ],
    })
  },
  async on(c, i) {
    if (c.user.active_role === 'operator') {
      const opMap: Record<string, string> = { post: 'op_post', myjobs: 'op_jobs', perf: 'op_perf' }
      if (i.id === 'switch') {
        await q('UPDATE users SET active_role=$2 WHERE id=$1', [c.user.id, 'seeker'])
        c.user.active_role = 'seeker'
        return c.go('menu')
      }
      if (i.id && opMap[i.id]) return c.go(opMap[i.id])
      return states.menu.enter!(c)
    }
    const map: Record<string, string> = {
      post: 'e_post', myjobs: 'e_jobs', company: 'e_company',
      search: 's_search', apps: 's_apps', saved: 's_saved', invites: 's_invites', alerts: 's_alerts', callback: 's_callback',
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
  const map: Record<string, string> = { menu: 'menu', search: 's_search' }
  await c.go(map[where] || 'menu')
})
