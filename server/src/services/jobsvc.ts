import { q, one, getSettings, descendants } from '../db.js'
import { push } from './notify.js'
import { jobCard } from './fmt.js'

const LIVE = `j.status='active' AND (j.expires_at IS NULL OR j.expires_at > now()) AND (j.deadline IS NULL OR j.deadline >= current_date)`

/** ids under the given categories plus their ancestors, so a profile tagged "Technology" matches a "Software" search. */
export async function related(ids: number[]) {
  if (!ids.length) return []
  const down = await descendants(ids)
  const up = await q<{ id: number }>(
    `WITH RECURSIVE t AS (SELECT id, parent_id FROM categories WHERE id = ANY($1::int[])
       UNION SELECT c.id, c.parent_id FROM categories c JOIN t ON c.id = t.parent_id) SELECT id FROM t`, [ids])
  return [...new Set([...down, ...up.map(r => r.id)])]
}

export async function categoryPath(id: number | null): Promise<string> {
  if (!id) return ''
  const rows = await q(
    `WITH RECURSIVE t AS (SELECT id, parent_id, name, 0 d FROM categories WHERE id=$1
       UNION ALL SELECT c.id, c.parent_id, c.name, t.d+1 FROM categories c JOIN t ON c.id=t.parent_id)
     SELECT name FROM t ORDER BY d DESC`, [id])
  return rows.map(r => r.name).join(' › ')
}

export async function searchJobs(o: { cats: number[]; location?: string; types?: string[] }) {
  const cats = o.cats.length ? await descendants(o.cats) : null
  return q(
    `SELECT j.*, c.name AS company_name, c.verified FROM jobs j JOIN companies c ON c.id = j.company_id
     WHERE ${LIVE}
       AND ($1::int[] IS NULL OR j.category_id = ANY($1))
       AND ($2::text IS NULL OR j.location ILIKE '%' || $2 || '%')
       AND ($3::text[] IS NULL OR j.job_type = ANY($3))
     ORDER BY j.featured DESC, j.published_at DESC NULLS LAST LIMIT 50`,
    [cats, o.location || null, o.types?.length ? o.types : null])
}

export async function getJob(id: string) {
  const j = await one(
    `SELECT j.*, c.name AS company_name, c.verified, c.owner_id FROM jobs j JOIN companies c ON c.id=j.company_id WHERE j.id=$1`, [id])
  if (j) j.path = await categoryPath(j.category_id)
  return j
}

export async function searchProfiles(o: { cats: number[]; location?: string; minExp?: number }) {
  const cats = o.cats.length ? await related(o.cats) : null
  return q(
    `SELECT p.*, u.phone FROM seeker_profiles p JOIN users u ON u.id = p.user_id
     WHERE p.is_visible AND p.subscription_expires_at > now() AND NOT u.banned AND NOT u.opted_out
       AND ($1::int[] IS NULL OR p.category_ids && $1)
       AND ($2::text IS NULL OR p.location ILIKE '%' || $2 || '%')
       AND p.experience_years >= $3
     ORDER BY p.experience_years DESC, p.updated_at DESC LIMIT 50`,
    [cats, o.location || null, o.minExp || 0])
}

export async function hasActiveProfile(userId: string) {
  return !!(await one('SELECT 1 FROM seeker_profiles WHERE user_id=$1 AND subscription_expires_at > now()', [userId]))
}

/** Move a job live (or into moderation) and fan out alerts. */
export async function publishJob(jobId: string) {
  const s = await getSettings()
  const status = s.require_moderation ? 'pending' : 'active'
  const j = await one(
    `UPDATE jobs SET status=$2, published_at=now(), expires_at=now() + ($3 || ' days')::interval WHERE id=$1 RETURNING id`,
    [jobId, status, String(s.job_duration_days)])
  if (j && status === 'active') await fanOutAlerts(jobId).catch(() => {})
  return status
}

export async function fanOutAlerts(jobId: string) {
  const s = await getSettings()
  const job = await getJob(jobId)
  if (!job) return
  const path = job.category_id ? await related([job.category_id]) : []
  // Subscribers via field_subscriptions (no profile needed) + legacy profile alerts
  const rows = await q(
    `SELECT DISTINCT u.phone FROM (
       SELECT u.phone, fs.category_ids AS cats
         FROM field_subscriptions fs JOIN users u ON u.id = fs.user_id
        WHERE fs.enabled AND NOT u.opted_out AND NOT u.banned
       UNION
       SELECT u.phone, p.alert_category_ids AS cats
         FROM seeker_profiles p JOIN users u ON u.id = p.user_id
        WHERE p.alerts_enabled AND p.subscription_expires_at > now() AND NOT u.opted_out AND NOT u.banned
     ) sub
     WHERE cardinality(sub.cats) = 0 OR sub.cats && $1::int[] LIMIT $2`,
    [path, s.alert_max_recipients])
  for (const r of rows) {
    await push(r.phone, `🔔 *New job match*\n\n*${job.title}*\n🏢 ${job.company_name} • 📍 ${job.location || '—'}`, [
      { id: `job:${job.id}`, title: 'View job' },
    ])
  }
}

export { jobCard }
