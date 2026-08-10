import { Request, Response, NextFunction } from 'express';
import { QueryService } from '../services/query.service.js';
import { CryptoService } from '../services/crypto.service.js';
import { redisClient } from '../db/redis.js';
import { OtpService } from '../services/otp.service.js';
import { AuthenticatedRequest } from '../middlewares/auth.js';
import { ApiKeyRequest } from '../middlewares/api-key.js';
import crypto from 'crypto';

export class AuthController {
  // --- DEDICATED SUPERADMIN LOGIN ---
  static async superAdminLogin(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and Password are required' });
      }

      // Query the global identity matrix directly, bypassing workspace memberships
      const user = await QueryService.getUserByEmailForAuth(email);
      
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Instant denial if they lack the hardware flag
      if (!user.is_superadmin) {
        return res.status(403).json({ error: 'Terminal Access Denied: SuperAdmin clearance required.' });
      }

      const match = await CryptoService.verifyPassword(password, user.password_hash);
      
      if (!match) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // Generate the token. We pass 'SYSTEM' as the tenant ID since they sit above all tenants.
      const accessToken = CryptoService.generateAccessToken({
        userId: user.id,
        tenantId: 'SYSTEM',
        isAdmin: true,
      });

      // Generate and store the SuperAdmin Refresh Token
      const rawRefreshToken = CryptoService.generateRandomToken();
      const hashedRefresh = CryptoService.hashToken(rawRefreshToken);
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);

      await QueryService.saveRefreshToken(user.id, 'SYSTEM', hashedRefresh, expiry);

      // Log the login event directly to the highly secure superadmin_audit_logs
      await QueryService.logSuperAdminEvent(user.id, 'SUPERADMIN_LOGIN', req.ip || '127.0.0.1');

      return res.json({
        accessToken,
        refreshToken: rawRefreshToken,
        user: {
          id: user.id,
          email: user.email,
          firstName: user.first_name,
          lastName: user.last_name,
          isSuperAdmin: true,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  // Helper to dynamically check if the user is missing required fields
  static isProfileMissingRequiredFields(schema: any[], data: any): boolean {
    if (!schema || !Array.isArray(schema)) return false;
    
    const requiredFieldIds = schema.filter(f => f.required).map(f => f.id);
    if (requiredFieldIds.length === 0) return false;
    if (!data) return true; 
    
    for (const fieldId of requiredFieldIds) {
      if (data[fieldId] === undefined || data[fieldId] === null || data[fieldId] === '') {
        return true; // Found a missing required field!
      }
    }
    return false;
  }
  
  // Login Endpoint
  // --- 1. THE UPDATED LOGIN METHOD ---
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, redirectUri, targetTenantId } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and Password are required' });
      }

      // 1. Check if they have ANY workspaces
      const workspaces = await QueryService.getTenantsByEmail(email);
      if (workspaces.length === 0) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // 2. OAUTH TARGETING: If a specific target was requested via URL, isolate it first.
      let contextualWorkspaces = workspaces;
      if (targetTenantId) {
        contextualWorkspaces = workspaces.filter(w => w.tenant_id === targetTenantId);
        
        if (contextualWorkspaces.length === 0) {
          console.warn(`[SECURITY] Blocked cross-tenant login attempt. User attempted to target ${targetTenantId}`);
          return res.status(403).json({ 
            error: 'OAUTH_SECURITY_VIOLATION',
            message: 'The requested workspace context is invalid or you do not have permission to access it.'
          });
        }
      }

      // 3. SUPERADMIN FREEZE CHECK (Tenant Status)
      const activeWorkspaces = contextualWorkspaces.filter(w => w.tenant_status === 'ACTIVE');
      if (activeWorkspaces.length === 0) {
        const match = await CryptoService.verifyPassword(password, contextualWorkspaces[0].password_hash);
        if (!match) return res.status(401).json({ error: 'Invalid credentials' });

        const tenantNames = contextualWorkspaces.map(w => w.company_name).join(', ');
        return res.status(403).json({ 
          error: 'WORKSPACE_FROZEN', 
          message: contextualWorkspaces.length === 1
            ? `Your workspace (${tenantNames}) has been suspended.`
            : `Your associated workspaces (${tenantNames}) have been suspended.`
        });
      }

      // 4. HR ADMIN SUSPENSION CHECK (User Status)
      const accessibleWorkspaces = activeWorkspaces.filter(w => w.status !== 'SUSPENDED');
      if (accessibleWorkspaces.length === 0) {
        const match = await CryptoService.verifyPassword(password, activeWorkspaces[0].password_hash);
        if (!match) return res.status(401).json({ error: 'Invalid credentials' });

        return res.status(403).json({ 
          error: 'USER_SUSPENDED', 
          message: 'Your access to this workspace has been suspended by your administrator.'
        });
      }

      // Proceed ONLY with the first ACTIVE workspace
      const targetRecord = activeWorkspaces[0];

      // 1. Check Global Platform Blacklist FIRST
      const blacklistKey = `bl:user:${targetRecord.user_id}`;
      const isBlacklisted = await redisClient.get(blacklistKey);
      if (isBlacklisted) {
        return res.status(403).json({ error: 'Access Denied: Your global identity has been suspended by the platform administrator.' });
      }

      // 2. Check Brute-Force Password Lockout (SEPARATE KEY)
      const lockoutKey = `lockout:user:${targetRecord.user_id}`;
      const isLocked = await redisClient.get(lockoutKey);
      
      if (isLocked) {
        return res.status(403).json({ error: 'Account locked due to too many failed attempts. Please wait 15 minutes.' });
      }

      const match = await CryptoService.verifyPassword(password, targetRecord.password_hash);
      
      if (!match) {
        const attemptsKey = `login_attempts:${targetRecord.user_id}`;
        const attempts = await redisClient.incr(attemptsKey);
        
        if (attempts === 1) await redisClient.expire(attemptsKey, 900);

        if (attempts >= 3) {
          await redisClient.setEx(lockoutKey, 900, 'locked'); 
          await redisClient.del(attemptsKey);
          return res.status(403).json({ error: 'Maximum attempts reached. Account locked for 15 minutes.' });
        }

        return res.status(401).json({ error: `Invalid credentials. ${3 - attempts} attempts remaining.` });
      }

      // Clear the brute-force tracking keys upon successful login
      await redisClient.del(lockoutKey);
      await redisClient.del(`login_attempts:${targetRecord.user_id}`);

      // Clear the Tenant-Specific security lockout (resolves the Penalty Box bug!)
      await redisClient.del(`bl:tenant:${targetRecord.tenant_id}:${targetRecord.user_id}`);

      // MULTI-TENANT RESOLUTION
      if (workspaces.length > 1 && !targetTenantId) {
        // Generate a 5-minute Pre-Auth token
        const tempToken = CryptoService.generateTempToken({ userId: targetRecord.user_id });
        
        return res.json({
          requiresTenantSelection: true,
          tempToken,
          tenants: activeWorkspaces.map(w => ({
            tenantId: w.tenant_id,
            companyName: w.company_name,
            logoUrl: w.logo_url
          }))
        });
      }

      // --- THE ENTERPRISE CONTEXT AGGREGATION ---
      const accessContext = await QueryService.getUserAccessContext(targetRecord.user_id, targetRecord.tenant_id);

      // --- THE PROGRESSIVE PROFILING EVALUATION ---
      const profileData = await QueryService.getUserProfileData(targetRecord.id, targetRecord.tenant_id);
      const tenantContext = await QueryService.getTenantOnboardingContext(targetRecord.tenant_id);
      
      const isProfileIncomplete = AuthController.isProfileMissingRequiredFields(tenantContext?.onboarding_schema, profileData);
      const isProfileEnforced = tenantContext?.enforce_profile_completion || false;

      // If they only belong to 1 workspace, proceed to normal login finalization
      const accessToken = CryptoService.generateAccessToken({
        userId: targetRecord.user_id,
        tenantId: targetRecord.tenant_id,
        isAdmin: targetRecord.is_tenant_admin,
        email: targetRecord.email,
        firstName: targetRecord.first_name,
        lastName: targetRecord.last_name,
        status: targetRecord.status,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      });

      const rawRefreshToken = CryptoService.generateRandomToken();
      const hashedRefresh = CryptoService.hashToken(rawRefreshToken);
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);

      await QueryService.saveRefreshToken(targetRecord.user_id, targetRecord.tenant_id, hashedRefresh, expiry);
      await QueryService.logEvent(targetRecord.tenant_id, targetRecord.user_id, 'USER_LOGIN', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', {});

      const userPayload = {
        id: targetRecord.user_id,
        tenantId: targetRecord.tenant_id,
        email: targetRecord.email,
        firstName: targetRecord.first_name,
        lastName: targetRecord.last_name,
        status: targetRecord.status,
        isAdmin: targetRecord.is_tenant_admin,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      };

      // --- THE AUTHORIZATION CODE REDIRECT FLOW ---
      if (redirectUri) {
        // SECURITY PATCH: Open Redirect Prevention
        const tenantSettings = await QueryService.getTenantSettings(targetRecord.tenant_id);
        let isValidRedirect = false;

        try {
          const redirectHost = new URL(redirectUri).hostname;
          
          // Allow localhost for development
          if (redirectHost === 'localhost' || redirectHost === '127.0.0.1') {
            isValidRedirect = true;
          } 
          // Allow the tenant's officially registered custom domain
          else if (tenantSettings?.custom_domain) {
            // Normalize the saved domain to guarantee we are only comparing hostnames
            const rawSavedDomain = tenantSettings.custom_domain;
            const normalizedSavedHost = new URL(
              rawSavedDomain.startsWith('http') ? rawSavedDomain : `https://${rawSavedDomain}`
            ).hostname;

            if (redirectHost === normalizedSavedHost) {
              isValidRedirect = true;
            }
          }
        } catch (e) {
          return res.status(400).json({ error: 'Malformed redirect URI.' });
        }

        if (!isValidRedirect) {
          console.warn(`[SECURITY] Blocked Open Redirect attempt to: ${redirectUri}`);
          return res.status(403).json({ 
            error: 'OAUTH_SECURITY_VIOLATION',
            message: 'The requested application endpoint is not registered or trusted by your workspace. For your protection, this login attempt has been blocked.' 
          });
        }

        // Generate a 32-byte secure hex string
        const authCode = crypto.randomBytes(32).toString('hex');
        
        // Vault the tokens in Redis for exactly 60 seconds
        const codePayload = JSON.stringify({ accessToken, refreshToken: rawRefreshToken, user: userPayload, tenantId: targetRecord.tenant_id });
        await redisClient.setEx(`auth_code:${authCode}`, 60, codePayload);

        // Construct the redirect URL safely
        const finalUrl = new URL(redirectUri);
        finalUrl.searchParams.append('code', authCode);

        // Return the redirect directive to your React frontend
        return res.json({ success: true, redirectUrl: finalUrl.toString() });
      }

      // STANDARD RETURN FOR MODULE_APP
      return res.json({ accessToken, refreshToken: rawRefreshToken, user: userPayload });
    } catch (err) {
      next(err);
    }
  }

  // --- 2. THE NEW SELECT WORKSPACE METHOD ---
  static async selectWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const { tempToken, tenantId, oldRefreshToken, redirectUri } = req.body;

      if (!tempToken || !tenantId) {
        return res.status(400).json({ error: 'Token and Workspace ID are required' });
      }

      // 1. Verify the Pre-Auth token
      const decoded = CryptoService.verifyTempToken(tempToken);
      if (!decoded || !decoded.userId) {
        return res.status(401).json({ error: 'Session expired. Please log in again.' });
      }

      // 1.5. Double-check Global Platform Blacklist
      const blacklistKey = `bl:user:${decoded.userId}`;
      const isBlacklisted = await redisClient.get(blacklistKey);
      if (isBlacklisted) {
        return res.status(403).json({ error: 'Access Denied: Your global identity has been suspended by the platform administrator.' });
      }

      // 2. Verify the user actually belongs to the requested workspace
      const user = await QueryService.getUserByIdAndTenant(decoded.userId, tenantId);
      
      if (!user || user.status === 'SUSPENDED') {
        return res.status(403).json({ 
          error: 'USER_SUSPENDED', 
          message: 'Your access to this workspace has been suspended.' 
        });
      }

      // Kill the old session if they are switching workspaces ---
      if (oldRefreshToken) {
        const hashedOldRefresh = CryptoService.hashToken(oldRefreshToken);
        await QueryService.revokeRefreshToken(hashedOldRefresh);
      }

      // --- THE ENTERPRISE CONTEXT AGGREGATION ---
      const accessContext = await QueryService.getUserAccessContext(user.id, user.tenant_id);

      // --- THE PROGRESSIVE PROFILING EVALUATION ---
      const profileData = await QueryService.getUserProfileData(user.id, user.tenant_id);
      const tenantContext = await QueryService.getTenantOnboardingContext(user.tenant_id);
      
      const isProfileIncomplete = AuthController.isProfileMissingRequiredFields(tenantContext?.onboarding_schema, profileData);
      const isProfileEnforced = tenantContext?.enforce_profile_completion || false;

      // Clear the tenant-specific blacklist so the fresh tokens actually work
      await redisClient.del(`bl:tenant:${user.tenant_id}:${user.id}`);

      // 3. Generate Final Credentials
      const accessToken = CryptoService.generateAccessToken({
        userId: user.id,
        tenantId: user.tenant_id,
        isAdmin: user.is_tenant_admin,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        status: user.status,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      });

      const rawRefreshToken = CryptoService.generateRandomToken();
      const hashedRefresh = CryptoService.hashToken(rawRefreshToken);
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);

      await QueryService.saveRefreshToken(user.id, user.tenant_id, hashedRefresh, expiry);
      await QueryService.logEvent(user.tenant_id, user.id, 'USER_LOGIN', req.ip || '127.0.0.1', req.headers['user-agent'] || 'unknown', {});

      const userPayload = {
        id: user.id, 
        tenantId: user.tenant_id,
        email: user.email, 
        firstName: user.first_name, 
        lastName: user.last_name, 
        status: user.status, 
        isAdmin: user.is_tenant_admin,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      };

      // --- THE AUTHORIZATION CODE REDIRECT FLOW ---
      if (redirectUri) {
        // SECURITY PATCH: Open Redirect Prevention
        const tenantSettings = await QueryService.getTenantSettings(user.tenant_id);
        let isValidRedirect = false;

        try {
          const redirectHost = new URL(redirectUri).hostname;
          
          // Allow localhost for development
          if (redirectHost === 'localhost' || redirectHost === '127.0.0.1') {
            isValidRedirect = true;
          } 
          // Allow the tenant's officially registered custom domain
          else if (tenantSettings?.custom_domain) {
            // Normalize the saved domain to guarantee we are only comparing hostnames
            const rawSavedDomain = tenantSettings.custom_domain;
            const normalizedSavedHost = new URL(
              rawSavedDomain.startsWith('http') ? rawSavedDomain : `https://${rawSavedDomain}`
            ).hostname;

            if (redirectHost === normalizedSavedHost) {
              isValidRedirect = true;
            }
          }
        } catch (e) {
          return res.status(400).json({ error: 'Malformed redirect URI.' });
        }

        if (!isValidRedirect) {
          console.warn(`[SECURITY] Blocked Open Redirect attempt to: ${redirectUri}`);
          return res.status(403).json({ 
            error: 'OAUTH_SECURITY_VIOLATION',
            message: 'The requested application endpoint is not registered or trusted by your workspace. For your protection, this login attempt has been blocked.' 
          });
        }
        const authCode = crypto.randomBytes(32).toString('hex');
        const codePayload = JSON.stringify({ accessToken, refreshToken: rawRefreshToken, user: userPayload, tenantId: user.tenant_id });
        await redisClient.setEx(`auth_code:${authCode}`, 60, codePayload);

        const finalUrl = new URL(redirectUri);
        finalUrl.searchParams.append('code', authCode);

        return res.json({ success: true, redirectUrl: finalUrl.toString() });
      }

      return res.json({ accessToken, refreshToken: rawRefreshToken, user: userPayload });
    } catch (err) {
      next(err);
    }
  }

  // --- 3. FETCH AVAILABLE WORKSPACES (For Authenticated Users) ---
  static async getAvailableWorkspaces(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const currentTenantId = req.user?.tenantId;

      if (!userId || !currentTenantId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      // Fetch all workspaces this global user belongs to
      const workspaces = await QueryService.getTenantsByUserId(userId);

      // Filter out the current workspace AND any workspaces that are FROZEN
      const availableWorkspaces = workspaces.filter(w => 
        w.tenant_id !== currentTenantId && w.tenant_status === 'ACTIVE'
      );

      if (availableWorkspaces.length === 0) {
        return res.json({ tempToken: null, tenants: [] });
      }

      // Generate a fresh Pre-Auth token for the switch
      const tempToken = CryptoService.generateTempToken({ userId });

      // READ-MASKING: Check entitlements concurrently for all available workspaces
      const maskedTenants = await Promise.all(
        availableWorkspaces.map(async (w) => {
          const themeEntitlement = await QueryService.checkTenantEntitlement(w.tenant_id, 'customTheme');
          
          return {
            tenantId: w.tenant_id,
            companyName: w.company_name,
            // Mask the logo if they are no longer paying for the custom theme
            logoUrl: themeEntitlement.isAllowed ? w.logo_url : null 
          };
        })
      );

      return res.json({
        tempToken,
        tenants: maskedTenants
      });
    } catch (err) {
      next(err);
    }
  }

  // --- 4. THE NEW EXCHANGE ENDPOINT (For the SDK) ---
  static async exchangeCode(req: ApiKeyRequest, res: Response, next: NextFunction) {
    try {
      const { code } = req.body;
      const apiTenantId = req.tenantId; // Injected by the requireApiKey middleware

      if (!code) return res.status(400).json({ error: 'Authorization code is required' });

      // Pop the code payload from Redis
      const codeKey = `auth_code:${code}`;
      const dataStr = await redisClient.get(codeKey);

      if (!dataStr) {
        return res.status(401).json({ error: 'Invalid or expired authorization code' });
      }

      const data = JSON.parse(dataStr);

      // CRITICAL SECURITY CHECK: Ensure this code actually belongs to the tenant asking for it!
      if (data.tenantId !== apiTenantId) {
        console.warn(`[SECURITY WARNING] Tenant ${apiTenantId} attempted to steal auth code meant for ${data.tenantId}`);
        return res.status(403).json({ error: 'Unauthorized cross-tenant token exchange attempt' });
      }

      // Burn the code immediately so it can never be reused (Replay Attack Prevention)
      await redisClient.del(codeKey);

      // Return the tokens to the tenant's server!
      return res.json({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user
      });
    } catch (err) {
      next(err);
    }
  }

  // --- PRE-CHECK GLOBAL IDENTITY ---
  static async checkIdentity(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = req.body;
      if (!email) return res.status(400).json({ error: 'Email is required' });

      const user = await QueryService.getGlobalUserByEmail(email);
      
      if (user) {
        return res.json({ 
          exists: true, 
          firstName: user.first_name, 
          lastName: user.last_name 
        });
      }
      
      return res.json({ exists: false });
    } catch (err) {
      next(err);
    }
  }

  // --- FETCH PUBLIC TENANT BRANDING (For OAuth Redirect UX) ---
  static async getTenantBranding(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.params.tenantId as string;
      if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

      // Uses your existing QueryService method!
      const settings = await QueryService.getTenantSettings(tenantId);
      
      if (!settings) {
        return res.status(404).json({ error: 'Workspace not found' });
      }

      // Check if the tenant is currently paying for custom branding
      const entitlement = await QueryService.checkTenantEntitlement(tenantId, 'customTheme');

      // ONLY return the safe, public cosmetic data
      return res.json({
        name: settings.name,
        logoUrl: entitlement.isAllowed ? settings.logo_url : null,
        themeColor: entitlement.isAllowed ? settings.theme_color : '#e49b0f'
      });
    } catch (err) {
      next(err);
    }
  }

  // Handle User Registration via invitation token
  static async registerFromInvite(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, password, firstName, middleName, lastName, countryCode, mobileNo, customProfileData } = req.body;

      if (!token || !password || !firstName || !lastName || !mobileNo ) {
        return res.status(400).json({ error: 'Missing registration details' });
      }

      // Find the invitation
      const hashedToken = CryptoService.hashToken(token);
      const invite = await QueryService.getInvitationByHash(hashedToken);

      if (!invite) {
        return res.status(400).json({ error: 'Invalid or expired invitation token' });
      }

      const passwordHash = await CryptoService.hashPassword(password);

      // Create new user defaulted to 'PENDING' state (Waiting Room)
      const newUser = await QueryService.createUser({
        tenantId: invite.tenant_id,
        email: invite.email,
        passwordHash,
        firstName,
        middleName,
        lastName,
        mobileNo,
        countryCode: countryCode || '91',
        isTenantAdmin: false,
        status: 'PENDING', // Placed directly into the WAITING ROOM
        customProfileData: customProfileData || {}
      });

      // Consume the invite token
      await QueryService.updateInvitationStatus(invite.id, 'ACCEPTED');

      await QueryService.logEvent(
        invite.tenant_id,
        newUser.id,
        'USER_SIGNUP',
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || 'unknown',
        { inviteId: invite.id }
      );

      return res.status(201).json({
        message: 'Registration complete! Welcome to the Waiting Room. Please wait for HR approval.',
        user: newUser,
      });
    } catch (err) {
      next(err);
    }
  }

  // Initiate Password Reset (Fail Fast on Invalid Emails)
  static async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = req.body;

      if (!email) {
        return res.status(400).json({ error: 'Email is required' });
      }

      // SECURITY CHECK: Verify the user exists in the database FIRST
      const existingUser = await QueryService.getGlobalUserByEmail(email);
      
      if (!existingUser) {
        // Fail fast: Prevent OTP dispatch and alert the frontend immediately
        return res.status(404).json({ error: 'No active account found with this corporate email.' });
      }

      // 🚀 FIRE THE OTP SERVICE
      await OtpService.generateAndSend(email, 'EMAIL');
      
      return res.json({ success: true, message: 'OTP dispatched securely.' });
    } catch (err) {
      next(err);
    }
  }

  // Handle Password Reset
  static async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, otp, newPassword } = req.body;

      if (!email || !otp || !newPassword) {
        return res.status(400).json({ error: 'Email, OTP, and new password are required' });
      }

      // Hash the new password using Argon2
      const passwordHash = await CryptoService.hashPassword(newPassword);

      // Update the user's password in the database
      const updatedUser = await QueryService.updateUserPassword(email, passwordHash);

      if (!updatedUser) {
        return res.status(404).json({ error: 'User not found' });
      }

      return res.json({ success: true, message: 'Password has been reset successfully.' });
    } catch (err) {
      next(err);
    }
  }

  // Verify invite token and return the locked email
  static async verifyInviteToken(req: Request, res: Response, next: NextFunction) {
    try {
      const token = req.params.token as string;
      if (!token) return res.status(400).json({ error: 'Token is required' });

      const hashedToken = CryptoService.hashToken(token);
      const invite = await QueryService.getInvitationByHash(hashedToken);

      if (!invite) {
        return res.status(404).json({ error: 'Invalid or expired invitation link' });
      }

       // FETCH TENANT BRANDING
      const tenantSettings = await QueryService.getTenantSettings(invite.tenant_id);
      const tenantContext = await QueryService.getTenantOnboardingContext(invite.tenant_id);

      // Securely return the email tied strictly to this database record
      return res.json({ 
        email: invite.email,
        tenantName: tenantSettings?.name,
        logoUrl: tenantSettings?.logo_url,
        themeColor: tenantSettings?.theme_color,
        onboardingSchema: tenantContext?.onboarding_schema || [],
      });
    } catch (err) {
      next(err);
    }
  }

  // Handle Token Refresh
  static async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return res.status(401).json({ error: 'Refresh token is required' });
      }

      // Hash the incoming raw token to compare against the database record
      const hashedRefresh = CryptoService.hashToken(refreshToken);
      
      // Look up the token ensuring it hasn't been manually revoked
      const tokenRecord = await QueryService.getRefreshToken(hashedRefresh);

      if (!tokenRecord) {
        return res.status(401).json({ error: 'Invalid or revoked refresh token' });
      }

      // Manually verify the token hasn't expired yet
      if (new Date(tokenRecord.expires_at) < new Date()) {
        return res.status(401).json({ error: 'Refresh token has expired' });
      }

      // ==========================================
      // BRANCH 1: SUPERADMIN REFRESH FLOW
      // ==========================================
      if (!tokenRecord.tenant_id) {
        // Query the global identity matrix directly
        const user = await QueryService.getGlobalUserById(tokenRecord.user_id);

        // Ensure they still have SuperAdmin clearance and haven't been blacklisted
        if (!user || !user.is_superadmin || user.is_blacklisted) {
          return res.status(403).json({ error: 'SuperAdmin account invalid or blacklisted' });
        }

        // Generate a fresh Access Token using the 'SYSTEM' bypass string
        const newAccessToken = CryptoService.generateAccessToken({
          userId: user.id,
          tenantId: 'SYSTEM', 
          isAdmin: true,
        });

        return res.json({ accessToken: newAccessToken });
      }

      // ==========================================
      // BRANCH 2: STANDARD WORKSPACE REFRESH FLOW
      // ==========================================

      // Re-verify the user's status using strict multi-tenant validation
      const user = await QueryService.getUserByIdAndTenant(tokenRecord.user_id, tokenRecord.tenant_id);
      
      if (!user || user.status === 'SUSPENDED') {
        return res.status(401).json({ error: 'User account is suspended.' });
      }

      // --- THE ENTERPRISE CONTEXT AGGREGATION ---
      const accessContext = await QueryService.getUserAccessContext(user.id, tokenRecord.tenant_id);

      // --- THE PROGRESSIVE PROFILING EVALUATION ---
      const profileData = await QueryService.getUserProfileData(user.id, user.tenant_id);
      const tenantContext = await QueryService.getTenantOnboardingContext(user.tenant_id);
      
      const isProfileIncomplete = AuthController.isProfileMissingRequiredFields(tenantContext?.onboarding_schema, profileData);
      const isProfileEnforced = tenantContext?.enforce_profile_completion || false;

      // Generate a fresh Access Token using your 15m expiration policy
      const newAccessToken = CryptoService.generateAccessToken({
        userId: user.id,
        tenantId: user.tenant_id,
        isAdmin: user.is_tenant_admin,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        status: user.status,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      });

      return res.json({ accessToken: newAccessToken });
    } catch (err) {
      next(err);
    }
  }

  // --- DIRECT LAUNCH ISSUANCE (Single-Click SSO) ---
  static async issueLaunchCode(req: any, res: Response, next: NextFunction) {
    try {
      // 1. Securely extract identity from the authenticated session middleware
      const userId = req.user?.userId;
      const tenantId = req.user?.tenantId; 
      
      if (!userId || !tenantId) {
        return res.status(401).json({ error: 'Unauthorized launch request: Session context missing' });
      }

      // 2. Fetch tenant settings to get their registered software domain
      const tenantSettings = await QueryService.getTenantSettings(tenantId);
      const targetDomain = tenantSettings?.custom_domain || 'http://localhost:5000';

      // 3. Re-verify the user is active and not suspended
      const userRecord = await QueryService.getUserByIdAndTenant(userId, tenantId);
      if (!userRecord || userRecord.status === 'SUSPENDED') {
        return res.status(403).json({ error: 'User is suspended in this workspace' });
      }

      // 4. Generate the FULL enterprise credentials
      const accessContext = await QueryService.getUserAccessContext(userId, tenantId);

      // --- THE PROGRESSIVE PROFILING EVALUATION ---
      const profileData = await QueryService.getUserProfileData(userRecord.id, userRecord.tenant_id);
      const tenantContext = await QueryService.getTenantOnboardingContext(userRecord.tenant_id);
      
      const isProfileIncomplete = AuthController.isProfileMissingRequiredFields(tenantContext?.onboarding_schema, profileData);
      const isProfileEnforced = tenantContext?.enforce_profile_completion || false;
      
      const accessToken = CryptoService.generateAccessToken({
        userId: userRecord.id,
        tenantId: userRecord.tenant_id,
        isAdmin: userRecord.is_tenant_admin,
        email: userRecord.email,
        firstName: userRecord.first_name,
        lastName: userRecord.last_name,
        status: userRecord.status,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      });

      const rawRefreshToken = CryptoService.generateRandomToken();
      const hashedRefresh = CryptoService.hashToken(rawRefreshToken);
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);

      await QueryService.saveRefreshToken(userRecord.id, userRecord.tenant_id, hashedRefresh, expiry);

      const userPayload = {
        id: userRecord.id,
        tenantId: userRecord.tenant_id,
        email: userRecord.email,
        firstName: userRecord.first_name,
        lastName: userRecord.last_name,
        status: userRecord.status,
        isAdmin: userRecord.is_tenant_admin,
        roles: accessContext.roles,
        modules: accessContext.modules,
        isProfileIncomplete,
        isProfileEnforced
      };

      // 5. Generate a 60-second secure auth code
      const authCode = crypto.randomBytes(32).toString('hex');
      
      // 6. VAULT THE FULL PAYLOAD: Matches exchangeCode expectations perfectly
      const codePayload = JSON.stringify({ 
        accessToken, 
        refreshToken: rawRefreshToken, 
        user: userPayload, 
        tenantId: userRecord.tenant_id 
      });
      
      await redisClient.setEx(`auth_code:${authCode}`, 60, codePayload);

      // 7. Construct the absolute callback URL for the client software
      const cleanDomain = targetDomain.startsWith('http') ? targetDomain : `https://${targetDomain}`;
      const callbackUrl = `${cleanDomain}/callback?code=${authCode}`;

      return res.json({ success: true, redirectUrl: callbackUrl });
    } catch (err) {
      next(err);
    }
  }

  // --- VERIFY CURRENT PASSWORD (STEP 1 OF MODAL) ---
  static async verifyCurrentPassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const { currentPassword } = req.body;

      if (!userId) return res.status(401).json({ error: 'Unauthorized' });
      if (!currentPassword) return res.status(400).json({ error: 'Current password is required.' });

      const userAuth = await QueryService.getUserPasswordHashById(userId);
      if (!userAuth) return res.status(404).json({ error: 'User profile not found.' });

      const match = await CryptoService.verifyPassword(currentPassword, userAuth.password_hash);
      if (!match) return res.status(400).json({ error: 'Incorrect current password.' });

      // Generate a 5-minute Proof-of-Verification (PoV) token
      const povToken = crypto.randomBytes(32).toString('hex');
      
      // Store in Redis tightly coupled to this specific user
      await redisClient.setEx(`pov:${userId}:${povToken}`, 300, 'verified');

      return res.json({ success: true, povToken });
    } catch (err) {
      next(err);
    }
  }

  // --- CHANGE PASSWORD (LOGGED IN USER) ---
  static async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      const tenantId = req.user?.tenantId;
      const { povToken, newPassword } = req.body;

      if (!userId || !tenantId) return res.status(401).json({ error: 'Unauthorized' });
      if (!povToken || !newPassword) {
        return res.status(400).json({ error: 'Verification token and new password are required.' });
      }

      // 1. Verify the PoV token in Redis (Bypassing Argon2!)
      const povKey = `pov:${userId}:${povToken}`;
      const isVerified = await redisClient.get(povKey);
      
      if (!isVerified) {
        return res.status(401).json({ error: 'Verification expired or invalid. Please start over.' });
      }

      // 2. Burn the token immediately so it can never be reused
      await redisClient.del(povKey);

      // 3. Hash the new password (The ONLY Argon2 operation in this step)
      const newHash = await CryptoService.hashPassword(newPassword);

      // 4. Update the DB
      const userAuth = await QueryService.getUserPasswordHashById(userId);
      await QueryService.updateUserPassword(userAuth.email, newHash);

      // 5. SECURITY: Revoke all refresh tokens for this workspace to kick out compromised sessions.
      // Note: We don't blacklist them in Redis here, so their CURRENT 15-minute access token 
      // stays alive, allowing them to continue working seamlessly without being abruptly logged out.
      await QueryService.revokeAllUserTokensInWorkspace(userId, tenantId);

      // 6. Log the security action
      await QueryService.logEvent(
        tenantId, 
        userId, 
        'PASSWORD_CHANGED', 
        req.ip || '127.0.0.1', 
        req.headers['user-agent'] || 'unknown', 
        {}
      );

      return res.json({ 
        success: true, 
        message: 'Password updated securely. All other active sessions have been terminated.' 
      });
    } catch (err) {
      next(err);
    }
  }

  // Handle User Logout
  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;

      if (refreshToken) {
        // Hash the token exactly as it is stored in the database
        const hashedRefresh = CryptoService.hashToken(refreshToken);
        
        // Mark it as revoked so it drops off the Active Sessions UI
        await QueryService.revokeRefreshToken(hashedRefresh);
      }

      return res.json({ success: true, message: 'Session terminated successfully' });
    } catch (err) {
      next(err);
    }
  }
}