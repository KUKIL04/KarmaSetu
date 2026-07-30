-- migration_add_lifetime_api_calls.sql

-- 1. Add the new lifetime ledger column
ALTER TABLE tenant_subscriptions 
  ADD COLUMN IF NOT EXISTS lifetime_api_calls BIGINT DEFAULT 0 NOT NULL;

-- 2. Seed the new column with existing accumulated data
UPDATE tenant_subscriptions 
SET lifetime_api_calls = api_request_count 
WHERE api_request_count > 0;