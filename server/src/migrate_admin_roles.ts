import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { pool } from './db.js'

const dir = dirname(fileURLToPath(import.meta.url))

console.log('Running admin roles migration...')
await pool.query(readFileSync(join(dir, '../sql/admin_roles_migration.sql'), 'utf8'))
console.log('Migration applied successfully.')

await pool.end()