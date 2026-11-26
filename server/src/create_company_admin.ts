import { q, one } from './db.js';
import bcrypt from 'bcryptjs';

// Check agencies
const agencies = await q('SELECT id, name FROM recruitment_agencies');
console.log('Agencies:', agencies);

// If no agency, create one
let agencyId: string;
if (agencies.length === 0) {
  const agency = await one(
    `INSERT INTO recruitment_agencies(name, eemis_license_no, license_expiry, regions, categories, target_countries, is_active)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    ['Test Agency', 'EEMI-12345', '2026-12-31', ['gulf'], ['skilled'], ['UAE'], true]
  );
  agencyId = agency.id;
  console.log('Created agency:', agencyId);
} else {
  agencyId = agencies[0].id;
  console.log('Using existing agency:', agencyId);
}

// Check if company_admin exists
const existing = await q('SELECT * FROM admins WHERE role = $1', ['company_admin']);
if (existing.length > 0) {
  console.log('Company admin already exists:', existing[0].email);
} else {
  const hash = await bcrypt.hash('ChangeMe123!', 10);
  const admin = await one(
    `INSERT INTO admins(email, name, password_hash, role, agency_id)
     VALUES($1,$2,$3,$4,$5) RETURNING *`,
    ['agency@example.com', 'Agency Admin', hash, 'company_admin', agencyId]
  );
  console.log('Created company admin:', admin.email, 'with agency_id:', admin.agency_id);
}