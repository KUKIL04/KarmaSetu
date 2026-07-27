// apps/backend/src/controllers/platform.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { PlatformService } from '../services/platform.service.js';

export class PlatformController {
  
  static async getPlatformStats(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const stats = await PlatformService.getGlobalStats();
      return res.json(stats);
    } catch (err) {
      next(err);
    }
  }

  static async getSystemTelemetry(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const slowQueries = await PlatformService.getSystemTelemetryLogs();
      return res.json({ slowQueries });
    } catch (err) {
      next(err);
    }
  }

  static async flushTelemetry(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const actorId = req.user?.userId;
      const ip = req.ip || '127.0.0.1';
      
      if (!actorId) return res.status(401).json({ error: 'Unauthorized' });

      await PlatformService.flushTelemetry(actorId, ip);
      return res.json({ success: true, message: 'Telemetry buffer flushed successfully.' });
    } catch (err) {
      next(err);
    }
  }
}