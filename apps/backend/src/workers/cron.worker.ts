import { redisClient } from '../db/redis.js';
import { QueryService } from '../services/query.service.js';
import { EventDispatcherService } from '../services/event-dispatcher.service.js';

// Run the batch push every 15 minutes
const AUDIT_BATCH_INTERVAL_MS = 15 * 60 * 1000; 
const EVENT_NAME = 'audit.log.batch';

export const startCronWorker = () => {
  console.log(`🕒 [Cron Worker] Initialized. Batching audit logs every ${AUDIT_BATCH_INTERVAL_MS / 60000} minutes.`);

  setInterval(async () => {
    try {
      // 1. Get all endpoints that actively want audit log pushes
      const endpoints = await QueryService.getEndpointsBySubscription(EVENT_NAME);
      
      if (endpoints.length === 0) return;

      for (const endpoint of endpoints) {
        // 2. Fetch the High-Water Mark from Redis (Default to 24 hours ago for brand new endpoints)
        const watermarkKey = `webhook:audit_watermark:${endpoint.id}`;
        const lastSyncStr = await redisClient.get(watermarkKey);
        
        const sinceDate = lastSyncStr 
          ? new Date(lastSyncStr) 
          : new Date(Date.now() - 24 * 60 * 60 * 1000);

        // 3. Fetch up to 500 unsynced logs for this tenant
        const logs = await QueryService.getAuditLogsSince(endpoint.tenant_id, sinceDate, 500);

        if (logs.length > 0) {
          // 4. Construct the Batch Payload
          const batchPayload = {
            count: logs.length,
            latest_timestamp: logs[logs.length - 1].created_at,
            logs
          };

          // 5. Dispatch to BullMQ at Priority 3 (Lowest priority, yields to instant session kills)
          await EventDispatcherService.dispatch(
            endpoint.tenant_id, 
            EVENT_NAME, 
            batchPayload, 
            3
          );

          // 6. Update the High-Water Mark in Redis to the timestamp of the very last log in this batch
          const latestLogDate = new Date(logs[logs.length - 1].created_at);
          await redisClient.set(watermarkKey, latestLogDate.toISOString());
          
          console.log(`📦 [Cron Worker] Queued ${logs.length} audit logs for Endpoint ${endpoint.id}`);
        }
      }
    } catch (error) {
      console.error('❌ [Cron Worker] Audit batching execution failed:', error);
    }
  }, AUDIT_BATCH_INTERVAL_MS);
};