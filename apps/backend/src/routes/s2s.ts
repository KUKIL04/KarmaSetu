import { Router } from 'express';
import { S2SController } from '../controllers/s2s.controller.js';
import { requireApiKey } from '../middlewares/api-key.js';
import { requireQuota } from '../middlewares/quota.js';
import { requireFeature } from '../middlewares/entitlement.js';

const router: Router = Router();

// SECURITY WALL: All routes in this file REQUIRE a valid Server-to-Server API Key
router.use(requireApiKey);

// QUOTA WALL: Increments and verifies API usage for ALL routes below this line
router.use(requireQuota('API_CALLS'));

// Directory Management
router.post('/directory/invite', requireQuota('MAU'), S2SController.inviteUser);
router.get('/directory/users/:userId', requireApiKey, S2SController.getUserDetails);
router.put('/directory/users/:userId/suspend', requireApiKey, S2SController.suspendUser);

// --- PROTECTED WEBHOOK & SYNC ROUTES ---
router.post('/directory/users/:userId/sync', requireFeature('webhooksIntegration'), S2SController.syncUser);
router.post('/directory/webhooks', requireFeature('webhooksIntegration'), S2SController.registerWebhook);

// Audit & Telemetry
router.get('/directory/audit-logs', S2SController.getAuditLogs);

export default router;