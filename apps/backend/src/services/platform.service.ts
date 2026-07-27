// apps/backend/src/services/platform.service.ts
import { pool } from '../db/index.js';
import { redisClient } from '../db/redis.js';

export class PlatformService {
  
  static async getGlobalStats() {
    // Execute Raw SQL for persistent metrics
    const statsQuery = `
      SELECT 
        (SELECT COUNT(*) FROM tenants WHERE status = 'ACTIVE') as active_tenants,
        (SELECT COUNT(*) FROM users) as total_global_users,
        (SELECT COALESCE(SUM(api_request_count), 0) FROM tenant_subscriptions) as total_api_requests
    `;
    const stats = await pool.query(statsQuery);

    // Fetch live telemetry from Redis
    const [
      globalCalls, 
      globalErrors,
      cryptoLatency,
      emailErrors,
      dbQueryCount,
      dbLastLatency,
      dbSlowQueryCount
    ] = await Promise.all([
      redisClient.get('telemetry:global:api_calls'),
      redisClient.get('telemetry:global:errors'),
      redisClient.get('telemetry:latency:crypto:verify_password'),
      redisClient.get('telemetry:errors:email:send_otp'),
      redisClient.get('telemetry:db:query_count'),
      redisClient.get('telemetry:db:last_query_latency_ms'),
      redisClient.get('telemetry:db:slow_query_count')
    ]);

    return {
      ...stats.rows[0],
      telemetry: {
        live_api_calls: parseInt(globalCalls || '0', 10),
        live_errors: parseInt(globalErrors || '0', 10),
        auth_latency_ms: parseFloat(cryptoLatency || '0'),
        email_provider_errors: parseInt(emailErrors || '0', 10),
        db_query_count: parseInt(dbQueryCount || '0', 10),
        db_last_latency_ms: parseFloat(dbLastLatency || '0'),
        db_slow_query_count: parseInt(dbSlowQueryCount || '0', 10)          
      }
    };
  }

  static async getSystemTelemetryLogs() {
    const slowQueriesRaw = await redisClient.lRange('telemetry:db:slow_queries', 0, -1);
    return slowQueriesRaw.map(q => {
      try { return JSON.parse(q); } 
      catch (e) { return null; }
    }).filter(Boolean);
  }

  static async flushTelemetry(actorId: string, ipAddress: string) {
    // Safely delete ONLY telemetry keys
    await redisClient.del('telemetry:db:slow_queries');
    await redisClient.set('telemetry:db:slow_query_count', '0');

    // Immutable Ledger Audit
    await pool.query(`
      INSERT INTO superadmin_audit_logs (actor_id, action, ip_address)
      VALUES ($1, $2, $3)
    `, [actorId, 'TELEMETRY_FLUSHED', ipAddress]);
  }
}