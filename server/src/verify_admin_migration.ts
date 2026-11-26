import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { pool } from './db.js'

const dir = dirname(fileURLToPath(import.meta.url))

console.log('Verifying admins table...')
const cols = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'admins'")
console.table(cols.rows)

const admins = await pool.query('SELECT id, email, name, role, company_id, agency_id FROM admins')
console.table(admins.rows)

await pool.end()