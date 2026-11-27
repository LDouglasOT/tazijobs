-- TAZIJOBS PIPELINE: field operators, per-job apply fees, skill levels, document requirements

CREATE TABLE IF NOT EXISTS field_operators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  phone text UNIQUE NOT NULL,
  name text NOT NULL,
  region text,
  status text NOT NULL DEFAULT 'active',        -- active|suspended
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS field_operators_user_idx ON field_operators(user_id);

-- Jobs: application fee, skill level, field operator, limited preview, required documents
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS application_fee int NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS skill_level text NOT NULL DEFAULT 'skilled';   -- skilled|unskilled
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS field_operator_id uuid REFERENCES field_operators(id) ON DELETE SET NULL;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS preview_summary text;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS required_documents jsonb NOT NULL DEFAULT '[]'; -- [{key,label,description}]

-- A seeker's paid unlock + submitted documents for one job
CREATE TABLE IF NOT EXISTS application_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  doc_key text NOT NULL,
  doc_label text NOT NULL,
  file_name text,
  file_path text,                                -- local uploads path (dashboard or whatsapp media)
  note text,
  status text NOT NULL DEFAULT 'submitted',      -- submitted|verified|rejected
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_documents_app_idx ON application_documents(application_id);

-- Track per-application fee payment + unlock
ALTER TABLE applications ADD COLUMN IF NOT EXISTS fee_paid boolean NOT NULL DEFAULT false;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS unlocked_at timestamptz;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS documents_complete boolean NOT NULL DEFAULT false;

-- New runtime settings (admin editable)
INSERT INTO settings(key, value) VALUES
  ('default_apply_fee', '0'::jsonb),
  ('operator_commission_enabled', 'false'::jsonb),
  ('admin_callback_numbers', '""'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Callback requests: a seeker asks for a call; logged against the job's field operator and pushed to admins
CREATE TABLE IF NOT EXISTS callback_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  phone text NOT NULL,
  name text,
  job_id uuid REFERENCES jobs(id) ON DELETE SET NULL,
  operator_id uuid REFERENCES field_operators(id) ON DELETE SET NULL,
  message text,
  status text NOT NULL DEFAULT 'pending',      -- pending|contacted|done
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS callback_requests_operator_idx ON callback_requests(operator_id);
CREATE INDEX IF NOT EXISTS callback_requests_created_idx ON callback_requests(created_at DESC);

-- Field subscriptions: any user can subscribe to fields and get notified when jobs are posted (no profile required)
CREATE TABLE IF NOT EXISTS field_subscriptions (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  category_ids int[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz DEFAULT now()
);