import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import cron from 'node-cron'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { Server } from 'socket.io'
import { config } from './config.js'
import { q } from './db.js'
import { api } from './routes.js'
import { verifyToken } from './middleware/auth.js'
import { manager } from './whatsapp/manager.js'
import { reconcile } from './services/payments.js'
import { push } from './services/notify.js'
import { dmy } from './services/fmt.js'

const app = express()
app.set('trust proxy', 1)
app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({ origin: config.clientOrigin }))
app.use(express.json({ limit: '1mb', verify: (req: any, _res, buf) => { req.rawBody = buf } }))
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }))
app.get('/health', (_req, res) => res.json({ ok: true }))
app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')))
app.use('/api', api)
app.use(((err, _req, res, _next) => {
  const status = err?.name === 'ZodError' ? 400 : 500
  if (status === 500) console.error(err)
  res.status(status).json({ error: err?.issues?.[0]?.message || err?.message || 'Server error' })
}) as express.ErrorRequestHandler)

// serve the built dashboard in production
const dist = path.resolve(process.cwd(), '../client/dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}

const server = http.createServer(app)
const io = new Server(server, { cors: { origin: config.clientOrigin } })
io.use((socket, next) => { try { verifyToken(String(socket.handshake.auth?.token)); next() } catch { next(new Error('unauthorized')) } })
manager.on('update', e => io.emit('session:update', e))
manager.on('qr', e => io.emit('session:qr', e))
manager.on('pairing', e => io.emit('session:pairing', e))

// payments safety net every minute
cron.schedule('* * * * *', () => reconcile().catch(e => console.error('reconcile', e)))

// daily housekeeping at 08:00 Kampala time
cron.schedule('0 8 * * *', async () => {
  const expired = await q(
    `UPDATE jobs SET status='expired' WHERE status='active' AND (expires_at < now() OR deadline < current_date)
     RETURNING title, company_id`)
  for (const j of expired) {
    const o = await q('SELECT u.phone FROM companies co JOIN users u ON u.id=co.owner_id WHERE co.id=$1', [j.company_id])
    if (o[0]) push(o[0].phone, `⌛ Your job *${j.title}* has expired. Open *My jobs* to reopen it.`)
  }
  const soon = await q(
    `SELECT u.phone, p.subscription_expires_at AS at FROM seeker_profiles p JOIN users u ON u.id=p.user_id
     WHERE p.subscription_expires_at BETWEEN now() + interval '2 days' AND now() + interval '3 days' AND NOT u.opted_out`)
  for (const s of soon) push(s.phone, `⏰ Your profile expires on *${dmy(s.at)}*. Renew now so employers keep finding you.`, [{ id: 'pay:renew', title: '💳 Renew' }, { id: 'nav:menu', title: 'Later' }])
}, { timezone: 'Africa/Kampala' })

server.listen(config.port, async () => {
  console.log(`API on :${config.port}`)
  await manager.bootAll()
})
