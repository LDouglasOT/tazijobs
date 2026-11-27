import 'dotenv/config'

export const config = {
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/wajobs',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  clientOrigin: process.env.CLIENT_ORIGIN || '*',
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:4000',
  authDir: process.env.AUTH_DIR || './.wa-auth',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@tazijobs.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'jklasdzc.@Ll6442369123...',
  supportPhone: process.env.SUPPORT_PHONE || '+256783473420',
  marz: {
    key: process.env.MARZPAY_API_KEY || '',
    secret: process.env.MARZPAY_API_SECRET || '',
    base: process.env.MARZPAY_BASE_URL || 'https://wallet.wearemarz.com/api/v1',
    webhookSecret: process.env.MARZPAY_WEBHOOK_SECRET || '',
  },
}
