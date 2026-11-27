export const ugx = (n: number | string) => 'UGX ' + Number(n).toLocaleString('en-US')
export const dmy = (d: any) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

export function normalizeMsisdn(input: string): string | null {
  let d = String(input).replace(/\D/g, '')
  if (d.startsWith('0')) d = '256' + d.slice(1)
  else if (d.length === 9) d = '256' + d
  return /^256[37]\d{8}$/.test(d) ? d : null
}

export function jobCard(j: any): string {
  const extra = Object.entries(j.extra || {}).map(([k, v]) => `• ${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n')
  return [
    `*${j.title}*  _(J${j.ref_no})_`,
    `🏢 ${j.company_name}${j.verified ? ' ✅' : ''}`,
    j.path ? `🗂️ ${j.path}` : '',
    `📍 ${j.location || '—'}   🕒 ${j.job_type || '—'}`,
    j.salary ? `💵 ${j.salary}` : '',
    j.deadline ? `⏳ Apply by ${dmy(j.deadline)}` : '',
    '',
    j.description || '',
    extra ? `\n${extra}` : '',
  ].filter((x, i) => x !== '' || i > 4).join('\n').trim()
}

/** Limited teaser shown before the seeker pays the application fee. */
export function jobPreview(j: any): string {
  const docs = Array.isArray(j.required_documents) ? j.required_documents : []
  return [
    `*${j.title}*  _(J${j.ref_no})_`,
    `🏢 ${j.company_name}${j.verified ? ' ✅' : ''}`,
    j.path ? `🗂️ ${j.path}` : '',
    `📍 ${j.location || '—'}   🕒 ${j.job_type || '—'}`,
    j.skill_level ? `🧰 ${j.skill_level === 'unskilled' ? 'Unskilled / casual' : 'Skilled'}` : '',
    j.deadline ? `⏳ Apply by ${dmy(j.deadline)}` : '',
    '',
    j.preview_summary || j.description?.slice(0, 160) || '',
    docs.length ? `\n📎 Required documents: ${docs.map((d: any) => d.label).join(', ')}` : '',
    '',
    `💳 Application fee: *${ugx(j.application_fee || 0)}*`,
    `_Pay to unlock full details and apply._`,
  ].filter(Boolean).join('\n')
}

export function profileCard(p: any, reveal = false): string {
  return [
    `*${p.full_name}*${p.headline ? ` — ${p.headline}` : ''}`,
    `📍 ${p.location || '—'}   🧰 ${p.experience_years ?? 0} yrs experience`,
    p.education ? `🎓 ${p.education}` : '',
    p.skills ? `🛠️ ${p.skills}` : '',
    p.expected_salary ? `💵 Expects ${p.expected_salary}` : '',
    p.bio ? `\n${p.bio}` : '',
    reveal && p.phone ? `\n📞 +${p.phone}\nhttps://wa.me/${p.phone}` : '',
  ].filter(Boolean).join('\n')
}
