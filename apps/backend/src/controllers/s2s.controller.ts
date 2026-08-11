import { Response, NextFunction } from 'express';
import { ApiKeyRequest } from '../middlewares/api-key.js';
import { QueryService } from '../services/query.service.js';
import { CryptoService } from '../services/crypto.service.js';
import { EmailService } from '../services/email.service.js';
import { EventDispatcherService } from '../services/event-dispatcher.service.js';
import { redisClient } from '../db/redis.js';

export class S2SController {
  
  // Invite User via Server-to-Server API
  static async inviteUser(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string; 
      const { email, expireHours } = req.body;

      if (!tenantId || !email) return res.status(400).json({ error: 'Tenant ID and Email are required.' });

      // Checks if this human already exist in the global matrix
      const existingUser = await QueryService.getGlobalUserByEmail(email);
      
      if (existingUser) {
        const userId = existingUser.id;

        const membershipCheck = await QueryService.getWorkspaceMembership(userId, tenantId);

        if (membershipCheck) {
          return res.status(400).json({ 
            error: `User is already associated with this workspace (Status: ${membershipCheck.status}).` 
          });
        }
        
        await QueryService.addWorkspaceMembership(userId, tenantId, 'PENDING');

        const tenantRecord = await QueryService.getTenantSettings(tenantId);

        if (EmailService.sendWorkspaceAddedNotification) {
            await EmailService.sendWorkspaceAddedNotification(email, tenantRecord?.name || 'A new workspace');
        }

        await QueryService.logEvent(tenantId, null, 'API_USER_ADDED', req.ip || '0.0.0.0', 'AuthEntry Node SDK', { targetUserId: userId });
        
        return res.json({ success: true, existingUser: true, message: 'Existing user mapped to Waiting Room and notified.' });
      }

      // NEW USER: Generates standard invitation link
      const rawToken = CryptoService.generateRandomToken();
      const tokenHash = CryptoService.hashToken(rawToken);

      // Robustly parses expireHours to prevent NaN evaluation
      let parsedHours = parseInt(String(expireHours), 10);
      if (isNaN(parsedHours)) {
        parsedHours = 24; // Fallback safely if SDK passes invalid data types
      }

      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + parsedHours);

      await QueryService.createInvitation(tenantId, email, tokenHash, null, expiresAt);
      
      const inviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/register?token=${rawToken}`;

      await EmailService.sendInviteEmail(email, inviteLink);

      await QueryService.logEvent(tenantId, null, 'API_USER_INVITED', req.ip || '0.0.0.0', 'AuthEntry Node SDK', { email, expiresAt });
      
      return res.status(201).json({ success: true, existingUser: false, message: 'User invited via API successfully.' });
    } catch (err) {
      next(err);
    }
  }

  // Suspend User via Server-to-Server API
  static async suspendUser(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string;
      
      const userId = req.params.userId as string;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const updated = await QueryService.updateUserStatus(userId, tenantId, 'SUSPENDED');
      if (!updated) return res.status(404).json({ error: 'User not found in this workspace.' });

      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (userRecord && userRecord.email) {
        await EmailService.sendStatusChangeEmail(userRecord.email, 'SUSPENDED');
      }

      await QueryService.revokeAllUserTokensInWorkspace(userId, tenantId);      
      await redisClient.setEx(`bl:tenant:${tenantId}:${userId}`, 900, 'revoked');

      await QueryService.logEvent(tenantId, null, 'API_USER_SUSPENDED', req.ip || '0.0.0.0', 'AuthEntry Node SDK', { targetUserId: userId });

      return res.json({ success: true, message: 'User suspended, sessions revoked, and live tokens killed.' });
    } catch (err) {
      next(err);
    }
  }

  // Fetches Audit Logs via Server-to-Server API
  static async getAuditLogs(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string;
      const limit = parseInt(req.query.limit as string) || 50;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const logs = await QueryService.getAuditLogs(tenantId, limit); 

      return res.json({ success: true, logs });
    } catch (err) {
      next(err);
    }
  }

  // Webhook Registration via Server-to-Server API
  static async registerWebhook(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string;
      const { url, events } = req.body;

      if (!tenantId || !url) {
        return res.status(400).json({ error: 'Tenant context and URL are required.' });
      }

      // Generates a secure, unique HMAC signing secret for this endpoint
      const signingSecret = CryptoService.generateWebhookSecret();

      const endpoint = await QueryService.createWebhookEndpoint(tenantId, url, signingSecret, events);

      await QueryService.logEvent(tenantId, null, 'API_WEBHOOK_REGISTERED', req.ip || '0.0.0.0', 'AuthEntry Node SDK', { url });

      return res.status(201).json({
        success: true,
        endpointId: endpoint.id,
        signingSecret: endpoint.signing_secret, // The SDK stores this securely on the client's backend
        message: 'Webhook endpoint registered successfully.'
      });
    } catch (err) {
      next(err);
    }
  }

  // Emergency SGC Sync via Server-to-Server API
  static async syncUser(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string;
      const userId = req.params.userId as string;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // Fetches the absolute latest state from the database
      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (!userRecord) {
        return res.status(404).json({ error: 'User not found in this workspace.' });
      }

      const accessContext = await QueryService.getUserAccessContext(userId, tenantId);

      // Constructs the SCIM-compliant Sync Payload
      const syncPayload = {
        userId: userRecord.id,
        email: userRecord.email,
        firstName: userRecord.first_name,
        lastName: userRecord.last_name,
        status: userRecord.status,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isAdmin: userRecord.is_tenant_admin
      };

      // Dispatches directly to the webhook queue, bypassing regular event triggers
      await EventDispatcherService.dispatch(tenantId, 'identity.sync.forced', syncPayload);

      await QueryService.logEvent(tenantId, null, 'API_SGC_SYNC_TRIGGERED', req.ip || '0.0.0.0', 'AuthEntry Node SDK', { targetUserId: userId });

      return res.json({ 
        success: true, 
        message: 'State Generation & Consolidation (SGC) dispatched to registered webhooks.' 
      });
    } catch (err) {
      next(err);
    }
  }

  static async getUserDetails(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenantId as string;
      const userId = req.params.userId as string;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      if (!userId) return res.status(400).json({ error: 'User ID parameter is required' });

      // Fetches user base record
      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (!userRecord) {
        return res.status(404).json({ error: 'User not found in this workspace directory.' });
      }

      // Aggregates Roles & Modules
      const accessContext = await QueryService.getUserAccessContext(userId, tenantId);

      // Returns aggregated S2S user object
      return res.json({
        success: true,
        user: {
          id: userRecord.id,
          email: userRecord.email,
          firstName: userRecord.first_name,
          lastName: userRecord.last_name,
          status: userRecord.status,
          isAdmin: userRecord.is_tenant_admin,
          roles: accessContext.roles,
          modules: accessContext.modules
        }
      });
    } catch (err) {
      next(err);
    }
  }
}