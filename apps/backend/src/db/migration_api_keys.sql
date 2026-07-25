-- migration_api_keys.sql

CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  
  -- Identifier for the tenant's dashboard (e.g., "Production Payroll Server")
  name VARCHAR(100) NOT NULL, 
  
  -- The visible prefix so the tenant can identify the key (e.g., "sk_live_aB3x...")
  key_prefix VARCHAR(20) NOT NULL, 
  
  -- The Argon2 or SHA-256 hash of the full API key
  key_hash TEXT NOT NULL, 
  
  -- Tracking for security audits and billing
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  
  -- A tenant cannot have two keys with the exact same name
  UNIQUE(tenant_id, name)
);

-- Index for lightning-fast middleware lookups
CREATE INDEX IF NOT EXISTS idx_api_keys_tenant ON api_keys(tenant_id);