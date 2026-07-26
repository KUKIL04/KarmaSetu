import { Router } from 'express';
import { S2SController } from '../controllers/s2s.controller.js';
import { requireApiKey } from '../middlewares/api-key.js';

const router: Router = Router();

// SECURITY WALL: All routes in this file REQUIRE a valid Server-to-Server API Key
router.use(requireApiKey);

// Directory Management
router.post('/directory/invite', S2SController.inviteUser);
router.put('/directory/users/:userId/suspend', S2SController.suspendUser);

// Audit & Telemetry
router.get('/directory/audit-logs', S2SController.getAuditLogs);

export default router;