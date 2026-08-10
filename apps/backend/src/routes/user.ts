import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router: Router = Router();

// Wrap in closures to prevent ESM initialization errors
router.get('/me', 
  (req, res, next) => requireAuth(req, res, next), 
  (req, res, next) => UserController.getMyProfile(req as any, res, next)
);

router.get('/modules', 
  (req, res, next) => requireAuth(req, res, next), 
  (req, res, next) => UserController.getMyModules(req as any, res, next)
);

router.get('/onboarding-schema', 
  (req, res, next) => requireAuth(req, res, next), 
  (req, res, next) => UserController.getOnboardingSchema(req as any, res, next)
);

router.put('/platform-profile', 
  (req, res, next) => requireAuth(req, res, next), 
  (req, res, next) => UserController.updatePlatformProfile(req as any, res, next)
);

router.post('/complete-profile', 
  (req, res, next) => requireAuth(req, res, next), 
  (req, res, next) => UserController.completeProfile(req as any, res, next)
);

export default router;