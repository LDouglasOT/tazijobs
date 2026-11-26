-- Add role-based admin support for company/agency admins

-- Add role column to admins table
ALTER TABLE admins 
ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'super_admin',
ADD COLUMN IF NOT EXISTS company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS agency_id uuid REFERENCES recruitment_agencies(id) ON DELETE SET NULL;

-- Add constraint for valid roles
ALTER TABLE admins 
ADD CONSTRAINT admins_role_check CHECK (role IN ('super_admin', 'company_admin', 'agency_admin'));

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS admins_company_idx ON admins(company_id);
CREATE INDEX IF NOT EXISTS admins_agency_idx ON admins(agency_id);
CREATE INDEX IF NOT EXISTS admins_role_idx ON admins(role);

-- Update existing admin to super_admin
UPDATE admins SET role = 'super_admin' WHERE role IS NULL OR role = '';