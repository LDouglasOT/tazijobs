
CREATE TABLE IF NOT EXISTS admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  name text,
  password_hash text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- WhatsApp numbers linked from the dashboard (one Baileys session each)
CREATE TABLE IF NOT EXISTS wa_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  phone text,
  status text NOT NULL DEFAULT 'created',   -- created|qr|pairing|connecting|connected|reconnecting|logged_out
  is_active boolean NOT NULL DEFAULT true,
  connected_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text UNIQUE NOT NULL,
  name text,
  active_role text,                          -- employer|seeker
  opted_out boolean NOT NULL DEFAULT false,
  banned boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  last_seen_at timestamptz DEFAULT now()
);

-- Fields and sub-fields, any depth (parent_id = NULL -> top-level field)
CREATE TABLE IF NOT EXISTS categories (
  id serial PRIMARY KEY,
  parent_id int REFERENCES categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  emoji text,
  position int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS categories_parent_idx ON categories(parent_id);

-- Extra questions asked when posting a job. category_id NULL = asked for every job;
-- otherwise asked for that field/sub-field and everything beneath it.
CREATE TABLE IF NOT EXISTS form_fields (
  id serial PRIMARY KEY,
  category_id int REFERENCES categories(id) ON DELETE CASCADE,
  key text NOT NULL,
  label text NOT NULL,
  prompt text,
  type text NOT NULL DEFAULT 'text',         -- text|number|choice|multichoice|date
  options jsonb NOT NULL DEFAULT '[]',
  required boolean NOT NULL DEFAULT true,
  position int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  category_id int REFERENCES categories(id) ON DELETE SET NULL,
  location text,
  website text,
  email text,
  verified boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS seeker_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  headline text,
  location text,
  experience_years int DEFAULT 0,
  education text,
  skills text,
  expected_salary text,
  bio text,
  category_ids int[] NOT NULL DEFAULT '{}',
  alerts_enabled boolean NOT NULL DEFAULT false,
  alert_category_ids int[] NOT NULL DEFAULT '{}',
  is_visible boolean NOT NULL DEFAULT true,
  subscription_expires_at timestamptz,       -- profile is searchable + can apply while this is in the future
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS seeker_cats_idx ON seeker_profiles USING gin(category_ids);

CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_no serial UNIQUE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category_id int REFERENCES categories(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  location text,
  job_type text,
  salary text,
  deadline date,
  extra jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft',      -- draft|awaiting_payment|pending|active|closed|rejected|expired
  featured boolean NOT NULL DEFAULT false,
  views int NOT NULL DEFAULT 0,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_status_idx ON jobs(status, category_id);

CREATE TABLE IF NOT EXISTS applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  seeker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note text,
  status text NOT NULL DEFAULT 'applied',    -- applied|shortlisted|rejected|hired
  created_at timestamptz DEFAULT now(),
  UNIQUE (job_id, seeker_id)
);

CREATE TABLE IF NOT EXISTS invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  employer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seeker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message text,
  status text NOT NULL DEFAULT 'pending',    -- pending|accepted|declined
  created_at timestamptz DEFAULT now(),
  UNIQUE (job_id, seeker_id)
);

CREATE TABLE IF NOT EXISTS saved_jobs (
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS job_reports (
  id serial PRIMARY KEY,
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL,                     -- profile_subscription|job_posting
  ref_id text,                               -- job id for job_posting
  session_id uuid,
  amount int NOT NULL,
  currency text NOT NULL DEFAULT 'UGX',
  msisdn text NOT NULL,
  provider_ref text,
  status text NOT NULL DEFAULT 'pending',    -- pending|success|failed
  raw jsonb,
  created_at timestamptz DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS payments_status_idx ON payments(status, created_at);

CREATE TABLE IF NOT EXISTS conversations (
  session_id uuid NOT NULL,
  jid text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'start',
  data jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (session_id, jid)
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS broadcasts (
  id serial PRIMARY KEY,
  audience text NOT NULL,
  message text NOT NULL,
  recipients int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);
