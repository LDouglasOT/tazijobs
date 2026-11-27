import bcrypt from 'bcryptjs'
import { pool, q, one } from './db.js'
import { config } from './config.js'

// Flat list of job fields we deal in (single level, no sub-categories).
const FIELDS: [string, string][] = [
  ['Accounting', '🧮'],
  ['Agriculture', '🌾'],
  ['Customer support', '🎧'],
  ['Domestic work', '🏠'],
  ['Driver', '🚗'],
  ['Education', '🎓'],
  ['Engineering', '🏗️'],
  ['Factory work', '🏭'],
  ['Finance', '💰'],
  ['Fitness', '💪'],
  ['Food service', '🍽️'],
  ['Healthcare', '🩺'],
  ['it officer', '💻'],
  ['Management', '📊'],
  ['others', '➕'],
  ['Sales', '📣'],
  ['Salon', '💇'],
  ['Security', '🛡️'],
  ['Technology', '🖥️'],
]

// Extra questions by field name: [key, label, prompt, type, options]
const EXTRA: Record<string, [string, string, string, string, string[]][]> = {
  'Accounting': [['qualification', 'Qualification', 'Which qualification is required?', 'choice', ['CPA', 'ACCA', 'Degree', 'Diploma']]],
  'Driver': [
    ['permit', 'Driving permit class', 'Which driving permit is required?', 'choice', ['Class B', 'Class C', 'Class D', 'Class E']],
    ['vehicle', 'Vehicle type', 'What will they drive?', 'choice', ['Car', 'Pickup / van', 'Truck', 'Bus', 'Boda boda']],
  ],
  'Security': [['shift', 'Shift', 'Which shift?', 'choice', ['Day', 'Night', 'Rotational']]],
  'it officer': [['work_mode', 'Work mode', 'Where will the person work?', 'choice', ['On-site', 'Hybrid', 'Remote']]],
  'Technology': [['work_mode', 'Work mode', 'Where will the person work?', 'choice', ['On-site', 'Hybrid', 'Remote']]],
}

const GLOBAL: [string, string, string, string, string[], boolean][] = [
  ['title', 'Job title', 'What is the job title?', 'text', [], true],
  ['job_type', 'Job type', 'What type of job is it?', 'choice', ['Full-time', 'Part-time', 'Contract', 'Internship', 'Casual'], true],
  ['location', 'Location', 'Where is the job based? (town / district)', 'text', [], true],
  ['salary', 'Salary', 'What is the pay? e.g. UGX 800,000 / month (or skip)', 'text', [], false],
  ['description', 'Description', 'Describe the role: duties and requirements.', 'text', [], true],
  ['deadline', 'Deadline', 'Closing date as DD/MM/YYYY (or skip)', 'date', [], false],
]

await q(
  `INSERT INTO admins(email, name, password_hash) VALUES($1,'Admin',$2) ON CONFLICT (email) DO NOTHING`,
  [config.adminEmail.toLowerCase(), await bcrypt.hash(config.adminPassword, 10)],
)

// Reset categories to the flat field list (cascades old category form_fields;
// jobs keep their category_id nulled via ON DELETE SET NULL).
await q('DELETE FROM categories')
let pos = 0
for (const [name, emoji] of FIELDS) {
  const cat = await one<{ id: number }>('INSERT INTO categories(name, emoji, position) VALUES($1,$2,$3) RETURNING id', [name, emoji, pos++])
  for (const [i, f] of (EXTRA[name] || []).entries()) {
    await q(
      `INSERT INTO form_fields(category_id, key, label, prompt, type, options, position) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [cat!.id, f[0], f[1], f[2], f[3], JSON.stringify(f[4]), 100 + i],
    )
  }
}

await q('DELETE FROM form_fields WHERE category_id IS NULL')
for (const [i, g] of GLOBAL.entries()) {
  await q(
    `INSERT INTO form_fields(category_id, key, label, prompt, type, options, required, position) VALUES(NULL,$1,$2,$3,$4,$5,$6,$7)`,
    [g[0], g[1], g[2], g[3], JSON.stringify(g[4]), g[5], i],
  )
}

console.log(`Seeded ${FIELDS.length} fields. Admin login: ${config.adminEmail}`)
await pool.end()