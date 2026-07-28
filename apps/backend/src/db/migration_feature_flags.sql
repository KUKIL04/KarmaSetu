-- migration_feature_flags.sql

-- ==========================================
-- 1. CREATE ENTITLEMENT ENGINE TABLES
-- ==========================================

CREATE TABLE IF NOT EXISTS plan_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL, -- Serves as the foreign key target
  name VARCHAR(100) NOT NULL,       
  monthly_price_usd NUMERIC(10, 2) DEFAULT 0.00 NOT NULL,
  max_mau INT,                      -- NULL = Unlimited
  max_api_requests BIGINT,          -- NULL = Unlimited
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_key VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  min_plan_code VARCHAR(50) NOT NULL REFERENCES plan_definitions(code) ON UPDATE CASCADE,
  is_globally_enabled BOOLEAN DEFAULT TRUE NOT NULL, -- Master override kill switch
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ==========================================
-- 2. SEED DEFAULT PLANS
-- ==========================================

INSERT INTO plan_definitions (code, name, monthly_price_usd, max_mau, max_api_requests)
VALUES 
  ('FREE_TIER', 'Free Workspace', 0.00, 100, 10000),
  ('PREMIUM_TIER', 'Premium Workspace', 49.00, NULL, NULL),
  ('ENTERPRISE', 'Enterprise Workspace', 199.00, NULL, NULL)
ON CONFLICT (code) DO UPDATE 
SET monthly_price_usd = EXCLUDED.monthly_price_usd,
    max_mau = EXCLUDED.max_mau,
    max_api_requests = EXCLUDED.max_api_requests;

-- ==========================================
-- 3. SEED INITIAL FEATURE FLAGS (Match React UI)
-- ==========================================

INSERT INTO feature_flags (feature_key, description, min_plan_code)
VALUES 
  ('unlimitedMau', 'Unlimited Active Users', 'PREMIUM_TIER'),
  ('unlimitedApi', 'Unlimited API Calls', 'PREMIUM_TIER'),
  ('customTheme', 'White-label Custom Branding', 'PREMIUM_TIER'),
  ('customDomains', 'Custom Domain Routing', 'PREMIUM_TIER'),
  ('advancedRbac', 'Custom RBAC Engine', 'PREMIUM_TIER'),
  ('ssoIntegration', 'Enterprise SSO (SAML/OIDC)', 'PREMIUM_TIER'),
  ('microOverages', 'Pay-as-you-go Overages', 'PREMIUM_TIER')
ON CONFLICT (feature_key) DO UPDATE 
SET min_plan_code = EXCLUDED.min_plan_code;

-- ==========================================
-- 4. MIGRATE TENANT SUBSCRIPTIONS TABLE
-- ==========================================

ALTER TABLE tenant_subscriptions 
  ADD COLUMN IF NOT EXISTS plan_code VARCHAR(50) REFERENCES plan_definitions(code) DEFAULT 'FREE_TIER',
  ADD COLUMN IF NOT EXISTS payment_provider VARCHAR(50) DEFAULT 'MOCK',
  ADD COLUMN IF NOT EXISTS external_customer_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS external_subscription_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(50) DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN DEFAULT TRUE;