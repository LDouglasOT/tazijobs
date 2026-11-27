import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { pool } from './db.js'

const dir = dirname(fileURLToPath(import.meta.url))
await pool.query(readFileSync(join(dir, '../sql/schema.sql'), 'utf8'))
await pool.query(readFileSync(join(dir, '../sql/withdrawals.sql'), 'utf8'))
await pool.query(readFileSync(join(dir, '../sql/tazijobs.sql'), 'utf8'))
console.log('Schema is up to date.')
await pool.end()
