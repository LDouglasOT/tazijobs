import { q, one } from '../../../db.js'
import { register, onGlobal, states, startForm, type FormField, type Ctx } from '../../core.js'
import {
  getActiveAgencies,
  getCandidateByUserId,
  getCandidateById,
  createCandidate,
  updateCandidateProfile,
  advanceCandidateStage,
  getCandidateDocuments,
  getDocumentRequirements,
  createDocumentUpload,
  getCandidatePayments,
  createPayment,
  notifyCandidateProgress,
  getCandidateProgressSummary,
  formatDocumentChecklist,
  formatPaymentBreakdown,
  type Region,
  type SkillCategory,
  type OverseasCandidate,
  type PassportStatus,
  DOC_TYPES,
  getAgencyById,
  linkAgencyWhatsApp,
  unlinkAgencyWhatsApp,
  getAgencyMenuItems,
  createAgencyMenuItem,
  updateAgencyMenuItem,
  getAgencyDocumentTemplates,
  createAgencyDocumentTemplate,
  getAgencyApplicationStatuses,
  getAgencyApplicationStatus,
  createAgencyApplicationStatus,
  getAgencyApplications,
  getCandidateAgencyApplication,
  updateAgencyApplication,
  getAgencyNotifications,
  sendAgencyMessage,
  getAgencyMessages,
  markAgencyMessagesRead,
  markCandidateMessagesRead,
  type MenuActionType,
  type MessageSenderType,
  type MessageType,
} from '../../../services/overseas/index.js'
import { push } from '../../../services/notify.js'
import { startPayment } from '../../../services/payments.js'
import { normalizeMsisdn } from '../../../services/fmt.js'
import { manager } from '../../../whatsapp/manager.js'

// Helper to get agency_id from either candidate or agency session
async function getAgencyIdFromContext(c: Ctx): Promise<string | null> {
  // Try candidate-linked first (for or_agency_dashboard)
  const candidate = await getCandidateByUserId(c.user.id)
  if (candidate?.agency_id) return candidate.agency_id
  
  // Try agency session (for or_agency_portal)
  const sessionId = c.sessionId
  const agency = await one<{ id: string }>(
    `SELECT id FROM recruitment_agencies WHERE wa_session_id = $1 AND is_active = true`,
    [sessionId]
  )
  return agency?.id || null
}

// ─── Standalone Agency Portal (accessed via agency WhatsApp) ─────────────
register('or_agency_portal', {
  async enter(c) {
    // Identify agency by WhatsApp session ID
    const sessionId = c.sessionId
    const agency = await one<{ id: string; name: string; wa_session_id: string; regions: Region[]; categories: SkillCategory[] }>(
      `SELECT id, name, wa_session_id, regions, categories FROM recruitment_agencies WHERE wa_session_id = $1 AND is_active = true`,
      [sessionId]
    )
    
    if (!agency) {
      await c.say(
        `🏢 *Agency Portal*\n\n` +
        `This WhatsApp number is not linked to any active agency.\n\n` +
        `To link your agency:\n` +
        `1. Contact admin to register your agency\n` +
        `2. Use the *Agency Registration* flow in the main bot\n` +
        `3. Link WhatsApp via the dashboard\n\n` +
        `Or ask admin to run: \`/link-agency-whatsapp <agency_id> <session_id>\``
      )
      return
    }

    // Check if this is the agency's own WhatsApp session (not a candidate's)
    // The sessionId should match the agency's wa_session_id
    if (agency.wa_session_id !== sessionId) {
      await c.say('❌ Session mismatch. Please access from the linked agency WhatsApp number.')
      return
    }

    const apps = await getAgencyApplications(agency.id)
    const pendingCount = apps.filter(a => a.status_key !== 'deployed' && a.status_key !== 'rejected').length
    const notifications = await getAgencyNotifications(agency.id, { unreadOnly: true })

    await c.menu({
      title: 'Agency Portal',
      text: `🏢 *Agency Portal: ${agency.name}*\n\n` +
        `📊 *Active Applications:* ${pendingCount}\n` +
        `🔔 *Unread Alerts:* ${notifications.length}\n` +
        `📱 *WhatsApp:* ✅ Linked (${sessionId})\n` +
        `🌍 *Regions:* ${agency.regions.join(', ')}\n` +
        `🛠️ *Categories:* ${agency.categories.join(', ')}`,
      options: [
        { id: 'or_ag_apps', title: '📋 Applications', desc: 'View & manage candidates' },
        { id: 'or_ag_menu', title: '📱 Dynamic Menu', desc: 'Customize candidate menu' },
        { id: 'or_ag_templates', title: '📄 Doc Templates', desc: 'Upload template forms' },
        { id: 'or_ag_statuses', title: '📊 App Statuses', desc: 'Define custom pipeline' },
        { id: 'or_ag_notifs', title: '🔔 Notifications', desc: 'View alerts' },
        { id: 'or_ag_messages', title: '💬 Messages', desc: 'Candidate communication' },
        { id: 'or_ag_settings', title: '⚙️ Settings', desc: 'Agency profile & WhatsApp' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

// Global handler for "agency" command to open portal
onGlobal('text', async (c, [text]) => {
  const lower = text.toLowerCase().trim()
  if (lower === 'agency' || lower === 'portal' || lower === 'dashboard') {
    const sessionId = c.sessionId
    const agency = await one<{ id: string }>(
      `SELECT id FROM recruitment_agencies WHERE wa_session_id = $1 AND is_active = true`,
      [sessionId]
    )
    if (agency) {
      return c.go('or_agency_portal')
    }
  }
})

// ─── Main Entry Point ──────────────────────────────────────────────────
register('or_start', {
  async enter(c) {
    await c.menu({
      title: 'Overseas Recruitment',
      text: '🌍 *Overseas Recruitment Services*\n\nChoose a service to get started:',
      button: 'Choose Service',
      options: [
        { id: 'or:agency', title: '🏢 Agency Registration', desc: 'Register with licensed recruitment firms' },
        { id: 'or:docs', title: '📄 Document Processing', desc: 'Upload, track & verify documents' },
        { id: 'or:pay', title: '💳 Payments & Receipts', desc: 'Pay fees via Mobile Money' },
        { id: 'or:progress', title: '📊 Application Progress', desc: 'Check real-time stage status' },
        { id: 'or:support', title: '🆘 Support & Verification', desc: 'Verify agency license / escalate' },
        { id: 'nav:menu', title: '🏠 Main Menu' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

onGlobal('or', async (c, [action]) => {
  const map: Record<string, string> = {
    agency: 'or_region',
    docs: 'or_docs_checklist',
    pay: 'or_payments',
    progress: 'or_progress',
    support: 'or_support',
  }
  if (map[action]) return c.go(map[action])
  return states.or_start.enter!(c)
})

// ─── Sub-Flow A: Agency Registration ───────────────────────────────────
// Step 1: Region Preference
register('or_region', {
  async enter(c) {
    await c.menu({
      title: 'Region',
      text: '🌍 *Step 1/3: Destination Region*\n\nWhere would you like to work?',
      options: [
        { id: 'region:gulf', title: '🌙 Gulf & Middle East', desc: 'Qatar, UAE, Saudi, Kuwait, Oman, Bahrain' },
        { id: 'region:western', title: '🇬🇧 Western Countries', desc: 'UK, Canada, Australia, Germany, etc.' },
        { id: 'region:both', title: '🌐 Both Regions', desc: 'Open to opportunities in both' },
        { id: 'nav:or_start', title: '🏠 Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_start') return c.go('or_start')
    if (!i.id?.startsWith('region:')) return states.or_region.enter!(c)
    const region = i.id.split(':')[1] as Region
    return c.go('or_category', { or_region: region })
  },
})

// Step 2: Skill Category
register('or_category', {
  async enter(c) {
    await c.menu({
      title: 'Category',
      text: '🛠️ *Step 2/3: Skill Category*\n\nWhat type of work are you qualified for?',
      options: [
        { id: 'cat:skilled', title: '🔧 Skilled / Trade', desc: 'Nurse, Engineer, Electrician, Driver, etc.' },
        { id: 'cat:general', title: '🏨 General / Hospitality', desc: 'Security, Cleaner, Caregiver, Waiter, etc.' },
        { id: 'nav:or_region', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_region') return c.go('or_region')
    if (!i.id?.startsWith('cat:')) return states.or_category.enter!(c)
    const skillCategory = i.id.split(':')[1] as SkillCategory
    return c.go('or_agency_list', { or_skill_category: skillCategory })
  },
})

// Step 3: Agency Selection
register('or_agency_list', {
  async enter(c) {
    const region = c.data.or_region
    const skillCategory = c.data.or_skill_category
    const agencies = await getActiveAgencies({ region, category: skillCategory })

    if (!agencies.length) {
      await c.say('⚠️ No active licensed agencies match your preferences right now. Please try different options or contact support.')
      return c.menu({
        text: 'What would you like to do?',
        options: [{ id: 'or_region', title: '🔄 Change preferences' }, { id: 'or_support', title: '🆘 Contact Support' }, { id: 'nav:or_start', title: '🏠 Main Menu' }],
      })
    }

    await c.menu({
      title: 'Agencies',
      text: `🏢 *Step 3/3: Choose a Licensed Agency*\n\nSelect a MoGLSD/EEMIS-registered recruitment firm:`,
      button: 'View Agencies',
      section: 'Licensed Agencies',
      options: [
        ...agencies.map(a => ({
          id: 'agency:' + a.id,
          title: a.name,
          desc: `License: ${a.eemis_license_no} • ${a.target_countries.slice(0, 3).join(', ')}`,
        })),
        { id: 'nav:or_category', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_category') return c.go('or_category')
    if (!i.id?.startsWith('agency:')) return states.or_agency_list.enter!(c)
    const agencyId = i.id.split(':')[1]
    return c.go('or_intake_form', { or_agency_id: agencyId })
  },
})

// Step 4: Candidate Intake Form
const INTAKE_FIELDS: FormField[] = [
  { key: 'full_name', label: 'Full Name', prompt: 'Full name *as on National ID / Passport*:', type: 'text' },
  { key: 'preferred_role', label: 'Preferred Role', prompt: 'Preferred job role (e.g., Nurse, Driver, Security, Electrician, Caregiver, Warehouse):', type: 'text' },
  { key: 'experience_level', label: 'Experience Level', prompt: 'Your experience level:', type: 'choice', options: ['Entry (0-1 yr)', 'Mid (2-5 yrs)', 'Senior (5+ yrs)'] },
  { key: 'highest_qualification', label: 'Qualification', prompt: 'Highest qualification (e.g., Diploma, Degree, Certificate, UCE, UACE):', type: 'text' },
  { key: 'passport_status', label: 'Passport Status', prompt: 'Do you have a valid passport?', type: 'choice', options: ['Have Valid Passport', 'Need Passport Help', 'Expired - Renewing'] },
]

register('or_intake_form', {
  enter: c => startForm(c, {
    title: 'Candidate Registration',
    fields: INTAKE_FIELDS,
    key: 'or_intake',
    next: 'or_confirm',
  }),
})

register('or_confirm', {
  async enter(c) {
    const data = c.data.or_intake || {}
    const agency = await getActiveAgencies().then(list => list.find(a => a.id === c.data.or_agency_id))
    
    await c.menu({
      text: `📋 *Confirm Registration*\n\n` +
        `*Name:* ${data.full_name}\n` +
        `*Role:* ${data.preferred_role}\n` +
        `*Experience:* ${data.experience_level}\n` +
        `*Qualification:* ${data.highest_qualification}\n` +
        `*Passport:* ${data.passport_status}\n` +
        `*Region:* ${c.data.or_region}\n` +
        `*Category:* ${c.data.or_skill_category}\n` +
        `*Agency:* ${agency?.name || '—'}\n`,
      options: [
        { id: 'confirm', title: '✅ Confirm & Register' },
        { id: 'edit', title: '✏️ Edit Details' },
        { id: 'nav:or_agency_list', title: '⬅️ Change Agency' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'edit') return c.go('or_intake_form')
    if (i.id === 'nav:or_agency_list') return c.go('or_agency_list')
    if (i.id !== 'confirm') return states.or_confirm.enter!(c)

    const data = c.data.or_intake || {}
    const passportMap: Record<string, PassportStatus> = {
      'Have Valid Passport': 'valid',
      'Need Passport Help': 'none',
      'Expired - Renewing': 'expired',
    }

    const candidate = await createCandidate({
      userId: c.user.id,
      phone: c.user.phone,
      region: c.data.or_region,
      skillCategory: c.data.or_skill_category,
      fullName: data.full_name,
      agencyId: c.data.or_agency_id,
    })

    // Update additional profile fields
    await updateCandidateProfile(candidate.id, {
      preferred_role: data.preferred_role,
      experience_level: data.experience_level,
      highest_qualification: data.highest_qualification,
      passport_status: passportMap[data.passport_status] || 'none',
    })

    await advanceCandidateStage(candidate.id, 'AGENCY_MATCHED', `Matched with agency ${candidate.agency_id}`)

    await c.say(`✅ *Registration Complete!*\n\nYour Candidate Reference ID: **${candidate.ref_code}**\n\nSave this code for all future inquiries. You are now matched with a licensed recruitment agency.`)
    
    await c.menu({
      text: 'What next?',
      options: [
        { id: 'or_docs_checklist', title: '📄 Upload Documents' },
        { id: 'or_progress', title: '📊 View Progress' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
})

// ─── Agency Dashboard Flows (for agency admins) ────────────────────────
register('or_agency_dashboard', {
  async enter(c) {
    // Check if user has linked agency
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate || !candidate.agency_id) {
      await c.say('❌ You are not linked to any agency. Contact admin to set up agency dashboard.')
      return c.go('or_start')
    }

    const agency = await getAgencyById(candidate.agency_id)
    if (!agency) {
      await c.say('❌ Agency not found.')
      return c.go('or_start')
    }

    const apps = await getAgencyApplications(agency.id)
    const pendingCount = apps.filter(a => a.status_key !== 'deployed' && a.status_key !== 'rejected').length
    const notifications = await getAgencyNotifications(agency.id, { unreadOnly: true })

    await c.menu({
      title: 'Dashboard',
      text: `🏢 *Agency Dashboard: ${agency.name}*\n\n` +
        `📊 *Active Applications:* ${pendingCount}\n` +
        `🔔 *Unread Alerts:* ${notifications.length}\n` +
        `📱 *WhatsApp:* ${agency.wa_session_id ? '✅ Linked' : '❌ Not Linked'}\n` +
        `🌍 *Regions:* ${agency.regions.join(', ')}\n` +
        `🛠️ *Categories:* ${agency.categories.join(', ')}`,
      options: [
        { id: 'or_ag_apps', title: '📋 Applications', desc: 'View & manage candidates' },
        { id: 'or_ag_menu', title: '📱 Dynamic Menu', desc: 'Customize candidate menu' },
        { id: 'or_ag_templates', title: '📄 Doc Templates', desc: 'Upload template forms' },
        { id: 'or_ag_statuses', title: '📊 App Statuses', desc: 'Define custom pipeline' },
        { id: 'or_ag_notifs', title: '🔔 Notifications', desc: 'View alerts' },
        { id: 'or_ag_messages', title: '💬 Messages', desc: 'Candidate communication' },
        { id: 'or_ag_wa_link', title: '🔗 Link WhatsApp', desc: 'Connect agency number' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
})

// ─── Agency WhatsApp Linking ───────────────────────────────────────────
register('or_ag_wa_link', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const agency = await getAgencyById(agencyId)
    if (!agency) return c.go('or_start')

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'

    if (agency.wa_session_id) {
      await c.menu({
        text: `📱 *WhatsApp Link Status*\n\n` +
          `Current session: *${agency.wa_session_id}*\n` +
          `Verified: ${agency.wa_verified_at ? '✅ Yes' : '❌ No'}\n\n` +
          `What would you like to do?`,
        options: [
          { id: 'or_ag_wa_unlink', title: '🔌 Unlink WhatsApp' },
          { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
        ],
      })
      return
    }

    await c.say(
      `🔗 *Link Agency WhatsApp Number*\n\n` +
      `To link your agency's WhatsApp number:\n\n` +
      `1. Open WhatsApp on the agency phone\n` +
      `2. Go to Settings → Linked Devices\n` +
      `3. Tap "Link a Device"\n` +
      `4. Scan the QR code shown in the admin panel\n\n` +
      `Once linked, the session ID will appear here.\n\n` +
      `*Session ID format:* \`wa_abc123...\`\n\n` +
      `Enter the session ID below, or go to admin panel to generate QR.`
    )
    c.data._opts = [{ id: 'nav:' + backTarget, title: '⬅️ Back' }]
    await c.save()
  },
  async on(c, i) {
    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    if (i.id === 'nav:' + backTarget) return c.go(backTarget)
    if (i.id === 'or_ag_wa_unlink') return c.go('or_ag_wa_unlink')
    
    // User entered session ID
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const sessionId = (i.text || '').trim()
    if (!sessionId.startsWith('wa_')) {
      await c.say('❌ Invalid session ID. Must start with "wa_" (e.g., wa_abc123...)')
      return states.or_ag_wa_link.enter!(c)
    }

    const wa = manager.get(sessionId)
    if (!wa) {
      await c.say('❌ Session not found. Ensure the WhatsApp session is active.')
      return states.or_ag_wa_link.enter!(c)
    }

    await linkAgencyWhatsApp(agencyId, sessionId)
    await c.say(`✅ WhatsApp linked successfully! Session: ${sessionId}`)
    return c.go(backTarget)
  },
})

register('or_ag_wa_unlink', {
  async enter(c) {
    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      text: '⚠️ *Unlink WhatsApp?*\n\nThis will disconnect the agency WhatsApp number. Notifications will stop working.',
      options: [
        { id: 'confirm_unlink', title: '✅ Yes, Unlink' },
        { id: 'nav:or_ag_wa_link', title: '❌ Cancel' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    if (i.id === 'nav:or_ag_wa_link') return c.go('or_ag_wa_link')
    if (i.id !== 'confirm_unlink') return states.or_ag_wa_unlink.enter!(c)

    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    await unlinkAgencyWhatsApp(agencyId)
    await c.say('✅ WhatsApp unlinked successfully.')
    return c.go(backTarget)
  },
})

// ─── Agency Settings (for portal) ───────────────────────────────────────
register('or_ag_settings', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const agency = await getAgencyById(agencyId)
    if (!agency) return c.go('or_start')

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Settings',
      text: `⚙️ *Agency Settings: ${agency.name}*\n\n` +
        `📱 *WhatsApp:* ${agency.wa_session_id ? '✅ Linked (' + agency.wa_session_id + ')' : '❌ Not Linked'}\n` +
        `📞 *Contact:* ${agency.contact_phone || '—'}\n` +
        `📧 *Email:* ${agency.contact_email || '—'}\n` +
        `📍 *Address:* ${agency.office_address || '—'}\n` +
        `🌍 *Regions:* ${agency.regions.join(', ')}\n` +
        `🛠️ *Categories:* ${agency.categories.join(', ')}\n` +
        `🎯 *Countries:* ${agency.target_countries.join(', ')}`,
      options: [
        { id: 'or_ag_wa_link', title: '🔗 WhatsApp Link', desc: 'Link/unlink WhatsApp number' },
        { id: 'or_ag_profile', title: '📝 Edit Profile', desc: 'Update agency details' },
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

// ─── Agency Dynamic Menu Management ────────────────────────────────────
register('or_ag_menu', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const items = await getAgencyMenuItems(agencyId)

    const opts = items.slice(0, 9).map(item => ({
      id: 'menu_item:' + item.id,
      title: `${item.icon || '📋'} ${item.title}`,
      desc: item.description || item.action_type,
    }))

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Menu Items',
      text: `📱 *Dynamic Menu Builder*\n\nManage the menu candidates see when they select your agency. Drag to reorder (use display_order).`,
      button: 'Manage Menu',
      options: [
        ...opts,
        { id: 'or_ag_menu_add', title: '➕ Add Menu Item' },
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

register('or_ag_menu_add', {
  async enter(c) {
    const MENU_ACTION_TYPES: MenuActionType[] = ['flow', 'link', 'form', 'status', 'documents', 'payments', 'support']
    const actionOpts = MENU_ACTION_TYPES.map(t => ({
      id: 'menu_action:' + t,
      title: t.charAt(0).toUpperCase() + t.slice(1),
      desc: `Action: ${t}`,
    }))
    await c.menu({
      title: 'Action Type',
      text: '📋 *Add Menu Item — Step 1/3*\n\nChoose the action type:',
      options: [...actionOpts, { id: 'nav:or_ag_menu', title: '⬅️ Back', desc: 'Go back' }, { id: 'nav:or_start', title: '🏠 Main Menu' }],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_menu') return c.go('or_ag_menu')
    if (!i.id?.startsWith('menu_action:')) return states.or_ag_menu_add.enter!(c)

    const actionType = i.id.split(':')[1] as MenuActionType
    return c.go('or_ag_menu_details', { menu_action_type: actionType })
  },
})

const MENU_DETAIL_FIELDS: FormField[] = [
  { key: 'title', label: 'Title', prompt: 'Menu title (max 24 chars):', type: 'text' },
  { key: 'description', label: 'Description', prompt: 'Description (max 72 chars, optional):', type: 'text' },
  { key: 'actionValue', label: 'Action Value', prompt: 'Action value (e.g., flow key, URL, status key):', type: 'text' },
  { key: 'icon', label: 'Icon', prompt: 'Emoji icon (optional, max 10 chars):', type: 'text' },
  { key: 'displayOrder', label: 'Order', prompt: 'Display order (number):', type: 'text' },
]

register('or_ag_menu_details', {
  enter: c => startForm(c, {
    title: 'Menu Item Details',
    fields: MENU_DETAIL_FIELDS,
    key: 'menu_details',
    next: 'or_ag_menu_visibility',
  }),
})

register('or_ag_menu_visibility', {
  async enter(c) {
    await c.menu({
      title: 'Visibility',
      text: '👁️ *Visibility Settings — Step 3/3*\n\nWho should see this menu item?',
      options: [
        { id: 'vis:all', title: '🌐 All Candidates', desc: 'Visible to everyone' },
        { id: 'vis:region', title: '🌍 By Region', desc: 'Filter by Gulf/Western/Both' },
        { id: 'vis:category', title: '🛠️ By Category', desc: 'Filter by Skilled/General' },
        { id: 'nav:or_ag_menu', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_menu') return c.go('or_ag_menu')
    if (i.id === 'vis:all') return c.go('or_ag_menu_confirm', { vis_regions: [], vis_categories: [] })
    if (i.id === 'vis:region') return c.go('or_ag_menu_region')
    if (i.id === 'vis:category') return c.go('or_ag_menu_category')
    return states.or_ag_menu_visibility.enter!(c)
  },
})

register('or_ag_menu_region', {
  async enter(c) {
    await c.menu({
      title: 'Regions',
      text: 'Select visible regions (multiple allowed):',
      options: [
        { id: 'region:gulf', title: '🌙 Gulf' },
        { id: 'region:western', title: '🇬🇧 Western' },
        { id: 'region:both', title: '🌐 Both' },
        { id: 'done', title: '✅ Done' },
        { id: 'nav:or_ag_menu_visibility', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_menu_visibility') return c.go('or_ag_menu_visibility')
    if (i.id === 'done') {
      const regions = (c.data.menu_regions || []) as Region[]
      return c.go('or_ag_menu_category', { menu_regions: regions })
    }
    if (i.id.startsWith('region:')) {
      const region = i.id.split(':')[1] as Region
      const current = (c.data.menu_regions || []) as Region[]
      if (!current.includes(region)) current.push(region)
      return c.go('or_ag_menu_region', { menu_regions: current })
    }
    return states.or_ag_menu_region.enter!(c)
  },
})

register('or_ag_menu_category', {
  async enter(c) {
    await c.menu({
      title: 'Categories',
      text: 'Select visible categories (multiple allowed):',
      options: [
        { id: 'cat:skilled', title: '🔧 Skilled' },
        { id: 'cat:general', title: '🏨 General' },
        { id: 'done', title: '✅ Done' },
        { id: 'nav:or_ag_menu_region', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_menu_region') return c.go('or_ag_menu_region')
    if (i.id === 'done') {
      const categories = (c.data.menu_categories || []) as SkillCategory[]
      return c.go('or_ag_menu_confirm', { menu_categories: categories })
    }
    if (i.id.startsWith('cat:')) {
      const category = i.id.split(':')[1] as SkillCategory
      const current = (c.data.menu_categories || []) as SkillCategory[]
      if (!current.includes(category)) current.push(category)
      return c.go('or_ag_menu_category', { menu_categories: current })
    }
    return states.or_ag_menu_category.enter!(c)
  },
})

register('or_ag_menu_confirm', {
  async enter(c) {
    const details = c.data.menu_details || {}
    const actionType = c.data.menu_action_type
    const regions = c.data.menu_regions || []
    const categories = c.data.menu_categories || []

    await c.menu({
      text: `📋 *Confirm Menu Item*\n\n` +
        `*Title:* ${details.title}\n` +
        `*Description:* ${details.description || '—'}\n` +
        `*Action:* ${actionType} → ${details.actionValue || '—'}\n` +
        `*Icon:* ${details.icon || '—'}\n` +
        `*Order:* ${details.displayOrder || 0}\n` +
        `*Regions:* ${regions.length ? regions.join(', ') : 'All'}\n` +
        `*Categories:* ${categories.length ? categories.join(', ') : 'All'}`,
      options: [
        { id: 'confirm', title: '✅ Create' },
        { id: 'edit', title: '✏️ Edit' },
        { id: 'nav:or_ag_menu', title: '⬅️ Cancel' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_menu') return c.go('or_ag_menu')
    if (i.id === 'edit') return c.go('or_ag_menu_add')
    if (i.id !== 'confirm') return states.or_ag_menu_confirm.enter!(c)

    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const details = c.data.menu_details || {}
    await createAgencyMenuItem({
      agencyId,
      title: details.title,
      description: details.description,
      actionType: c.data.menu_action_type,
      actionValue: details.actionValue,
      icon: details.icon,
      displayOrder: parseInt(details.displayOrder || '0'),
      visibleRegions: c.data.menu_regions || [],
      visibleCategories: c.data.menu_categories || [],
    })

    await c.say('✅ Menu item created!')
    return c.go('or_ag_menu')
  },
})

// ─── Agency Document Templates ─────────────────────────────────────────
register('or_ag_templates', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const templates = await getAgencyDocumentTemplates(agencyId)

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Templates',
      text: `📄 *Document Templates*\n\nUpload template forms candidates can fill out. Templates auto-fill candidate data.`,
      button: 'Manage',
      options: [
        ...templates.slice(0, 9).map(t => ({
          id: 'template:' + t.id,
          title: `${t.template_name}`,
          desc: `${t.doc_type} • v${t.version} • ${t.is_mandatory ? 'Mandatory' : 'Optional'}`,
        })),
        { id: 'or_ag_template_add', title: '➕ Add Template' },
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

const TEMPLATE_FIELDS: FormField[] = [
  { key: 'docType', label: 'Doc Type', prompt: 'Document type key (e.g., medical, passport, police_clearance):', type: 'text' },
  { key: 'templateName', label: 'Template Name', prompt: 'Template name:', type: 'text' },
  { key: 'description', label: 'Description', prompt: 'Description (optional):', type: 'text' },
  { key: 'instructions', label: 'Instructions', prompt: 'Instructions for candidate (optional):', type: 'text' },
]

register('or_ag_template_add', {
  enter: c => startForm(c, {
    title: 'Add Template',
    fields: TEMPLATE_FIELDS,
    key: 'template_form',
    next: 'or_ag_template_fields',
  }),
})

register('or_ag_template_fields', {
  async enter(c) {
    await c.say(
      `📝 *Template Fields (JSON)*\n\n` +
      `Enter field definitions as JSON array. Example:\n\`\`\`json\n[\n  {"name": "clinic_name", "label": "Clinic Name", "type": "text", "required": true},\n  {"name": "exam_date", "label": "Exam Date", "type": "date", "required": true},\n  {"name": "result", "label": "Result", "type": "choice", "options": ["Fit", "Unfit"], "required": true}\n]\n\`\`\`\n\nTypes: text, number, date, choice, file`
    )
    c.data._opts = [{ id: 'skip', title: '⏭️ Skip (empty fields)' }]
    await c.save()
  },
  async on(c, i) {
    if (i.id === 'skip') return c.go('or_ag_template_confirm', { template_fields: [] })
    
    try {
      const fields = JSON.parse((i.text || '').trim())
      if (!Array.isArray(fields)) throw new Error('Not an array')
      return c.go('or_ag_template_confirm', { template_fields: fields })
    } catch {
      await c.say('❌ Invalid JSON. Try again or press Skip.')
      return states.or_ag_template_fields.enter!(c)
    }
  },
})

register('or_ag_template_confirm', {
  async enter(c) {
    const form = c.data.template_form || {}
    const fields = c.data.template_fields || []

    await c.menu({
      text: `📄 *Confirm Template*\n\n` +
        `*Doc Type:* ${form.docType}\n` +
        `*Name:* ${form.templateName}\n` +
        `*Fields:* ${fields.length} defined\n` +
        `*Mandatory:* ${form.isMandatory !== false ? 'Yes' : 'No'}`,
      options: [
        { id: 'confirm', title: '✅ Create' },
        { id: 'edit', title: '✏️ Edit' },
        { id: 'nav:or_ag_templates', title: '⬅️ Cancel' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_templates') return c.go('or_ag_templates')
    if (i.id === 'edit') return c.go('or_ag_template_add')
    if (i.id !== 'confirm') return states.or_ag_template_confirm.enter!(c)

    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const form = c.data.template_form || {}
    await createAgencyDocumentTemplate({
      agencyId,
      docType: form.docType,
      templateName: form.templateName,
      description: form.description,
      templateFields: c.data.template_fields || [],
      instructions: form.instructions,
      isMandatory: true,
    })
await c.say('✅ Template created!')
    return c.go('or_ag_templates')
  },
})

// ─── Agency Application Statuses ───────────────────────────────────────
register('or_ag_statuses', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const statuses = await getAgencyApplicationStatuses(agencyId)

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Statuses',
      text: `📊 *Custom Application Status Pipeline*\n\nDefine your agency's unique status flow. Candidates progress through these stages.`,
      button: 'Manage',
      options: [
        ...statuses.slice(0, 9).map(s => ({
          id: 'status:' + s.id,
          title: `${s.icon || '📍'} ${s.label}`,
          desc: `Key: ${s.status_key} • Order: ${s.display_order} ${s.is_terminal ? '• Terminal' : ''}`,
        })),
        { id: 'or_ag_status_add', title: '➕ Add Status' },
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

const STATUS_FIELDS: FormField[] = [
  { key: 'statusKey', label: 'Status Key', prompt: 'Unique key (e.g., medical_scheduled, visa_submitted):', type: 'text' },
  { key: 'label', label: 'Display Label', prompt: 'Display label (e.g., Medical Scheduled):', type: 'text' },
  { key: 'description', label: 'Description', prompt: 'Description (optional):', type: 'text' },
  { key: 'icon', label: 'Icon', prompt: 'Emoji icon (optional):', type: 'text' },
  { key: 'displayOrder', label: 'Order', prompt: 'Display order (number):', type: 'text' },
  { key: 'color', label: 'Color', prompt: 'Hex color (e.g., #3B82F6, optional):', type: 'text' },
]

register('or_ag_status_add', {
  enter: c => startForm(c, {
    title: 'Add Status',
    fields: STATUS_FIELDS,
    key: 'status_form',
    next: 'or_ag_status_options',
  }),
})

register('or_ag_status_options', {
  async enter(c) {
    await c.menu({
      title: 'Options',
      text: '⚙️ *Status Options*\n\nConfigure behavior:',
      options: [
        { id: 'opt:terminal_yes', title: '🏁 Terminal Status', desc: 'Final stage (Deployed/Rejected)' },
        { id: 'opt:terminal_no', title: '▶️ Intermediate', desc: 'Candidate can progress further' },
        { id: 'opt:notify_yes', title: '🔔 Notify Candidate', desc: 'Auto-notify on status change' },
        { id: 'opt:notify_no', title: '🔕 Silent', desc: 'No auto-notification' },
        { id: 'done', title: '✅ Done' },
        { id: 'nav:or_ag_status_add', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_status_add') return c.go('or_ag_status_add')
    if (i.id === 'done') return c.go('or_ag_status_confirm')
    if (i.id.startsWith('opt:')) {
      const opt = i.id.split(':')[1]
      if (opt === 'terminal_yes') c.data.status_is_terminal = true
      if (opt === 'terminal_no') c.data.status_is_terminal = false
      if (opt === 'notify_yes') c.data.status_notify = true
      if (opt === 'notify_no') c.data.status_notify = false
      return states.or_ag_status_options.enter!(c)
    }
    return states.or_ag_status_options.enter!(c)
  },
})

register('or_ag_status_confirm', {
  async enter(c) {
    const form = c.data.status_form || {}
    const isTerminal = c.data.status_is_terminal !== false
    const notifyCandidate = c.data.status_notify !== false

    await c.menu({
      text: `📊 *Confirm Status*\n\n` +
        `*Key:* ${form.statusKey}\n` +
        `*Label:* ${form.label}\n` +
        `*Order:* ${form.displayOrder || 0}\n` +
        `*Terminal:* ${isTerminal ? 'Yes' : 'No'}\n` +
        `*Notify:* ${notifyCandidate ? 'Yes' : 'No'}`,
      options: [
        { id: 'confirm', title: '✅ Create' },
        { id: 'edit', title: '✏️ Edit' },
        { id: 'nav:or_ag_statuses', title: '⬅️ Cancel' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_statuses') return c.go('or_ag_statuses')
    if (i.id === 'edit') return c.go('or_ag_status_add')
    if (i.id !== 'confirm') return states.or_ag_status_confirm.enter!(c)

    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const form = c.data.status_form || {}
    await createAgencyApplicationStatus({
      agencyId,
      statusKey: form.statusKey,
      label: form.label,
      description: form.description,
      icon: form.icon,
      displayOrder: parseInt(form.displayOrder || '0'),
      color: form.color,
      isTerminal: c.data.status_is_terminal !== false,
      notifyCandidate: c.data.status_notify !== false,
    })

    await c.say('✅ Status created!')
    return c.go('or_ag_statuses')
  },
})

// ─── Agency Applications Management ────────────────────────────────────
register('or_ag_apps', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const apps = await getAgencyApplications(agencyId)

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Applications',
      text: `📋 *Candidate Applications* (${apps.length} total)\n\nTap an application to manage:`,
      button: 'View',
      options: [
        ...apps.slice(0, 9).map(a => ({
          id: 'app:' + a.id,
          title: `${a.status_label || a.status_key} • ${a.full_name}`,
          desc: `Ref: ${a.ref_code} • ${a.region}/${a.skill_category}`,
        })),
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

register('or_ag_app_detail', {
  async enter(c) {
    const appId = c.data.app_id
    if (!appId) return c.go('or_ag_apps')

    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const app = await one(
      `SELECT aca.*, oc.* FROM agency_candidate_applications aca
       JOIN overseas_candidates oc ON oc.id = aca.candidate_id
       WHERE aca.id = $1 AND aca.agency_id = $2`,
      [appId, agencyId]
    )
    if (!app) return c.go('or_ag_apps')

    const statuses = await getAgencyApplicationStatuses(agencyId)
    const docs = await getCandidateDocuments(app.candidate_id)
    const messages = await getAgencyMessages(agencyId, app.candidate_id)

    await c.menu({
      title: 'Application',
      text: `📋 *Application Detail*\n\n` +
        `*Candidate:* ${app.full_name}\n` +
        `*Ref:* ${app.ref_code}\n` +
        `*Phone:* +${app.phone}\n` +
        `*Role:* ${app.preferred_role || '—'}\n` +
        `*Current Status:* ${app.status_label || app.status_key}\n` +
        `*Priority:* ${app.priority}\n` +
        `*Docs:* ${docs.length} uploaded\n` +
        `*Messages:* ${messages.length}`,
      options: [
        { id: 'app_status', title: '📊 Change Status', desc: 'Update application status' },
        { id: 'app_docs', title: '📄 Documents', desc: 'Review documents' },
        { id: 'app_messages', title: '💬 Messages', desc: 'Chat with candidate' },
        { id: 'app_notes', title: '📝 Notes', desc: 'Add internal notes' },
        { id: 'nav:or_ag_apps', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

register('or_ag_app_status', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const statuses = await getAgencyApplicationStatuses(agencyId)

    await c.menu({
      title: 'Change Status',
      text: `📊 *Select New Status*\n\nCurrent application: ${c.data.app_id}`,
      options: [
        ...statuses.map(s => ({
          id: 'set_status:' + s.status_key,
          title: `${s.icon || '📍'} ${s.label}`,
          desc: s.is_terminal ? '⚠️ Terminal' : 'Continue',
        })),
        { id: 'nav:or_ag_app_detail', title: '⬅️ Back', desc: 'Go back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_app_detail') return c.go('or_ag_app_detail', { app_id: c.data.app_id })
    if (!i.id?.startsWith('set_status:')) return states.or_ag_app_status.enter!(c)

    const statusKey = i.id.split(':')[1]
    
    // Fetch candidate again for agency_id
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate || !candidate.agency_id) return c.go('or_start')

    const status = await getAgencyApplicationStatus(candidate.agency_id, statusKey)
    if (!status) return states.or_ag_app_status.enter!(c)

    await updateAgencyApplication(c.data.app_id, { status_key: statusKey, status_label: status.label })

    // Notify candidate if configured
    if (status.notify_candidate) {
      const app = await one('SELECT * FROM agency_candidate_applications WHERE id = $1', [c.data.app_id])
      if (app) {
        const cand = await getCandidateById(app.candidate_id)
        if (cand) {
          await push(cand.phone,
            `📋 *Application Status Update*\n\nYour application status has been updated to: *${status.label}*\n\nRef: ${cand.ref_code}`,
            [{ id: 'or:progress', title: '📊 View Progress' }, { id: 'nav:menu', title: '🏠 Menu' }]
          )
        }
      }
    }

    await c.say(`✅ Status updated to *${status.label}*`)
    return c.go('or_ag_app_detail', { app_id: c.data.app_id })
  },
})

// ─── Agency Notifications ──────────────────────────────────────────────
register('or_ag_notifs', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const notifications = await getAgencyNotifications(agencyId, { limit: 20 })

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Notifications',
      text: `🔔 *Notifications* (${notifications.length})\n\nUnread shown first.`,
      options: [
        ...notifications.slice(0, 9).map(n => ({
          id: 'notif:' + n.id,
          title: `${n.read_at ? '✅' : '🔴'} ${n.title}`,
          desc: n.message?.substring(0, 60) || n.type,
        })),
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

// ─── Agency-Candidate Messaging ────────────────────────────────────────
register('or_ag_messages', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    if (!agencyId) return c.go('or_start')

    const apps = await getAgencyApplications(agencyId)

    const backTarget = c.conv.state === 'or_agency_portal' ? 'or_agency_portal' : 'or_agency_dashboard'
    await c.menu({
      title: 'Messages',
      text: `💬 *Candidate Messages*\n\nSelect a candidate to chat:`,
      options: [
        ...apps.slice(0, 9).map(a => ({
          id: 'msg_cand:' + a.candidate_id,
          title: `${a.full_name} (${a.ref_code})`,
          desc: `${a.status_label || a.status_key}`,
        })),
        { id: 'nav:' + backTarget, title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
})

register('or_ag_chat', {
  async enter(c) {
    const agencyId = await getAgencyIdFromContext(c)
    const candId = c.data.candidate_id
    if (!agencyId || !candId) return c.go('or_start')

    const cand = await getCandidateById(candId)
    const messages = await getAgencyMessages(agencyId, candId)

    let text = `💬 *Chat with ${cand?.full_name || 'Candidate'} (${cand?.ref_code})*\n\n`
    for (const m of messages.slice(-10)) {
      const time = new Date(m.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
      const prefix = m.sender_type === 'agency' ? '🏢' : m.sender_type === 'candidate' ? '👤' : '⚙️'
      text += `${prefix} ${time}: ${m.message}\n`
    }

    await c.say(text)
    await c.menu({
      text: 'Send a message:',
      options: [
        { id: 'send_msg', title: '✏️ Send Message' },
        { id: 'nav:or_ag_messages', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_ag_messages') return c.go('or_ag_messages')
    if (i.id === 'send_msg') {
      c.data._opts = []; await c.save()
      return c.wa.text(c.jid, 'Type your message to the candidate:')
    }
    return states.or_ag_chat.enter!(c)
  },
})

// ─── Sub-Flow B: Document Processing ───────────────────────────────────
register('or_docs_checklist', {
  async enter(c) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) {
      await c.say('You need to register first via *Agency Registration*.')
      return c.go('or_region')
    }

    const docs = await getCandidateDocuments(candidate.id)
    const requirements = await getDocumentRequirements(candidate.skill_category, candidate.region)
    const text = formatDocumentChecklist(candidate, docs, requirements)

    const docOpts = requirements
      .filter(r => r.is_mandatory || docs.some(d => d.doc_type === r.doc_type))
      .map(r => {
        const doc = docs.find(d => d.doc_type === r.doc_type)
        const status = doc ? (doc.status === 'verified' ? '✅' : doc.status === 'under_review' ? '⏳' : '📤') : '❌'
        return { id: 'doc:' + r.doc_type, title: `${status} ${r.label}`, desc: r.description || '' }
      })

    await c.menu({
      title: 'Documents',
      text,
      button: 'Upload Document',
      section: 'Document Checklist',
      options: [
        ...docOpts.slice(0, 9),
        { id: 'or_doc_assist', title: '🆘 Request Doc Assistance' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_start') return c.go('or_start')
    if (i.id === 'or_doc_assist') return c.go('or_doc_assist')
    if (i.id?.startsWith('doc:')) {
      const docType = i.id.split(':')[1]
      c.data.or_upload_type = docType
      return c.go('or_doc_upload')
    }
    return states.or_docs_checklist.enter!(c)
  },
})

register('or_doc_upload', {
  async enter(c) {
    const typeLabel = DOC_TYPES[c.data.or_upload_type as keyof typeof DOC_TYPES] || c.data.or_upload_type
    
    // Check if agency has template for this doc type
    const candidate = await getCandidateByUserId(c.user.id)
    let templateNote = ''
    if (candidate?.agency_id) {
      const templates = await getAgencyDocumentTemplates(candidate.agency_id, c.data.or_upload_type)
      if (templates.length) {
        templateNote = `\n\n📋 *Template available:* ${templates[0].template_name}`
      }
    }
    
    await c.say(`📤 *Upload: ${typeLabel}*${templateNote}\n\nSend the document as an *image* or *PDF* (max 10MB).`)
    c.data._opts = [{ id: 'cancel', title: '✖️ Cancel' }]
    await c.save()
  },
  async on(c, i) {
    if (i.id === 'cancel') return c.go('or_docs_checklist')
    return
  },
})

register('or_doc_assist', {
  async enter(c) {
    await c.menu({
      title: 'Assistance',
      text: '🆘 *Request Document Assistance*\n\nWe can help you book or process:',
      options: [
        { id: 'assist:medical', title: '🏥 Medical (Wafid/GAMCA)', desc: 'Book approved clinic appointment' },
        { id: 'assist:police', title: '👮 Police Clearance', desc: 'CID/Interpol certificate processing' },
        { id: 'assist:passport', title: '📖 Passport Application', desc: 'New or renewal support' },
        { id: 'assist:moglsd', title: '📝 MoGLSD Forms', desc: 'Vetting & consent forms' },
        { id: 'nav:or_docs_checklist', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_docs_checklist') return c.go('or_docs_checklist')
    if (!i.id?.startsWith('assist:')) return states.or_doc_assist.enter!(c)
    
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) return c.go('or_start')
    
    const assistType = i.id.split(':')[1]
    await c.say(`✅ Assistance request logged for *${assistType}*. Our team will contact you within 24 hours to help.`)
    return c.go('or_docs_checklist')
  },
})

// ─── Sub-Flow C: Payments & Receipts ───────────────────────────────────
register('or_payments', {
  async enter(c) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) {
      await c.say('You need to register first via *Agency Registration*.')
      return c.go('or_region')
    }

    const payments = await getCandidatePayments(candidate.id)
    const text = formatPaymentBreakdown(payments)

    await c.menu({
      title: 'Payments',
      text,
      options: [
        { id: 'or_pay_new', title: '💳 Make a Payment' },
        { id: 'or_receipts', title: '🧾 View Receipts' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_start') return c.go('or_start')
    if (i.id === 'or_pay_new') return c.go('or_pay_select')
    if (i.id === 'or_receipts') return c.go('or_receipts')
    return states.or_payments.enter!(c)
  },
})

register('or_pay_select', {
  async enter(c) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) return c.go('or_payments')

    const payments = await getCandidatePayments(candidate.id)
    const pendingItems = payments.filter(p => p.status === 'pending')

    if (!pendingItems.length) {
      await c.say('No pending payments at the moment.')
      return c.go('or_payments')
    }

    await c.menu({
      title: 'Pay Items',
      text: 'Select an item to pay:',
      button: 'Choose Item',
      options: [
        ...pendingItems.map(p => ({
          id: 'pay:' + p.id,
          title: `${p.description || p.item_type} — ${p.amount_ugx.toLocaleString()} UGX`,
          desc: p.item_type,
        })),
        { id: 'nav:or_payments', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_payments') return c.go('or_payments')
    if (!i.id?.startsWith('pay:')) return states.or_pay_select.enter!(c)
    
    const paymentId = i.id.split(':')[1]
    const payment = await one('SELECT * FROM overseas_payments WHERE id = $1', [paymentId])
    if (!payment) return c.go('or_pay_select')

    c.data.or_payment_id = paymentId
    return c.go('or_pay_method')
  },
})

register('or_pay_method', {
  async enter(c) {
    await c.menu({
      title: 'Payment',
      text: `💳 *Mobile Money Payment*\n\nUse your WhatsApp number (*+${c.user.phone}*) or enter a different MTN/Airtel number?`,
      options: [
        { id: 'same', title: 'Use this number' },
        { id: 'other', title: 'Another number' },
        { id: 'nav:or_pay_select', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_pay_select') return c.go('or_pay_select')
    if (i.id === 'same') return chargeOverseasPayment(c, c.user.phone)
    if (i.id === 'other') {
      c.data._opts = []; await c.save()
      return c.wa.text(c.jid, 'Send the *MTN or Airtel number* to charge (e.g., 0772123456)')
    }
    return states.or_pay_method.enter!(c)
  },
})

async function chargeOverseasPayment(c: Ctx, number: string) {
  const msisdn = normalizeMsisdn(number)
  if (!msisdn) {
    await c.say('Invalid Ugandan MTN/Airtel number. Try again (e.g., 0772123456).')
    return
  }

  const paymentId = c.data.or_payment_id
  const payment = await one('SELECT * FROM overseas_payments WHERE id = $1', [paymentId])
  if (!payment) return c.go('or_payments')

  try {
    await startPayment({
      userId: c.user.id,
      phone: c.user.phone,
      sessionId: c.sessionId,
      msisdn,
      purpose: 'profile_subscription',
      refId: paymentId,
      amount: payment.amount_ugx,
    })
  } catch (e: any) {
    await c.say(`❌ Could not start payment: ${e.message}`)
    return c.go('or_payments')
  }

  await c.say(`📲 Check your phone for the Mobile Money prompt on *+${msisdn}* and enter your PIN to approve *${payment.amount_ugx.toLocaleString()} UGX*. I will confirm here once it goes through.`)
  c.data.or_payment_id = null
  c.conv.state = 'or_payments'
  await c.save()
}

register('or_receipts', {
  async enter(c) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) return c.go('or_start')

    const payments = await getCandidatePayments(candidate.id)
    const paid = payments.filter(p => p.status === 'success')

    if (!paid.length) {
      await c.say('No receipts yet.')
      return c.go('or_payments')
    }

    let text = '*🧾 Payment Receipts*\n\n'
    for (const p of paid) {
      text += `*Ref:* ${candidate.ref_code}\n`
      text += `*Item:* ${p.description || p.item_type}\n`
      text += `*Amount:* ${p.amount_ugx.toLocaleString()} UGX\n`
      text += `*Date:* ${new Date(p.paid_at!).toLocaleDateString('en-GB')}\n`
      text += `*Provider Ref:* ${p.provider_ref || '—'}\n\n`
    }
    await c.say(text)
    return c.go('or_payments')
  },
})

// ─── Sub-Flow D: Application Progress ──────────────────────────────────
register('or_progress', {
  async enter(c) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (!candidate) {
      await c.say('You need to register first via *Agency Registration*.')
      return c.go('or_region')
    }

    const summary = await getCandidateProgressSummary(candidate)
    await c.say(summary)

    // If agency has custom statuses, show those too
    if (candidate.agency_id) {
      const app = await getCandidateAgencyApplication(candidate.id)
      if (app) {
        const statuses = await getAgencyApplicationStatuses(candidate.agency_id)
        const currentStatus = statuses.find(s => s.status_key === app.status_key)
        if (currentStatus) {
          await c.say(`\n📋 *Agency Pipeline Status:*\n${currentStatus.icon || '📍'} *${currentStatus.label}*\n${currentStatus.description || ''}`)
        }
      }
    }

    await c.menu({
      text: 'What would you like to do?',
      options: [
        { id: 'or_docs_checklist', title: '📄 Documents' },
        { id: 'or_payments', title: '💳 Payments' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
})

// ─── Sub-Flow E: Support & Verification ────────────────────────────────
register('or_support', {
  async enter(c) {
    await c.menu({
      title: 'Support',
      text: '🆘 *Support & Verification*\n\nHow can we help?',
      options: [
        { id: 'or_verify', title: '🔍 Verify Agency License', desc: 'Check EEMIS license status' },
        { id: 'or_escalate', title: '📞 Escalate to Human Agent', desc: 'Speak with support team' },
        { id: 'or_faq', title: '❓ FAQs', desc: 'Common questions answered' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_start') return c.go('or_start')
    if (i.id === 'or_verify') return c.go('or_verify')
    if (i.id === 'or_escalate') return c.go('or_escalate')
    if (i.id === 'or_faq') return c.go('or_faq')
    return states.or_support.enter!(c)
  },
})

register('or_verify', {
  async enter(c) {
    const agencies = await getActiveAgencies()
    if (!agencies.length) {
      await c.say('No licensed agencies in the system.')
      return c.go('or_support')
    }

    await c.menu({
      title: 'Verify',
      text: 'Select an agency to verify their EEMIS license:',
      button: 'Choose Agency',
      options: [
        ...agencies.slice(0, 9).map(a => ({
          id: 'verify:' + a.id,
          title: a.name,
          desc: `License: ${a.eemis_license_no} • Exp: ${new Date(a.license_expiry).toLocaleDateString('en-GB')}`,
        })),
        { id: 'nav:or_support', title: '⬅️ Back' },
        { id: 'nav:or_start', title: '🏠 Main Menu' }
      ],
    })
  },
  async on(c, i) {
    if (i.id === 'nav:or_support') return c.go('or_support')
    if (!i.id?.startsWith('verify:')) return states.or_verify.enter!(c)

    const agencyId = i.id.split(':')[1]
    const agency = await getActiveAgencies().then(list => list.find(a => a.id === agencyId))
    if (!agency) return c.go('or_verify')

    const status = new Date(agency.license_expiry) > new Date() ? '✅ ACTIVE' : '❌ EXPIRED'
    await c.say(
      `🔍 *Agency License Verification*\n\n` +
      `*Agency:* ${agency.name}\n` +
      `*EEMIS License:* ${agency.eemis_license_no}\n` +
      `*Status:* ${status}\n` +
      `*Expiry:* ${new Date(agency.license_expiry).toLocaleDateString('en-GB')}\n` +
      `*Regions:* ${agency.regions.join(', ')}\n` +
      `*Categories:* ${agency.categories.join(', ')}\n` +
      `*Target Countries:* ${agency.target_countries.join(', ')}\n` +
      `*Contact:* ${agency.contact_phone || '—'} | ${agency.contact_email || '—'}`
    )
    return c.go('or_verify')
  },
})

register('or_escalate', {
  async enter(c) {
    await c.say(
      `📞 *Escalation to Human Agent*\n\n` +
      `Your request has been logged. A support agent will contact you on this WhatsApp number within *2 hours* during business hours (Mon-Fri, 8am-5pm EAT).\n\n` +
      `For urgent matters, call: *+256 700 000 000* or email: *support@joblink.ug*`
    )
    await c.menu({
      text: 'Is there anything else?',
      options: [
        { id: 'nav:or_support', title: '⬅️ Back to Support' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
})

register('or_faq', {
  async enter(c) {
    await c.say(
      `❓ *Frequently Asked Questions*\n\n` +
      `*Q: How long does the process take?*\n` +
      `A: Typically 4-12 weeks depending on the country, role, and document readiness.\n\n` +
      `*Q: What are the costs?*\n` +
      `A: Costs vary by agency and destination. Typical items: medical (UGX 300k-600k), police clearance (UGX 100k-200k), visa fees, agency facilitation. All fees are disclosed upfront.\n\n` +
      `*Q: Can I apply without a passport?*\n` +
      `A: You can register, but a valid passport is mandatory before visa processing.\n\n` +
      `*Q: Is my money safe?*\n` +
      `A: All payments go through licensed Mobile Money (MTN/Airtel). You receive instant receipts. Never pay cash to individuals.\n\n` +
      `*Q: What if an agency asks for extra money?*\n` +
      `A: Report it immediately via *Support → Escalate*. Licensed agencies must follow MoGLSD fee guidelines.`
    )
    await c.menu({
      text: 'More help?',
      options: [
        { id: 'nav:or_support', title: '⬅️ Back to Support' },
        { id: 'nav:or_start', title: '🏠 Main Menu' },
      ],
    })
  },
})

// ─── Global Media Handler for Document Uploads ─────────────────────────
onGlobal('media', async (c, [type, mediaId]) => {
  if (!c.data.or_upload_type) return
  
  const candidate = await getCandidateByUserId(c.user.id)
  if (!candidate) return

  try {
    const mockUrl = `https://storage.example.com/or/${candidate.id}/${Date.now()}.${type === 'image' ? 'jpg' : 'pdf'}`
    
    // Check for agency template
    let templateId: string | undefined
    if (candidate.agency_id) {
      const templates = await getAgencyDocumentTemplates(candidate.agency_id, c.data.or_upload_type)
      if (templates.length) templateId = templates[0].id
    }
    
    await createDocumentUpload({
      candidateId: candidate.id,
      docType: c.data.or_upload_type,
      fileUrl: mockUrl,
      fileName: `${c.data.or_upload_type}.${type === 'image' ? 'jpg' : 'pdf'}`,
      mimeType: type === 'image' ? 'image/jpeg' : 'application/pdf',
      agencyTemplateId: templateId,
    })
    
    await c.say(`✅ Document uploaded! Status: *Under Review*.${templateId ? '\n\n📋 Using agency template.' : ''}\n\nYou'll be notified once verified.`)
    c.data.or_upload_type = null
    await c.go('or_docs_checklist')
  } catch (e: any) {
    await c.say(`❌ Upload failed: ${e.message}`)
  }
})

// ─── Handle incoming text messages for agency chat ─────────────────────
onGlobal('text', async (c, [text]) => {
  // Check if we're in agency chat mode
  if (c.data.candidate_id && c.data._awaiting_message) {
    const candidate = await getCandidateByUserId(c.user.id)
    if (candidate?.agency_id) {
      await sendAgencyMessage({
        agencyId: candidate.agency_id,
        candidateId: c.data.candidate_id,
        senderType: 'agency',
        senderId: candidate.id,
        message: text,
        messageType: 'text',
      })
      
      // Notify candidate
      const cand = await getCandidateById(c.data.candidate_id)
      if (cand) {
        await push(cand.phone,
          `💬 *New Message from Agency*\n\n${text}`,
          [{ id: 'or:messages', title: '💬 View Messages' }, { id: 'nav:menu', title: '🏠 Menu' }]
        )
      }
      
      c.data._awaiting_message = false
      await c.say('✅ Message sent!')
      return c.go('or_ag_chat')
    }
  }
  
  // Check for pay method "other" number input
  if (c.conv.state === 'or_pay_method' && c.data._awaiting_other_number) {
    return chargeOverseasPayment(c, text.trim())
  }
})