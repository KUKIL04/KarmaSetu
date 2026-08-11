import { pool } from '../db/index.js';

export class QueryService {
  // --- Tenants ---
  static async createTenant(data: {
    companyName: string; domain?: string; logoUrl?: string; themeColor?: string;
    legalName?: string; taxId?: string; registrationNumber?: string;
    industry?: string; orgSize?: string;
    addressStreet?: string; addressCity?: string; addressState?: string; addressPincode?: string;
  }) {
    const query = `
      INSERT INTO tenants (
        company_name, custom_domain, logo_url, theme_color,
        legal_name, tax_id, registration_number, industry, org_size,
        address_street, address_city, address_state, address_pincode
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *;
    `;
    const values = [
      data.companyName, data.domain || null, data.logoUrl || null, data.themeColor || '#000000',
      data.legalName || null, data.taxId || null, data.registrationNumber || null,
      data.industry || null, data.orgSize || null,
      data.addressStreet || null, data.addressCity || null, data.addressState || null, data.addressPincode || null
    ];
    const res = await pool.query(query, values);
    const newTenant = res.rows[0];

    // Automatically provisions the default FREE_TIER subscription
    await pool.query(`
      INSERT INTO tenant_subscriptions (tenant_id, plan_code, subscription_status)
      VALUES ($1, 'FREE_TIER', 'ACTIVE')
    `, [newTenant.id]);

    return newTenant;
  }

  static async getTenantById(tenantId: string) {
    const res = await pool.query('SELECT * FROM tenants WHERE id = $1', [tenantId]);
    return res.rows[0];
  }

  // Joined workspace_memberships to get status and tenant mapping
  static async getTenantsByEmail(email: string) {
    const query = `
      SELECT u.id as user_id, u.password_hash, wm.status, wm.is_tenant_admin, u.first_name, u.last_name, u.email,
             t.id as tenant_id, t.company_name, t.logo_url, t.status as tenant_status
      FROM users u
      JOIN workspace_memberships wm ON u.id = wm.user_id
      JOIN tenants t ON wm.tenant_id = t.id
      WHERE u.email = $1;
    `;
    const res = await pool.query(query, [email]);
    return res.rows;
  }

  static async getTenantsByUserId(userId: string) {
    const query = `
      SELECT t.id as tenant_id, t.company_name, t.logo_url, wm.status, t.status as tenant_status
      FROM workspace_memberships wm
      JOIN tenants t ON wm.tenant_id = t.id
      WHERE wm.user_id = $1;
    `;
    const res = await pool.query(query, [userId]);
    return res.rows;
  }

  static async getTenantAdmins(tenantId: string) {
    const query = `
      SELECT u.email, u.first_name, u.last_name
      FROM users u
      JOIN workspace_memberships wm ON u.id = wm.user_id
      WHERE wm.tenant_id = $1 AND wm.is_tenant_admin = true;
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows;
  }

  static async updateTenantBranding(tenantId: string, companyName: string, logoUrl: string | null, themeColor: string) {
    const query = `
      UPDATE tenants 
      SET company_name = $2, logo_url = $3, theme_color = $4, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *;
    `;
    const res = await pool.query(query, [tenantId, companyName, logoUrl, themeColor]);
    return res.rows[0];
  }

  // --- DYNAMIC ONBOARDING SCHEMA ---
  
  static async getTenantOnboardingContext(tenantId: string) {
    const res = await pool.query(
      'SELECT onboarding_schema, enforce_profile_completion FROM tenants WHERE id = $1',
      [tenantId]
    );
    return res.rows[0];
  }

  static async updateTenantOnboardingSchema(tenantId: string, schema: any[], enforce: boolean) {
    const res = await pool.query(
      `UPDATE tenants SET onboarding_schema = $1, enforce_profile_completion = $2 WHERE id = $3 RETURNING *`,
      [JSON.stringify(schema), enforce, tenantId]
    );
    return res.rows[0];
  }

  // --- Users ---
  // Converted to a Transaction to insert into both users AND workspace_memberships
  static async createUser(userData: {
    tenantId: string;
    email: string;
    passwordHash: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    mobileNo: string;
    countryCode?: string;
    isTenantAdmin: boolean;
    status: 'PENDING' | 'ACTIVE' | 'UNVERIFIED';
    customProfileData: any;
  }) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      const userQuery = `
        INSERT INTO users (
          email, password_hash, first_name, middle_name, last_name, mobile_no, country_code
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, email, first_name, last_name;
      `;
      const userValues = [
        userData.email, 
        userData.passwordHash, 
        userData.firstName, 
        userData.middleName || null, 
        userData.lastName,
        userData.mobileNo,
        userData.countryCode || '91'
      ];
      
      const userRes = await client.query(userQuery, userValues);
      const newUser = userRes.rows[0];

      const wmQuery = `
        INSERT INTO workspace_memberships (user_id, tenant_id, status, is_tenant_admin, custom_profile_data)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING status, is_tenant_admin;
      `;
      const wmRes = await client.query(wmQuery, [newUser.id, userData.tenantId, userData.status, userData.isTenantAdmin, JSON.stringify(userData.customProfileData || {})]);
      const newWm = wmRes.rows[0];

      await client.query('COMMIT');

      return {
        id: newUser.id,
        tenant_id: userData.tenantId,
        email: newUser.email,
        first_name: newUser.first_name,
        last_name: newUser.last_name,
        status: newWm.status,
        is_tenant_admin: newWm.is_tenant_admin
      };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  static async getUserProfileData(userId: string, tenantId: string) {
    const res = await pool.query(
      'SELECT custom_profile_data FROM workspace_memberships WHERE user_id = $1 AND tenant_id = $2',
      [userId, tenantId]
    );
    let rawData = res.rows[0]?.custom_profile_data || {};
    // Ensures postgres stringified JSON is parsed into a real object
    if (typeof rawData === 'string') {
      try { rawData = JSON.parse(rawData); } catch(e) { rawData = {}; }
    }
    return rawData;
  }

  static async updateUserProfileData(userId: string, tenantId: string, data: any) {
    await pool.query(
      'UPDATE workspace_memberships SET custom_profile_data = $1 WHERE user_id = $2 AND tenant_id = $3',
      [JSON.stringify(data), userId, tenantId]
    );
  }

  // --- Update Core Platform Profile ---
  static async updateUserPlatformDetails(userId: string, data: { firstName: string; middleName?: string; lastName: string; mobileNo?: string }) {
    const query = `
      UPDATE users 
      SET first_name = $1, middle_name = $2, last_name = $3, mobile_no = COALESCE($4, mobile_no), updated_at = CURRENT_TIMESTAMP
      WHERE id = $5
      RETURNING id, email, first_name, middle_name, last_name, mobile_no;
    `;
    const res = await pool.query(query, [data.firstName, data.middleName || null, data.lastName, data.mobileNo || null, userId]);
    return res.rows[0];
  }

  // Joined workspace_memberships to filter by tenant and get status
  static async getUsersByTenant(tenantId: string) {
    const query = `
      SELECT u.id, u.email, u.first_name, u.middle_name, u.last_name, u.mobile_no, wm.status, wm.is_tenant_admin, wm.joined_at as created_at, wm.custom_profile_data
      FROM users u
      JOIN workspace_memberships wm ON u.id = wm.user_id
      WHERE wm.tenant_id = $1
      ORDER BY wm.joined_at DESC;
    `;
    const res = await pool.query(query, [tenantId]);
    
    // Ensures postgres stringified JSON is parsed into a real object for the frontend
    return res.rows.map(row => {
      let customData = row.custom_profile_data || {};
      if (typeof customData === 'string') {
        try { customData = JSON.parse(customData); } catch (e) { customData = {}; }
      }
      return { ...row, custom_profile_data: customData };
    });
  }

  // Joined workspace_memberships to verify tenant connection
  static async getUserByEmailAndTenant(email: string, tenantId: string) {
    const query = `
      SELECT u.*, wm.status, wm.is_tenant_admin, wm.tenant_id 
      FROM users u
      JOIN workspace_memberships wm ON u.id = wm.user_id
      WHERE u.email = $1 AND wm.tenant_id = $2;
    `;
    const res = await pool.query(query, [email, tenantId]);
    return res.rows[0];
  }

  // Joined workspace_memberships to verify tenant connection
  static async getUserByIdAndTenant(userId: string, tenantId: string) {
    const query = `
      SELECT u.id, wm.tenant_id, u.email, u.first_name, u.last_name, u.mobile_no, wm.status, wm.is_tenant_admin, wm.custom_profile_data 
      FROM users u 
      JOIN workspace_memberships wm ON u.id = wm.user_id 
      WHERE u.id = $1 AND wm.tenant_id = $2;
    `;
    const res = await pool.query(query, [userId, tenantId]);
    return res.rows[0];
  }

  // Updated target table to workspace_memberships
  static async updateUserStatus(userId: string, tenantId: string, status: 'PENDING' | 'ACTIVE' | 'SUSPENDED') {
    const query = `
      UPDATE workspace_memberships 
      SET status = $3 
      WHERE user_id = $1 AND tenant_id = $2
      RETURNING user_id as id, status;
    `;
    const res = await pool.query(query, [userId, tenantId, status]);
    return res.rows[0];
  }

  // Fetches password hash to verify current password during a change request
  static async getUserPasswordHashById(userId: string) {
    const res = await pool.query('SELECT email, password_hash FROM users WHERE id = $1', [userId]);
    return res.rows[0];
  }

  // --- Refresh Tokens ---
  static async saveRefreshToken(userId: string, tenantId: string, tokenHash: string, expiresAt: Date) {
    // PostgreSQL expects a UUID for tenant_id. If this is the SuperAdmin ('SYSTEM'), store NULL.
    const dbTenantId = tenantId === 'SYSTEM' ? null : tenantId;

    const query = `
      INSERT INTO refresh_tokens (user_id, tenant_id, token_hash, expires_at)
      VALUES ($1, $2, $3, $4);
    `;
    await pool.query(query, [userId, dbTenantId, tokenHash, expiresAt]);
  }

  static async getRefreshToken(tokenHash: string) {
    const res = await pool.query('SELECT * FROM refresh_tokens WHERE token_hash = $1 AND is_revoked = FALSE', [tokenHash]);
    return res.rows[0];
  }

  static async revokeRefreshToken(tokenHash: string) {
    await pool.query('UPDATE refresh_tokens SET is_revoked = TRUE WHERE token_hash = $1', [tokenHash]);
  }

  static async cleanupExpiredTokens() {
    // Cleans up dead refresh tokens
    const tokenQuery = `
      DELETE FROM refresh_tokens 
      WHERE is_revoked = TRUE OR expires_at < CURRENT_TIMESTAMP;
    `;
    
    // Cleans up dead invitations (Expired naturally, or already accepted)
    const inviteQuery = `
      DELETE FROM invitations 
      WHERE status IN ('EXPIRED', 'ACCEPTED') OR expires_at < CURRENT_TIMESTAMP;
    `;
    
    const tokenRes = await pool.query(tokenQuery);
    const inviteRes = await pool.query(inviteQuery);
    
    return {
      tokensDeleted: tokenRes.rowCount,
      invitesDeleted: inviteRes.rowCount
    };
  }    

  // --- Invitations ---
  static async createInvitation(tenantId: string, email: string, tokenHash: string, invitedBy: string | null, expiresAt: Date) {
    const query = `
      INSERT INTO invitations (tenant_id, email, token_hash, invited_by, expires_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, token_hash;
    `;
    const res = await pool.query(query, [tenantId, email, tokenHash, invitedBy, expiresAt]);
    return res.rows[0];
  }

  static async getInvitationByHash(tokenHash: string) {
    const query = `
      SELECT * FROM invitations 
      WHERE token_hash = $1 AND status = 'PENDING' AND expires_at > CURRENT_TIMESTAMP;
    `;
    const res = await pool.query(query, [tokenHash]);
    return res.rows[0];
  }

  static async getPendingInvitationsByTenant(tenantId: string) {
    const query = `
      SELECT id, email, expires_at, created_at 
      FROM invitations 
      WHERE tenant_id = $1 AND status = 'PENDING' AND expires_at > CURRENT_TIMESTAMP
      ORDER BY created_at DESC;
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows;
  }

  static async updateInvitationStatus(id: string, status: 'ACCEPTED' | 'EXPIRED') {
    await pool.query('UPDATE invitations SET status = $2 WHERE id = $1', [id, status]);
  }

  static async deleteInvitation(inviteId: string, tenantId: string) {
    const query = `
      DELETE FROM invitations 
      WHERE id = $1 AND tenant_id = $2 
      RETURNING id;
    `;
    const res = await pool.query(query, [inviteId, tenantId]);
    return res.rows[0];
  }

  // Checks if a human exists in the global matrix (without tenant context)
  static async getGlobalUserByEmail(email: string) {
    const res = await pool.query('SELECT id, first_name FROM users WHERE email = $1', [email]);
    return res.rows[0];
  }

  // Checks a user's specific membership status in a workspace
  static async getWorkspaceMembership(userId: string, tenantId: string) {
    const res = await pool.query(
      'SELECT status FROM workspace_memberships WHERE user_id = $1 AND tenant_id = $2',
      [userId, tenantId]
    );
    return res.rows[0];
  }

  // Adds a user to a workspace
  static async addWorkspaceMembership(userId: string, tenantId: string, status: 'PENDING' | 'ACTIVE' | 'SUSPENDED') {
    const query = `
      INSERT INTO workspace_memberships (user_id, tenant_id, status)
      VALUES ($1, $2, $3)
      RETURNING *;
    `;
    const res = await pool.query(query, [userId, tenantId, status]);
    return res.rows[0];
  }

  // Bulk revoke all live refresh tokens for a user in a specific workspace
  static async revokeAllUserTokensInWorkspace(userId: string, tenantId: string) {
    const query = `
      UPDATE refresh_tokens 
      SET is_revoked = TRUE 
      WHERE user_id = $1 AND tenant_id = $2;
    `;
    await pool.query(query, [userId, tenantId]);
  }

  // --- Modules & Assigning Access ---
  static async createModule(tenantId: string, name: string, description?: string) {
    const query = `
      INSERT INTO modules (tenant_id, name, description)
      VALUES ($1, $2, $3)
      RETURNING *;
    `;
    const res = await pool.query(query, [tenantId, name, description || null]);
    return res.rows[0];
  }

  static async getModulesByTenant(tenantId: string) {
    const res = await pool.query('SELECT * FROM modules WHERE tenant_id = $1', [tenantId]);
    return res.rows;
  }

  static async assignUserModule(userId: string, moduleId: string, assignedBy: string, accessLevel: 'READ' | 'WRITE' = 'READ') {
    const query = `
      INSERT INTO user_modules (user_id, module_id, assigned_by, access_level)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, module_id) 
      DO UPDATE SET access_level = EXCLUDED.access_level, assigned_by = EXCLUDED.assigned_by;
    `;
    await pool.query(query, [userId, moduleId, assignedBy, accessLevel]);
  }

  // Checks status via workspace_memberships instead of users table
  static async getUserAccessibleModules(userId: string, tenantId: string) {
    const query = `
      SELECT m.id, m.name, m.description 
      FROM modules m
      INNER JOIN user_modules um ON m.id = um.module_id
      INNER JOIN users u ON um.user_id = u.id
      INNER JOIN workspace_memberships wm ON u.id = wm.user_id
      WHERE u.id = $1 AND wm.tenant_id = $2 AND wm.status = 'ACTIVE';
    `;
    const res = await pool.query(query, [userId, tenantId]);
    return res.rows;
  }

  static async updateModule(tenantId: string, moduleId: string, name: string, description: string) {
    const query = `
      UPDATE modules SET name = $1, description = $2 
      WHERE id = $3 AND tenant_id = $4 RETURNING *;
    `;
    const res = await pool.query(query, [name, description, moduleId, tenantId]);
    return res.rows[0];
  }

  static async deleteModule(tenantId: string, moduleId: string) {
    // 1. Purge all user access to this module
    await pool.query('DELETE FROM user_modules WHERE module_id = $1', [moduleId]);
    // 2. Delete the module
    const res = await pool.query('DELETE FROM modules WHERE id = $1 AND tenant_id = $2 RETURNING id', [moduleId, tenantId]);
    return res.rows[0];
  }

  static async updateRole(tenantId: string, roleId: string, name: string, description: string) {
    const query = `
      UPDATE roles SET name = $1, description = $2 
      WHERE id = $3 AND tenant_id = $4 RETURNING *;
    `;
    const res = await pool.query(query, [name, description, roleId, tenantId]);
    return res.rows[0];
  }

  static async deleteRole(tenantId: string, roleId: string) {
    // 1. Purge all users from this role
    await pool.query('DELETE FROM user_roles WHERE role_id = $1', [roleId]);
    // 2. Delete the role
    const res = await pool.query('DELETE FROM roles WHERE id = $1 AND tenant_id = $2 RETURNING id', [roleId, tenantId]);
    return res.rows[0];
  }

  // --- Audit Logs ---
  static async logEvent(tenantId: string | null, actorId: string | null, eventType: string, ip: string, userAgent: string, metadata: object) {
    const query = `
      INSERT INTO audit_logs (tenant_id, actor_id, event_type, ip_address, user_agent, metadata)
      VALUES ($1, $2, $3, $4, $5, $6);
    `;
    await pool.query(query, [tenantId, actorId, eventType, ip, userAgent, JSON.stringify(metadata)]);
  }

  static async getAuditLogs(tenantId: string, limit: number = 50) {
    const res = await pool.query(
      `SELECT a.id, a.event_type, a.ip_address, a.created_at, a.metadata, u.email as actor_email 
       FROM audit_logs a
       LEFT JOIN users u ON a.actor_id = u.id
       WHERE a.tenant_id = $1
       ORDER BY a.created_at DESC
       LIMIT $2`,
      [tenantId, limit]
    );
    return res.rows;
  }

  // --- Password Update ---
  static async updateUserPassword(email: string, passwordHash: string) {
    const query = `
      UPDATE users SET password_hash = $2, updated_at = CURRENT_TIMESTAMP
      WHERE email = $1
      RETURNING id;
    `;
    const res = await pool.query(query, [email, passwordHash]);
    return res.rows[0];
  }

  // --- RBAC (ROLES & PERMISSIONS) ---
  static async getRoles(tenantId: string) {
    const res = await pool.query(
      `SELECT id, name, description, created_at 
       FROM roles 
       WHERE tenant_id = $1 
       ORDER BY created_at DESC`,
      [tenantId]
    );
    return res.rows;
  }

  static async getPermissions(tenantId: string) {
    const res = await pool.query(
      `SELECT id, name, resource, description 
       FROM permissions 
       WHERE tenant_id = $1 
       ORDER BY resource, name`,
      [tenantId]
    );
    return res.rows;
  }

  static async createRole(tenantId: string, name: string, description: string) {
    const res = await pool.query(
      `INSERT INTO roles (tenant_id, name, description) 
       VALUES ($1, $2, $3) 
       RETURNING *`,
      [tenantId, name, description]
    );
    return res.rows[0];
  }

  static async assignUserRole(userId: string, roleId: string, assignedBy: string) {
    const query = `
      INSERT INTO user_roles (user_id, role_id, assigned_by)
      VALUES ($1, $2, $3)
      ON CONFLICT (user_id, role_id) DO NOTHING;
    `;
    await pool.query(query, [userId, roleId, assignedBy]);
  }

  // Joined workspace_memberships to verify tenant filtering
  static async getRoleUsers(tenantId: string, roleId: string) {
    const res = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, wm.status 
       FROM users u
       JOIN user_roles ur ON u.id = ur.user_id
       JOIN workspace_memberships wm ON u.id = wm.user_id
       WHERE ur.role_id = $1 AND wm.tenant_id = $2
       ORDER BY u.first_name ASC`,
      [roleId, tenantId]
    );
    return res.rows;
  }

  static async revokeUserRole(userId: string, roleId: string) {
    const query = `DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2`;
    await pool.query(query, [userId, roleId]);
  }
  
  // Joined workspace_memberships to verify tenant filtering
  static async getModuleUsers(tenantId: string, moduleId: string) {
    const res = await pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, wm.status, um.assigned_at, um.access_level
       FROM users u
       JOIN user_modules um ON u.id = um.user_id
       JOIN workspace_memberships wm ON u.id = wm.user_id
       WHERE um.module_id = $1 AND wm.tenant_id = $2
       ORDER BY u.first_name ASC`,
      [moduleId, tenantId]
    );
    return res.rows;
  }

  // Subquery targets workspace_memberships instead of users table
  static async revokeModuleAccess(tenantId: string, userId: string, moduleId: string) {
    const res = await pool.query(
      `DELETE FROM user_modules 
       WHERE user_id = $1 AND module_id = $2 
       AND user_id IN (SELECT user_id FROM workspace_memberships WHERE tenant_id = $3)
       RETURNING *`,
      [userId, moduleId, tenantId]
    );
    return res.rows[0];
  }

  // --- SECURITY & SESSIONS ---
  static async getActiveSessions(tenantId: string) {
    const res = await pool.query(
      `SELECT r.id, r.created_at, r.expires_at, u.email, u.first_name, u.last_name
       FROM refresh_tokens r
       JOIN users u ON r.user_id = u.id
       WHERE r.tenant_id = $1 AND r.is_revoked = FALSE AND r.expires_at > NOW()
       ORDER BY r.created_at DESC`,
      [tenantId]
    );
    return res.rows;
  }

  static async revokeSession(tenantId: string, tokenId: string) {
    const res = await pool.query(
      `UPDATE refresh_tokens 
       SET is_revoked = TRUE 
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [tokenId, tenantId]
    );
    return res.rows[0];
  }

  // --- WORKSPACE SETTINGS (TENANT) ---
  static async getTenantSettings(tenantId: string) {
    const res = await pool.query(
      `SELECT id, company_name AS name, custom_domain, logo_url, theme_color, created_at 
       FROM tenants 
       WHERE id = $1`,
      [tenantId]
    );
    return res.rows[0];
  }

  static async updateTenantSettings(tenantId: string, data: { name: string; customDomain?: string; logoUrl?: string; themeColor?: string }) {
    const res = await pool.query(
      `UPDATE tenants 
       SET company_name = $1, 
           custom_domain = $2, 
           logo_url = $3, 
           theme_color = $4 
       WHERE id = $5 
       RETURNING id, company_name AS name, custom_domain, logo_url, theme_color`,
      [data.name, data.customDomain || null, data.logoUrl || null, data.themeColor || '#C7923E', tenantId]
    );
    return res.rows[0];
  }

  // --- FAT TOKEN CONTEXT AGGREGATOR ---
  static async getUserAccessContext(userId: string, tenantId: string) {
    // 1. Fetches Assigned Roles
    const rolesRes = await pool.query(
      `SELECT r.name 
       FROM roles r
       JOIN user_roles ur ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND r.tenant_id = $2`,
      [userId, tenantId]
    );
    
    // 2. Fetches Assigned Modules with Access Levels
    const modulesRes = await pool.query(
      `SELECT m.name, um.access_level 
       FROM modules m
       JOIN user_modules um ON m.id = um.module_id
       WHERE um.user_id = $1 AND m.tenant_id = $2`,
      [userId, tenantId]
    );

    return {
      roles: rolesRes.rows.map(row => row.name),
      modules: modulesRes.rows.map(row => ({ 
        name: row.name, 
        accessLevel: row.access_level 
      }))
    };
  }

  // --- WEBHOOKS & EVENT DELIVERY ---

  static async createWebhookEndpoint(tenantId: string, url: string, signingSecret: string, events?: string[]) {
    const query = `
      INSERT INTO webhook_endpoints (tenant_id, url, signing_secret, subscribed_events) 
      VALUES ($1, $2, $3, $4) 
      RETURNING id, signing_secret, created_at;
    `;
    const res = await pool.query(query, [tenantId, url, signingSecret, JSON.stringify(events || ['*'])]);
    return res.rows[0];
  }

  static async getActiveWebhookEndpoints(tenantId: string, event: string) {
    const query = `
      SELECT id FROM webhook_endpoints 
      WHERE tenant_id = $1 AND is_active = TRUE AND subscribed_events @> $2::jsonb
    `;
    const res = await pool.query(query, [tenantId, JSON.stringify([event])]);
    return res.rows;
  }

  static async createDeliveryLog(endpointId: string, eventType: string, payload: any) {
    const query = `
      INSERT INTO webhook_delivery_logs (endpoint_id, event_type, payload) 
      VALUES ($1, $2, $3) RETURNING id
    `;
    const res = await pool.query(query, [endpointId, eventType, JSON.stringify(payload)]);
    return res.rows[0].id;
  }

  static async getWebhookEndpointCredentials(endpointId: string) {
    const query = `SELECT url, signing_secret FROM webhook_endpoints WHERE id = $1 AND is_active = TRUE`;
    const res = await pool.query(query, [endpointId]);
    return res.rows[0];
  }

  static async updateDeliveryLogSuccess(logId: string, statusCode: number) {
    const query = `
      UPDATE webhook_delivery_logs 
      SET status = 'SUCCESS', http_status_code = $1, attempts = attempts + 1 
      WHERE id = $2
    `;
    await pool.query(query, [statusCode, logId]);
  }

  static async updateDeliveryLogFailure(logId: string, statusCode: number, isDeadLetter: boolean) {
    const status = isDeadLetter ? 'FAILED' : 'PENDING';
    const query = `
      UPDATE webhook_delivery_logs 
      SET attempts = attempts + 1, http_status_code = $1, status = $2 
      WHERE id = $3 RETURNING attempts
    `;
    const res = await pool.query(query, [statusCode, status, logId]);
    return res.rows[0].attempts;
  }

  // --- ADMIN UI WEBHOOK QUERIES ---

  static async getWebhooksByTenant(tenantId: string) {
    const query = `
      SELECT id, url, subscribed_events, is_active, created_at 
      FROM webhook_endpoints 
      WHERE tenant_id = $1 
      ORDER BY created_at DESC
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows;
  }

  static async deleteWebhookEndpoint(id: string, tenantId: string) {
    const query = `
      DELETE FROM webhook_endpoints 
      WHERE id = $1 AND tenant_id = $2 
      RETURNING id
    `;
    const res = await pool.query(query, [id, tenantId]);
    return res.rows[0];
  }

  /**
   * Returns the count of recent webhook failures or dead-lettered events 
   * for a tenant within the last hour.
   */
  static async getRecentWebhookFailures(tenantId: string): Promise<boolean> {
    const query = `
      SELECT COUNT(*) as failure_count
      FROM webhook_delivery_logs dl
      JOIN webhook_endpoints we ON dl.endpoint_id = we.id
      WHERE we.tenant_id = $1 
        -- 1. Identify true failures (Dead-letters OR active retries)
        AND (dl.status = 'FAILED' OR (dl.status = 'PENDING' AND dl.attempts > 0))
        -- 2. SELF-HEALING: Only flag if the failure is NEWER than the most recent SUCCESS
        AND dl.created_at > COALESCE((
          SELECT MAX(created_at) 
          FROM webhook_delivery_logs success_logs
          WHERE success_logs.endpoint_id = dl.endpoint_id 
            AND success_logs.status = 'SUCCESS'
        ), NOW() - INTERVAL '30 minutes')
    `;
    const res = await pool.query(query, [tenantId]);
    const count = parseInt(res.rows[0]?.failure_count || '0', 10);
    return count > 0;
  }

  static async getUnsyncedUsersForTenant(tenantId: string) {
    const query = `
      WITH LastHealingSync AS (
        -- 1. Find the most recent successful sync (OR a fresh in-transit sync)
        SELECT 
          dl.payload->>'userId' AS sync_user_id,
          MAX(dl.created_at) AS healed_at
        FROM webhook_delivery_logs dl
        JOIN webhook_endpoints we ON dl.endpoint_id = we.id
        WHERE we.tenant_id = $1 
          AND dl.event_type = 'identity.sync.forced' 
          -- Including attempts = 0 allows the UI counter to instantly drop to 0 
          -- when an admin clicks 'Sync' (preventing queue spamming).
          AND (dl.status = 'SUCCESS' OR (dl.status = 'PENDING' AND dl.attempts = 0))
        GROUP BY dl.payload->>'userId'
      )
      SELECT DISTINCT u.*, wm.status as workspace_status, wm.is_tenant_admin
      FROM users u
      JOIN workspace_memberships wm ON u.id = wm.user_id
      
      -- 2. Hunt for ANY failed or struggling webhook that targets this user
      JOIN webhook_delivery_logs dl ON dl.endpoint_id IN (SELECT id FROM webhook_endpoints WHERE tenant_id = $1)
      LEFT JOIN LastHealingSync lhs ON u.id::text = lhs.sync_user_id
      
      WHERE wm.tenant_id = $1
        -- Must be an active fault (Dead letter OR retrying queue item)
        AND (dl.status = 'FAILED' OR (dl.status = 'PENDING' AND dl.attempts > 0))
        
        -- Matches single-user events (userId) OR bulk events (userIds array)
        AND (
          dl.payload->>'userId' = u.id::text 
          OR (
            dl.payload->'userIds' IS NOT NULL 
            AND dl.payload->'userIds' @> jsonb_build_array(u.id::text)
          )
        )
        
        -- 3. CRITICAL: The failure must have occurred AFTER the last time we healed them
        AND dl.created_at > COALESCE(lhs.healed_at, '1970-01-01'::timestamptz)
    `;
    
    const res = await pool.query(query, [tenantId]);
    return res.rows;
  }

  // --- DEAD-LETTER RECOVERY ---

  static async getFailedWebhookDeliveries(tenantId: string) {
    const query = `
      SELECT wdl.id, wdl.event_type, wdl.payload, wdl.endpoint_id
      FROM webhook_delivery_logs wdl
      JOIN webhook_endpoints we ON wdl.endpoint_id = we.id
      WHERE we.tenant_id = $1 AND wdl.status = 'FAILED'
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows;
  }

  static async resetDeliveryLog(logId: string) {
    const query = `
      UPDATE webhook_delivery_logs
      SET status = 'PENDING', attempts = 0, next_retry_at = NULL
      WHERE id = $1
    `;
    await pool.query(query, [logId]);
  }

  static async pruneWebhookLedger() {
    // 1. Deletes all non-sync standard logs older than 30 days
    await pool.query(`
      DELETE FROM webhook_delivery_logs 
      WHERE event_type != 'identity.sync.forced' 
      AND created_at < NOW() - INTERVAL '30 days'
    `);

    // 2. Deletes duplicate SUCCESS syncs, keeping only the latest 1 per user
    const pruneQuery = `
      WITH RankedLogs AS (
        SELECT id,
               ROW_NUMBER() OVER(
                 PARTITION BY endpoint_id, payload->>'userId' 
                 ORDER BY created_at DESC
               ) as rank
        FROM webhook_delivery_logs
        WHERE event_type = 'identity.sync.forced' AND status = 'SUCCESS'
      )
      DELETE FROM webhook_delivery_logs
      WHERE id IN (SELECT id FROM RankedLogs WHERE rank > 1)
    `;
    
    const res = await pool.query(pruneQuery);
    return res.rowCount || 0;
  }

  // --- SCHEDULED WEBHOOK QUERIES ---

  /**
   * Fetches all globally active endpoints subscribed to a specific batch event
   */
  static async getEndpointsBySubscription(event: string) {
    const query = `
      SELECT id, tenant_id 
      FROM webhook_endpoints 
      WHERE is_active = TRUE AND subscribed_events @> $1::jsonb
    `;
    const res = await pool.query(query, [JSON.stringify([event])]);
    return res.rows;
  }

  /**
   * Fetches audit logs strictly newer than the provided high-water mark timestamp
   */
  static async getAuditLogsSince(tenantId: string, since: Date, limit: number = 500) {
    const query = `
      SELECT id, event_type, actor_id, ip_address, created_at, metadata 
      FROM audit_logs 
      WHERE tenant_id = $1 AND created_at > $2 
      ORDER BY created_at ASC 
      LIMIT $3
    `;
    const res = await pool.query(query, [tenantId, since, limit]);
    return res.rows;
  }

  // --- SUPERADMIN SPECIFIC QUERIES ---

  // Fetch a global user by ID (used for SuperAdmin refresh flows)
  static async getGlobalUserById(userId: string) {
    const res = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    return res.rows[0];
  }
  
  // Fetches the complete user record strictly for global authentication
  static async getUserByEmailForAuth(email: string) {
    const res = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    return res.rows[0];
  }

  // Logs critical control plane events to the immutable ledger
  static async logSuperAdminEvent(actorId: string, action: string, ipAddress: string) {
    const query = `
      INSERT INTO superadmin_audit_logs (actor_id, action, ip_address) 
      VALUES ($1, $2, $3)
    `;
    await pool.query(query, [actorId, action, ipAddress]);
  }

  // --- ENTITLEMENT ENGINE ---

  /**
   * Checks if a tenant's subscription tier satisfies the minimum required tier for a feature.
   * Returns an object containing access status and the required plan if denied.
   */
  static async checkTenantEntitlement(tenantId: string, featureKey: string) {
    const query = `
      WITH TenantPlan AS (
        SELECT pd.tier_rank, pd.name as plan_name 
        FROM tenant_subscriptions ts
        JOIN plan_definitions pd ON ts.plan_code = pd.code
        WHERE ts.tenant_id = $1
      ),
      FeatureReq AS (
        SELECT pd.tier_rank as req_rank, pd.name as req_plan_name, ff.is_globally_enabled
        FROM feature_flags ff
        JOIN plan_definitions pd ON ff.min_plan_code = pd.code
        WHERE ff.feature_key = $2
      )
      SELECT 
        (SELECT tier_rank FROM TenantPlan) as tenant_rank,
        (SELECT req_rank FROM FeatureReq) as required_rank,
        (SELECT req_plan_name FROM FeatureReq) as required_plan_name,
        (SELECT is_globally_enabled FROM FeatureReq) as is_globally_enabled
    `;

    const res = await pool.query(query, [tenantId, featureKey]);
    const data = res.rows[0];

    // Safe fallback if data is missing (e.g., feature flag doesn't exist)
    if (!data || data.required_rank === null) {
      return { isAllowed: false, reason: 'FEATURE_NOT_FOUND' };
    }

    if (!data.is_globally_enabled) {
      return { isAllowed: false, reason: 'FEATURE_DISABLED_GLOBALLY' };
    }

    const isAllowed = (data.tenant_rank || 0) >= data.required_rank;

    return {
      isAllowed,
      reason: isAllowed ? 'ACCESS_GRANTED' : 'UPGRADE_REQUIRED',
      requiredPlan: data.required_plan_name
    };
  }

  // --- QUOTA ENFORCEMENT ENGINE ---

  static async getTenantMauQuota(tenantId: string) {
    const query = `
      SELECT 
        (SELECT COUNT(*)::int FROM workspace_memberships WHERE tenant_id = $1 AND status IN ('ACTIVE', 'PENDING')) as current_usage,
        pd.max_mau as max_allowed
      FROM tenant_subscriptions ts
      JOIN plan_definitions pd ON ts.plan_code = pd.code
      WHERE ts.tenant_id = $1;
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows[0];
  }

  static async getTenantApiQuota(tenantId: string) {
    const query = `
      SELECT pd.max_api_requests as max_allowed
      FROM tenant_subscriptions ts
      JOIN plan_definitions pd ON ts.plan_code = pd.code
      WHERE ts.tenant_id = $1;
    `;
    const res = await pool.query(query, [tenantId]);
    return res.rows[0];
  }
}