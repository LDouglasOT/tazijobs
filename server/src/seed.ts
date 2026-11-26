import bcrypt from 'bcryptjs'
import { pool, q, one } from './db.js'
import { config } from './config.js'

const TREE: Record<string, [string, string[]]> = {
  'Technology': ['💻', ['Software Development', 'Data & AI', 'IT Support', 'Cybersecurity', 'Design & UX']],
  'Healthcare': ['🩺', ['Nursing & Midwifery', 'Clinical Officers & Doctors', 'Pharmacy & Lab', 'Traditional & Wellness']],
  'Education': ['🎓', ['Primary Teaching', 'Secondary Teaching', 'University & Research', 'Early Childhood']],
  'Finance & Accounting': ['💰', ['Accounting', 'Audit & Tax', 'Banking & Microfinance', 'Insurance']],
  'Sales & Marketing': ['📣', ['Sales', 'Digital Marketing', 'Brand & PR', 'Business Development']],
  'Engineering & Construction': ['🏗️', ['Civil', 'Electrical', 'Mechanical', 'Site & Artisans']],
  'Agriculture': ['🌾', ['Farm Management', 'Agribusiness', 'Veterinary', 'Agronomy']],
  'Hospitality & Tourism': ['🏨', ['Hotels & Lodges', 'Restaurants & Catering', 'Tour & Travel']],
  'Transport & Logistics': ['🚚', ['Drivers', 'Warehouse', 'Supply Chain']],
  'Admin & Customer Service': ['🗂️', ['Office Admin', 'Customer Care', 'HR & Recruitment']],
  'Home & Casual Work': ['🏠', ['Housekeeping', 'Security', 'Cooks & Nannies', 'Gardeners']],
}

// Extra questions by (sub-)field name: [key, label, prompt, type, options]
const EXTRA: Record<string, [string, string, string, string, string[]][]> = {
  'Software Development': [
    ['stack', 'Tech stack', 'Which languages or frameworks does the role use? (e.g. Django, React, Node.js)', 'text', []],
    ['work_mode', 'Work mode', 'Where will the person work?', 'choice', ['On-site', 'Hybrid', 'Remote']],
  ],
  'Accounting': [['qualification', 'Qualification', 'Which qualification is required?', 'choice', ['CPA', 'ACCA', 'Degree', 'Diploma']]],
  'Nursing & Midwifery': [['council', 'Council registration', 'Must the candidate be registered with the Nurses & Midwives Council?', 'choice', ['Yes', 'No']]],
  'Drivers': [
    ['permit', 'Driving permit class', 'Which driving permit is required?', 'choice', ['Class B', 'Class C', 'Class D', 'Class E']],
    ['vehicle', 'Vehicle type', 'What will they drive?', 'choice', ['Car', 'Pickup / van', 'Truck', 'Bus', 'Boda boda']],
  ],
  'Security': [['shift', 'Shift', 'Which shift?', 'choice', ['Day', 'Night', 'Rotational']]],
  'Hotels & Lodges': [['accommodation', 'Accommodation', 'Is accommodation provided?', 'choice', ['Yes', 'No']]],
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

if (!(await one('SELECT 1 FROM categories LIMIT 1'))) {
  let pos = 0
  for (const [name, [emoji, subs]] of Object.entries(TREE)) {
    const root = await one<{ id: number }>('INSERT INTO categories(name, emoji, position) VALUES($1,$2,$3) RETURNING id', [name, emoji, pos++])
    let sp = 0
    for (const s of subs) {
      const sub = await one<{ id: number }>('INSERT INTO categories(parent_id, name, position) VALUES($1,$2,$3) RETURNING id', [root!.id, s, sp++])
      for (const [i, f] of (EXTRA[s] || []).entries()) {
        await q(
          `INSERT INTO form_fields(category_id, key, label, prompt, type, options, position) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [sub!.id, f[0], f[1], f[2], f[3], JSON.stringify(f[4]), 100 + i],
        )
      }
    }
  }
}
if (!(await one('SELECT 1 FROM form_fields WHERE category_id IS NULL LIMIT 1'))) {
  for (const [i, g] of GLOBAL.entries()) {
    await q(
      `INSERT INTO form_fields(category_id, key, label, prompt, type, options, required, position) VALUES(NULL,$1,$2,$3,$4,$5,$6,$7)`,
      [g[0], g[1], g[2], g[3], JSON.stringify(g[4]), g[5], i],
    )
  }
}
console.log(`Seeded. Admin login: ${config.adminEmail}`)
await pool.end()
