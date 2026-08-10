import { Response, NextFunction } from 'express';
import { QueryService } from '../services/query.service.js';
import { CryptoService } from '../services/crypto.service.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { redisClient } from '../db/redis.js';
import { AuthController } from './auth.controller.js';
import { EmailService } from '../services/email.service.js';
import { EventDispatcherService } from '../services/event-dispatcher.service.js';
import fs from 'fs';
import path from 'path';
import { pool } from '../db/index.js';

export class AdminController {
  // Generate Invite Links & Handle Global Identity Routing
  static async inviteUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const invitedBy = req.user?.userId;
      const { email, expireHours } = req.body;

      if (!tenantId || !invitedBy) return res.status(400).json({ error: 'User context invalid' });
      if (!email) return res.status(400).json({ error: 'Recipient email is required' });

      // 1. SMART CHECK: Does this human already exist in the global matrix?
      const existingUser = await QueryService.getGlobalUserByEmail(email);
      if (existingUser) {
        const userId = existingUser.id;

        // Check if they are already in THIS specific workspace
        const membershipCheck = await QueryService.getWorkspaceMembership(userId, tenantId);

        if (membershipCheck) {
          return res.status(400).json({ 
            error: `User is already associated with this workspace (Status: ${membershipCheck.status}).` 
          });
        }

        // Instantly map them to this workspace as PENDING (Waiting Room)
        await QueryService.addWorkspaceMembership(userId, tenantId, 'PENDING');

        // Fetch tenant branding for the email
        const tenantRecord = await QueryService.getTenantSettings(tenantId);

        // SEND WORKSPACE ADDED EMAIL (Assuming this method exists in your EmailService)
        if (EmailService.sendWorkspaceAddedNotification) {
            await EmailService.sendWorkspaceAddedNotification(email, tenantRecord?.name || 'A new workspace');
        }

        await QueryService.logEvent(tenantId, invitedBy, 'USER_ADDED_TO_WAITING_ROOM', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', { targetUserId: userId });

        return res.json({ 
          existingUser: true, 
          message: 'User recognized globally! They have been securely added to your Waiting Room.' 
        });
      }

      // 2. NEW USER: Proceed with standard token generation
      const rawToken = CryptoService.generateRandomToken();
      const tokenHash = CryptoService.hashToken(rawToken);

      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + (expireHours ? parseInt(expireHours) : 24));

      await QueryService.createInvitation(tenantId, email, tokenHash, invitedBy, expiresAt);

      const mockInviteLink = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/register?token=${rawToken}`;

      // SEND THE INVITE EMAIL
      await EmailService.sendInviteEmail(email, mockInviteLink);

      await QueryService.logEvent(tenantId, invitedBy, 'USER_INVITED', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', { email, expiresAt });

      return res.status(201).json({
        success: true,
        existingUser: false,
        inviteLink: mockInviteLink,
        message: 'Invitation link generated and dispatched.'
      });
    } catch (err) {
      next(err);
    }
  }

  // Fetch all pending outbound invitations
  static async getPendingInvitations(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // Ensure this matches the method name you added to QueryService
      const invitations = await QueryService.getPendingInvitationsByTenant(tenantId);
      return res.json(invitations);
    } catch (err) {
      next(err);
    }
  }

  // Revoke an outbound invitation manually
  static async revokeInvitation(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const inviteId = req.params.inviteId as string;

      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });

      // Using the scoped delete ensures an admin can only kill invites from their own workspace
      const deleted = await QueryService.deleteInvitation(inviteId, tenantId);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Invitation not found or already processed' });
      }

      // Optional: Log the revocation for audit purposes
      await QueryService.logEvent(
        tenantId,
        req.user?.userId || null,
        'INVITATION_REVOKED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { targetInviteId: inviteId }
      );

      return res.json({ success: true, message: 'Invitation link permanently revoked.' });
    } catch (err) {
      next(err);
    }
  }

  // --- DYNAMIC ONBOARDING SCHEMA (HR CONTROLS) ---
  static async getOnboardingSchema(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Context lost' });
      
      const context = await QueryService.getTenantOnboardingContext(tenantId);
      return res.json({ 
        schema: context?.onboarding_schema || [], 
        enforce: context?.enforce_profile_completion || false 
      });
    } catch (err) { next(err); }
  }

  static async updateOnboardingSchema(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId
      const { schema, enforce } = req.body;
      if (!tenantId || !userId) return res.status(400).json({ error: 'Context lost' });
      
      const updated = await QueryService.updateTenantOnboardingSchema(tenantId, schema, enforce);
      
      // Instantly re-evaluate the Admin's profile against the new schema!
      const profileData = await QueryService.getUserProfileData(userId, tenantId);
      const isProfileIncomplete = AuthController.isProfileMissingRequiredFields(schema, profileData);

      await QueryService.logEvent(tenantId, req.user?.userId || null, 'ONBOARDING_SCHEMA_UPDATED', req.ip || '', 'Browser', { enforce });
      
      return res.json({ 
        success: true, 
        schema: updated.onboarding_schema, 
        enforce: updated.enforce_profile_completion,
        isProfileIncomplete 
      });
    } catch (err) { next(err); }
  }

  // Create App Module
  static async registerModule(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { name, description } = req.body;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context invalid' });
      if (!name) return res.status(400).json({ error: 'Module name is required' });

      const module = await QueryService.createModule(tenantId, name, description);

      return res.status(201).json({ success: true, module });
    } catch (err) {
      next(err);
    }
  }

  // Fetch all registered modules for the tenant
  static async getModules(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const modules = await QueryService.getModulesByTenant(tenantId);
      return res.json(modules);
    } catch (err) {
      next(err);
    }
  }

  // Fetch all users belonging to the tenant directory
  static async getUsers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const users = await QueryService.getUsersByTenant(tenantId);
      return res.json(users);
    } catch (err) {
      next(err);
    }
  }

  // Suspend or Restore user access
  static async updateUserStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const adminId = req.user?.userId;
      const id = req.params.id as string;
      const { status } = req.body;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      if (id === adminId) {
        return res.status(400).json({ error: 'Operation denied: You cannot alter your own access status.' });
      }

      if (!['ACTIVE', 'SUSPENDED', 'PENDING'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status provided' });
      }

      const updatedUser = await QueryService.updateUserStatus(id, tenantId, status as any);
      
      // Fetch user email to send notification
      const userRecord = await QueryService.getUserByIdAndTenant(id, tenantId);
      if (userRecord && userRecord.email) {
        // SEND STATUS CHANGE EMAIL
        await EmailService.sendStatusChangeEmail(userRecord.email, status);
      }

      if (status === 'SUSPENDED') {
        // 15-minute ban to instantly kill live Access Tokens at the API edge
        await redisClient.setEx(`bl:tenant:${tenantId}:${id}`, 900, 'revoked');
        // NOTE: We intentionally do NOT revoke refresh tokens in the DB here! 
        // This allows for seamless account restoration.
      } else if (status === 'ACTIVE') {
        // If restored, lift the Redis block instantly
        await redisClient.del(`bl:tenant:${tenantId}:${id}`);
      }
      
      await QueryService.logEvent(
        tenantId,
        req.user?.userId || null,
        'USER_STATUS_CHANGED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { targetUserId: id, newStatus: status }
      );

      // ---DISPATCH EVENT
      // Priority 1 if SUSPENDED (Critical), Priority 2 if ACTIVE (Standard)
      const priority = status === 'SUSPENDED' ? 1 : 2;
      await EventDispatcherService.dispatch(tenantId, 'user.status.updated', {
        userId: id,
        status
      }, priority);

      return res.json({ success: true, user: updatedUser });
    } catch (err) {
      next(err);
    }
  }

  // Manage access for users inside the waiting room
  static async grantUserAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const adminId = req.user?.userId;
      
      // We extract roleIds here as well
      const { targetUserId, moduleIds, roleIds } = req.body; 

      if (!tenantId || !adminId) return res.status(400).json({ error: 'Context invalid' });
      if (!targetUserId) {
        return res.status(400).json({ error: 'Target user ID is required' });
      }

      // 1. Assign Modules
      if (Array.isArray(moduleIds)) {
        for (const moduleId of moduleIds) {
          await QueryService.assignUserModule(targetUserId, moduleId, adminId);
        }
      }

      // 2. Assign Roles (Reusing the existing DB logic!)
      if (Array.isArray(roleIds)) {
        for (const roleId of roleIds) {
          await QueryService.assignUserRole(targetUserId, roleId, adminId);
        }
      }

      // 3. Set user as Active!
      await QueryService.updateUserStatus(targetUserId, tenantId, 'ACTIVE');

      // 4. Fetch full user details and context for Webhook Delivery
      const userRecord = await QueryService.getUserByIdAndTenant(targetUserId, tenantId);
      const accessContext = await QueryService.getUserAccessContext(targetUserId, tenantId);

      await QueryService.logEvent(
        tenantId,
        adminId,
        'ACCESS_GRANTED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { targetUserId, moduleIds, roleIds }
      );

      // DISPATCH CRITICAL IDENTITY EVENT TO WEBHOOK SUBSCRIBERS
      await EventDispatcherService.dispatch(tenantId, 'user.access.granted', {
        userId: targetUserId,
        email: userRecord?.email,
        firstName: userRecord?.first_name,
        lastName: userRecord?.last_name,
        status: 'ACTIVE',
        roles: accessContext.roles,
        modules: accessContext.modules,
        isAdmin: userRecord?.is_tenant_admin || false
      }, 1); // Priority 1

      return res.json({ success: true, message: 'Access granted. User is now ACTIVE.' });
    } catch (err) {
      next(err);
    }
  }

  // Fetch system audit logs
  static async getAuditLogs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const logs = await QueryService.getAuditLogs(tenantId);
      return res.json(logs);
    } catch (err) {
      next(err);
    }
  }

  // --- RBAC ENDPOINTS ---

  static async getRoles(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const roles = await QueryService.getRoles(tenantId);
      return res.json(roles);
    } catch (err) {
      next(err);
    }
  }

  static async getPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const permissions = await QueryService.getPermissions(tenantId);
      return res.json(permissions);
    } catch (err) {
      next(err);
    }
  }

  static async createRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { name, description } = req.body;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      if (!name) return res.status(400).json({ error: 'Role name is required' });

      const role = await QueryService.createRole(tenantId, name, description);
      return res.status(201).json(role);
    } catch (err) {
      next(err);
    }
  }

  static async getRoleUsers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const roleId = req.params.roleId as string;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const users = await QueryService.getRoleUsers(tenantId, roleId);
      return res.json(users);
    } catch (err) {
      next(err);
    }
  }

  // Bulk grant a role to multiple users
  static async grantBulkRoleAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const adminId = req.user?.userId;
      const tenantId = req.user?.tenantId;
      const { roleId, userIds } = req.body;

      if (!adminId || !tenantId) return res.status(400).json({ error: 'Context invalid' });
      if (!roleId || !Array.isArray(userIds)) {
        return res.status(400).json({ error: 'Role ID and array of User IDs are required' });
      }

      for (const userId of userIds) {
        await QueryService.assignUserRole(userId, roleId, adminId);
      }
      await EventDispatcherService.dispatch(tenantId, 'user.role.granted', { userIds, roleId }, 2);

      return res.json({ success: true, message: `Role granted to ${userIds.length} personnel.` });
    } catch (err) {
      next(err);
    }
  }

  // Revoke a role from a single user
  static async revokeRoleAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const userId = req.params.userId as string;
      const roleId = req.params.roleId as string;

      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });

      await QueryService.revokeUserRole(userId, roleId);
      await EventDispatcherService.dispatch(tenantId, 'user.role.revoked', { userId, roleId }, 1);
      return res.json({ success: true, message: 'Role revoked successfully' });
    } catch (err) {
      next(err);
    }
  }

  // --- MODULE ACCESS MAP ENDPOINTS ---

  static async getModuleUsers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { moduleId } = req.params;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const users = await QueryService.getModuleUsers(tenantId, moduleId as string);
      return res.json(users);
    } catch (err) {
      next(err);
    }
  }

  static async revokeModuleAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { userId, moduleId } = req.params;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      await QueryService.revokeModuleAccess(tenantId, userId as string, moduleId as string);
      await EventDispatcherService.dispatch(tenantId, 'user.module.revoked', { userId, moduleId }, 1);
      return res.json({ success: true, message: 'Access revoked successfully' });
    } catch (err) {
      next(err);
    }
  }

  // Bulk grant module access to multiple users via the Modal
  static async grantBulkModuleAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const adminId = req.user?.userId;
      const tenantId = req.user?.tenantId;
      const { moduleId, userIds, accessLevel = 'READ' } = req.body;

      if (!adminId || !tenantId) return res.status(400).json({ error: 'Context invalid' });
      if (!moduleId || !Array.isArray(userIds)) {
        return res.status(400).json({ error: 'Module ID and array of User IDs are required' });
      }

      for (const userId of userIds) {
        await QueryService.assignUserModule(userId, moduleId, adminId, accessLevel);
      }
      await EventDispatcherService.dispatch(tenantId, 'user.module.granted', { userIds, moduleId }, 2);

      return res.json({ success: true, message: `Access granted to ${userIds.length} personnel.` });
    } catch (err) {
      next(err);
    }
  }

  // Update a single user's Read/Write access level from the table dropdown
  static async updateModuleAccessLevel(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const adminId = req.user?.userId;
      const moduleId = req.params.moduleId as string;
      const userId = req.params.userId as string;
      const { accessLevel } = req.body;

      if (!adminId) return res.status(400).json({ error: 'Context invalid' });
      if (!['READ', 'WRITE'].includes(accessLevel)) {
        return res.status(400).json({ error: 'Invalid access level' });
      }

      await QueryService.assignUserModule(userId, moduleId, adminId, accessLevel);

      return res.json({ success: true, message: 'Access level updated' });
    } catch (err) {
      next(err);
    }
  }

  // --- ADD TO MODULES SECTION ---
  static async updateModule(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const moduleId = req.params.moduleId as string;
      const { name, description } = req.body;
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });
      
      const updated = await QueryService.updateModule(tenantId, moduleId, name, description);
      return res.json({ success: true, module: updated });
    } catch (err) { next(err); }
  }

  static async deleteModule(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const moduleId = req.params.moduleId as string;
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });
      
      await QueryService.deleteModule(tenantId, moduleId);
      await QueryService.logEvent(tenantId, req.user?.userId || null, 'MODULE_DELETED', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', { moduleId });
      return res.json({ success: true, message: 'Asset and all associated access purged.' });
    } catch (err) { next(err); }
  }

  // --- ADD TO RBAC SECTION ---
  static async updateRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const roleId = req.params.roleId as string;
      const { name, description } = req.body;
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });
      
      const updated = await QueryService.updateRole(tenantId, roleId, name, description);
      return res.json({ success: true, role: updated });
    } catch (err) { next(err); }
  }

  static async deleteRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const roleId = req.params.roleId as string;
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Context invalid' });
      
      await QueryService.deleteRole(tenantId, roleId);
      await QueryService.logEvent(tenantId, req.user?.userId || null, 'ROLE_DELETED', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', { roleId });
      return res.json({ success: true, message: 'Role and all associated personnel purged.' });
    } catch (err) { next(err); }
  }

  // --- SECURITY ENDPOINTS ---

  static async getActiveSessions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const sessions = await QueryService.getActiveSessions(tenantId);
      return res.json(sessions);
    } catch (err) {
      next(err);
    }
  }

  static async revokeSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const adminId = req.user?.userId;
      const { tokenId } = req.params;
      const userId = req.params.userId as string;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      if (userId === adminId) {
        return res.status(400).json({ error: 'Operation denied: You cannot force reset your own master password.' });
      }

      // 1. Revoke the long-lived refresh token in PostgreSQL
      const revokedSession = await QueryService.revokeSession(tenantId, tokenId as string);

      // 2. Blacklist the user in Redis to instantly kill any active Access Tokens
      if (revokedSession && revokedSession.user_id) {
        // Set expiry to 15 minutes (900 seconds) so Redis cleans up automatically
        await redisClient.setEx(`bl:tenant:${tenantId}:${revokedSession.user_id}`, 900, 'revoked');
      }

      // --- DISPATCH EVENT (Priority 1 - Critical Security)
      await EventDispatcherService.dispatch(tenantId, 'user.session.revoked', {
        userId: revokedSession?.user_id,
        tokenId,
        reason: 'admin_revoked'
      }, 1);

      return res.json({ success: true, message: 'Session terminated successfully' });
    } catch (err) {
      next(err);
    }
  }

  // --- CREDENTIAL CONTROLS ---

  static async triggerPasswordReset(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const adminId = req.user?.userId;
      const userId = req.params.userId as string;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      if (userId === adminId) {
        return res.status(400).json({ error: 'Operation denied: You cannot force reset your own master password.' });
      }

      // 1. Fetch the target user's email
      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (!userRecord || !userRecord.email) {
        return res.status(404).json({ error: 'User not found in directory' });
      }

      // 2. Scramble the password (use a highly secure random hash so they cannot log in)
      const randomScramble = await CryptoService.hashPassword(CryptoService.generateRandomToken());
      await QueryService.updateUserPassword(userRecord.email, randomScramble);

      // 3. Nuke all database sessions for this user
      await QueryService.revokeAllUserTokensInWorkspace(userId, tenantId);
      // 4. Blacklist the user in Redis to instantly kill live Access Tokens
      await redisClient.setEx(`bl:tenant:${tenantId}:${userId}`, 900, 'revoked');

      // 5. Send the notification email (NOT an OTP)
      await EmailService.sendForceResetNotification(userRecord.email);

      // 6. Log the severe security action
      await QueryService.logEvent(
        tenantId,
        adminId || null,
        'ADMIN_FORCED_PASSWORD_RESET',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { targetUserId: userId }
      );

      // --- DISPATCH EVENT (Priority 1 - Critical Security)
      await EventDispatcherService.dispatch(tenantId, 'user.password_reset.forced', {
        userId,
        reason: 'admin_security_action'
      }, 1);
      
      return res.json({ success: true, message: 'Credentials invalidated, sessions killed, and user notified.' });
    } catch (err) {
      next(err);
    }
  }

  static async clearSecurityLockout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const adminId = req.user?.userId;
      const userId = req.params.userId as string;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // 1. Delete the user's blacklist/lockout record from Redis
      const redisKey = `bl:tenant:${tenantId}:${userId}`;
      await redisClient.del(redisKey);

      // 2. Fetch the user's email to notify them
      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (userRecord && userRecord.email) {
        await EmailService.sendLockoutClearedEmail(userRecord.email);
      }

      // 3. Log the security action
      await QueryService.logEvent(
        tenantId,
        adminId || null,
        'SECURITY_LOCKOUT_CLEARED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { targetUserId: userId }
      );
      
      return res.json({ success: true, message: 'Account lockout cleared and user notified.' });
    } catch (err) {
      next(err);
    }
  }

  // --- TENANT SETTINGS ENDPOINTS ---

  static async getTenantSettings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const settings = await QueryService.getTenantSettings(tenantId);
      
      // Check active entitlements
      const themeEntitlement = await QueryService.checkTenantEntitlement(tenantId, 'customTheme');
      const webhookEntitlement = await QueryService.checkTenantEntitlement(tenantId, 'webhooksIntegration');

      return res.json({
        id: settings.id,
        name: settings.name, 
        customDomain: themeEntitlement.isAllowed ? settings.custom_domain : '',
        logoUrl: themeEntitlement.isAllowed ? settings.logo_url : '',
        themeColor: themeEntitlement.isAllowed ? settings.theme_color : '#c87c0a',
        locks: {
          customTheme: !themeEntitlement.isAllowed,
          webhooksIntegration: !webhookEntitlement.isAllowed
        }
      });
    } catch (err) {
      next(err);
    }
  }

  // 1. STAGING PHASE: Just save the file to disk and return the URL
  static async uploadWorkspaceLogo(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Generate the public URL path that React will use for the live preview
      const logoUrl = `/uploads/${req.file.filename}`;

      // We are NOT touching the database here anymore!
      return res.json({ 
        success: true, 
        message: 'Logo staged for preview',
        logoUrl 
      });
    } catch (err) {
      next(err);
    }
  }

  // 2. COMMIT PHASE: Save all settings and clean up old files
  static async updateTenantSettings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const { name, customDomain, logoUrl, themeColor } = req.body;
      if (!name) return res.status(400).json({ error: 'Company Name is required' });

      // Fetch current settings to check if the logo was actually replaced
      const currentTenant = await QueryService.getTenantSettings(tenantId);

      // Check Entitlements to see what they are actually allowed to save
      const themeEntitlement = await QueryService.checkTenantEntitlement(tenantId, 'customTheme');

      // SMART FILTER: Only accept incoming premium values if they have the tier
      // Otherwise, securely revert to the previous values from the database
      const finalLogoUrl = themeEntitlement.isAllowed ? logoUrl : currentTenant.logo_url;
      const finalThemeColor = themeEntitlement.isAllowed ? themeColor : currentTenant.theme_color;
      const finalCustomDomain = themeEntitlement.isAllowed ? customDomain : currentTenant.custom_domain;

      // Obliterate the old image from the hard drive ONLY if it was legally replaced
      if (currentTenant && currentTenant.logo_url && currentTenant.logo_url !== finalLogoUrl) {
        if (currentTenant.logo_url.startsWith('/uploads/')) {
          const oldFilePath = path.join(process.cwd(), 'public', currentTenant.logo_url);
          if (fs.existsSync(oldFilePath)) fs.unlinkSync(oldFilePath);
        }
      }

      // Commit the final state to PostgreSQL
      const updatedSettings = await QueryService.updateTenantSettings(tenantId, {
        name,
        customDomain: finalCustomDomain,
        logoUrl: finalLogoUrl,
        themeColor: finalThemeColor
      });

      return res.json({ success: true, message: 'Workspace settings committed', settings: updatedSettings });
    } catch (err) {
      next(err);
    }
  }

  // --- BILLING & SUBSCRIPTIONS ---

  static async getBillingStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // 1. Fetch Subscription Data
      const subQuery = `
        SELECT ts.plan_code, ts.subscription_status, pd.name as plan_name, pd.monthly_price_usd, pd.tier_rank
        FROM tenant_subscriptions ts
        JOIN plan_definitions pd ON ts.plan_code = pd.code
        WHERE ts.tenant_id = $1
      `;
      const subRes = await pool.query(subQuery, [tenantId]);

      // Fallback in case the tenant lacks a subscription row entirely
      const subscriptionData = subRes.rows.length > 0 ? subRes.rows[0] : {
         plan_code: 'FREE_TIER',
         subscription_status: 'ACTIVE',
         plan_name: 'Free Tier',
         monthly_price_usd: 0,
         tier_rank: 0
      };

      // 2. Fetch MAU Limits
      const mauQuota = await QueryService.getTenantMauQuota(tenantId);
      
      // 3. Fetch API Limits
      const apiQuota = await QueryService.getTenantApiQuota(tenantId);
      
      // 4. Fetch LIVE API usage directly from Redis
      const currentMonth = new Date().toISOString().slice(0, 7); 
      const apiUsageKey = `quota:api_usage:${tenantId}:${currentMonth}`;
      const currentApiUsageStr = await redisClient.get(apiUsageKey);

      return res.json({
        subscription: subRes.rows[0],
        usage: {
          mau: { 
            // Safely check if mauQuota exists before reading current_usage
            current: mauQuota?.current_usage ? parseInt(mauQuota.current_usage.toString(), 10) : 0,
            max: mauQuota?.max_allowed ?? null 
          },
          api: { 
            current: parseInt(currentApiUsageStr || '0', 10), 
            max: apiQuota?.max_allowed ?? null
          }
        }
      });
    } catch (err) {
      next(err);
    }
  }

  static async getAvailablePlans(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const query = `
        SELECT code, name, monthly_price_usd, max_mau, max_api_requests, tier_rank 
        FROM plan_definitions 
        WHERE is_active = TRUE 
        ORDER BY tier_rank ASC
      `;
      const result = await pool.query(query);
      return res.json(result.rows);
    } catch (err) {
      next(err);
    }
  }

  static async upgradePlan(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { planCode } = req.body;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      if (!planCode) return res.status(400).json({ error: 'Target plan code required' });

      // Fetch the new plan details to get the name and limits for the email
      const planQuery = 'SELECT name, max_mau, max_api_requests FROM plan_definitions WHERE code = $1';
      const planRes = await pool.query(planQuery, [planCode]);
      
      if (planRes.rows.length === 0) {
        return res.status(404).json({ error: 'Invalid plan code selected.' });
      }
      const newPlan = planRes.rows[0];

      // Mock Checkout: Directly update the tenant's plan
      await pool.query(
        'UPDATE tenant_subscriptions SET plan_code = $1 WHERE tenant_id = $2',
        [planCode, tenantId]
      );

      // Audit Log
      await QueryService.logEvent(
        tenantId, req.user?.userId || null, 'SUBSCRIPTION_UPGRADED', req.ip || '127.0.0.1', 'System', { newPlan: planCode }
      );

      // CRITICAL: Flush the Redis cache so the Quota Engine instantly recognizes the new limits
      await redisClient.del(`quota:api_limit:${tenantId}`);
      await redisClient.del(`entitlement:${tenantId}:*`); // Flush entitlement cache

      // Dispatch Upgrade Emails to Workspace Admins
      try {
        const admins = await QueryService.getTenantAdmins(tenantId);
        for (const admin of admins) {
          await EmailService.sendPlanUpgradeEmail(
            admin.email, 
            newPlan.name, 
            newPlan.max_mau, 
            newPlan.max_api_requests
          );
        }
      } catch (emailErr) {
        console.error('Non-fatal: Failed to notify admins of plan upgrade', emailErr);
      }

      return res.json({ success: true, message: 'Plan upgraded successfully!' });
    } catch (err) {
      next(err);
    }
  }

  // --- WEBHOOK MANAGEMENT ENDPOINTS ---

  static async registerWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const { url, events } = req.body;

      if (!tenantId) return res.status(400).json({ error: 'Tenant context invalid' });
      if (!url) return res.status(400).json({ error: 'Webhook URL is required' });

      // Generate the HMAC signing secret
      const signingSecret = CryptoService.generateWebhookSecret();

      const endpoint = await QueryService.createWebhookEndpoint(tenantId, url, signingSecret, events);

      await QueryService.logEvent(
        tenantId,
        req.user?.userId || null,
        'WEBHOOK_ENDPOINT_REGISTERED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { url, events }
      );

      return res.status(201).json({
        success: true,
        endpointId: endpoint.id,
        signingSecret: endpoint.signing_secret,
        message: 'Webhook endpoint registered successfully.'
      });
    } catch (err) {
      next(err);
    }
  }

  static async getWebhooks(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });
      
      const webhooks = await QueryService.getWebhooksByTenant(tenantId);
      return res.json(webhooks);
    } catch (err) {
      next(err);
    }
  }

  static async deleteWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      const webhookId = req.params.id as string;
      
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      const deleted = await QueryService.deleteWebhookEndpoint(webhookId, tenantId);
      
      if (!deleted) {
        return res.status(404).json({ error: 'Webhook not found' });
      }

      await QueryService.logEvent(
        tenantId,
        req.user?.userId || null,
        'WEBHOOK_ENDPOINT_DELETED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { webhookId }
      );

      return res.json({ success: true, message: 'Webhook endpoint removed.' });
    } catch (err) {
      next(err);
    }
  }

  // --- GLOBAL SGC & AUDIT RECOVERY (PRE-FLIGHT CHECK) ---
  static async getPendingSyncCount(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // 1. Pre-flight Identies
      const isClientServerDown = await QueryService.getRecentWebhookFailures(tenantId);
      const syncTargetUsers = await QueryService.getUnsyncedUsersForTenant(tenantId);

      // 2. Pre-flight Dead-Letters (Audits, Roles, etc.)
      const failedDeliveries = await QueryService.getFailedWebhookDeliveries(tenantId);

      // Sum the total pending actions
      const totalPending = syncTargetUsers.length + failedDeliveries.length;

      return res.json({
        success: true,
        count: totalPending,
        details: {
          identities: syncTargetUsers.length,
          deadLetters: failedDeliveries.length
        },
        clientServerWarning: isClientServerDown
      });
    } catch (err) {
      next(err);
    }
  }
  
  // --- GLOBAL SGC & AUDIT RECOVERY (EXECUTION) ---
  static async syncAllPendingData(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) return res.status(400).json({ error: 'Tenant context lost' });

      // 🛡️ DDOS / SPAM PROTECTION: 60-Second Redis Cooldown Lock
      const lockKey = `lock:sgc_sync:${tenantId}`;
      const acquiredLock = await redisClient.set(lockKey, 'locked', { EX: 60, NX: true });

      if (!acquiredLock) {
        return res.status(429).json({ 
          error: 'Global sync is currently cooling down. To prevent overwhelming target infrastructure, please wait 60 seconds.' 
        });
      }

      let dispatchedCount = 0;

      // ==========================================
      // PHASE 1: RECONCILE IDENTITIES
      // ==========================================
      const activeIdentityEndpoints = await QueryService.getActiveWebhookEndpoints(tenantId, 'identity.sync.forced');
      
      if (activeIdentityEndpoints.length > 0) {
        const unsyncedUsers = await QueryService.getUnsyncedUsersForTenant(tenantId);
        
        for (const user of unsyncedUsers) {
          const accessContext = await QueryService.getUserAccessContext(user.id, tenantId);
          
          const syncPayload = {
            userId: user.id,
            email: user.email,
            firstName: user.first_name,
            lastName: user.last_name,
            status: user.workspace_status || user.status, 
            roles: accessContext?.roles || [],
            modules: accessContext?.modules || [],
            isAdmin: user.is_tenant_admin || false
          };

          await EventDispatcherService.dispatch(tenantId, 'identity.sync.forced', syncPayload, 2);
          dispatchedCount++;
        }
      }

      // ==========================================
      // PHASE 2: RESURRECT DEAD-LETTER EVENTS
      // ==========================================
      const failedDeliveries = await QueryService.getFailedWebhookDeliveries(tenantId);

      for (const delivery of failedDeliveries) {
        // Reset the attempts ledger in the database
        await QueryService.resetDeliveryLog(delivery.id);
        
        // Use the clean abstraction layer!
        await EventDispatcherService.resurrect(
          tenantId,
          delivery.event_type,
          delivery.payload,
          delivery.endpoint_id,
          delivery.id,
          3 // Priority 3
        );
        dispatchedCount++;
      }

      // ✨ EARLY EXIT
      if (dispatchedCount === 0) {
        await redisClient.del(lockKey); 
        return res.json({
          success: true,
          count: 0,
          alreadySynced: true,
          clientServerWarning: false,
          details: 'All state and audit data is fully synchronized. No redundant sync required.'
        });
      }

      const isClientServerDown = await QueryService.getRecentWebhookFailures(tenantId);

      await QueryService.logEvent(
        tenantId,
        req.user?.userId || null,
        'GLOBAL_STATE_RECOVERY_TRIGGERED',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { count: dispatchedCount, serverDownWarning: isClientServerDown }
      );

      return res.json({ 
        success: true, 
        count: dispatchedCount,
        details: isClientServerDown 
          ? `Queued ${dispatchedCount} recovery payloads. ⚠️ Warning: Recent webhook deliveries to this tenant have failed. Payloads will retry automatically.`
          : `Successfully queued ${dispatchedCount} state and event payloads for delivery.` 
      });
    } catch (err) {
      next(err);
    }
  }  
}