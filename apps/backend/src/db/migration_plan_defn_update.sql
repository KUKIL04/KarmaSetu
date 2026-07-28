-- Add tier_rank to plan_definitions
ALTER TABLE plan_definitions ADD COLUMN tier_rank INT DEFAULT 0;

-- Set ranks: Free = 0, Premium = 10, Enterprise = 20
UPDATE plan_definitions SET tier_rank = 0 WHERE code = 'FREE_TIER';
UPDATE plan_definitions SET tier_rank = 10 WHERE code = 'PREMIUM_TIER';
UPDATE plan_definitions SET tier_rank = 20 WHERE code = 'ENTERPRISE';