-- Overseas Recruitment Module Schema (Enhanced) - Part 2: ALTER TABLE & New Indexes
-- Run this AFTER part 1

-- Add new columns to existing tables (idempotent)
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS wa_session_id uuid REFERENCES wa_sessions(id) ON DELETE SET NULL;
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS wa_verified_at timestamptz;
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS menu_config jsonb NOT NULL DEFAULT '{}';
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS default_menu text NOT NULL DEFAULT 'auto';
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS auto_assign_candidates boolean NOT NULL DEFAULT true;
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS notify_on_registration boolean NOT NULL DEFAULT true;
ALTER TABLE recruitment_agencies ADD COLUMN IF NOT EXISTS working_hours jsonb;

ALTER TABLE overseas_candidates ADD COLUMN IF NOT EXISTS preferred_agency_id uuid REFERENCES recruitment_agencies(id) ON DELETE SET NULL;
ALTER TABLE overseas_candidates ADD COLUMN IF NOT EXISTS agency_notes text;
ALTER TABLE overseas_candidates ADD COLUMN IF NOT EXISTS custom_status_key text;
ALTER TABLE overseas_candidates ADD COLUMN IF NOT EXISTS last_agency_contact timestamptz;
ALTER TABLE overseas_candidates ADD COLUMN IF NOT EXISTS agency_application_id uuid REFERENCES agency_candidate_applications(id) ON DELETE SET NULL;

ALTER TABLE candidate_documents ADD COLUMN IF NOT EXISTS agency_template_id uuid REFERENCES agency_document_templates(id) ON DELETE SET NULL;
ALTER TABLE candidate_documents ADD COLUMN IF NOT EXISTS filled_data jsonb;

-- Create indexes for new columns
CREATE INDEX IF NOT EXISTS recruitment_agencies_wa_session_idx ON recruitment_agencies(wa_session_id);
CREATE INDEX IF NOT EXISTS overseas_candidates_preferred_agency_idx ON overseas_candidates(preferred_agency_id);
CREATE INDEX IF NOT EXISTS overseas_candidates_custom_status_idx ON overseas_candidates(custom_status_key);
CREATE INDEX IF NOT EXISTS candidate_docs_agency_template_idx ON candidate_documents(agency_template_id);