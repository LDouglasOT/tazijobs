import pg from 'pg'
import { config } from './config.js'

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 15 })

export async function q<T = any>(text: string, params: any[] = []): Promise<T[]> {
  const r = await pool.query(text, params)
  return r.rows as T[]
}
export async function one<T = any>(text: string, params: any[] = []): Promise<T | null> {
  return (await q<T>(text, params))[0] ?? null
}

// ---- runtime settings (editable from the dashboard) ----
export const SETTING_DEFAULTS = {
  seeker_fee: 10000,            // UGX per period; hard-capped at 10,000
  seeker_period_days: 30,
  job_post_fee: 0,              // UGX per job; 0 = free posting
  job_duration_days: 30,
  require_moderation: false,    // true = new jobs wait for admin approval
  max_active_jobs: 20,
  invites_per_day: 30,
  alert_max_recipients: 200,
  brand: 'TAZIJOBS',
  default_apply_fee: 0,            // default per-job application fee for new jobs
  operator_commission_enabled: false,
  admin_callback_numbers: '',        // comma-separated WhatsApp numbers to notify on callback requests
}
export type Settings = typeof SETTING_DEFAULTS

export async function getSettings(): Promise<Settings> {
  const rows = await q<{ key: string; value: any }>('SELECT key, value FROM settings')
  const s: any = { ...SETTING_DEFAULTS }
  for (const r of rows) s[r.key] = r.value
  s.seeker_fee = Math.min(10000, Number(s.seeker_fee))
  return s
}
export async function saveSettings(patch: Partial<Settings>) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in SETTING_DEFAULTS)) continue
    await q('INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2', [k, JSON.stringify(v)])
  }
}

// every category id under (and including) the given ids
export async function descendants(ids: number[]): Promise<number[]> {
  if (!ids.length) return []
  const rows = await q<{ id: number }>(
    `WITH RECURSIVE t AS (
       SELECT id FROM categories WHERE id = ANY($1::int[])
       UNION SELECT c.id FROM categories c JOIN t ON c.parent_id = t.id)
     SELECT id FROM t`, [ids])
  return rows.map(r => r.id)
}
// the ancestors path of a category, root first
export async function ancestry(id: number): Promise<{ id: number; name: string }[]> {
  const rows = await q(
    `WITH RECURSIVE t AS (
       SELECT id, parent_id, name, 0 AS depth FROM categories WHERE id = $1
       UNION ALL SELECT c.id, c.parent_id, c.name, t.depth + 1 FROM categories c JOIN t ON c.id = t.parent_id)
     SELECT id, name FROM t ORDER BY depth DESC`, [id])
  return rows
}
