-- Sandbox Database: sandbox_audit_db (Port 5435)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ----------------------------------------------------
-- 1. LOCAL IDENTITY PROJECTION (Synced via Webhooks/SGC)
-- ----------------------------------------------------
CREATE TABLE IF NOT EXISTS local_employees (
    id UUID PRIMARY KEY, -- IDP Global User UUID
    email VARCHAR(255) UNIQUE NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    status VARCHAR(50) DEFAULT 'ACTIVE' NOT NULL, -- ACTIVE, SUSPENDED, PENDING
    roles JSONB DEFAULT '[]'::jsonb NOT NULL,       -- Cache assigned global roles
    modules JSONB DEFAULT '[]'::jsonb NOT NULL,     -- Cache module permissions
    is_tenant_admin BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ----------------------------------------------------
-- 2. CLIENT AUDIT LEDGER (Webhook Destination for audit.log.batch)
-- ----------------------------------------------------
CREATE TABLE IF NOT EXISTS client_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES local_employees(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    event_type VARCHAR(100) NOT NULL,
    ip_address VARCHAR(45),
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ----------------------------------------------------
-- 3. DOMAIN BUSINESS ENTITIES (E-Commerce Logic)
-- ----------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    stock INT DEFAULT 0 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    processed_by UUID REFERENCES local_employees(id) ON DELETE SET NULL,
    customer_email VARCHAR(255) NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(50) DEFAULT 'PENDING' NOT NULL, -- PENDING, COMPLETED, CANCELLED
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);