-- 1. Clean up the Global Identity Matrix
ALTER TABLE users
  DROP COLUMN IF EXISTS gender,
  DROP COLUMN IF EXISTS date_of_birth,
  DROP COLUMN IF EXISTS alternate_email,
  DROP COLUMN IF EXISTS mother_tongue,
  DROP COLUMN IF EXISTS security_question_1,
  DROP COLUMN IF EXISTS security_answer_1,
  DROP COLUMN IF EXISTS security_question_2,
  DROP COLUMN IF EXISTS security_answer_2;

-- 2. Add Schema definition and Enforcement toggle to the Workspace
ALTER TABLE tenants 
  ADD COLUMN IF NOT EXISTS onboarding_schema JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS enforce_profile_completion BOOLEAN DEFAULT FALSE;

-- 3. Add the dynamic answers specifically to the Membership mapping
ALTER TABLE workspace_memberships 
  ADD COLUMN IF NOT EXISTS custom_profile_data JSONB DEFAULT '{}'::jsonb;