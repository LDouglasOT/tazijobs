import { Router, type Request, type Response, type NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'
import { z } from 'zod'
import { q, one, getSettings, saveSettings } from './db.js'
import { config } from './config.js'
import { manager } from './whatsapp/manager.js'
import { settle } from './services/payments.js'
import { parseWebhook } from './services/marzpay.js'
import { fanOutAlerts, publishJob } from './services/jobsvc.js'
import { push } from './services/notify.js'
import { overseasApi } from './api/overseas.js'
import { requireAuth } from './middleware/auth.js'

export const api = Router()
const wrap = (fn: (req: Request, res: Response) => Promise<any>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next)

// ───────── Overseas Recruitment Admin API ─────────
api.use('/overseas', overseasApi)

// ───────── MarzPay webhook (public, signature-checked when a secret is configured) ─────────
api.post('/webhooks/marzpay', wrap(async (req, res) => {
  if (config.marz.webhookSecret) {
    const sig = String(req.headers['x-marzpay-signature'] || req.headers['x-signature'] || '')
    const mac = crypto.createHmac('sha256', config.marz.webhookSecret).update((req as any).rawBody || '').digest('hex')
    if (!sig || sig.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(mac))) return res.status(401).json({ error: 'bad signature' })
  }
  const w = parseWebhook(req.body)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(w.reference) && w.status !== 'pending') await settle(w.reference, w.status, req.body)
  res.json({ ok: true })
}))

// ───────── auth ─────────
api.post('/auth/login', wrap(async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body)
  const a = await one('SELECT * FROM admins WHERE email=$1', [email.toLowerCase()])
  if (!a || !(await bcrypt.compare(password, a.password_hash))) return res.status(401).json({ error: 'Wrong email or password' })
  res.json({
    token: jwt.sign({ sub: a.id, email: a.email, role: a.role, company_id: a.company_id, agency_id: a.agency_id }, config.jwtSecret, { expiresIn: '7d' }),
    admin: { email: a.email, name: a.name, role: a.role, company_id: a.company_id, agency_id: a.agency_id }
  })
}))

// Any authenticated admin
api.use(requireAuth)

// ───────── overview ─────────
api.get('/stats', wrap(async (_req, res) => {
  const [t] = await q(`SELECT
    (SELECT count(*) FROM users WHERE active_role='seeker')::int seekers,
    (SELECT count(*) FROM users WHERE active_role='employer')::int employers,
    (SELECT count(*) FROM jobs WHERE status='active')::int active_jobs,
    (SELECT count(*) FROM jobs WHERE status='pending')::int pending_jobs,
    (SELECT count(*) FROM seeker_profiles WHERE subscription_expires_at > now())::int active_profiles,
    (SELECT count(*) FROM applications)::int applications,
    (SELECT count(*) FROM invites)::int invites,
    (SELECT COALESCE(sum(amount),0) FROM payments WHERE status='success')::int revenue,
    (SELECT COALESCE(sum(amount),0) FROM payments WHERE status='success' AND paid_at > now() - interval '30 days')::int revenue_30d,
    (SELECT count(*) FROM wa_sessions WHERE status='connected')::int numbers_online`)
  const daily = await q(`
    SELECT to_char(d, 'DD Mon') AS day,
      (SELECT count(*) FROM users WHERE created_at::date = d)::int AS signups,
      (SELECT count(*) FROM jobs WHERE created_at::date = d)::int AS jobs,
      (SELECT count(*) FROM applications WHERE created_at::date = d)::int AS applications,
      (SELECT COALESCE(sum(amount),0) FROM payments WHERE status='success' AND paid_at::date = d)::int AS revenue
    FROM generate_series(current_date - 13, current_date, '1 day') d ORDER BY d`)
  const topFields = await q(`
    SELECT COALESCE(r.name, c.name) AS name, count(*)::int AS jobs FROM jobs j
    JOIN categories c ON c.id = j.category_id LEFT JOIN categories r ON r.id = c.parent_id
    WHERE j.status='active' GROUP BY 1 ORDER BY 2 DESC LIMIT 6`)
  res.json({ totals: t, daily, topFields })
}))

// ───────── WhatsApp numbers ─────────
api.get('/sessions', wrap(async (_req, res) => res.json(await q('SELECT * FROM wa_sessions ORDER BY created_at'))))
api.post('/sessions', wrap(async (req, res) => {
  const { label } = z.object({ label: z.string().min(1).max(60) }).parse(req.body)
  const s = await one('INSERT INTO wa_sessions(label) VALUES($1) RETURNING *', [label])
  await manager.start(s.id)
  res.json(s)
}))
api.post('/sessions/:id/start', wrap(async (req, res) => { await manager.start(req.params.id); res.json({ ok: true }) }))
api.post('/sessions/:id/pair', wrap(async (req, res) => {
  const { phone } = z.object({ phone: z.string().min(8) }).parse(req.body)
  await manager.start(req.params.id, phone); res.json({ ok: true })
}))
api.get('/sessions/:id/qr', (req, res) => res.json({ qr: manager.lastQr.get(req.params.id) || null }))
api.post('/sessions/:id/logout', wrap(async (req, res) => { await manager.logout(req.params.id); res.json({ ok: true }) }))
api.delete('/sessions/:id', wrap(async (req, res) => { await manager.logout(req.params.id).catch(() => {}); await q('DELETE FROM wa_sessions WHERE id=$1', [req.params.id]); res.json({ ok: true }) }))

// ───────── categories + dynamic form fields ─────────
api.get('/categories', wrap(async (_req, res) => res.json(await q('SELECT * FROM categories ORDER BY parent_id NULLS FIRST, position, name'))))
const catBody = z.object({ parent_id: z.number().nullable().optional(), name: z.string().min(1).max(80), emoji: z.string().max(8).nullish(), position: z.number().int().optional(), is_active: z.boolean().optional() })
api.post('/categories', wrap(async (req, res) => {
  const b = catBody.parse(req.body)
  res.json(await one('INSERT INTO categories(parent_id,name,emoji,position) VALUES($1,$2,$3,$4) RETURNING *', [b.parent_id ?? null, b.name, b.emoji ?? null, b.position ?? 0]))
}))
api.put('/categories/:id', wrap(async (req, res) => {
  const b = catBody.partial().parse(req.body)
  res.json(await one('UPDATE categories SET name=COALESCE($2,name), emoji=COALESCE($3,emoji), position=COALESCE($4,position), is_active=COALESCE($5,is_active) WHERE id=$1 RETURNING *', [req.params.id, b.name ?? null, b.emoji ?? null, b.position ?? null, b.is_active ?? null]))
}))
api.delete('/categories/:id', wrap(async (req, res) => { await q('DELETE FROM categories WHERE id=$1', [req.params.id]); res.json({ ok: true }) }))

api.get('/form-fields', wrap(async (_req, res) => res.json(await q('SELECT * FROM form_fields ORDER BY category_id NULLS FIRST, position, id'))))
const fieldBody = z.object({
  category_id: z.number().nullable().optional(), key: z.string().regex(/^[a-z0-9_]+$/), label: z.string().min(1), prompt: z.string().nullish(),
  type: z.enum(['text', 'number', 'choice', 'multichoice', 'date']), options: z.array(z.string()).default([]), required: z.boolean().default(true), position: z.number().int().default(100), is_active: z.boolean().default(true),
})
api.post('/form-fields', wrap(async (req, res) => {
  const b = fieldBody.parse(req.body)
  res.json(await one('INSERT INTO form_fields(category_id,key,label,prompt,type,options,required,position,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
    [b.category_id ?? null, b.key, b.label, b.prompt ?? null, b.type, JSON.stringify(b.options), b.required, b.position, b.is_active]))
}))
api.put('/form-fields/:id', wrap(async (req, res) => {
  const b = fieldBody.parse(req.body)
  res.json(await one('UPDATE form_fields SET category_id=$2,key=$3,label=$4,prompt=$5,type=$6,options=$7,required=$8,position=$9,is_active=$10 WHERE id=$1 RETURNING *',
    [req.params.id, b.category_id ?? null, b.key, b.label, b.prompt ?? null, b.type, JSON.stringify(b.options), b.required, b.position, b.is_active]))
}))
api.delete('/form-fields/:id', wrap(async (req, res) => { await q('DELETE FROM form_fields WHERE id=$1', [req.params.id]); res.json({ ok: true }) }))

// ───────── jobs ─────────
api.get('/jobs', wrap(async (req, res) => {
  const st = (req.query.status as string) || null
  res.json(await q(
    `SELECT j.id, j.ref_no, j.title, j.status, j.featured, j.views, j.location, j.job_type, j.created_at, j.expires_at, co.name AS company, c.name AS category,
       (SELECT count(*) FROM applications a WHERE a.job_id=j.id)::int AS applications,
       (SELECT count(*) FROM job_reports r WHERE r.job_id=j.id)::int AS reports
     FROM jobs j JOIN companies co ON co.id=j.company_id LEFT JOIN categories c ON c.id=j.category_id
     WHERE ($1::text IS NULL OR j.status=$1) AND j.status <> 'draft' ORDER BY j.created_at DESC LIMIT 300`, [st]))
}))
api.patch('/jobs/:id', wrap(async (req, res) => {
  const b = z.object({ status: z.enum(['active', 'closed', 'rejected', 'pending']).optional(), featured: z.boolean().optional() }).parse(req.body)
  if (b.status === 'active') await publishJob(req.params.id)
  else if (b.status) await q('UPDATE jobs SET status=$2 WHERE id=$1', [req.params.id, b.status])
  if (b.featured !== undefined) await q('UPDATE jobs SET featured=$2 WHERE id=$1', [req.params.id, b.featured])
  const j = await one('SELECT j.title, u.phone FROM jobs j JOIN companies co ON co.id=j.company_id JOIN users u ON u.id=co.owner_id WHERE j.id=$1', [req.params.id])
  if (j && b.status === 'active') push(j.phone, `✅ Your job *${j.title}* was approved and is now live.`)
  if (j && b.status === 'rejected') push(j.phone, `⚠️ Your job *${j.title}* was not approved. Please repost with clearer details.`)
  res.json({ ok: true })
}))
api.delete('/jobs/:id', wrap(async (req, res) => { await q('DELETE FROM jobs WHERE id=$1', [req.params.id]); res.json({ ok: true }) }))

// ───────── people ─────────
api.get('/companies', wrap(async (_req, res) => res.json(await q(
  `SELECT co.*, u.phone, u.banned, (SELECT count(*) FROM jobs j WHERE j.company_id=co.id)::int AS jobs FROM companies co JOIN users u ON u.id=co.owner_id ORDER BY co.created_at DESC LIMIT 300`))))

api.get('/companies/:id', async (req, res) => {
  try {
    const company = await one(
      'SELECT co.*, u.phone, u.name AS owner_name, u.banned FROM companies co JOIN users u ON u.id=co.owner_id WHERE co.id=$1',
      [req.params.id]
    )
    if (!company) return res.status(404).json({ error: 'Not found' })
    const jobs = await q(
      'SELECT j.*, c.name AS category_name FROM jobs j LEFT JOIN categories c ON c.id=j.category_id WHERE j.company_id=$1 ORDER BY j.created_at DESC',
      [req.params.id]
    )
    res.json({ company, jobs })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'Internal error' })
  }
})

api.patch('/companies/:id', wrap(async (req, res) => {
  const { verified } = z.object({ verified: z.boolean() }).parse(req.body)
  const co = await one('UPDATE companies SET verified=$2 WHERE id=$1 RETURNING owner_id, name', [req.params.id, verified])
  if (co && verified) { const u = await one('SELECT phone FROM users WHERE id=$1', [co.owner_id]); if (u) push(u.phone, `✅ *${co.name}* is now a verified employer.`) }
  res.json({ ok: true })
}))

api.get('/seekers', wrap(async (_req, res) => res.json(await q(
  `SELECT p.id, p.user_id, p.full_name, p.headline, p.location, p.experience_years, p.is_visible, p.subscription_expires_at, p.created_at, u.phone, u.banned,
     (p.subscription_expires_at > now()) AS active, (SELECT count(*) FROM applications a WHERE a.seeker_id=p.user_id)::int AS applications
   FROM seeker_profiles p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 300`))))
api.patch('/seekers/:id', wrap(async (req, res) => {
  const b = z.object({ is_visible: z.boolean().optional(), grant_days: z.number().int().min(1).max(365).optional() }).parse(req.body)
  if (b.is_visible !== undefined) await q('UPDATE seeker_profiles SET is_visible=$2 WHERE id=$1', [req.params.id, b.is_visible])
  if (b.grant_days) await q(`UPDATE seeker_profiles SET subscription_expires_at = GREATEST(COALESCE(subscription_expires_at, now()), now()) + ($2 || ' days')::interval WHERE id=$1`, [req.params.id, String(b.grant_days)])
  res.json({ ok: true })
}))
api.patch('/users/:id/ban', wrap(async (req, res) => {
  const { banned } = z.object({ banned: z.boolean() }).parse(req.body)
  await q('UPDATE users SET banned=$2 WHERE id=$1', [req.params.id, banned]); res.json({ ok: true })
}))

api.get('/applications', wrap(async (_req, res) => res.json(await q(
  `SELECT a.id, a.status, a.created_at, j.title AS job, co.name AS company, p.full_name AS applicant, u.phone
   FROM applications a JOIN jobs j ON j.id=a.job_id JOIN companies co ON co.id=j.company_id JOIN users u ON u.id=a.seeker_id LEFT JOIN seeker_profiles p ON p.user_id=a.seeker_id
   ORDER BY a.created_at DESC LIMIT 300`))))
api.get('/payments', wrap(async (_req, res) => res.json(await q(
  `SELECT p.id, p.purpose, p.amount, p.currency, p.msisdn, p.status, p.created_at, p.paid_at, u.phone, u.name FROM payments p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 300`))))

// ───────── settings + broadcast ─────────
api.get('/settings', wrap(async (_req, res) => res.json(await getSettings())))
api.put('/settings', wrap(async (req, res) => {
  const b = z.object({
    seeker_fee: z.number().int().min(0).max(10000), seeker_period_days: z.number().int().min(1).max(365), job_post_fee: z.number().int().min(0),
    job_duration_days: z.number().int().min(1).max(365), require_moderation: z.boolean(), max_active_jobs: z.number().int().min(1),
    invites_per_day: z.number().int().min(1), alert_max_recipients: z.number().int().min(0), brand: z.string().min(1).max(40),
  }).partial().parse(req.body)
  await saveSettings(b); res.json(await getSettings())
}))
api.get('/broadcasts', wrap(async (_req, res) => res.json(await q('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 50'))))
api.post('/broadcasts', wrap(async (req, res) => {
  const b = z.object({ audience: z.enum(['seekers', 'employers', 'all']), message: z.string().min(1).max(1000) }).parse(req.body)
  const users = await q(
    `SELECT phone FROM users WHERE NOT opted_out AND NOT banned AND ($1='all' OR active_role = CASE $1 WHEN 'seekers' THEN 'seeker' ELSE 'employer' END)`, [b.audience])
  await q('INSERT INTO broadcasts(audience, message, recipients) VALUES($1,$2,$3)', [b.audience, b.message, users.length])
  ;(async () => { for (const u of users) { await push(u.phone, `${b.message}\n\n_Reply STOP to opt out._`); await new Promise(r => setTimeout(r, 1500 + Math.random() * 1500)) } })()
  res.json({ queued: users.length })
}))