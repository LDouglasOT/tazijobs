import { q, one } from '../../db.js'
import { push } from '../notify.js'
import { ugx, dmy, normalizeMsisdn } from '../fmt.js'
import { manager } from '../../whatsapp/manager.js'

// ─── Types ──────────────────────────────────────────────────────────────
export type Region = 'gulf' | 'western' | 'both'
export type SkillCategory = 'skilled' | 'general'
export type PassportStatus = 'valid' | 'expired' | 'none' | 'processing'
export type DocumentStatus = 'missing' | 'uploaded' | 'under_review' | 'verified' | 'rejected'
export type PaymentStatus = 'pending' | 'success' | 'failed' | 'refunded'
export type MenuActionType = 'flow' | 'link' | 'form' | 'status' | 'documents' | 'payments' | 'support'
export type NotificationType = 'new_candidate' | 'document_uploaded' | 'status_change' | 'payment' | 'message' | 'system'
export type MessageSenderType = 'agency' | 'candidate' | 'system'
export type MessageType = 'text' | 'document' | 'status_update' | 'payment_request'

export interface RecruitmentAgency {
  id: string
  name: string
  eemis_license_no: string
  license_expiry: string
  regions: Region[]
  categories: SkillCategory[]
  target_countries: string[]
  contact_phone?: string
  contact_email?: string
  office_address?: string
  is_active: boolean
  wa_session_id?: string
  wa_verified_at?: string
  menu_config: Record<string, any>
  default_menu: string
  auto_assign_candidates: boolean
  notify_on_registration: boolean
  working_hours?: Record<string, any>
  created_at: string
  updated_at: string
}

export interface OverseasCandidate {
  id: string
  user_id: string
  phone: string
  ref_code: string
  agency_id: string | null
  preferred_agency_id?: string | null
  region: Region
  skill_category: SkillCategory
  preferred_role?: string
  experience_level?: string
  highest_qualification?: string
  passport_status: PassportStatus
  full_name: string
  current_stage: CandidateStage
  custom_status_key?: string
  agency_notes?: string
  last_agency_contact?: string
  agency_application_id?: string | null
  created_at: string
  updated_at: string
}

export interface CandidateDocument {
  id: string
  candidate_id: string
  doc_type: string
  file_url: string
  file_name?: string
  file_size?: number
  mime_type?: string
  status: DocumentStatus
  reviewer_note?: string
  reviewed_by?: string
  reviewed_at?: string
  agency_template_id?: string
  filled_data?: Record<string, any>
  created_at: string
  updated_at: string
}

export interface OverseasPayment {
  id: string
  candidate_id: string
  item_type: string
  description?: string
  amount_ugx: number
  currency: string
  provider_ref?: string
  msisdn: string
  status: PaymentStatus
  payment_session_id?: string
  raw?: any
  paid_at?: string
  created_at: string
}

export interface ProgressLog {
  id: string
  candidate_id: string
  stage: CandidateStage
  note?: string
  notified: boolean
  notified_at?: string
  created_by?: string
  created_at: string
}

export interface DocRequirement {
  id: number
  skill_category: SkillCategory
  region: Region
  doc_type: string
  label: string
  description?: string
  is_mandatory: boolean
  display_order: number
  is_active: boolean
}

// New Agency Types
export interface AgencyMenuItem {
  id: string
  agency_id: string
  parent_id?: string
  title: string
  description?: string
  action_type: MenuActionType
  action_value?: string
  icon?: string
  display_order: number
  is_active: boolean
  visible_regions: Region[]
  visible_categories: SkillCategory[]
  created_at: string
  updated_at: string
}

export interface AgencyDocumentTemplate {
  id: string
  agency_id: string
  doc_type: string
  template_name: string
  description?: string
  template_file_url?: string
  template_fields: Record<string, any>[]
  instructions?: string
  is_mandatory: boolean
  is_active: boolean
  version: number
  created_at: string
  updated_at: string
}

export interface AgencyApplicationStatus {
  id: string
  agency_id: string
  status_key: string
  label: string
  description?: string
  icon?: string
  display_order: number
  color?: string
  is_terminal: boolean
  notify_candidate: boolean
  notification_template?: string
  requires_document: string[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AgencyCandidateApplication {
  id: string
  candidate_id: string
  agency_id: string
  status_key: string
  status_label?: string
  applied_at: string
  updated_at: string
  notes?: string
  assigned_recruiter?: string
  priority: string
  // Joined fields from overseas_candidates
  full_name?: string
  ref_code?: string
  phone?: string
  region?: Region
  skill_category?: SkillCategory
  preferred_role?: string
}

export interface AgencyNotification {
  id: string
  agency_id: string
  candidate_id?: string
  type: NotificationType
  title: string
  message?: string
  data?: Record<string, any>
  read_at?: string
  sent_whatsapp: boolean
  whatsapp_sent_at?: string
  created_at: string
}

export interface AgencyCandidateMessage {
  id: string
  agency_id: string
  candidate_id: string
  sender_type: MessageSenderType
  sender_id?: string
  message: string
  message_type: MessageType
  attachments?: Record<string, any>
  read_at?: string
  sent_whatsapp: boolean
  created_at: string
}

// ─── Constants ──────────────────────────────────────────────────────────
export const DOC_TYPES = {
  national_id: 'National ID (NIN)',
  passport: 'Valid Passport (bio-data page)',
  police_clearance: 'Interpol / CID Police Clearance',
  medical: 'Medical Fitness Certificate (Wafid/GAMCA)',
  academic: 'Academic / Trade Certificates',
  photos: 'Passport & Full-Body Photos',
  moglsd_forms: 'MoGLSD Vetting / Consent Forms',
} as const

export const STAGE_ORDER = [
  'PROFILE_REGISTERED',
  'AGENCY_MATCHED',
  'DOCUMENTS_SUBMITTED',
  'DOCUMENTS_VERIFIED',
  'INTERVIEW_SCHEDULED',
  'JOB_OFFER_SIGNED',
  'VISA_WORK_PERMIT',
  'PRE_DEPARTURE_BRIEFING',
  'DEPLOYED',
] as const

export const STAGE_ENUM_VALUES = STAGE_ORDER as unknown as [CandidateStage, ...CandidateStage[]]

export type CandidateStage = typeof STAGE_ORDER[number]

export const STAGE_LABELS: Record<CandidateStage, string> = {
  PROFILE_REGISTERED: 'Profile Registered',
  AGENCY_MATCHED: 'Agency Matched',
  DOCUMENTS_SUBMITTED: 'Documents Submitted',
  DOCUMENTS_VERIFIED: 'Documents Verified',
  INTERVIEW_SCHEDULED: 'Interview Scheduled',
  JOB_OFFER_SIGNED: 'Job Offer Signed',
  VISA_WORK_PERMIT: 'Visa & Work Permit',
  PRE_DEPARTURE_BRIEFING: 'Pre-Departure Briefing',
  DEPLOYED: 'Deployed',
}

export const STAGE_ICONS: Record<CandidateStage, string> = {
  PROFILE_REGISTERED: '📝',
  AGENCY_MATCHED: '🤝',
  DOCUMENTS_SUBMITTED: '📄',
  DOCUMENTS_VERIFIED: '✅',
  INTERVIEW_SCHEDULED: '🎤',
  JOB_OFFER_SIGNED: '📋',
  VISA_WORK_PERMIT: '🛂',
  PRE_DEPARTURE_BRIEFING: '📚',
  DEPLOYED: '✈️',
}

// ─── Helper Functions ───────────────────────────────────────────────────
function genRefCode(): string {
  const year = new Date().getFullYear()
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `OR-${year}-${suffix}`
}

function statusBadge(status: DocumentStatus): string {
  switch (status) {
    case 'verified': return '✅ Verified'
    case 'under_review': return '⏳ Under Review'
    case 'uploaded': return '📤 Uploaded'
    case 'rejected': return '❌ Rejected'
    default: return '❌ Missing'
  }
}

// ─── Agency Queries ─────────────────────────────────────────────────────
export async function getActiveAgencies(filters?: { region?: Region; category?: SkillCategory }): Promise<RecruitmentAgency[]> {
  let sql = `SELECT * FROM recruitment_agencies WHERE is_active = true AND license_expiry >= CURRENT_DATE`
  const params: any[] = []
  if (filters?.region) {
    params.push(filters.region)
    sql += ` AND $${params.length} = ANY(regions)`
  }
  if (filters?.category) {
    params.push(filters.category)
    sql += ` AND $${params.length} = ANY(categories)`
  }
  sql += ` ORDER BY name`
  return q<RecruitmentAgency>(sql, params)
}

export async function getAgencyById(id: string): Promise<RecruitmentAgency | null> {
  return one<RecruitmentAgency>('SELECT * FROM recruitment_agencies WHERE id = $1', [id])
}

export async function getAgencyBySessionId(sessionId: string): Promise<RecruitmentAgency | null> {
  return one<RecruitmentAgency>('SELECT * FROM recruitment_agencies WHERE wa_session_id = $1', [sessionId])
}

export async function linkAgencyWhatsApp(agencyId: string, sessionId: string): Promise<RecruitmentAgency | null> {
  return one<RecruitmentAgency>(
    `UPDATE recruitment_agencies SET wa_session_id = $2, wa_verified_at = now(), updated_at = now() WHERE id = $1 RETURNING *`,
    [agencyId, sessionId]
  )
}

export async function unlinkAgencyWhatsApp(agencyId: string): Promise<RecruitmentAgency | null> {
  return one<RecruitmentAgency>(
    `UPDATE recruitment_agencies SET wa_session_id = NULL, wa_verified_at = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
    [agencyId]
  )
}

// ─── Agency Menu Management ─────────────────────────────────────────────
export async function getAgencyMenuItems(agencyId: string, filters?: { region?: Region; category?: SkillCategory }): Promise<AgencyMenuItem[]> {
  let sql = `SELECT * FROM agency_menu_items WHERE agency_id = $1 AND is_active = true`
  const params: any[] = [agencyId]
  if (filters?.region) {
    params.push(filters.region)
    sql += ` AND (array_length(visible_regions, 1) IS NULL OR $${params.length} = ANY(visible_regions))`
  }
  if (filters?.category) {
    params.push(filters.category)
    sql += ` AND (array_length(visible_categories, 1) IS NULL OR $${params.length} = ANY(visible_categories))`
  }
  sql += ` ORDER BY display_order, title`
  return q<AgencyMenuItem>(sql, params)
}

export async function createAgencyMenuItem(data: {
  agencyId: string
  parentId?: string
  title: string
  description?: string
  actionType: MenuActionType
  actionValue?: string
  icon?: string
  displayOrder?: number
  visibleRegions?: Region[]
  visibleCategories?: SkillCategory[]
}): Promise<AgencyMenuItem> {
  return one<AgencyMenuItem>(
    `INSERT INTO agency_menu_items(agency_id, parent_id, title, description, action_type, action_value, icon, display_order, visible_regions, visible_categories)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [data.agencyId, data.parentId || null, data.title, data.description || null, data.actionType, data.actionValue || null, data.icon || null, data.displayOrder || 0, data.visibleRegions || [], data.visibleCategories || []]
  )
}

export async function updateAgencyMenuItem(itemId: string, patch: Partial<AgencyMenuItem>): Promise<AgencyMenuItem | null> {
  const fields: string[] = []
  const values: any[] = [itemId]
  let idx = 2
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined && key !== 'id' && key !== 'agency_id' && key !== 'created_at') {
      fields.push(`${key} = $${idx++}`)
      values.push(val)
    }
  }
  if (!fields.length) return one<AgencyMenuItem>('SELECT * FROM agency_menu_items WHERE id = $1', [itemId])
  fields.push(`updated_at = now()`)
  return one<AgencyMenuItem>(
    `UPDATE agency_menu_items SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
}

export async function deleteAgencyMenuItem(itemId: string): Promise<boolean> {
  const result = await q('DELETE FROM agency_menu_items WHERE id = $1', [itemId])
  return result.length > 0
}

// ─── Agency Document Templates ──────────────────────────────────────────
export async function getAgencyDocumentTemplates(agencyId: string, docType?: string): Promise<AgencyDocumentTemplate[]> {
  let sql = `SELECT * FROM agency_document_templates WHERE agency_id = $1 AND is_active = true`
  const params: any[] = [agencyId]
  if (docType) {
    params.push(docType)
    sql += ` AND doc_type = $${params.length}`
  }
  sql += ` ORDER BY doc_type, version DESC`
  return q<AgencyDocumentTemplate>(sql, params)
}

export async function createAgencyDocumentTemplate(data: {
  agencyId: string
  docType: string
  templateName: string
  description?: string
  templateFileUrl?: string
  templateFields: Record<string, any>[]
  instructions?: string
  isMandatory?: boolean
}): Promise<AgencyDocumentTemplate> {
  return one<AgencyDocumentTemplate>(
    `INSERT INTO agency_document_templates(agency_id, doc_type, template_name, description, template_file_url, template_fields, instructions, is_mandatory, is_active, version)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,true,1) RETURNING *`,
    [data.agencyId, data.docType, data.templateName, data.description || null, data.templateFileUrl || null, JSON.stringify(data.templateFields), data.instructions || null, data.isMandatory !== false]
  )
}

export async function updateAgencyDocumentTemplate(templateId: string, patch: Partial<AgencyDocumentTemplate>): Promise<AgencyDocumentTemplate | null> {
  const fields: string[] = []
  const values: any[] = [templateId]
  let idx = 2
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined && key !== 'id' && key !== 'agency_id' && key !== 'created_at') {
      if (key === 'templateFields') {
        fields.push(`template_fields = $${idx++}`)
        values.push(JSON.stringify(val))
      } else {
        fields.push(`${key} = $${idx++}`)
        values.push(val)
      }
    }
  }
  if (!fields.length) return one<AgencyDocumentTemplate>('SELECT * FROM agency_document_templates WHERE id = $1', [templateId])
  fields.push(`updated_at = now()`)
  return one<AgencyDocumentTemplate>(
    `UPDATE agency_document_templates SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
}

// ─── Agency Application Statuses ────────────────────────────────────────
export async function getAgencyApplicationStatuses(agencyId: string): Promise<AgencyApplicationStatus[]> {
  return q<AgencyApplicationStatus>(
    `SELECT * FROM agency_application_statuses WHERE agency_id = $1 AND is_active = true ORDER BY display_order, label`,
    [agencyId]
  )
}

export async function createAgencyApplicationStatus(data: {
  agencyId: string
  statusKey: string
  label: string
  description?: string
  icon?: string
  displayOrder?: number
  color?: string
  isTerminal?: boolean
  notifyCandidate?: boolean
  notificationTemplate?: string
  requiresDocument?: string[]
}): Promise<AgencyApplicationStatus> {
  return one<AgencyApplicationStatus>(
    `INSERT INTO agency_application_statuses(agency_id, status_key, label, description, icon, display_order, color, is_terminal, notify_candidate, notification_template, requires_document, is_active)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true) RETURNING *`,
    [data.agencyId, data.statusKey, data.label, data.description || null, data.icon || null, data.displayOrder || 0, data.color || null, data.isTerminal || false, data.notifyCandidate !== false, data.notificationTemplate || null, data.requiresDocument || []]
  )
}

export async function getAgencyApplicationStatus(agencyId: string, statusKey: string): Promise<AgencyApplicationStatus | null> {
  return one<AgencyApplicationStatus>(
    `SELECT * FROM agency_application_statuses WHERE agency_id = $1 AND status_key = $2 AND is_active = true`,
    [agencyId, statusKey]
  )
}

// ─── Agency-Candidate Applications ──────────────────────────────────────
export async function createAgencyApplication(data: {
  candidateId: string
  agencyId: string
  statusKey: string
  statusLabel?: string
  notes?: string
  assignedRecruiter?: string
  priority?: string
}): Promise<AgencyCandidateApplication> {
  return one<AgencyCandidateApplication>(
    `INSERT INTO agency_candidate_applications(candidate_id, agency_id, status_key, status_label, notes, assigned_recruiter, priority)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [data.candidateId, data.agencyId, data.statusKey, data.statusLabel || null, data.notes || null, data.assignedRecruiter || null, data.priority || 'normal']
  )
}

export async function getAgencyApplications(agencyId: string, filters?: { statusKey?: string; candidateId?: string }): Promise<AgencyCandidateApplication[]> {
  let sql = `SELECT aca.*, oc.full_name, oc.ref_code, oc.phone, oc.region, oc.skill_category, oc.preferred_role
             FROM agency_candidate_applications aca
             JOIN overseas_candidates oc ON oc.id = aca.candidate_id
             WHERE aca.agency_id = $1`
  const params: any[] = [agencyId]
  if (filters?.statusKey) {
    params.push(filters.statusKey)
    sql += ` AND aca.status_key = $${params.length}`
  }
  if (filters?.candidateId) {
    params.push(filters.candidateId)
    sql += ` AND aca.candidate_id = $${params.length}`
  }
  sql += ` ORDER BY aca.applied_at DESC`
  return q<AgencyCandidateApplication>(sql, params)
}

export async function getCandidateAgencyApplication(candidateId: string): Promise<AgencyCandidateApplication | null> {
  return one<AgencyCandidateApplication>(
    `SELECT * FROM agency_candidate_applications WHERE candidate_id = $1`,
    [candidateId]
  )
}

export async function updateAgencyApplication(applicationId: string, patch: Partial<AgencyCandidateApplication>): Promise<AgencyCandidateApplication | null> {
  const fields: string[] = []
  const values: any[] = [applicationId]
  let idx = 2
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined && key !== 'id' && key !== 'candidate_id' && key !== 'agency_id' && key !== 'applied_at') {
      fields.push(`${key} = $${idx++}`)
      values.push(val)
    }
  }
  if (!fields.length) return one<AgencyCandidateApplication>('SELECT * FROM agency_candidate_applications WHERE id = $1', [applicationId])
  fields.push(`updated_at = now()`)
  return one<AgencyCandidateApplication>(
    `UPDATE agency_candidate_applications SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
}

// ─── Agency Notifications ───────────────────────────────────────────────
export async function createAgencyNotification(data: {
  agencyId: string
  candidateId?: string
  type: NotificationType
  title: string
  message?: string
  data?: Record<string, any>
}): Promise<AgencyNotification> {
  return one<AgencyNotification>(
    `INSERT INTO agency_notifications(agency_id, candidate_id, type, title, message, data)
     VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
    [data.agencyId, data.candidateId || null, data.type, data.title, data.message || null, data.data ? JSON.stringify(data.data) : null]
  )
}

export async function getAgencyNotifications(agencyId: string, filters?: { unreadOnly?: boolean; limit?: number }): Promise<AgencyNotification[]> {
  let sql = `SELECT * FROM agency_notifications WHERE agency_id = $1`
  const params: any[] = [agencyId]
  if (filters?.unreadOnly) {
    sql += ` AND read_at IS NULL`
  }
  sql += ` ORDER BY created_at DESC`
  if (filters?.limit) {
    params.push(filters.limit)
    sql += ` LIMIT $${params.length}`
  }
  return q<AgencyNotification>(sql, params)
}

export async function markAgencyNotificationRead(notificationId: string): Promise<AgencyNotification | null> {
  return one<AgencyNotification>(
    `UPDATE agency_notifications SET read_at = now() WHERE id = $1 RETURNING *`,
    [notificationId]
  )
}

export async function notifyAgencyWhatsApp(agencyId: string, notification: AgencyNotification): Promise<boolean> {
  const agency = await getAgencyById(agencyId)
  if (!agency || !agency.wa_session_id) return false

  const wa = manager.get(agency.wa_session_id)
  if (!wa) return false

  try {
    const text = `🔔 *${notification.title}*\n\n${notification.message || ''}\n\n_Ref: ${notification.data?.candidateRef || '—'}_`
    await wa.text(`${agencyId}@s.whatsapp.net`, text) // This needs proper JID
    
    await q(
      `UPDATE agency_notifications SET sent_whatsapp = true, whatsapp_sent_at = now() WHERE id = $1`,
      [notification.id]
    )
    return true
  } catch {
    return false
  }
}

// Send notification to agency when candidate registers
export async function notifyAgencyNewCandidate(agencyId: string, candidate: OverseasCandidate): Promise<void> {
  const notification = await createAgencyNotification({
    agencyId,
    candidateId: candidate.id,
    type: 'new_candidate',
    title: 'New Candidate Registered',
    message: `A new candidate has registered with your agency.\n\n*Name:* ${candidate.full_name}\n*Ref:* ${candidate.ref_code}\n*Role:* ${candidate.preferred_role || '—'}\n*Region:* ${candidate.region}\n*Category:* ${candidate.skill_category}`,
    data: { candidateRef: candidate.ref_code, candidateId: candidate.id }
  })

  // Also send WhatsApp if agency has linked number
  if (agencyId) {
    const agency = await getAgencyById(agencyId)
    if (agency?.wa_session_id) {
      await notifyAgencyWhatsApp(agencyId, notification)
    }
  }
}

// ─── Agency-Candidate Messages ──────────────────────────────────────────
export async function sendAgencyMessage(data: {
  agencyId: string
  candidateId: string
  senderType: MessageSenderType
  senderId?: string
  message: string
  messageType?: MessageType
  attachments?: Record<string, any>
}): Promise<AgencyCandidateMessage> {
  return one<AgencyCandidateMessage>(
    `INSERT INTO agency_candidate_messages(agency_id, candidate_id, sender_type, sender_id, message, message_type, attachments)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [data.agencyId, data.candidateId, data.senderType, data.senderId || null, data.message, data.messageType || 'text', data.attachments ? JSON.stringify(data.attachments) : null]
  )
}

export async function getAgencyMessages(agencyId: string, candidateId: string): Promise<AgencyCandidateMessage[]> {
  return q<AgencyCandidateMessage>(
    `SELECT * FROM agency_candidate_messages WHERE agency_id = $1 AND candidate_id = $2 ORDER BY created_at`,
    [agencyId, candidateId]
  )
}

export async function getCandidateMessages(candidateId: string): Promise<AgencyCandidateMessage[]> {
  return q<AgencyCandidateMessage>(
    `SELECT * FROM agency_candidate_messages WHERE candidate_id = $1 ORDER BY created_at`,
    [candidateId]
  )
}

export async function markAgencyMessagesRead(candidateId: string, agencyId: string): Promise<void> {
  await q(
    `UPDATE agency_candidate_messages SET read_at = now() WHERE candidate_id = $1 AND agency_id = $2 AND sender_type = 'agency' AND read_at IS NULL`,
    [candidateId, agencyId]
  )
}

export async function markCandidateMessagesRead(candidateId: string, agencyId: string): Promise<void> {
  await q(
    `UPDATE agency_candidate_messages SET read_at = now() WHERE candidate_id = $1 AND agency_id = $2 AND sender_type = 'candidate' AND read_at IS NULL`,
    [candidateId, agencyId]
  )
}

// ─── Candidate Queries ──────────────────────────────────────────────────
export async function getCandidateByUserId(userId: string): Promise<OverseasCandidate | null> {
  return one<OverseasCandidate>('SELECT * FROM overseas_candidates WHERE user_id = $1', [userId])
}

export async function getCandidateByRef(refCode: string): Promise<OverseasCandidate | null> {
  return one<OverseasCandidate>('SELECT * FROM overseas_candidates WHERE ref_code = $1', [refCode])
}

export async function getCandidateById(id: string): Promise<OverseasCandidate | null> {
  return one<OverseasCandidate>('SELECT * FROM overseas_candidates WHERE id = $1', [id])
}

export async function createCandidate(data: {
  userId: string
  phone: string
  region: Region
  skillCategory: SkillCategory
  fullName: string
  agencyId?: string
  preferredAgencyId?: string
}): Promise<OverseasCandidate> {
  const refCode = genRefCode()
  const candidate = await one<OverseasCandidate>(
    `INSERT INTO overseas_candidates(user_id, phone, ref_code, agency_id, preferred_agency_id, region, skill_category, full_name, current_stage)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,'PROFILE_REGISTERED') RETURNING *`,
    [data.userId, data.phone, refCode, data.agencyId || null, data.preferredAgencyId || null, data.region, data.skillCategory, data.fullName]
  )

  // Create agency application record if agency specified
  if (data.agencyId) {
    const statuses = await getAgencyApplicationStatuses(data.agencyId)
    const initialStatus = statuses.find(s => s.display_order === 0) || statuses[0]
    if (initialStatus) {
      await createAgencyApplication({
        candidateId: candidate.id,
        agencyId: data.agencyId,
        statusKey: initialStatus.status_key,
        statusLabel: initialStatus.label,
      })
      // Update candidate with application ID
      const app = await getCandidateAgencyApplication(candidate.id)
      if (app) {
        await updateCandidateProfile(candidate.id, { agency_application_id: app.id })
      }
    }
  }

  // Notify agency if configured
  if (data.agencyId) {
    const agency = await getAgencyById(data.agencyId)
    if (agency?.notify_on_registration) {
      await notifyAgencyNewCandidate(data.agencyId, candidate)
    }
  }

  return candidate
}

export async function updateCandidateProfile(candidateId: string, patch: Partial<OverseasCandidate>): Promise<OverseasCandidate | null> {
  const fields: string[] = []
  const values: any[] = [candidateId]
  let idx = 2
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined && key !== 'id' && key !== 'user_id' && key !== 'phone' && key !== 'ref_code' && key !== 'created_at') {
      fields.push(`${key} = $${idx++}`)
      values.push(val)
    }
  }
  if (!fields.length) return getCandidateById(candidateId)
  fields.push(`updated_at = now()`)
  return one<OverseasCandidate>(
    `UPDATE overseas_candidates SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  )
}

export async function advanceCandidateStage(candidateId: string, newStage: CandidateStage, note?: string, createdBy?: string): Promise<OverseasCandidate | null> {
  const candidate = await getCandidateById(candidateId)
  if (!candidate) return null

  const currentIdx = STAGE_ORDER.indexOf(candidate.current_stage)
  const newIdx = STAGE_ORDER.indexOf(newStage)
  if (newIdx <= currentIdx) return candidate // don't go backwards

  const updated = await one<OverseasCandidate>(
    `UPDATE overseas_candidates SET current_stage = $2, updated_at = now() WHERE id = $1 RETURNING *`,
    [candidateId, newStage]
  )

  // Log progress
  await q(
    `INSERT INTO overseas_progress_logs(candidate_id, stage, note, created_by) VALUES($1,$2,$3,$4)`,
    [candidateId, newStage, note || null, createdBy || null]
  )

  return updated
}

// ─── Document Queries ───────────────────────────────────────────────────
export async function getCandidateDocuments(candidateId: string): Promise<CandidateDocument[]> {
  return q<CandidateDocument>('SELECT * FROM candidate_documents WHERE candidate_id = $1 ORDER BY created_at', [candidateId])
}

export async function getDocumentRequirements(skillCategory: SkillCategory, region: Region): Promise<DocRequirement[]> {
  let regionFilter = `region = $2`
  if (region === 'both') {
    regionFilter = `region IN ('gulf', 'western', 'both')`
  }
  return q<DocRequirement>(
    `SELECT * FROM overseas_doc_requirements WHERE skill_category = $1 AND ${regionFilter} AND is_active = true ORDER BY display_order`,
    [skillCategory, region]
  )
}

export async function createDocumentUpload(data: {
  candidateId: string
  docType: string
  fileUrl: string
  fileName?: string
  fileSize?: number
  mimeType?: string
  agencyTemplateId?: string
}): Promise<CandidateDocument> {
  const existing = await one<CandidateDocument>(
    'SELECT * FROM candidate_documents WHERE candidate_id = $1 AND doc_type = $2',
    [data.candidateId, data.docType]
  )
  if (existing) {
    return one<CandidateDocument>(
      `UPDATE candidate_documents SET file_url=$3, file_name=$4, file_size=$5, mime_type=$6, status='under_review', updated_at=now(), agency_template_id=$7
       WHERE id=$1 RETURNING *`,
      [existing.id, data.candidateId, data.fileUrl, data.fileName || null, data.fileSize || null, data.mimeType || null, data.agencyTemplateId || null]
    )
  }
  return one<CandidateDocument>(
    `INSERT INTO candidate_documents(candidate_id, doc_type, file_url, file_name, file_size, mime_type, status, agency_template_id)
     VALUES($1,$2,$3,$4,$5,$6,'under_review',$7) RETURNING *`,
    [data.candidateId, data.docType, data.fileUrl, data.fileName || null, data.fileSize || null, data.mimeType || null, data.agencyTemplateId || null]
  )
}

export async function updateDocumentStatus(docId: string, status: DocumentStatus, reviewerNote?: string, reviewedBy?: string): Promise<CandidateDocument | null> {
  return one<CandidateDocument>(
    `UPDATE candidate_documents SET status=$2, reviewer_note=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now()
     WHERE id=$1 RETURNING *`,
    [docId, status, reviewerNote || null, reviewedBy || null]
  )
}

// ─── Payment Queries ────────────────────────────────────────────────────
export async function getCandidatePayments(candidateId: string): Promise<OverseasPayment[]> {
  return q<OverseasPayment>('SELECT * FROM overseas_payments WHERE candidate_id = $1 ORDER BY created_at DESC', [candidateId])
}

export async function createPayment(data: {
  candidateId: string
  itemType: string
  description?: string
  amountUgx: number
  msisdn: string
  paymentSessionId?: string
}): Promise<OverseasPayment> {
  return one<OverseasPayment>(
    `INSERT INTO overseas_payments(candidate_id, item_type, description, amount_ugx, msisdn, payment_session_id)
     VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
    [data.candidateId, data.itemType, data.description || null, data.amountUgx, data.msisdn, data.paymentSessionId || null]
  )
}

export async function updatePaymentStatus(paymentId: string, status: PaymentStatus, providerRef?: string, raw?: any): Promise<OverseasPayment | null> {
  return one<OverseasPayment>(
    `UPDATE overseas_payments SET status=$2, provider_ref=$3, raw=COALESCE($4::jsonb, raw), paid_at=CASE WHEN $2='success' THEN now() END
     WHERE id=$1 RETURNING *`,
    [paymentId, status, providerRef || null, raw ? JSON.stringify(raw) : null]
  )
}

// ─── Progress & Notifications ───────────────────────────────────────────
export async function getProgressLogs(candidateId: string): Promise<ProgressLog[]> {
  return q<ProgressLog>('SELECT * FROM overseas_progress_logs WHERE candidate_id = $1 ORDER BY created_at', [candidateId])
}

export async function notifyCandidateProgress(candidateId: string, newStage: CandidateStage, customNote?: string): Promise<boolean> {
  const candidate = await getCandidateById(candidateId)
  if (!candidate) return false

  const user = await one<{ phone: string }>('SELECT phone FROM users WHERE id = $1', [candidate.user_id])
  if (!user) return false

  const agency = candidate.agency_id ? await getAgencyById(candidate.agency_id) : null
  const icon = STAGE_ICONS[newStage] || '📍'
  const label = STAGE_LABELS[newStage] || newStage

  const lines = [
    `${icon} *${label}*`,
    `Ref: ${candidate.ref_code}`,
    agency ? `Agency: ${agency.name}` : '',
    customNote ? `Note: ${customNote}` : '',
  ].filter(Boolean)

  return push(user.phone, lines.join('\n'), [{ id: 'or:progress', title: '📊 View Progress' }, { id: 'nav:menu', title: '🏠 Menu' }])
}

export async function getCandidateProgressSummary(candidate: OverseasCandidate): Promise<string> {
  const currentIdx = STAGE_ORDER.indexOf(candidate.current_stage)
  const lines = ['*Application Progress*', `Ref: ${candidate.ref_code}`, '']
  
  for (let i = 0; i < STAGE_ORDER.length; i++) {
    const stage = STAGE_ORDER[i]
    const icon = STAGE_ICONS[stage]
    const label = STAGE_LABELS[stage]
    if (i < currentIdx) {
      lines.push(`✅ ${icon} ${label}`)
    } else if (i === currentIdx) {
      lines.push(`▶️ ${icon} ${label} *(Current)*`)
    } else {
      lines.push(`⬜ ${icon} ${label}`)
    }
  }
  
  if (candidate.agency_id) {
    const agency = await getAgencyById(candidate.agency_id)
    if (agency) lines.push(`\n🤝 Assigned Agency: ${agency.name}`)
  }
  
  return lines.join('\n')
}

// ─── Formatting ─────────────────────────────────────────────────────────
export function formatDocumentChecklist(candidate: OverseasCandidate, docs: CandidateDocument[], requirements: DocRequirement[]): string {
  const docMap = new Map(docs.map(d => [d.doc_type, d]))
  const lines = [`*Document Checklist for ${candidate.ref_code}*`, '']
  
  for (const req of requirements) {
    const doc = docMap.get(req.doc_type)
    const badge = doc ? statusBadge(doc.status) : '❌ Missing'
    const mandatory = req.is_mandatory ? ' *' : ''
    lines.push(`${badge}${mandatory} ${req.label}`)
    if (doc && doc.reviewer_note) lines.push(`   _${doc.reviewer_note}_`)
  }
  
  lines.push('', '_* = Mandatory_', 'Reply with a document type to upload, or choose *Request Assistance*.')
  return lines.join('\n')
}

export function formatPaymentBreakdown(payments: OverseasPayment[]): string {
  if (!payments.length) return '*No pending payments.*'
  
  const pending = payments.filter(p => p.status === 'pending')
  const paid = payments.filter(p => p.status === 'success')
  
  const lines = ['*Payments & Receipts*', '']
  
  if (pending.length) {
    lines.push('*⏳ Pending*')
    for (const p of pending) {
      lines.push(`• ${p.description || p.item_type}: ${ugx(p.amount_ugx)}`)
    }
    lines.push('')
  }
  
  if (paid.length) {
    lines.push('*✅ Paid*')
    for (const p of paid) {
      lines.push(`• ${p.description || p.item_type}: ${ugx(p.amount_ugx)} (${dmy(p.paid_at)})`)
    }
  }
  
  return lines.join('\n')
}