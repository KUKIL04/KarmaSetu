-- migration_drop_legacy_plan_tier.sql

ALTER TABLE tenant_subscriptions 
  DROP COLUMN IF EXISTS plan_tier;