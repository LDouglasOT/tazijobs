-- Overseas Recruitment Module Schema (Enhanced) - Part 1: Tables & Columns

-- Licensed recruitment agencies (MoGLSD/EEMIS registered)
CREATE TABLE IF NOT EXISTS recruitment_agencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  eemis_license_no text UNIQUE NOT NULL,
  license_expiry date NOT NULL,
  regions text[] NOT NULL DEFAULT '{}',           -- e.g., ['gulf', 'western']
  categories text[] NOT NULL DEFAULT '{}',        -- e.g., ['skilled', 'general']
  target_countries text[] NOT NULL DEFAULT '{}',  -- e.g., ['Qatar', 'UAE', 'UK', 'Canada']
  contact_phone text,
  contact_email text,
  office_address text,
  is_active boolean NOT NULL DEFAULT true,
  
  -- Agency WhatsApp integration
  wa_session_id uuid REFERENCES wa_sessions(id) ON DELETE SET NULL,  -- linked WhatsApp number
  wa_verified_at timestamptz,                     -- when agency verified their number
  
  -- Agency menu configuration
  menu_config jsonb NOT NULL DEFAULT '{}',        -- dynamic menu structure
  default_menu text NOT NULL DEFAULT 'auto',      -- 'auto' | 'gulf' | 'western' | 'both'
  
  -- Agency settings
  auto_assign_candidates boolean NOT NULL DEFAULT true,  -- auto-assign based on region/category
  notify_on_registration boolean NOT NULL DEFAULT true,  -- notify agency on new candidate
  working_hours jsonb,                            -- e.g., {"start": "08:00", "end": "17:00", "timezone": "Africa/Kampala", "days": [1,2,3,4,5]}
  
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recruitment_agencies_active_idx ON recruitment_agencies(is_active);
CREATE INDEX IF NOT EXISTS recruitment_agencies_regions_idx ON recruitment_agencies USING gin(regions);
CREATE INDEX IF NOT EXISTS recruitment_agencies_categories_idx ON recruitment_agencies USING gin(categories);

-- Agency menu items (dynamic per agency)
CREATE TABLE IF NOT EXISTS agency_menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES agency_menu_items(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  action_type text NOT NULL,                      -- 'flow' | 'link' | 'form' | 'status' | 'documents' | 'payments' | 'support'
  action_value text,                              -- flow name, URL, form key, etc.
  icon text,
  display_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  visible_regions text[] DEFAULT '{}',            -- empty = all regions
  visible_categories text[] DEFAULT '{}',         -- empty = all categories
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agency_menu_items_agency_idx ON agency_menu_items(agency_id);
CREATE INDEX IF NOT EXISTS agency_menu_items_parent_idx ON agency_menu_items(parent_id);

-- Agency document templates (agencies upload templates for candidates to fill)
CREATE TABLE IF NOT EXISTS agency_document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  doc_type text NOT NULL,                         -- matches candidate_documents.doc_type
  template_name text NOT NULL,
  description text,
  template_file_url text,                         -- PDF/Word template file
  template_fields jsonb NOT NULL DEFAULT '[]',    -- form fields definition for digital filling
  instructions text,                              -- filling instructions
  is_mandatory boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agency_doc_templates_agency_idx ON agency_document_templates(agency_id);
CREATE INDEX IF NOT EXISTS agency_doc_templates_type_idx ON agency_document_templates(doc_type);

-- Agency-defined application statuses (custom pipeline per agency)
CREATE TABLE IF NOT EXISTS agency_application_statuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  status_key text NOT NULL,                       -- unique key for this agency
  label text NOT NULL,
  description text,
  icon text,
  display_order int NOT NULL DEFAULT 0,
  color text,                                     -- hex color for UI
  is_terminal boolean NOT NULL DEFAULT false,     -- final status (hired, rejected, deployed)
  notify_candidate boolean NOT NULL DEFAULT true, -- send WhatsApp notification
  notification_template text,                     -- custom notification message
  requires_document text[],                       -- doc types required before this status
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS agency_statuses_unique ON agency_application_statuses(agency_id, status_key);
CREATE INDEX IF NOT EXISTS agency_statuses_agency_idx ON agency_application_statuses(agency_id);

-- Candidate applications to agencies (tracks candidate-agency relationship)
CREATE TABLE IF NOT EXISTS agency_candidate_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id uuid NOT NULL REFERENCES overseas_candidates(id) ON DELETE CASCADE,
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  status_key text NOT NULL,                       -- references agency_application_statuses.status_key
  status_label text,                              -- denormalized for display
  applied_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  notes text,
  assigned_recruiter text,                        -- agency staff member handling this
  priority text DEFAULT 'normal',                 -- 'low' | 'normal' | 'high' | 'urgent'
  UNIQUE(candidate_id, agency_id)
);
CREATE INDEX IF NOT EXISTS agency_apps_candidate_idx ON agency_candidate_applications(candidate_id);
CREATE INDEX IF NOT EXISTS agency_apps_agency_idx ON agency_candidate_applications(agency_id);
CREATE INDEX IF NOT EXISTS agency_apps_status_idx ON agency_candidate_applications(status_key);

-- Agency notifications (in-app + WhatsApp)
CREATE TABLE IF NOT EXISTS agency_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  candidate_id uuid REFERENCES overseas_candidates(id) ON DELETE SET NULL,
  type text NOT NULL,                             -- 'new_candidate' | 'document_uploaded' | 'status_change' | 'payment' | 'message' | 'system'
  title text NOT NULL,
  message text,
  data jsonb,                                     -- additional context
  read_at timestamptz,
  sent_whatsapp boolean NOT NULL DEFAULT false,
  whatsapp_sent_at timestamptz,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agency_notifications_agency_idx ON agency_notifications(agency_id);
CREATE INDEX IF NOT EXISTS agency_notifications_candidate_idx ON agency_notifications(candidate_id);
CREATE INDEX IF NOT EXISTS agency_notifications_unread_idx ON agency_notifications(agency_id, read_at) WHERE read_at IS NULL;

-- Agency-candidate messages (direct communication)
CREATE TABLE IF NOT EXISTS agency_candidate_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES recruitment_agencies(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES overseas_candidates(id) ON DELETE CASCADE,
  sender_type text NOT NULL,                      -- 'agency' | 'candidate' | 'system'
  sender_id uuid,                                 -- agency user id or candidate user id
  message text NOT NULL,
  message_type text NOT NULL DEFAULT 'text',      -- 'text' | 'document' | 'status_update' | 'payment_request'
  attachments jsonb,                              -- file URLs
  read_at timestamptz,
  sent_whatsapp boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agency_messages_agency_idx ON agency_candidate_messages(agency_id);
CREATE INDEX IF NOT EXISTS agency_messages_candidate_idx ON agency_candidate_messages(candidate_id);
CREATE INDEX IF NOT EXISTS agency_messages_unread_idx ON agency_candidate_messages(candidate_id, read_at) WHERE read_at IS NULL AND sender_type = 'agency';

-- Document checklist definition (what documents are required per skill category/region)
CREATE TABLE IF NOT EXISTS overseas_doc_requirements (
  id serial PRIMARY KEY,
  skill_category text NOT NULL,                   -- 'skilled' | 'general'
  region text NOT NULL,                           -- 'gulf' | 'western' | 'both'
  doc_type text NOT NULL,                         -- matches candidate_documents.doc_type
  label text NOT NULL,
  description text,
  is_mandatory boolean NOT NULL DEFAULT true,
  display_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS overseas_doc_req_unique ON overseas_doc_requirements(skill_category, region, doc_type);