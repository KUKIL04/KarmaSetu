import { redisClient } from '../db/redis.js';
import { QueryService } from '../services/query.service.js';
import { EventDispatcherService } from '../services/event-dispatcher.service.js';
import { pool } from '../db/index.js'; // Imported to execute the ledger sync

// Run the batch push every 15 minutes
const AUDIT_BATCH_INTERVAL_MS = 15 * 60 * 1000; 
const EVENT_NAME = 'audit.log.batch';

// Run the quota ledger sync every 1 hour
const QUOTA_SYNC_INTERVAL_MS = 60 * 60 * 1000; 

export const startCronWorker = () => {
  console.log(`🕒 [Cron Worker] Initialized. Batching audits every ${AUDIT_BATCH_INTERVAL_MS / 60000} mins. Syncing quotas every ${QUOTA_SYNC_INTERVAL_MS / 60000} mins.`);

  // ==========================================
  // 1. AUDIT LOG BATCH WORKER
  // ==========================================
  setInterval(async () => {
    try {
      const endpoints = await QueryService.getEndpointsBySubscription(EVENT_NAME);
      
      if (endpoints.length === 0) return;

      for (const endpoint of endpoints) {
        const watermarkKey = `webhook:audit_watermark:${endpoint.id}`;
        const lastSyncStr = await redisClient.get(watermarkKey);
        
        const sinceDate = lastSyncStr 
          ? new Date(lastSyncStr) 
          : new Date(Date.now() - 24 * 60 * 60 * 1000);

        const logs = await QueryService.getAuditLogsSince(endpoint.tenant_id, sinceDate, 500);

        if (logs.length > 0) {
          const batchPayload = {
            count: logs.length,
            latest_timestamp: logs[logs.length - 1].created_at,
            logs
          };

          await EventDispatcherService.dispatch(
            endpoint.tenant_id, 
            EVENT_NAME, 
            batchPayload, 
            3
          );

          const latestLogDate = new Date(logs[logs.length - 1].created_at);
          await redisClient.set(watermarkKey, latestLogDate.toISOString());
          
          console.log(`📦 [Cron Worker] Queued ${logs.length} audit logs for Endpoint ${endpoint.id}`);
        }
      }
    } catch (error) {
      console.error('❌ [Cron Worker] Audit batching execution failed:', error);
    }
  }, AUDIT_BATCH_INTERVAL_MS);

  // ==========================================
  // 2. QUOTA & LEDGER SYNC WORKER (WRITE-BEHIND)
  // ==========================================
  setInterval(async () => {
    try {
      console.log(`📊 [Cron Worker] Starting Write-Behind Ledger Sync...`);
      
      // The exact month string used in your Redis keys
      const currentMonth = new Date().toISOString().slice(0, 7); 
      
      // Fetch all active subscriptions
      const subRes = await pool.query(`
        SELECT tenant_id, api_request_count, lifetime_api_calls, current_cycle_start 
        FROM tenant_subscriptions
      `);

      for (const sub of subRes.rows) {
        const tenantId = sub.tenant_id;
        const dbCycleStartMonth = new Date(sub.current_cycle_start).toISOString().slice(0, 7);
        
        // --- 2A. BILLING CYCLE ROLLOVER ---
        // If the DB's recorded month is older than the current calendar month
        if (dbCycleStartMonth !== currentMonth) {
          await pool.query(`
            UPDATE tenant_subscriptions 
            SET api_request_count = 0, 
                current_cycle_start = CURRENT_TIMESTAMP 
            WHERE tenant_id = $1
          `, [tenantId]);
          
          console.log(`🔄 [Cron Worker] Rolled over billing cycle for Tenant ${tenantId}`);
          continue; // Skip the sync this iteration, let the new Redis key form naturally
        }

        // --- 2B. DELTA SYNC LOGIC ---
        const usageKey = `quota:api_usage:${tenantId}:${currentMonth}`;
        const redisValStr = await redisClient.get(usageKey);
        
        const redisVal = parseInt(redisValStr || '0', 10);
        const dbVal = parseInt(sub.api_request_count || '0', 10);

        if (redisVal > dbVal) {
          // NORMAL OPERATION: Redis is ahead. Calculate delta and push to DB.
          const delta = redisVal - dbVal;
          await pool.query(`
            UPDATE tenant_subscriptions 
            SET api_request_count = $1, 
                lifetime_api_calls = lifetime_api_calls + $2 
            WHERE tenant_id = $3
          `, [redisVal, delta, tenantId]);
          
        } else if (redisVal < dbVal) {
          // AUTO-HEALING: Redis is behind the DB! It likely crashed or dropped data.
          // We restore Redis back to the DB's last known state to prevent billing loss.
          await redisClient.setEx(usageKey, 60 * 60 * 24 * 35, dbVal.toString());
          console.log(`⚠️ [Cron Worker] Restored dropped Redis counter for Tenant ${tenantId} from DB (Value: ${dbVal})`);
        }
      }
      
      console.log(`✅ [Cron Worker] Write-Behind Ledger Sync completed.`);
    } catch (error) {
      console.error('❌ [Cron Worker] Quota ledger sync failed:', error);
    }
  }, QUOTA_SYNC_INTERVAL_MS);
};