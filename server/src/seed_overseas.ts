import { pool, q } from './db.js'

const agencies = [
  {
    name: 'Uganda Global Recruitment Ltd',
    eemis_license_no: 'EEMIS/2024/001',
    license_expiry: '2026-12-31',
    regions: ['gulf', 'western'],
    categories: ['skilled', 'general'],
    target_countries: ['Qatar', 'UAE', 'Saudi Arabia', 'UK', 'Canada'],
    contact_phone: '+256 414 123 456',
    contact_email: 'info@ugandaglobalrecruitment.com',
    office_address: 'Plot 12, Kira Road, Kampala',
    is_active: true,
  },
  {
    name: 'East Africa Overseas Employment Agency',
    eemis_license_no: 'EEMIS/2024/002',
    license_expiry: '2026-06-30',
    regions: ['gulf'],
    categories: ['skilled', 'general'],
    target_countries: ['Qatar', 'UAE', 'Kuwait', 'Oman', 'Bahrain'],
    contact_phone: '+256 392 555 666',
    contact_email: 'jobs@eaoea.ug',
    office_address: 'Suite 304, Crested Towers, Kampala',
    is_active: true,
  },
  {
    name: 'Skilled Ugandans Abroad Initiative',
    eemis_license_no: 'EEMIS/2024/003',
    license_expiry: '2027-03-15',
    regions: ['western'],
    categories: ['skilled'],
    target_countries: ['UK', 'Canada', 'Germany', 'Australia', 'New Zealand'],
    contact_phone: '+256 414 777 888',
    contact_email: 'placements@suainitiative.org',
    office_address: 'Level 2, Rwenzori Courts, Nakasero, Kampala',
    is_active: true,
  },
  {
    name: 'Gulf Link Recruitment Services',
    eemis_license_no: 'EEMIS/2024/004',
    license_expiry: '2025-11-20',
    regions: ['gulf'],
    categories: ['general'],
    target_countries: ['Saudi Arabia', 'UAE', 'Qatar'],
    contact_phone: '+256 393 222 333',
    contact_email: 'contact@gulflinkrecruit.com',
    office_address: 'Ground Floor, Uganda House, Kampala Road',
    is_active: true,
  },
  {
    name: 'Global Careers Uganda Limited',
    eemis_license_no: 'EEMIS/2024/005',
    license_expiry: '2027-01-10',
    regions: ['both'],
    categories: ['skilled', 'general'],
    target_countries: ['Qatar', 'UAE', 'UK', 'Canada', 'Germany', 'Kuwait'],
    contact_phone: '+256 414 999 000',
    contact_email: 'careers@globalcareersug.com',
    office_address: 'Block B, 3rd Floor, Twed Towers, Kisaasi',
    is_active: true,
  },
]

async function main() {
  console.log('Seeding overseas recruitment agencies...')
  
  // Check if tables exist
  try {
    await pool.query('SELECT 1 FROM recruitment_agencies LIMIT 1')
  } catch {
    console.log('Tables not found. Run migration first: npm run migrate:overseas')
    await pool.end()
    process.exit(1)
  }

  // Check existing
  const existing = await q('SELECT eemis_license_no FROM recruitment_agencies')
  const existingLicenses = new Set(existing.map(r => r.eemis_license_no))

  let inserted = 0
  for (const a of agencies) {
    if (existingLicenses.has(a.eemis_license_no)) {
      console.log(`  Skipping ${a.name} (already exists)`)
      continue
    }
    await q(
      `INSERT INTO recruitment_agencies(name, eemis_license_no, license_expiry, regions, categories, target_countries, contact_phone, contact_email, office_address, is_active)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [a.name, a.eemis_license_no, a.license_expiry, a.regions, a.categories, a.target_countries,
       a.contact_phone, a.contact_email, a.office_address, a.is_active]
    )
    console.log(`  ✅ Inserted ${a.name}`)
    inserted++
  }

  // Seed document requirements
  const docReqs = [
    // Skilled - Gulf
    { skill_category: 'skilled', region: 'gulf', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for at least 18 months', is_mandatory: true, display_order: 2 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 3 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'medical', label: 'Medical Fitness (Wafid/GAMCA)', description: 'From approved clinic for GCC countries', is_mandatory: true, display_order: 4 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'academic', label: 'Academic/Trade Certificates', description: 'Verified copies of degrees, diplomas, trade tests', is_mandatory: true, display_order: 5 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'photos', label: 'Passport & Full-Body Photos', description: 'White background, per embassy specs', is_mandatory: true, display_order: 6 },
    { skill_category: 'skilled', region: 'gulf', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 7 },
    
    // General - Gulf
    { skill_category: 'general', region: 'gulf', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'general', region: 'gulf', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for at least 18 months', is_mandatory: true, display_order: 2 },
    { skill_category: 'general', region: 'gulf', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 3 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'general', region: 'gulf', doc_type: 'medical', label: 'Medical Fitness (Wafid/GAMCA)', description: 'From approved clinic for GCC countries', is_mandatory: true, display_order: 4 },
    { skill_category: 'general', region: 'gulf', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 5 },
    { skill_category: 'general', region: 'gulf', doc_type: 'photos', label: 'Passport Photos', description: 'White background, per embassy specs', is_mandatory: true, display_order: 6 },
    
    // Skilled - Western
    { skill_category: 'skilled', region: 'western', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'skilled', region: 'western', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for duration of stay', is_mandatory: true, display_order: 2 },
    { skill_category: 'skilled', region: 'western', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 6 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'skilled', region: 'western', doc_type: 'medical', label: 'Medical Examination', description: 'Panel physician exam for destination country', is_mandatory: true, display_order: 4 },
    { skill_category: 'skilled', region: 'western', doc_type: 'academic', label: 'Academic/Professional Certificates', description: 'Verified degrees, licenses, registrations', is_mandatory: true, display_order: 5 },
    { skill_category: 'skilled', region: 'western', doc_type: 'photos', label: 'Passport Photos', description: 'Per embassy/visa specs', is_mandatory: true, display_order: 6 },
    { skill_category: 'skilled', region: 'western', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 7 },
    
    // General - Western
    { skill_category: 'general', region: 'western', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'general', region: 'western', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for duration of stay', is_mandatory: true, display_order: 2 },
    { skill_category: 'general', region: 'western', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 6 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'general', region: 'western', doc_type: 'medical', label: 'Medical Examination', description: 'Panel physician exam for destination country', is_mandatory: true, display_order: 4 },
    { skill_category: 'general', region: 'western', doc_type: 'photos', label: 'Passport Photos', description: 'Per embassy/visa specs', is_mandatory: true, display_order: 5 },
    { skill_category: 'general', region: 'western', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 6 },
    
    // Both region (applies to both)
    { skill_category: 'skilled', region: 'both', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'skilled', region: 'both', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for at least 18 months', is_mandatory: true, display_order: 2 },
    { skill_category: 'skilled', region: 'both', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 3 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'skilled', region: 'both', doc_type: 'medical', label: 'Medical Fitness Certificate', description: 'Wafid/GAMCA for Gulf, Panel physician for Western', is_mandatory: true, display_order: 4 },
    { skill_category: 'skilled', region: 'both', doc_type: 'academic', label: 'Academic/Trade Certificates', description: 'Verified copies of qualifications', is_mandatory: true, display_order: 5 },
    { skill_category: 'skilled', region: 'both', doc_type: 'photos', label: 'Passport & Full-Body Photos', description: 'White background, per embassy specs', is_mandatory: true, display_order: 6 },
    { skill_category: 'skilled', region: 'both', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 7 },
    { skill_category: 'general', region: 'both', doc_type: 'national_id', label: 'National ID (NIN)', description: 'Valid National Identification Number', is_mandatory: true, display_order: 1 },
    { skill_category: 'general', region: 'both', doc_type: 'passport', label: 'Valid Passport', description: 'Bio-data page, valid for at least 18 months', is_mandatory: true, display_order: 2 },
    { skill_category: 'general', region: 'both', doc_type: 'police_clearance', label: 'Police Clearance', description: 'CID/Interpol certificate (issued within 3 months)', is_mandatory: true, display_order: 3 },
    { skill_category: 'general', region: 'both', doc_type: 'medical', label: 'Medical Fitness Certificate', description: 'Wafid/GAMCA for Gulf, Panel physician for Western', is_mandatory: true, display_order: 4 },
    { skill_category: 'general', region: 'both', doc_type: 'photos', label: 'Passport Photos', description: 'White background, per embassy specs', is_mandatory: true, display_order: 5 },
    { skill_category: 'general', region: 'both', doc_type: 'moglsd_forms', label: 'MoGLSD Vetting Forms', description: 'Consent and vetting forms', is_mandatory: true, display_order: 6 },
  ]

  console.log('Seeding document requirements...')
  for (const d of docReqs) {
    await q(
      `INSERT INTO overseas_doc_requirements(skill_category, region, doc_type, label, description, is_mandatory, display_order, is_active)
       VALUES($1,$2,$3,$4,$5,$6,$7,true)
       ON CONFLICT (skill_category, region, doc_type) DO UPDATE SET
         label=EXCLUDED.label, description=EXCLUDED.description, is_mandatory=EXCLUDED.is_mandatory,
         display_order=EXCLUDED.display_order, is_active=EXCLUDED.is_active`,
      [d.skill_category, d.region, d.doc_type, d.label, d.description, d.is_mandatory, d.display_order]
    )
  }
  console.log(`  ✅ ${docReqs.length} document requirements seeded`)

  console.log(`\nDone! Inserted ${inserted} new agencies.`)
  await pool.end()
}

main().catch(e => { console.error(e); process.exit(1) })