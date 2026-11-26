import { pool, q, one } from './db.js'

const N = 5000
const EMPLOYERS = 40

const rng = (n: number) => Math.floor(Math.random() * n)
const pick = <T>(a: T[]): T => a[rng(a.length)]
const chance = (p: number) => Math.random() < p

const FIRST = [
  'James','Mary','John','Patricia','Robert','Jennifer','Michael','Linda','William','Elizabeth',
  'David','Barbara','Richard','Susan','Joseph','Jessica','Thomas','Sarah','Charles','Karen',
  'Christopher','Nancy','Daniel','Lisa','Matthew','Betty','Anthony','Sandra','Mark','Ashley',
  'Donald','Kimberly','Steven','Donna','Paul','Michelle','Joshua','Dorothy','Andrew','Sharon',
  'Kennedy','Aisha','Mukasa','Nakato','Odoi','Namaganda','Kato','Atim','Otim','Namukasa',
  'Ssebaggala','Wamboka','Mugerwa','Akello','Byaruhanga','Apiyo','Nsiimire','Kemigisha'
]
const LAST = [
  'Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez',
  'Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin',
  'Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson',
  'Walker','Young','Allen','King','Wright','Scott','Torres','Nguyen','Flores','Edwards',
  'Mukasa','Nakato','Odoi','Namaganda','Kato','Atim','Otim','Namukasa','Ssebaggala','Wamboka',
  'Mugerwa','Akello','Byaruhanga','Apiyo','Nsiimire','Kemigisha'
]
const COMPANY = [
  'Acme','Bright','Green','Eagle','Blue','Star','Prime','Peak','Royal','Golden','Swift',
  'Nexus','Vanta','Crest','Pulse','Zenith','Apex','Urban','Reliable','Trust','Career',
  'JobLink','Workforce','Talent','HireHub','StaffPro','Emplo','LinkUp','WorkWell','JobVille'
]
const SUFFIX = ['Ltd','Enterprises','Solutions','Group','Co.','Agency','Services','Holdings','Plc','Ventures']
const LOCATIONS = [
  'Kampala','Entebbe','Jinja','Gulu','Mbarara','Mbale','Fort Portal','Arua','Masaka','Wakiso',
  'Mukono','Lira','Soroti','Hoima','Kasese','Mubende','Kabale','Iganga','Tororo','Ntungamo'
]
const JOB_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Casual']
const STATUSES = ['active', 'active', 'active', 'active', 'pending', 'closed', 'draft', 'rejected', 'expired']
const SALARIES = [
  'UGX 250,000/month','UGX 350,000/month','UGX 500,000/month','UGX 700,000/month','UGX 1,000,000/month',
  'UGX 1,500,000/month','UGX 2,000,000/month','UGX 3,000,000/month','Negotiable','UGX 20,000/day',
  'UGX 50,000/day','UGX 100,000/day','UGX 15,000,000/year'
]
const DESC_POOL = [
  'We are looking for a motivated individual to join our growing team.',
  'Immediate hiring for a dedicated professional with excellent communication skills.',
  'Join a dynamic workplace and contribute to impactful projects.',
  'Seeking a reliable candidate to support day-to-day operations.',
  'Great opportunity for career growth in a supportive environment.',
  'We value teamwork, integrity, and a strong work ethic.',
  'Flexible hours and competitive pay for the right candidate.',
  'No prior experience required; on-the-job training provided.',
  'Must be able to work under pressure and meet deadlines.',
  'Responsible for daily operations and customer satisfaction.',
]
const TEXT_ANS = ['Yes','No','React','Node.js','Python','Django','PHP','Laravel','Excel','QuickBooks','CPA','ACCA','Class B','Day','Night','Remote','On-site','Hybrid']

const TITLES = [
  'Software Developer','Frontend Developer','Backend Engineer','Mobile App Developer','DevOps Engineer',
  'Data Scientist','AI/Machine Learning Engineer','Cybersecurity Analyst','UI/UX Designer','IT Support Specialist',
  'Network Administrator','Database Administrator','Systems Administrator','Web Developer','QA Tester',
  'Registered Nurse','Midwife','Clinical Officer','Medical Doctor','Pharmacist','Lab Technician','Wellness Coach',
  'Primary Teacher','Secondary Teacher','University Lecturer','Early Childhood Teacher','Teaching Assistant','Research Assistant',
  'Accountant','Auditor','Tax Consultant','Bank Teller','Microfinance Officer','Insurance Agent','Finance Manager',
  'Sales Representative','Digital Marketer','Brand Manager','Business Development Executive','Customer Care Agent','Sales Manager',
  'Civil Engineer','Electrical Engineer','Mechanical Engineer','Site Supervisor','Artisan','Welder','Electrician','Plumber',
  'Farm Manager','Agribusiness Officer','Veterinarian','Agronomist','Farm Worker','Extension Officer',
  'Hotel Manager','Chef','Waiter','Housekeeper','Receptionist','Tour Guide','Travel Agent','Event Coordinator',
  'Driver','Warehouse Associate','Supply Chain Coordinator','Logistics Officer','Forklift Operator','Dispatch Rider',
  'Office Administrator','Customer Care Representative','HR Officer','Recruiter','Secretary','Office Assistant',
  'Security Guard','Cook','Nanny','Gardener','Cleaner','Caretaker','Messenger',
  'Cashier','Shop Attendant','Pharmacy Assistant','Beauty Therapist','Barber','Tailor','Mechanic'
]

function randomDateBetween(from: Date, to: Date): Date {
  return new Date(from.getTime() + Math.random() * (to.getTime() - from.getTime()))
}
function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}
function fmtTs(d: Date | null): string | null {
  return d ? d.toISOString() : null
}
const NOW = new Date()
const PAST_START = new Date(NOW.getFullYear() - 1, 0, 1)
const FUTURE_END = new Date(NOW.getFullYear() + 1, 11, 31)

function randomExtra(fields: any[]): any {
  const extra: Record<string, any> = {}
  for (const f of fields) {
    const opts = (f.options as string[]) || []
    switch (f.type) {
      case 'choice': extra[f.key] = pick(opts.length ? opts : ['Yes', 'No']); break
      case 'multichoice': extra[f.key] = opts.filter(() => chance(0.45)); break
      case 'number': extra[f.key] = rng(30) + 1; break
      case 'date': extra[f.key] = fmtDate(randomDateBetween(PAST_START, FUTURE_END)); break
      default: extra[f.key] = pick(TEXT_ANS); break
    }
  }
  return extra
}

async function main() {
  const catCount = (await one('SELECT count(*) AS c FROM categories'))!.c as number
  if (catCount === 0) {
    throw new Error('No categories found. Run `npm run seed` first.')
  }

  const categories = await q<{ id: number; name: string; parent_id: number | null }>(
    'SELECT id, name, parent_id FROM categories WHERE is_active = true'
  )
  const leaves = categories.filter(c => !categories.some(p => p.parent_id === c.id))
  const poolCats = leaves.length ? leaves : categories

  const formFields = await q<{ id: number; category_id: number | null; key: string; type: string; options: any }>(
    'SELECT * FROM form_fields WHERE is_active = true'
  )
  const fieldsByCat = new Map<number, typeof formFields[0][]>()
  for (const f of formFields) {
    if (f.category_id != null) {
      const arr = fieldsByCat.get(f.category_id) ?? []
      arr.push(f)
      fieldsByCat.set(f.category_id, arr)
    }
  }

  const usedPhones = new Set((await q<{ phone: string }>('SELECT phone FROM users')).map(u => u.phone))
  const existing = await q<{ id: string }>('SELECT id FROM companies')
  const companyIds = existing.map(c => c.id)

  for (let i = 0; i < EMPLOYERS; i++) {
    let phone: string
    do { phone = '+2567' + String(rng(100000000)).padStart(8, '0') } while (usedPhones.has(phone))
    usedPhones.add(phone)
    const name = `${pick(FIRST)} ${pick(LAST)}`
    await q('INSERT INTO users(phone, name, active_role) VALUES($1, $2, $3) ON CONFLICT (phone) DO NOTHING', [phone, name, 'employer'])
    const u = await one<{ id: string }>('SELECT id FROM users WHERE phone = $1', [phone])
    const co = await one<{ id: string }>(
      `INSERT INTO companies(owner_id, name, description, location, email, website, verified)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [
        u!.id,
        `${pick(COMPANY)} ${pick(SUFFIX)}`,
        pick(DESC_POOL),
        pick(LOCATIONS),
        `info@${pick(COMPANY).toLowerCase()}.co.ug`,
        `https://www.${pick(COMPANY).toLowerCase()}.co.ug`,
        chance(0.25),
      ]
    )
    companyIds.push(co!.id)
  }

  let inserted = 0
  const BATCH = 500
  while (inserted < N) {
    const end = Math.min(inserted + BATCH, N)
    const values: any[] = []
    const cols = ['company_id', 'category_id', 'title', 'description', 'location', 'job_type', 'salary', 'deadline', 'extra', 'status', 'featured', 'views', 'published_at', 'expires_at']
    const groups: string[] = []
    let p = 1
    const rowParamCount = cols.length
    for (let i = inserted; i < end; i++) {
      const cat = pick(poolCats)
      const company = pick(companyIds)
      const jobType = pick(JOB_TYPES)
      const status = pick(STATUSES)
      const title = pick(TITLES)
      const location = pick(LOCATIONS)
      const salary = pick(SALARIES)
      const deadline = fmtDate(randomDateBetween(NOW, FUTURE_END))
      const publishedAt = status === 'draft' ? null : fmtTs(randomDateBetween(PAST_START, NOW))
      const expiresAt = status === 'expired' ? fmtTs(randomDateBetween(PAST_START, NOW)) : (status === 'draft' ? null : fmtTs(randomDateBetween(NOW, FUTURE_END)))
      const extra = randomExtra(fieldsByCat.get(cat.id) ?? [])
      const row = [company, cat.id, title, pick(DESC_POOL), location, jobType, salary, deadline, JSON.stringify(extra), status, chance(0.1), rng(5000), publishedAt, expiresAt]
      const cells: string[] = []
      for (const v of row) { values.push(v); cells.push(`$${p++}`) }
      groups.push(`(${cells.join(',')})`)
    }
    await q(
      `INSERT INTO jobs(${cols.join(',')}) VALUES ${groups.join(',')}`,
      values
    )
    inserted = end
    console.log(`Inserted ${inserted}/${N}`)
  }

  const final = await q<{ c: number }>('SELECT count(*) AS c FROM jobs')
  console.log(`Done. Total jobs: ${final[0].c}`)
  await pool.end()
}

main().catch((e) => { console.error(e); process.exit(1) })
