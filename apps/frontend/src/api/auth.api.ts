import { publicClient, apiClient } from './client';

export const AuthAPI = {
  // Step 1: Initial authentication
  login: async (email: string, password: string, redirectUri?: string, targetTenantId?: string) => {
    const response = await publicClient.post('/auth/login', { email, password, redirectUri, targetTenantId });
    return response.data; // Returns { accessToken, ... } OR { requiresTenantSelection: true, tempToken, tenants }
  },

  // Step 2: Workspace resolution (if user belongs to multiple)
  selectWorkspace: async (tempToken: string, tenantId: string, oldRefreshToken?: string, redirectUri?: string) => {
    const response = await publicClient.post('/auth/select-workspace', { 
      tempToken, 
      tenantId, 
      oldRefreshToken,
      redirectUri 
    });
    return response.data;
  },

  // NEW: Fetch workspaces for the authenticated user
  getAvailableWorkspaces: async () => {
    const response = await apiClient.get('/auth/workspaces');
    return response.data;
  },

  register: async (registrationData: any) => {
    const response = await publicClient.post('/auth/register', registrationData);
    return response.data;
  },

  sendOtp: async (target: string, type: 'EMAIL' | 'PHONE') => {
    const response = await publicClient.post('/otp/send', { target, type });
    return response.data;
  },

  verifyOtp: async (target: string, type: 'EMAIL' | 'PHONE', otp: string) => {
    const response = await publicClient.post('/otp/verify', { target, type, otp });
    return response.data;
  },

  forgotPassword: async (email: string) => {
    // This will trigger the Redis OTP for the 'EMAIL' type on the backend
    const response = await publicClient.post('/auth/forgot-password', { email });
    return response.data;
  },

  resetPassword: async (email: string, otp: string, newPassword: string) => {
    // This endpoint will verify the OTP and update the user's password hash in Postgres
    const response = await publicClient.post('/auth/reset-password', { email, otp, newPassword });
    return response.data;
  },

  verifyCurrentPassword: async (currentPassword: string) => {
    const response = await apiClient.post('/auth/verify-password', { currentPassword });
    return response.data;
  },
  
  changePassword: async (currentPassword: string, newPassword: string) => {
    // Notice we use apiClient here to automatically attach the Bearer token!
    const response = await apiClient.post('/auth/change-password', { currentPassword, newPassword });
    return response.data;
  },

  checkIdentity: async (email: string) => {
    const response = await publicClient.post('/auth/check-identity', { email });
    return response.data; // Returns { exists: boolean, firstName?, lastName? }
  },

  verifyInvite: async (token: string) => {
    const response = await publicClient.get(`/auth/invite/${token}`);
    return response.data; // Returns { email }
  },
  // Fetch public branding for dynamic login screens
  getTenantBranding: async (tenantId: string) => {
    const response = await publicClient.get(`/auth/tenant/${tenantId}/branding`);
    return response.data;
  },

  requestLaunchCode: async () => {
    const response = await apiClient.post('/auth/launch-token');
    return response.data; // Returns { success, redirectUrl }
  },

  logout: async (refreshToken: string) => {
    // publicClient ensures this doesn't trigger 401 interceptors during the logout process
    const response = await publicClient.post('/auth/logout', { refreshToken });
    return response.data;
  },
};