import { q } from './db.js';
const admins = await q('SELECT id, email, name, role, company_id, agency_id FROM admins');
console.table(admins);