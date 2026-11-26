import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'

export function verifyToken(t: string) { return jwt.verify(t, config.jwtSecret) as any }

// Role-based auth middleware
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = (req.headers.authorization || '').replace('Bearer ', '')
      const payload = verifyToken(token)
      if (!roles.includes(payload.role)) return res.status(403).json({ error: 'Forbidden: insufficient role' })
      ;(req as any).admin = payload
      next()
    } catch { res.status(401).json({ error: 'Unauthorized' }) }
  }
}

// Super admin only
export const requireSuperAdmin = requireRole('super_admin')

// Company admin (can be super_admin or company_admin)
export const requireCompanyAdmin = requireRole('super_admin', 'company_admin')

// Agency admin (can be super_admin or agency_admin)
export const requireAgencyAdmin = requireRole('super_admin', 'agency_admin')

// Any authenticated admin
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  try { verifyToken((req.headers.authorization || '').replace('Bearer ', '')); next() } catch { res.status(401).json({ error: 'Unauthorized' }) }
}