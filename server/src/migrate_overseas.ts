import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { pool } from './db.js'

const dir = dirname(fileURLToPath(import.meta.url))

console.log('Running overseas recruitment migration part 1...')
await pool.query(readFileSync(join(dir, '../sql/overseas_schema.sql'), 'utf8'))
console.log('Part 1 complete.')

console.log('Running overseas recruitment migration part 2...')
await pool.query(readFileSync(join(dir, '../sql/overseas_schema_part2.sql'), 'utf8'))
console.log('Part 2 complete.')

console.log('Overseas recruitment schema is up to date.')
await pool.end()