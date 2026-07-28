import { Router } from 'express';
import { S2SController } from '../controllers/s2s.controller.js';
import { requireApiKey } from '../middlewares/api-key.js';
import { requireQuota } from '../middlewares/quota.js';

const router: Router = Router();

// SECURITY WALL: All routes in this file REQUIRE a valid Server-to-Server API Key
router.use(requireApiKey);

// QUOTA WALL: Increment and verify API usage for ALL routes below this line
router.use(requireQuota('API_CALLS'));

// Directory Management
router.post('/directory/invite', requireQuota('MAU'), S2SController.inviteUser);
router.put('/directory/users/:userId/suspend', S2SController.suspendUser);

// Audit & Telemetry
router.get('/directory/audit-logs', S2SController.getAuditLogs);

export default router;