import bcrypt from 'bcryptjs'
import { config } from './config.js'
import { pool, q } from './db.js'

const email = config.adminEmail.toLowerCase()
const hash = await bcrypt.hash(config.adminPassword, 10)

// Update the existing default admin if present, otherwise insert a new one.
const existing = await q<{ id: string }>('SELECT id FROM admins ORDER BY created_at ASC LIMIT 1')
if (existing.length) {
  await q('UPDATE admins SET email=$1, password_hash=$2 WHERE id=$3', [email, hash, existing[0].id])
  console.log(`Updated admin ${existing[0].id} -> ${email}`)
} else {
  await q('INSERT INTO admins(email, name, password_hash) VALUES($1,$2,$3)', [email, 'Admin', hash])
  console.log(`Inserted new admin -> ${email}`)
}

await pool.end()