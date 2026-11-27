#!/usr/bin/env node
// Cross-platform deployment script for TAZIJOBS.
// Installs deps, runs migrations, builds client + server, then starts the API
// (which serves the built dashboard from client/dist).
//
// Usage:
//   node scripts/deploy.mjs                 # install, migrate, build, start
//   node scripts/deploy.mjs --seed          # also seed admin + fields (DESTRUCTIVE: resets categories)
//   node scripts/deploy.mjs --skip-install  # skip npm install
//   node scripts/deploy.mjs --skip-migrate  # skip DB migrations
//   node scripts/deploy.mjs --build-only    # prepare only, do not start the server
//   node scripts/deploy.mjs --port 4000     # override PORT for the started server

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const isWindows = process.platform === 'win32'
const npm = isWindows ? 'npm.cmd' : 'npm'

const argv = process.argv.slice(2)
const has = (flag) => argv.includes(flag)
const value = (flag, fallback) => {
  const i = argv.indexOf(flag)
  return i !== -1 && argv[i + 1] ? argv[i + 1] : fallback
}

const C = { reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m', cyan: '\x1b[36m', dim: '\x1b[2m' }
const log = (msg) => console.log(`${C.cyan}▸${C.reset} ${msg}`)
const ok = (msg) => console.log(`${C.green}✓${C.reset} ${msg}`)
const fail = (msg) => { console.error(`${C.red}✗${C.reset} ${msg}`); process.exit(1) }

function run(command, args, { inherit = true } = {}) {
  log(`${command} ${args.join(' ')}`)
  const res = spawnSync(command, args, { cwd: root, stdio: inherit ? 'inherit' : 'pipe', shell: process.platform === 'win32' })
  if (res.error) fail(`Failed to run ${command}: ${res.error.message}`)
  if (res.status !== 0) fail(`${command} ${args.join(' ')} exited with code ${res.status}`)
  return res
}

// 1. Sanity checks
const nodeMajor = Number(process.versions.node.split('.')[0])
if (nodeMajor < 18) fail(`Node 18+ required (found ${process.versions.node}).`)
if (!existsSync(path.join(root, 'server', '.env'))) {
  log(`${C.dim}server/.env not found — copying from .env.example${C.reset}`)
  run(isWindows ? 'cmd' : 'cp', isWindows ? ['/c', 'copy', 'server\\.env.example', 'server\\.env'] : ['server/.env.example', 'server/.env'])
}
ok('Environment ready')

// 2. Install dependencies
if (!has('--skip-install')) {
  const useCi = existsSync(path.join(root, 'package-lock.json')) && !has('--no-ci')
  run(npm, [useCi ? 'ci' : 'install'])
  ok('Dependencies installed')
} else {
  log('Skipping install')
}

// 3. Database migrations
if (!has('--skip-migrate')) {
  run(npm, ['run', 'migrate'])
  ok('Migrations applied')
} else {
  log('Skipping migrations')
}

// 4. Optional seed (destructive)
if (has('--seed')) {
  log(`${C.dim}Seeding database (this resets categories/fields)${C.reset}`)
  run(npm, ['run', 'seed'])
  ok('Database seeded')
}

// 5. Build client + server
run(npm, ['run', 'build'])
ok('Build complete')

if (has('--build-only')) {
  ok('Build-only complete. Start with: npm start')
  process.exit(0)
}

// 6. Start the API (serves the built dashboard)
const port = value('--port', process.env.PORT || '4000')
log(`Starting API on :${port} ${C.dim}(Ctrl+C to stop)${C.reset}`)
const server = spawnSync(npm, ['start'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, PORT: port },
})
if (server.error) fail(`Failed to start server: ${server.error.message}`)
process.exit(server.status ?? 0)