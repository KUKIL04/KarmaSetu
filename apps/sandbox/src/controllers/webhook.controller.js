import { pool } from '../config/db.js';
import { authentry } from '../services/authentry.service.js';

export class WebhookController {
  
  static async upsertEmployeeProfile(data) {
    const query = `
      INSERT INTO local_employees (
        id, email, first_name, last_name, status, roles, modules, is_tenant_admin, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        first_name = EXCLUDED.first_name,
        last_name = EXCLUDED.last_name,
        status = EXCLUDED.status,
        roles = EXCLUDED.roles,
        modules = EXCLUDED.modules,
        is_tenant_admin = EXCLUDED.is_tenant_admin,
        updated_at = CURRENT_TIMESTAMP;
    `;
    const values = [
      data.userId, data.email, data.firstName || '', data.lastName || '',
      data.status || 'ACTIVE', JSON.stringify(data.roles || []), 
      JSON.stringify(data.modules || []), data.isAdmin || false
    ];
    await pool.query(query, values);
    console.log(`👤 [Sandbox DB] Synced identity state for ${data.email}`);
  }

  static async updateEmployeeStatus(userId, status) {
    await pool.query('UPDATE local_employees SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [status, userId]);
  }

  static async insertAuditLogBatch(logs) {
    if (!logs || logs.length === 0) return;
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const query = `
        INSERT INTO client_audit_logs (actor_id, actor_email, event_type, ip_address, metadata, created_at)
        VALUES ($1, $2, $3, $4, $5, $6)
      `;
      for (const log of logs) {
        await client.query(query, [
          log.actor_id || null, log.actor_email || 'SYSTEM', log.event_type, 
          log.ip_address || '0.0.0.0', JSON.stringify(log.metadata || {}), log.created_at
        ]);
      }
      await client.query('COMMIT');
      console.log(`✅ [Sandbox DB] Persisted ${logs.length} audit logs from IDP batch.`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('❌ [Sandbox DB] Batch insert failed:', err);
    } finally {
      client.release();
    }
  }

  // The main router handler
  static handleEvent = async (event, data) => {
    switch (event) {
      case 'user.session.revoked':
      case 'user.password_reset.forced':
        if (data?.userId) authentry.auth.blockUserLocally(data.userId); // Hard kill live sessions
        break;

      case 'user.status.updated':
        if (data?.userId) {
          if (data.status === 'SUSPENDED') authentry.auth.blockUserLocally(data.userId);
          else if (data.status === 'ACTIVE') authentry.auth.unblockUserLocally(data.userId);
          await this.updateEmployeeStatus(data.userId, data.status);
        }
        break;

      case 'user.access.granted':
      case 'identity.sync.forced':
      case 'user.profile.updated':
        if (data?.userId) await this.upsertEmployeeProfile(data);
        break;

      case 'user.role.granted':
      case 'user.role.revoked':
      case 'user.module.granted':
      case 'user.module.revoked':
        const targets = data?.userIds || (data?.userId ? [data.userId] : []);
        targets.forEach(id => authentry.auth.markSessionStale(id)); // Triggers silent refresh on next request
        break;

      case 'audit.log.batch':
        if (data?.logs) await this.insertAuditLogBatch(data.logs);
        break;
    }
  };
}