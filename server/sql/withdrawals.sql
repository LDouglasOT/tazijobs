CREATE TABLE IF NOT EXISTS withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amount int NOT NULL,
  currency text NOT NULL DEFAULT 'UGX',
  method text NOT NULL,              -- mobile_money|bank_transfer
  account text NOT NULL,             -- phone number or bank account
  status text NOT NULL DEFAULT 'pending',  -- pending|completed|failed
  reference text,                    -- external reference from payment provider
  notes text,
  created_at timestamptz DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS withdrawals_status_idx ON withdrawals(status, created_at);