-- ============================================================================
-- Phase 2 Additive Migration: tenant_permissions (Granular Role & User RBAC)
-- Does NOT alter any existing LedgerAI v2.0.1 tables, triggers, or functions.
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenant_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    role VARCHAR(30) CHECK (role IS NULL OR role IN ('Owner','Admin','Manager','Operator','Viewer')),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    permission_key VARCHAR(80) NOT NULL CHECK (btrim(permission_key) <> ''),
    is_granted BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_tenant_permissions_target CHECK (
        (role IS NOT NULL AND user_id IS NULL) OR
        (role IS NULL AND user_id IS NOT NULL)
    ),
    CONSTRAINT fk_tenant_permissions_tenant_user FOREIGN KEY (tenant_id, user_id)
        REFERENCES users(tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_permissions_role
    ON tenant_permissions(tenant_id, role, permission_key)
    WHERE user_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_permissions_user
    ON tenant_permissions(tenant_id, user_id, permission_key)
    WHERE user_id IS NOT NULL;

ALTER TABLE tenant_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_permissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_tenant_permissions ON tenant_permissions;
CREATE POLICY tenant_isolation_tenant_permissions ON tenant_permissions
    USING (tenant_id = ledgerai_current_tenant_id())
    WITH CHECK (tenant_id = ledgerai_current_tenant_id());
