import { Router, type Request, type Response, type NextFunction } from 'express'
import { z } from 'zod'
import { q, one } from '../db.js'
import { verifyToken, requireCompanyAdmin, requireAgencyAdmin, requireAuth } from '../middleware/auth.js'
import { push } from '../services/notify.js'
import { manager } from '../whatsapp/manager.js'
import {
  advanceCandidateStage,
  getCandidateById,
  getCandidateByRef,
  getCandidateDocuments,
  updateDocumentStatus,
  notifyCandidateProgress,
  getActiveAgencies,
  getCandidateProgressSummary,
  getCandidatePayments,
  createPayment,
  getAgencyById,
  linkAgencyWhatsApp,
  unlinkAgencyWhatsApp,
  getAgencyMenuItems,
  createAgencyMenuItem,
  updateAgencyMenuItem,
  deleteAgencyMenuItem,
  getAgencyDocumentTemplates,
  createAgencyDocumentTemplate,
  updateAgencyDocumentTemplate,
  getAgencyApplicationStatuses,
  createAgencyApplicationStatus,
  getAgencyApplicationStatus,
  getAgencyApplications,
  getCandidateAgencyApplication,
  updateAgencyApplication,
  createAgencyNotification,
  getAgencyNotifications,
  markAgencyNotificationRead,
  notifyAgencyWhatsApp,
  sendAgencyMessage,
  getAgencyMessages,
  getCandidateMessages,
  markAgencyMessagesRead,
  markCandidateMessagesRead,
  type CandidateStage,
  type DocumentStatus,
  type MenuActionType,
  type NotificationType,
  type MessageSenderType,
  type MessageType,
  STAGE_ORDER,
  STAGE_ENUM_VALUES,
} from '../services/overseas/index.js'

export const overseasApi = Router()
const wrap = (fn: (req: Request, res: Response) => Promise<any>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next)

// All routes require admin auth
overseasApi.use(requireAuth)

// ============================================================================
// COMPANY ADMIN API ROUTES (scoped to agency)
// ============================================================================

// Company admin middleware - must be company_admin or super_admin with agency context
overseasApi.use('/company', requireCompanyAdmin)

// Get company admin's agency info
overseasApi.get('/company/agency', wrap(async (req, res) => {
  const admin = (req as any).admin
  if (!admin.agency_id && admin.role !== 'super_admin') {
    return res.status(403).json({ error: 'No agency associated with this admin' })
  }
  
  // Super admin can specify agency_id via query param
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const agency = await getAgencyById(agencyId)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  res.json(agency)
}))

// ─── Company Admin: Candidate Management ─────────────────────────────────────
overseasApi.get('/company/candidates', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { stage, limit = '50', offset = '0' } = req.query
  let sql = `SELECT oc.*, u.phone, u.name FROM overseas_candidates oc JOIN users u ON u.id = oc.user_id WHERE oc.agency_id = $1`
  const params: any[] = [agencyId]
  if (stage) { params.push(stage); sql += ` AND oc.current_stage = $${params.length}` }
  sql += ` ORDER BY oc.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
  params.push(Number(limit), Number(offset))
  const rows = await q(sql, params)
  res.json(rows)
}))

overseasApi.get('/company/candidates/:id', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  if (agencyId && candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const docs = await getCandidateDocuments(candidate.id)
  const payments = await getCandidatePayments(candidate.id)
  const progress = await getCandidateProgressSummary(candidate)
  res.json({ candidate, documents: docs, payments, progress })
}))

overseasApi.patch('/company/candidates/:id/stage', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const { stage, note } = z.object({
    stage: z.enum(STAGE_ENUM_VALUES),
    note: z.string().optional(),
  }).parse(req.body)
  
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' })
  if (agencyId && candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const updated = await advanceCandidateStage(candidate.id, stage, note, 'agency')
  await notifyCandidateProgress(candidate.id, stage, note)
  res.json({ candidate: updated, message: `Stage advanced to ${stage}` })
}))

// ─── Company Admin: Document Management ─────────────────────────────────────
overseasApi.get('/company/candidates/:id/documents', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  if (agencyId && candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const docs = await getCandidateDocuments(candidate.id)
  res.json(docs)
}))

const docUpdateSchema = z.object({
  status: z.enum(['missing', 'uploaded', 'under_review', 'verified', 'rejected']),
  reviewer_note: z.string().optional(),
})

overseasApi.patch('/company/documents/:docId', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const { status, reviewer_note } = docUpdateSchema.parse(req.body)
  const doc = await updateDocumentStatus(req.params.docId, status, reviewer_note, 'agency')
  if (!doc) return res.status(404).json({ error: 'Document not found' })
  
  // Verify candidate belongs to agency
  const candidate = await getCandidateById(doc.candidate_id)
  if (agencyId && candidate?.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  // Notify candidate
  if (candidate) {
    const user = await one('SELECT phone FROM users WHERE id = $1', [candidate.user_id])
    if (user) {
      const statusLabels: Record<DocumentStatus, string> = {
        verified: '✅ Verified',
        under_review: '⏳ Under Review',
        uploaded: '📤 Received',
        rejected: '❌ Rejected - needs resubmission',
        missing: '❌ Missing',
      }
      await push(user.phone, `📄 *Document Update*\n\n${statusLabels[status]}: Your document has been updated.\nRef: ${candidate.ref_code}`, [
        { id: 'or:docs', title: '📄 View Documents' },
        { id: 'nav:menu', title: '🏠 Menu' },
      ])
    }
  }
  
  res.json(doc)
}))

// ─── Company Admin: Agency Application Statuses ─────────────────────────────
overseasApi.get('/company/statuses', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const statuses = await getAgencyApplicationStatuses(agencyId)
  res.json(statuses)
}))

overseasApi.post('/company/statuses', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const data = z.object({
    statusKey: z.string().min(1).max(50),
    label: z.string().min(1).max(50),
    description: z.string().optional(),
    icon: z.string().max(10).optional(),
    displayOrder: z.number().int().default(0),
    color: z.string().optional(),
    isTerminal: z.boolean().default(false),
    notifyCandidate: z.boolean().default(true),
    notificationTemplate: z.string().optional(),
    requiresDocument: z.array(z.string()).optional(),
  }).parse(req.body)
  
  const status = await createAgencyApplicationStatus({
    agencyId,
    statusKey: data.statusKey,
    label: data.label,
    description: data.description,
    icon: data.icon,
    displayOrder: data.displayOrder,
    color: data.color,
    isTerminal: data.isTerminal,
    notifyCandidate: data.notifyCandidate,
    notificationTemplate: data.notificationTemplate,
    requiresDocument: data.requiresDocument,
  })
  res.json(status)
}))

overseasApi.patch('/company/statuses/:statusKey', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const status = await getAgencyApplicationStatus(agencyId!, req.params.statusKey)
  if (!status) return res.status(404).json({ error: 'Status not found' })
  
  // For now, we'll need an update function in the service
  // Just return the status for now
  res.json(status)
}))

overseasApi.delete('/company/statuses/:statusKey', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  await q('DELETE FROM agency_application_statuses WHERE agency_id = $1 AND status_key = $2', [agencyId, req.params.statusKey])
  res.json({ ok: true })
}))

// ─── Company Admin: Candidate Applications ──────────────────────────────────
overseasApi.get('/company/applications', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { statusKey, candidateId, limit = '50', offset = '0' } = req.query
  let sql = `SELECT aca.*, oc.full_name, oc.ref_code, oc.phone, oc.region, oc.skill_category
             FROM agency_candidate_applications aca
             JOIN overseas_candidates oc ON oc.id = aca.candidate_id
             WHERE aca.agency_id = $1`
  const params: any[] = [agencyId]
  if (statusKey) {
    params.push(statusKey)
    sql += ` AND aca.status_key = $${params.length}`
  }
  if (candidateId) {
    params.push(candidateId)
    sql += ` AND aca.candidate_id = $${params.length}`
  }
  sql += ` ORDER BY aca.applied_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
  params.push(Number(limit), Number(offset))
  const apps = await q(sql, params)
  res.json(apps)
}))

overseasApi.get('/company/applications/:applicationId', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const app = await one(
    `SELECT aca.*, oc.* FROM agency_candidate_applications aca
     JOIN overseas_candidates oc ON oc.id = aca.candidate_id
     WHERE aca.id = $1 AND aca.agency_id = $2`,
    [req.params.applicationId, agencyId]
  )
  if (!app) return res.status(404).json({ error: 'Application not found' })
  
  const docs = await getCandidateDocuments(app.candidate_id)
  const messages = await getAgencyMessages(agencyId, app.candidate_id)
  res.json({ application: app, documents: docs, messages })
}))

const updateAppSchema = z.object({
  statusKey: z.string().optional(),
  statusLabel: z.string().optional(),
  notes: z.string().optional(),
  assignedRecruiter: z.string().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
})

overseasApi.patch('/company/applications/:applicationId', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const data = updateAppSchema.parse(req.body)
  const app = await updateAgencyApplication(req.params.applicationId, data)
  if (!app) return res.status(404).json({ error: 'Application not found' })
  
  // If status changed, notify candidate
  if (data.statusKey && data.statusLabel) {
    const candidate = await getCandidateById(app.candidate_id)
    if (candidate) {
      await push(candidate.phone, 
        `📋 *Application Status Update*\n\nYour application status has been updated to: *${data.statusLabel}*\n\nRef: ${candidate.ref_code}`,
        [{ id: 'or:progress', title: '📊 View Progress' }, { id: 'nav:menu', title: '🏠 Menu' }]
      )
    }
  }
  
  res.json(app)
}))

// ─── Company Admin: Agency Menu Management ──────────────────────────────────
overseasApi.get('/company/menu', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { region, category } = req.query
  const items = await getAgencyMenuItems(agencyId, {
    region: region as 'gulf' | 'western' | 'both' | undefined,
    category: category as 'skilled' | 'general' | undefined,
  })
  res.json(items)
}))

const menuItemSchema = z.object({
  parentId: z.string().uuid().optional(),
  title: z.string().min(1).max(24),
  description: z.string().max(72).optional(),
  actionType: z.enum(['flow', 'link', 'form', 'status', 'documents', 'payments', 'support']),
  actionValue: z.string().optional(),
  icon: z.string().max(10).optional(),
  displayOrder: z.number().int().default(0),
  visibleRegions: z.array(z.enum(['gulf', 'western', 'both'])).optional(),
  visibleCategories: z.array(z.enum(['skilled', 'general'])).optional(),
})

overseasApi.post('/company/menu', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const data = companyMenuItemSchema.parse(req.body)
  const item = await createAgencyMenuItem({
    agencyId,
    parentId: data.parentId,
    title: data.title,
    description: data.description,
    actionType: data.actionType,
    actionValue: data.actionValue,
    icon: data.icon,
    displayOrder: data.displayOrder,
    visibleRegions: data.visibleRegions,
    visibleCategories: data.visibleCategories,
  })
  res.json(item)
}))

overseasApi.patch('/company/menu/:itemId', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const data = companyMenuItemSchema.partial().parse(req.body)
  const item = await updateAgencyMenuItem(req.params.itemId, data)
  if (!item) return res.status(404).json({ error: 'Menu item not found' })
  res.json(item)
}))

overseasApi.delete('/company/menu/:itemId', wrap(async (req, res) => {
  const ok = await deleteAgencyMenuItem(req.params.itemId)
  if (!ok) return res.status(404).json({ error: 'Menu item not found' })
  res.json({ ok: true })
}))

// ─── Company Admin: Document Templates ──────────────────────────────────────
overseasApi.get('/company/templates', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { docType } = req.query
  const templates = await getAgencyDocumentTemplates(agencyId, docType as string)
  res.json(templates)
}))

const templateSchema = z.object({
  docType: z.string().min(1),
  templateName: z.string().min(1),
  description: z.string().optional(),
  templateFileUrl: z.string().url().optional(),
  templateFields: z.array(z.record(z.any())).optional(),
  instructions: z.string().optional(),
  isMandatory: z.boolean().default(true),
})

overseasApi.post('/company/templates', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const data = templateSchema.parse(req.body)
  const template = await createAgencyDocumentTemplate({
    agencyId,
    docType: data.docType,
    templateName: data.templateName,
    description: data.description,
    templateFileUrl: data.templateFileUrl,
    templateFields: data.templateFields || [],
    instructions: data.instructions,
    isMandatory: data.isMandatory,
  })
  res.json(template)
}))

overseasApi.patch('/company/templates/:templateId', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const data = companyTemplateSchema.partial().parse(req.body)
  const template = await updateAgencyDocumentTemplate(req.params.templateId, data)
  if (!template) return res.status(404).json({ error: 'Template not found' })
  res.json(template)
}))

// ─── Company Admin: Candidate Messaging ─────────────────────────────────────
overseasApi.get('/company/candidates/:candidateId/messages', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const candidate = await getCandidateById(req.params.candidateId)
  if (!candidate || candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const messages = await getAgencyMessages(agencyId, req.params.candidateId)
  res.json(messages)
}))

const sendMessageSchema = z.object({
  senderType: z.enum(['agency', 'candidate', 'system']),
  senderId: z.string().optional(),
  message: z.string().min(1).max(4096),
  messageType: z.enum(['text', 'document', 'status_update', 'payment_request']).default('text'),
  attachments: z.record(z.any()).optional(),
})

overseasApi.post('/company/candidates/:candidateId/messages', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const candidate = await getCandidateById(req.params.candidateId)
  if (!candidate || candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const data = companySendMessageSchema.parse(req.body)
  const msg = await sendAgencyMessage({
    agencyId,
    candidateId: req.params.candidateId,
    senderType: data.senderType,
    senderId: data.senderId || admin.sub,
    message: data.message,
    messageType: data.messageType,
    attachments: data.attachments,
  })
  
  // Notify candidate via WhatsApp
  await push(candidate.phone,
    `💬 *Message from Agency*\n\n${data.message}`,
    [{ id: 'or:messages', title: '💬 View Messages' }, { id: 'nav:menu', title: '🏠 Menu' }]
  )
  
  res.json(msg)
}))

overseasApi.post('/company/candidates/:candidateId/messages/read', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  await markAgencyMessagesRead(req.params.candidateId, agencyId)
  res.json({ ok: true })
}))

// ─── Company Admin: Notifications ───────────────────────────────────────────
overseasApi.get('/company/notifications', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { unreadOnly, limit = '50' } = req.query
  const notifications = await getAgencyNotifications(agencyId, {
    unreadOnly: unreadOnly === 'true',
    limit: Number(limit),
  })
  res.json(notifications)
}))

overseasApi.post('/company/notifications/:notificationId/read', wrap(async (req, res) => {
  const notification = await markAgencyNotificationRead(req.params.notificationId)
  if (!notification) return res.status(404).json({ error: 'Notification not found' })
  res.json(notification)
}))

overseasApi.post('/company/notifications/:notificationId/send-whatsapp', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const notification = await one('SELECT * FROM agency_notifications WHERE id = $1 AND agency_id = $2', [req.params.notificationId, agencyId])
  if (!notification) return res.status(404).json({ error: 'Notification not found' })
  
  const ok = await notifyAgencyWhatsApp(agencyId, notification)
  res.json({ sent: ok })
}))

// ─── Company Admin: WhatsApp Linking ────────────────────────────────────────
overseasApi.post('/company/link-whatsapp', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const schema = z.object({
    sessionId: z.string().min(1),
  })
  const { sessionId } = schema.parse(req.body)
  
  const wa = manager.get(sessionId)
  if (!wa) {
    return res.status(400).json({ error: 'WhatsApp session not found' })
  }
  
  const agency = await linkAgencyWhatsApp(agencyId, sessionId)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  
  res.json({ agency, message: 'WhatsApp linked successfully' })
}))

overseasApi.delete('/company/link-whatsapp', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const agency = await unlinkAgencyWhatsApp(agencyId)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  res.json({ agency, message: 'WhatsApp unlinked successfully' })
}))

// ─── Company Admin: Payment Management ──────────────────────────────────────
overseasApi.get('/company/candidates/:id/payments', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  if (agencyId && candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const payments = await getCandidatePayments(candidate.id)
  res.json(payments)
}))

overseasApi.post('/company/payments', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  
  const schema = z.object({
    candidateId: z.string().uuid(),
    itemType: z.string(),
    description: z.string().optional(),
    amountUgx: z.number().int().positive(),
    msisdn: z.string(),
    paymentSessionId: z.string().uuid().optional(),
  })
  const data = schema.parse(req.body)
  
  // Verify candidate belongs to agency
  const candidate = await getCandidateById(data.candidateId)
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' })
  if (agencyId && candidate.agency_id !== agencyId) return res.status(403).json({ error: 'Not your candidate' })
  
  const payment = await createPayment({
    candidateId: data.candidateId,
    itemType: data.itemType,
    description: data.description,
    amountUgx: data.amountUgx,
    msisdn: data.msisdn,
    paymentSessionId: data.paymentSessionId,
  })
  res.json(payment)
}))

// ─── Company Admin: Agency Profile ───────────────────────────────────────────
overseasApi.get('/company/agency', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const agency = await getAgencyById(agencyId)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  
  // Get WhatsApp session info
  let waSessionId: string | null = null
  let waConnected = false
  let waLinkedAt: string | null = null
  if (agency.wa_session_id) {
    waSessionId = agency.wa_session_id
    const wa = manager.get(agency.wa_session_id)
    waConnected = !!wa
  }
  
  res.json({
    ...agency,
    wa_session_id: waSessionId,
    wa_connected: waConnected,
    wa_linked_at: waLinkedAt,
  })
}))

const agencyUpdateSchema = z.object({
  name: z.string().min(1).optional(),
  eemis_license_no: z.string().min(1).optional(),
  license_expiry: z.string().optional(),
  regions: z.array(z.enum(['gulf', 'western', 'both'])).optional(),
  categories: z.array(z.enum(['skilled', 'general'])).optional(),
  target_countries: z.array(z.string()).optional(),
  contact_phone: z.string().optional().nullable(),
  contact_email: z.string().email().optional().nullable(),
  office_address: z.string().optional().nullable(),
  is_active: z.boolean().optional(),
})

overseasApi.patch('/company/agency', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const data = agencyUpdateSchema.parse(req.body)
  const fields: string[] = []
  const values: any[] = [agencyId]
  let idx = 2
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      fields.push(`${key} = $${idx++}`)
      values.push(val)
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'No fields to update' })
  fields.push(`updated_at = now()`)
  const agency = await one(
    `UPDATE recruitment_agencies SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
  if (!agency) return res.status(404).json({ error: 'Not found' })
  res.json(agency)
}))

// ─── Company Admin: All Payments ─────────────────────────────────────────────
overseasApi.get('/company/payments', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  const { limit = '100', offset = '0', status } = req.query
  let sql = `
    SELECT op.*, oc.full_name, oc.ref_code, oc.phone
    FROM overseas_payments op
    JOIN overseas_candidates oc ON oc.id = op.candidate_id
    WHERE oc.agency_id = $1
  `
  const params: any[] = [agencyId]
  
  if (status) {
    params.push(status)
    sql += ` AND op.status = $${params.length}`
  }
  
  sql += ` ORDER BY op.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
  params.push(Number(limit), Number(offset))
  
  const payments = await q(sql, params)
  res.json(payments)
}))

// ─── Company Admin: Statistics ──────────────────────────────────────────────
overseasApi.get('/company/stats', wrap(async (req, res) => {
  const admin = (req as any).admin
  const agencyId = admin.role === 'super_admin' ? (req.query.agency_id as string) : admin.agency_id
  if (!agencyId) return res.status(400).json({ error: 'Agency ID required' })
  
  // Get candidate stats by stage
  const stageStats = await q(`
    SELECT current_stage, count(*)::int as count
    FROM overseas_candidates
    WHERE agency_id = $1
    GROUP BY current_stage
    ORDER BY current_stage
  `, [agencyId])
  
  // Get application stats by status
  const appStats = await q(`
    SELECT status_key, count(*)::int as count
    FROM agency_candidate_applications
    WHERE agency_id = $1
    GROUP BY status_key
    ORDER BY status_key
  `, [agencyId])
  
  // Get total candidates
  const totalCandidates = await one('SELECT count(*)::int as count FROM overseas_candidates WHERE agency_id = $1', [agencyId])
  
  // Get total applications
  const totalApplications = await one('SELECT count(*)::int as count FROM agency_candidate_applications WHERE agency_id = $1', [agencyId])
  
  // Get active applications (non-terminal)
  const activeApplications = await one(`
    SELECT count(*)::int as count 
    FROM agency_candidate_applications 
    WHERE agency_id = $1 AND status_key NOT IN (
      SELECT status_key FROM agency_application_statuses WHERE agency_id = $1 AND is_terminal = true
    )
  `, [agencyId])
  
  // Get unread notifications
  const unreadNotifications = await one(`
    SELECT count(*)::int as count 
    FROM agency_notifications 
    WHERE agency_id = $1 AND read_at IS NULL
  `, [agencyId])
  
  // Get messages this month
  const messagesThisMonth = await one(`
    SELECT count(*)::int as count 
    FROM agency_candidate_messages 
    WHERE agency_id = $1 AND created_at > now() - interval '30 days'
  `, [agencyId])
  
  res.json({
    stageStats,
    appStats,
    totals: {
      candidates: totalCandidates?.count || 0,
      applications: totalApplications?.count || 0,
      activeApplications: activeApplications?.count || 0,
      unreadNotifications: unreadNotifications?.count || 0,
      messagesThisMonth: messagesThisMonth?.count || 0,
    }
  })
}))

// ============================================================================
// EXISTING ADMIN API ROUTES (unchanged)
// ============================================================================

// ─── Candidate Management ──────────────────────────────────────────────
overseasApi.get('/candidates', wrap(async (req, res) => {
  const { stage, agency_id, limit = '50', offset = '0' } = req.query
  let sql = `SELECT oc.*, u.phone, u.name FROM overseas_candidates oc JOIN users u ON u.id = oc.user_id WHERE 1=1`
  const params: any[] = []
  if (stage) { params.push(stage); sql += ` AND oc.current_stage = $${params.length}` }
  if (agency_id) { params.push(agency_id); sql += ` AND oc.agency_id = $${params.length}` }
  sql += ` ORDER BY oc.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
  params.push(Number(limit), Number(offset))
  const rows = await q(sql, params)
  res.json(rows)
}))

overseasApi.get('/candidates/:id', wrap(async (req, res) => {
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  const docs = await getCandidateDocuments(candidate.id)
  const payments = await getCandidatePayments(candidate.id)
  const progress = await getCandidateProgressSummary(candidate)
  res.json({ candidate, documents: docs, payments, progress })
}))

overseasApi.get('/candidates/ref/:refCode', wrap(async (req, res) => {
  const candidate = await getCandidateByRef(req.params.refCode)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  const docs = await getCandidateDocuments(candidate.id)
  const payments = await getCandidatePayments(candidate.id)
  res.json({ candidate, documents: docs, payments })
}))

// ─── Document Management ───────────────────────────────────────────────
overseasApi.get('/candidates/:id/documents', wrap(async (req, res) => {
  const docs = await getCandidateDocuments(req.params.id)
  res.json(docs)
}))

const companyDocUpdateSchema = z.object({
  status: z.enum(['missing', 'uploaded', 'under_review', 'verified', 'rejected']),
  reviewer_note: z.string().optional(),
})

overseasApi.patch('/company/documents/:docId', wrap(async (req, res) => {
  const { status, reviewer_note } = companyDocUpdateSchema.parse(req.body)
  const doc = await updateDocumentStatus(req.params.docId, status, reviewer_note, 'admin')
  if (!doc) return res.status(404).json({ error: 'Document not found' })
  
  // If verified, check if all mandatory docs are verified to advance stage
  if (status === 'verified') {
    const candidate = await getCandidateById(doc.candidate_id)
    if (candidate && candidate.current_stage === 'DOCUMENTS_SUBMITTED') {
      const allDocs = await getCandidateDocuments(candidate.id)
      const { getDocumentRequirements } = await import('../services/overseas/index.js')
      const reqs = await getDocumentRequirements(candidate.skill_category, candidate.region)
      const mandatoryMet = reqs.filter(r => r.is_mandatory).every(r => 
        allDocs.some(d => d.doc_type === r.doc_type && d.status === 'verified')
      )
      if (mandatoryMet) {
        await advanceCandidateStage(candidate.id, 'DOCUMENTS_VERIFIED', 'All mandatory documents verified', 'admin')
        await notifyCandidateProgress(candidate.id, 'DOCUMENTS_VERIFIED', 'All your mandatory documents have been verified!')
      }
    }
  }
  
  // Notify candidate of document status change
  const candidate = await getCandidateById(doc.candidate_id)
  if (candidate) {
    const user = await one('SELECT phone FROM users WHERE id = $1', [candidate.user_id])
    if (user) {
      const statusLabels: Record<DocumentStatus, string> = {
        verified: '✅ Verified',
        under_review: '⏳ Under Review',
        uploaded: '📤 Received',
        rejected: '❌ Rejected - needs resubmission',
        missing: '❌ Missing',
      }
      await push(user.phone, `📄 *Document Update*\n\n${statusLabels[status]}: Your document has been updated.\nRef: ${candidate.ref_code}`, [
        { id: 'or:docs', title: '📄 View Documents' },
        { id: 'nav:menu', title: '🏠 Menu' },
      ])
    }
  }
  
  res.json(doc)
}))

// ─── Stage/Progress Management ─────────────────────────────────────────
const stageUpdateSchema = z.object({
  stage: z.enum(STAGE_ENUM_VALUES),
  note: z.string().optional(),
})

overseasApi.patch('/candidates/:id/stage', wrap(async (req, res) => {
  const { stage, note } = stageUpdateSchema.parse(req.body)
  const candidate = await advanceCandidateStage(req.params.id, stage, note, 'admin')
  if (!candidate) return res.status(404).json({ error: 'Candidate not found' })
  
  // Notify candidate
  await notifyCandidateProgress(candidate.id, stage, note)
  
  res.json({ candidate, message: `Stage advanced to ${stage}` })
}))

overseasApi.get('/candidates/:id/progress', wrap(async (req, res) => {
  const candidate = await getCandidateById(req.params.id)
  if (!candidate) return res.status(404).json({ error: 'Not found' })
  const progress = await getCandidateProgressSummary(candidate)
  res.json({ candidate, progress })
}))

// ─── Agency Management ─────────────────────────────────────────────────
overseasApi.get('/agencies', wrap(async (req, res) => {
  const agencies = await getActiveAgencies()
  res.json(agencies)
}))

const agencySchema = z.object({
  name: z.string().min(1),
  eemis_license_no: z.string().min(1),
  license_expiry: z.string(),
  regions: z.array(z.enum(['gulf', 'western', 'both'])).min(1),
  categories: z.array(z.enum(['skilled', 'general'])).min(1),
  target_countries: z.array(z.string()).min(1),
  contact_phone: z.string().optional(),
  contact_email: z.string().email().optional(),
  office_address: z.string().optional(),
  is_active: z.boolean().default(true),
})

overseasApi.post('/agencies', wrap(async (req, res) => {
  const data = agencySchema.parse(req.body)
  const agency = await one(
    `INSERT INTO recruitment_agencies(name, eemis_license_no, license_expiry, regions, categories, target_countries, contact_phone, contact_email, office_address, is_active)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [data.name, data.eemis_license_no, data.license_expiry, data.regions, data.categories, data.target_countries,
     data.contact_phone || null, data.contact_email || null, data.office_address || null, data.is_active]
  )
  res.json(agency)
}))

overseasApi.patch('/agencies/:id', wrap(async (req, res) => {
  const data = agencySchema.partial().parse(req.body)
  const fields: string[] = []
  const values: any[] = [req.params.id]
  let idx = 2
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      fields.push(`${key} = $${idx++}`)
      values.push(val)
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'No fields to update' })
  fields.push(`updated_at = now()`)
  const agency = await one(
    `UPDATE recruitment_agencies SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
  if (!agency) return res.status(404).json({ error: 'Not found' })
  res.json(agency)
}))

overseasApi.delete('/agencies/:id', wrap(async (req, res) => {
  await q('UPDATE recruitment_agencies SET is_active = false WHERE id = $1', [req.params.id])
  res.json({ ok: true })
}))

// ─── Agency WhatsApp Linking ───────────────────────────────────────────
overseasApi.post('/agencies/:id/link-whatsapp', wrap(async (req, res) => {
  const schema = z.object({
    sessionId: z.string().min(1),
  })
  const { sessionId } = schema.parse(req.body)
  
  // Verify session exists
  const wa = manager.get(sessionId)
  if (!wa) {
    return res.status(400).json({ error: 'WhatsApp session not found' })
  }
  
  const agency = await linkAgencyWhatsApp(req.params.id, sessionId)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  
  res.json({ agency, message: 'WhatsApp linked successfully' })
}))

overseasApi.delete('/agencies/:id/link-whatsapp', wrap(async (req, res) => {
  const agency = await unlinkAgencyWhatsApp(req.params.id)
  if (!agency) return res.status(404).json({ error: 'Agency not found' })
  res.json({ agency, message: 'WhatsApp unlinked successfully' })
}))

// ─── Agency Menu Management ────────────────────────────────────────────
overseasApi.get('/agencies/:id/menu', wrap(async (req, res) => {
  const { region, category } = req.query
  const items = await getAgencyMenuItems(req.params.id, {
    region: region as 'gulf' | 'western' | 'both' | undefined,
    category: category as 'skilled' | 'general' | undefined,
  })
  res.json(items)
}))

const companyMenuItemSchema = z.object({
  parentId: z.string().uuid().optional(),
  title: z.string().min(1).max(24),
  description: z.string().max(72).optional(),
  actionType: z.enum(['flow', 'link', 'form', 'status', 'documents', 'payments', 'support']),
  actionValue: z.string().optional(),
  icon: z.string().max(10).optional(),
  displayOrder: z.number().int().default(0),
  visibleRegions: z.array(z.enum(['gulf', 'western', 'both'])).optional(),
  visibleCategories: z.array(z.enum(['skilled', 'general'])).optional(),
})

overseasApi.post('/company/menu', wrap(async (req, res) => {
  const data = companyMenuItemSchema.parse(req.body)
  const item = await createAgencyMenuItem({
    agencyId: req.params.id,
    parentId: data.parentId,
    title: data.title,
    description: data.description,
    actionType: data.actionType,
    actionValue: data.actionValue,
    icon: data.icon,
    displayOrder: data.displayOrder,
    visibleRegions: data.visibleRegions,
    visibleCategories: data.visibleCategories,
  })
  res.json(item)
}))

overseasApi.patch('/menu/:itemId', wrap(async (req, res) => {
  const data = menuItemSchema.partial().parse(req.body)
  const item = await updateAgencyMenuItem(req.params.itemId, data)
  if (!item) return res.status(404).json({ error: 'Menu item not found' })
  res.json(item)
}))

overseasApi.delete('/menu/:itemId', wrap(async (req, res) => {
  const ok = await deleteAgencyMenuItem(req.params.itemId)
  if (!ok) return res.status(404).json({ error: 'Menu item not found' })
  res.json({ ok: true })
}))

// ─── Agency Document Templates ─────────────────────────────────────────
overseasApi.get('/agencies/:id/templates', wrap(async (req, res) => {
  const { docType } = req.query
  const templates = await getAgencyDocumentTemplates(req.params.id, docType as string)
  res.json(templates)
}))

const companyTemplateSchema = z.object({
  docType: z.string().min(1),
  templateName: z.string().min(1),
  description: z.string().optional(),
  templateFileUrl: z.string().url().optional(),
  templateFields: z.array(z.record(z.any())).optional(),
  instructions: z.string().optional(),
  isMandatory: z.boolean().default(true),
})

overseasApi.post('/company/templates', wrap(async (req, res) => {
  const data = companyTemplateSchema.parse(req.body)
  const template = await createAgencyDocumentTemplate({
    agencyId: req.params.id,
    docType: data.docType,
    templateName: data.templateName,
    description: data.description,
    templateFileUrl: data.templateFileUrl,
    templateFields: data.templateFields || [],
    instructions: data.instructions,
    isMandatory: data.isMandatory,
  })
  res.json(template)
}))

overseasApi.patch('/templates/:templateId', wrap(async (req, res) => {
  const data = templateSchema.partial().parse(req.body)
  const template = await updateAgencyDocumentTemplate(req.params.templateId, data)
  if (!template) return res.status(404).json({ error: 'Template not found' })
  res.json(template)
}))

// ─── Agency Application Statuses ───────────────────────────────────────
overseasApi.get('/agencies/:id/statuses', wrap(async (req, res) => {
  const statuses = await getAgencyApplicationStatuses(req.params.id)
  res.json(statuses)
}))

const statusSchema = z.object({
  statusKey: z.string().min(1).max(50),
  label: z.string().min(1).max(50),
  description: z.string().optional(),
  icon: z.string().max(10).optional(),
  displayOrder: z.number().int().default(0),
  color: z.string().optional(),
  isTerminal: z.boolean().default(false),
  notifyCandidate: z.boolean().default(true),
  notificationTemplate: z.string().optional(),
  requiresDocument: z.array(z.string()).optional(),
})

overseasApi.post('/agencies/:id/statuses', wrap(async (req, res) => {
  const data = statusSchema.parse(req.body)
  const status = await createAgencyApplicationStatus({
    agencyId: req.params.id,
    statusKey: data.statusKey,
    label: data.label,
    description: data.description,
    icon: data.icon,
    displayOrder: data.displayOrder,
    color: data.color,
    isTerminal: data.isTerminal,
    notifyCandidate: data.notifyCandidate,
    notificationTemplate: data.notificationTemplate,
    requiresDocument: data.requiresDocument,
  })
  res.json(status)
}))

overseasApi.get('/agencies/:id/statuses/:statusKey', wrap(async (req, res) => {
  const status = await getAgencyApplicationStatus(req.params.id, req.params.statusKey)
  if (!status) return res.status(404).json({ error: 'Status not found' })
  res.json(status)
}))

// ─── Agency Candidate Applications ─────────────────────────────────────
overseasApi.get('/agencies/:id/applications', wrap(async (req, res) => {
  const { statusKey, candidateId, limit = '50', offset = '0' } = req.query
  let sql = `SELECT aca.*, oc.full_name, oc.ref_code, oc.phone, oc.region, oc.skill_category
             FROM agency_candidate_applications aca
             JOIN overseas_candidates oc ON oc.id = aca.candidate_id
             WHERE aca.agency_id = $1`
  const params: any[] = [req.params.id]
  if (statusKey) {
    params.push(statusKey)
    sql += ` AND aca.status_key = $${params.length}`
  }
  if (candidateId) {
    params.push(candidateId)
    sql += ` AND aca.candidate_id = $${params.length}`
  }
  sql += ` ORDER BY aca.applied_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
  params.push(Number(limit), Number(offset))
  const apps = await q(sql, params)
  res.json(apps)
}))

overseasApi.get('/agencies/:id/applications/:applicationId', wrap(async (req, res) => {
  const app = await one(
    `SELECT aca.*, oc.* FROM agency_candidate_applications aca
     JOIN overseas_candidates oc ON oc.id = aca.candidate_id
     WHERE aca.id = $1 AND aca.agency_id = $2`,
    [req.params.applicationId, req.params.id]
  )
  if (!app) return res.status(404).json({ error: 'Application not found' })
  
  const docs = await getCandidateDocuments(app.candidate_id)
  const messages = await getAgencyMessages(req.params.id, app.candidate_id)
  res.json({ application: app, documents: docs, messages })
}))

const companyUpdateAppSchema = z.object({
  statusKey: z.string().optional(),
  statusLabel: z.string().optional(),
  notes: z.string().optional(),
  assignedRecruiter: z.string().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
})

overseasApi.patch('/company/applications/:applicationId', wrap(async (req, res) => {
  const data = companyUpdateAppSchema.parse(req.body)
  const app = await updateAgencyApplication(req.params.applicationId, data)
  if (!app) return res.status(404).json({ error: 'Application not found' })
  
  // If status changed, notify candidate
  if (data.statusKey && data.statusLabel) {
    const candidate = await getCandidateById(app.candidate_id)
    if (candidate) {
      await push(candidate.phone, 
        `📋 *Application Status Update*\n\nYour application status has been updated to: *${data.statusLabel}*\n\nRef: ${candidate.ref_code}`,
        [{ id: 'or:progress', title: '📊 View Progress' }, { id: 'nav:menu', title: '🏠 Menu' }]
      )
    }
  }
  
  res.json(app)
}))

// ─── Agency Notifications ──────────────────────────────────────────────
overseasApi.get('/agencies/:id/notifications', wrap(async (req, res) => {
  const { unreadOnly, limit = '50' } = req.query
  const notifications = await getAgencyNotifications(req.params.id, {
    unreadOnly: unreadOnly === 'true',
    limit: Number(limit),
  })
  res.json(notifications)
}))

overseasApi.post('/notifications/:notificationId/read', wrap(async (req, res) => {
  const notification = await markAgencyNotificationRead(req.params.notificationId)
  if (!notification) return res.status(404).json({ error: 'Notification not found' })
  res.json(notification)
}))

overseasApi.post('/notifications/:notificationId/send-whatsapp', wrap(async (req, res) => {
  const notification = await one('SELECT * FROM agency_notifications WHERE id = $1', [req.params.notificationId])
  if (!notification) return res.status(404).json({ error: 'Notification not found' })
  
  const ok = await notifyAgencyWhatsApp(notification.agency_id, notification)
  res.json({ sent: ok })
}))

// ─── Agency-Candidate Messaging ────────────────────────────────────────
overseasApi.get('/agencies/:id/candidates/:candidateId/messages', wrap(async (req, res) => {
  const messages = await getAgencyMessages(req.params.id, req.params.candidateId)
  res.json(messages)
}))

overseasApi.get('/candidates/:candidateId/messages', wrap(async (req, res) => {
  const messages = await getCandidateMessages(req.params.candidateId)
  res.json(messages)
}))

const companySendMessageSchema = z.object({
  senderType: z.enum(['agency', 'candidate', 'system']),
  senderId: z.string().optional(),
  message: z.string().min(1).max(4096),
  messageType: z.enum(['text', 'document', 'status_update', 'payment_request']).default('text'),
  attachments: z.record(z.any()).optional(),
})

overseasApi.post('/company/candidates/:candidateId/messages', wrap(async (req, res) => {
  const data = companySendMessageSchema.parse(req.body)
  
  const msg = await sendAgencyMessage({
    agencyId: req.params.id,
    candidateId: req.params.candidateId,
    senderType: data.senderType,
    senderId: data.senderId,
    message: data.message,
    messageType: data.messageType,
    attachments: data.attachments,
  })
  
  // If agency sending, notify candidate via WhatsApp
  if (data.senderType === 'agency') {
    const candidate = await getCandidateById(req.params.candidateId)
    if (candidate) {
      await push(candidate.phone,
        `💬 *Message from Agency*\n\n${data.message}`,
        [{ id: 'or:messages', title: '💬 View Messages' }, { id: 'nav:menu', title: '🏠 Menu' }]
      )
    }
  }
  
  res.json(msg)
}))

overseasApi.post('/agencies/:id/candidates/:candidateId/messages/read', wrap(async (req, res) => {
  await markAgencyMessagesRead(req.params.candidateId, req.params.id)
  res.json({ ok: true })
}))

overseasApi.post('/candidates/:candidateId/messages/read', wrap(async (req, res) => {
  const candidate = await getCandidateById(req.params.candidateId)
  if (!candidate || !candidate.agency_id) return res.status(404).json({ error: 'No agency assigned' })
  await markCandidateMessagesRead(req.params.candidateId, candidate.agency_id)
  res.json({ ok: true })
}))

// ─── Payment Management ────────────────────────────────────────────────
overseasApi.get('/candidates/:id/payments', wrap(async (req, res) => {
  const payments = await getCandidatePayments(req.params.id)
  res.json(payments)
}))

overseasApi.post('/payments', wrap(async (req, res) => {
  const schema = z.object({
    candidateId: z.string().uuid(),
    itemType: z.string(),
    description: z.string().optional(),
    amountUgx: z.number().int().positive(),
    msisdn: z.string(),
    paymentSessionId: z.string().uuid().optional(),
  })
  const data = schema.parse(req.body)
  const payment = await createPayment({
    candidateId: data.candidateId,
    itemType: data.itemType,
    description: data.description,
    amountUgx: data.amountUgx,
    msisdn: data.msisdn,
    paymentSessionId: data.paymentSessionId,
  })
  res.json(payment)
}))

// ─── Bulk Operations ───────────────────────────────────────────────────
overseasApi.post('/bulk/notify', wrap(async (req, res) => {
  const schema = z.object({
    candidate_ids: z.array(z.string().uuid()).min(1),
    stage: z.enum(STAGE_ENUM_VALUES),
    note: z.string().optional(),
  })
  const { candidate_ids, stage, note } = schema.parse(req.body)
  
  let notified = 0
  for (const id of candidate_ids) {
    const ok = await notifyCandidateProgress(id, stage, note)
    if (ok) notified++
  }
  
  res.json({ notified, total: candidate_ids.length })
  }))