// apps/backend/src/routes/superadmin.ts
import { Router } from 'express';
import { SuperAdminController } from '../controllers/superadmin.controller.js';
import { PlatformController } from '../controllers/platform.controller.js';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.js';

const router: Router = Router();

router.use(requireAuth);
router.use(requireSuperAdmin);

// Analytics & Telemetry (Routed to new Platform Controller)
router.get('/stats', PlatformController.getPlatformStats);
router.get('/telemetry', PlatformController.getSystemTelemetry);
router.post('/telemetry/flush', PlatformController.flushTelemetry);

// Entitlement Management
router.get('/features', PlatformController.getFeatureMatrix);
router.put('/features/:featureKey', PlatformController.updateFeatureFlag);
router.post('/plans', PlatformController.createPlan);
router.put('/plans/:planCode', PlatformController.updatePlan);

// Audits
router.get('/audits', SuperAdminController.getAuditLogs);

// Tenant Management
router.get('/tenants', SuperAdminController.listTenants);
router.get('/tenants/:tenantId', SuperAdminController.getTenant);
router.put('/tenants/:tenantId/status', SuperAdminController.updateTenantStatus);

// User Management
router.get('/users', SuperAdminController.listGlobalUsers);
router.put('/users/:userId/blacklist', SuperAdminController.blacklistUser);

export default router;