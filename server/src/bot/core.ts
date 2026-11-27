import { q } from '../db.js'
import { config } from '../config.js'
import type { Wa, Opt } from '../whatsapp/wa.js'

export interface Input { id?: string; text?: string }
export interface Handler { enter?(c: Ctx): Promise<void>; on?(c: Ctx, i: Input): Promise<void> }
export const states: Record<string, Handler> = {}
export const register = (name: string, h: Handler) => { states[name] = h }

/** Handlers for button/list ids that can arrive at any time (e.g. "inv:accept:<id>" from a pushed message). */
export const globals: Record<string, (c: Ctx, rest: string[]) => Promise<void>> = {}
export const onGlobal = (prefix: string, fn: (c: Ctx, rest: string[]) => Promise<void>) => { globals[prefix] = fn }

export interface MenuSpec { text: string; options: Opt[]; title?: string; footer?: string; button?: string; section?: string }

export class Ctx {
  constructor(public wa: Wa, public sessionId: string, public jid: string, public user: any, public conv: { state: string; data: any; updated_at: Date }) {}
  get data(): any { return this.conv.data }

  async save() {
    await q(
      `INSERT INTO conversations(session_id, jid, user_id, state, data, updated_at) VALUES($1,$2,$3,$4,$5,now())
       ON CONFLICT (session_id, jid) DO UPDATE SET user_id=$3, state=$4, data=$5, updated_at=now()`,
      [this.sessionId, this.jid, this.user.id, this.conv.state, JSON.stringify(this.conv.data)])
  }

  async say(text: string) { this.data._opts = []; await this.wa.text(this.jid, text) }

  /** Move to another state and run its prompt. `patch` is merged into the conversation data. */
  async go(state: string, patch: Record<string, any> = {}) {
    console.log('[CTX DEBUG] go:', { fromState: this.conv.state, toState: state, patch })
    this.conv.state = state
    this.conv.data = { ...this.data, ...patch, _opts: [], _menu: null }
    await this.save()
    await states[state]?.enter?.(this)
    console.log('[CTX DEBUG] go completed:', state)
  }

  async reload() {
    const { rows } = await (await import('../db.js')).pool.query('SELECT * FROM users WHERE id=$1', [this.user.id])
    this.user = rows[0]
  }

  /** Buttons for ≤3 options, a list otherwise. Long lists are paged automatically ("More"/"Previous"). */
  async menu(spec: MenuSpec, page = 0) {
    console.log('[CTX DEBUG] menu:', { state: this.conv.state, spec: { text: spec.text, optionsCount: spec.options.length } })
    const PAGE = 8
    let opts = spec.options
    if (opts.length > 10) {
      const start = page * PAGE
      opts = opts.slice(start, start + PAGE)
      if (start + PAGE < spec.options.length) opts.push({ id: '__next', title: '➡️ More' })
      if (page > 0) opts.push({ id: '__prev', title: '⬅️ Previous' })
    }
    this.data._menu = spec
    this.data._page = page
    this.data._opts = opts
    await this.save()
    const support: Opt = { id: 'support:call', title: '📞 Call support', call: config.supportPhone }
    if (opts.length <= 3) {
      await this.wa.buttons(this.jid, spec.text, [...opts, support], spec.footer)
    } else {
      await this.wa.list(this.jid, { ...spec, options: opts })
      // Lists can't host a dialer row, so attach a one-tap call button right after.
      await this.wa.buttons(this.jid, 'Need help? Tap below to call us.', [support])
    }
    console.log('[CTX DEBUG] menu sent')
  }
}

/** Turn "2" or an option's title (typed by someone whose client can't tap buttons) into the option id. */
export function resolve(c: Ctx, i: Input): Input {
  if (i.id) return i
  const t = (i.text || '').trim()
  const opts: Opt[] = c.data._opts || []
  if (opts.length && /^\d{1,2}$/.test(t)) {
    const o = opts[Number(t) - 1]
    if (o) return { id: o.id, text: t }
  }
  const o = opts.find(x => x.title.toLowerCase() === t.toLowerCase())
  return o ? { id: o.id, text: t } : { text: t }
}

// ───────────── multi-select (WhatsApp lists are single-tap, so we tick/untick and finish with "Done") ─────────────
export interface MultiState { text: string; options: Opt[]; selected: string[]; page: number }

export async function showMulti(c: Ctx, ms: Omit<MultiState, 'page' | 'selected'> & { selected?: string[]; page?: number }) {
  c.data._ms = { selected: [], page: 0, ...ms }
  await renderMulti(c)
}

async function renderMulti(c: Ctx) {
  const ms: MultiState = c.data._ms
  const PAGE = 7
  const rows: Opt[] = ms.options.map(o => ({ id: 't:' + o.id, title: (ms.selected.includes(o.id) ? '✅ ' : '⬜ ') + o.title, desc: o.desc }))
  const start = ms.page * PAGE
  const view = rows.slice(start, start + PAGE)
  view.unshift({ id: '__mdone', title: `✔️ Done (${ms.selected.length} picked)` })
  if (start + PAGE < rows.length) view.push({ id: '__mnext', title: '➡️ More options' })
  if (ms.page > 0) view.push({ id: '__mprev', title: '⬅️ Previous options' })
  c.data._opts = view
  await c.save()
  await c.wa.list(c.jid, { text: `${ms.text}\n\n_Tap to tick or untick. Choose *Done* when finished._`, options: view, button: 'Choose' })
}

/** Returns 'done' once the user taps Done; otherwise re-renders and returns 'again'. */
export async function multiInput(c: Ctx, i: Input): Promise<'done' | 'again'> {
  const ms: MultiState = c.data._ms
  const id = i.id || ''
  if (id === '__mdone') return 'done'
  if (id === '__mnext') ms.page++
  else if (id === '__mprev') ms.page = Math.max(0, ms.page - 1)
  else if (id.startsWith('t:')) {
    const v = id.slice(2)
    ms.selected = ms.selected.includes(v) ? ms.selected.filter(x => x !== v) : [...ms.selected, v]
  }
  await renderMulti(c)
  return 'again'
}

// ───────────── category pickers ─────────────
/** Multi-select over fields, then sub-fields. Result (number[]) lands in data[key]; empty = "any". */
export async function pickCategories(c: Ctx, o: { key: string; next: string; required?: boolean; intro?: string }) {
  c.data._cp = { ...o, stage: 'roots', roots: [] }
  await c.go('catpick')
}

register('catpick', {
  async enter(c) {
    const roots = await q('SELECT id, name, emoji FROM categories WHERE parent_id IS NULL AND is_active ORDER BY position, name')
    c.data._cp.stage = 'roots'
    await showMulti(c, {
      text: `${c.data._cp.intro || 'Which *fields* are you interested in?'}\nYou can pick several.`,
      options: roots.map(r => ({ id: String(r.id), title: `${r.emoji || '▫️'} ${r.name}` })),
    })
  },
  async on(c, i) {
    const cp = c.data._cp
    if ((await multiInput(c, i)) === 'again') return
    const picked: string[] = c.data._ms.selected
    if (cp.stage === 'roots') {
      if (!picked.length) {
        if (cp.required) { await c.say('Please pick at least one field.'); return renderRoots(c) }
        return finishPick(c, [])
      }
      cp.roots = picked
      const subs = await q(
        `SELECT c.id, c.name, p.name AS parent FROM categories c JOIN categories p ON p.id = c.parent_id
         WHERE c.parent_id = ANY($1::int[]) AND c.is_active ORDER BY p.position, c.position`, [picked.map(Number)])
      if (!subs.length) return finishPick(c, picked.map(Number))
      cp.stage = 'subs'
      await showMulti(c, {
        text: 'Now narrow it down to *sub-fields* (or choose Done to include everything in your fields).',
        options: subs.map(s => ({ id: String(s.id), title: s.name, desc: s.parent })),
      })
    } else {
      await finishPick(c, (picked.length ? picked : cp.roots).map(Number))
    }
  },
})
async function renderRoots(c: Ctx) { await states.catpick.enter!(c) }
async function finishPick(c: Ctx, ids: number[]) {
  const { key, next } = c.data._cp
  c.data._cp = null; c.data._ms = null
  await c.go(next, { [key]: ids })
}

/** Single-path drill-down: field → sub-field → … → leaf. Result id lands in data[key]. */
export async function drillCategory(c: Ctx, o: { key: string; next: string; intro?: string }) {
  await c.go('catdrill', { _cd: { ...o, trail: [] } })
}

register('catdrill', {
  async enter(c) {
    const cd = c.data._cd
    const parent = cd.trail.at(-1) ?? null
    const kids = await q(
      `SELECT id, name, emoji FROM categories WHERE is_active AND parent_id IS NOT DISTINCT FROM $1 ORDER BY position, name`, [parent])
    if (parent && !kids.length) { c.data._cd = null; return c.go(cd.next, { [cd.key]: parent }) }
    const opts: Opt[] = kids.map(k => ({ id: 'c:' + k.id, title: `${k.emoji || ''} ${k.name}`.trim() }))
    if (parent) opts.push({ id: '__up', title: '⬅️ Back' })
    await c.menu({
      text: parent ? 'Pick the *sub-field*:' : (cd.intro || 'Pick the *field* for this job:'),
      options: opts, button: 'Choose',
    })
  },
  async on(c, i) {
    const cd = c.data._cd
    if (i.id === '__up') cd.trail.pop()
    else if (i.id?.startsWith('c:')) cd.trail.push(Number(i.id.slice(2)))
    else return states.catdrill.enter!(c)
    await states.catdrill.enter!(c)
  },
})

// ───────────── step-by-step form engine ─────────────
export interface FormField {
  key: string; label: string; prompt?: string
  type: 'text' | 'number' | 'choice' | 'multichoice' | 'date'
  options?: string[]; required?: boolean
}

/** Ask the fields one at a time. Answers land in data[key] as {fieldKey: value}. */
export async function startForm(c: Ctx, o: { title?: string; fields: FormField[]; key: string; next: string }) {
  await c.go('form', { _form: { ...o, idx: 0, answers: {} } })
}

const parseDate = (t: string) => {
  const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/)
  if (!m) return null
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]))
  return d.getUTCMonth() === +m[2] - 1 && d.getTime() > Date.now() - 864e5 ? d.toISOString().slice(0, 10) : null
}

async function ask(c: Ctx) {
  const f = c.data._form
  const field: FormField = f.fields[f.idx]
  const head = `${f.title ? `*${f.title}*  ` : ''}_(${f.idx + 1}/${f.fields.length})_\n${field.prompt || field.label}`

  // Text/number/date fields: offer Skip/Menu/Back as buttons; free text is still accepted.
  if (field.type === 'text' || field.type === 'number' || field.type === 'date') {
    const opts: Opt[] = []
    if (f.idx > 0) opts.push({ id: '__back', title: '⬅️ Back' })
    if (field.required === false) opts.push({ id: '__skip', title: '⏭️ Skip' })
    opts.push({ id: '__menu', title: '🏠 Menu' })
    c.data._opts = opts
    await c.save()
    return c.menu({ text: head, options: opts, button: 'Choose' })
  }

  const hint = [f.idx > 0 ? '*back*' : '', field.required === false ? '*skip*' : '', '*menu* to cancel'].filter(Boolean).join(' • ')
  if (field.type === 'choice') {
    const opts: Opt[] = (field.options || []).map((o, n) => ({ id: 'o:' + n, title: o }))
    if (field.required === false) opts.push({ id: '__skip', title: '⏭️ Skip' })
    if (f.idx > 0) opts.push({ id: '__back', title: '⬅️ Back' })
    return c.menu({ text: head, options: opts, button: 'Choose' })
  }
  if (field.type === 'multichoice') {
    c.data._ms = null
    return showMulti(c, { text: head, options: (field.options || []).map((o, n) => ({ id: String(n), title: o })) })
  }
  c.data._opts = []
  await c.save()
  await c.wa.text(c.jid, `${head}\n\n_${hint}_`)
}

async function advance(c: Ctx, value: any) {
  const f = c.data._form
  const field: FormField = f.fields[f.idx]
  if (value !== undefined && value !== null && value !== '') f.answers[field.key] = value
  else delete f.answers[field.key]
  f.idx++
  if (f.idx >= f.fields.length) {
    const { key, next, answers } = f
    c.data._form = null; c.data._ms = null
    return c.go(next, { [key]: answers })
  }
  await ask(c)
}

register('form', {
  enter: ask,
  async on(c, i) {
    const f = c.data._form
    const field: FormField = f.fields[f.idx]
    const t = (i.text || '').trim()
    if (i.id === '__back' || /^back$/i.test(t)) { if (f.idx > 0) { f.idx--; return ask(c) } return ask(c) }
    if (i.id === '__skip' || /^skip$/i.test(t)) {
      if (field.required === false) return advance(c, null)
      await c.say('This one is required.'); return ask(c)
    }
    if (i.id === '__menu' || /^menu$/i.test(t)) return c.go('menu')
    if (field.type === 'choice') {
      if (i.id?.startsWith('o:')) return advance(c, field.options![Number(i.id.slice(2))])
      return ask(c)
    }
    if (field.type === 'multichoice') {
      if ((await multiInput(c, i)) === 'again') return
      const picked: string[] = c.data._ms.selected
      if (!picked.length && field.required !== false) { await c.say('Pick at least one.'); return ask(c) }
      return advance(c, picked.map(n => field.options![Number(n)]))
    }
    if (!t) return ask(c)
    if (field.type === 'number') {
      const n = Number(t.replace(/[, ]/g, ''))
      if (!Number.isFinite(n) || n < 0) { await c.say('Please send a number, e.g. *3*.'); return }
      return advance(c, n)
    }
    if (field.type === 'date') {
      const d = parseDate(t)
      if (!d) { await c.say('Please use a future date as DD/MM/YYYY, e.g. *30/12/2026*.'); return }
      return advance(c, d)
    }
    if (t.length > 1500) { await c.say('That is a bit long — please shorten it.'); return }
    return advance(c, t)
  },
})
