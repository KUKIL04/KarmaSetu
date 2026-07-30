INSERT INTO feature_flags (feature_key, description, min_plan_code)
VALUES 
  ('webhooksIntegration', 'Real-time Event Webhooks & SGC Sync', 'PREMIUM_TIER')
ON CONFLICT (feature_key) DO UPDATE 
SET min_plan_code = EXCLUDED.min_plan_code;