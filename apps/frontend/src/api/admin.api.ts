import { apiClient } from './client';

export const AdminAPI = {
  // Generate a secure invite link for a new employee
  inviteUser: async (email: string, expireHours: number = 24) => {
    const response = await apiClient.post('/admin/invite', { email, expireHours });
    return response.data; // Returns { success, inviteLink, expiresAt }
  },

  // Fetch active, unused invitation links
  getPendingInvitations: async () => {
    const response = await apiClient.get('/admin/invitations');
    return response.data;
  },

  // Manually revoke an active invitation link
  revokeInvitation: async (inviteId: string) => {
    const response = await apiClient.delete(`/admin/invitations/${inviteId}`);
    return response.data;
  },

  // Register a new module/app for the tenant workspace
  registerModule: async (name: string, description: string) => {
    const response = await apiClient.post('/admin/modules', { name, description });
    return response.data; // Returns { success, module }
  },

  // Unlock a user from the Waiting Room and assign them modules
  grantAccess: async (targetUserId: string, moduleIds: string[], roleIds: string[] = []) => {
    const response = await apiClient.post('/admin/grant-access', { targetUserId, moduleIds, roleIds });
    return response.data; // Returns { success, message }
  },

  getModules: async () => {
    const response = await apiClient.get('/admin/modules');
    return response.data;
  },

  getUsers: async () => {
    const response = await apiClient.get('/admin/users');
    return response.data;
  },

  updateUserStatus: async (userId: string, status: 'ACTIVE' | 'SUSPENDED') => {
    const response = await apiClient.put(`/admin/users/${userId}/status`, { status });
    return response.data;
  },

  getAuditLogs: async () => {
    const response = await apiClient.get('/admin/audits');
    return response.data;
  },

  getRoles: async () => {
    const response = await apiClient.get('/admin/roles');
    return response.data;
  },

  getPermissions: async () => {
    const response = await apiClient.get('/admin/permissions');
    return response.data;
  },

  createRole: async (name: string, description: string) => {
    const response = await apiClient.post('/admin/roles', { name, description });
    return response.data;
  },

  // Fetch all users who have access to a specific module
  getModuleUsers: async (moduleId: string) => {
    const response = await apiClient.get(`/admin/modules/${moduleId}/users`);
    return response.data;
  },
  
  // Revoke a specific user's access to a specific module
  revokeModuleAccess: async (userId: string, moduleId: string) => {
    const response = await apiClient.delete(`/admin/users/${userId}/modules/${moduleId}`);
    return response.data;
  },

  // Add to AdminAPI object
  getActiveSessions: async () => {
    const response = await apiClient.get('/admin/sessions');
    return response.data;
  },
  
  revokeSession: async (tokenId: string) => {
    const response = await apiClient.delete(`/admin/sessions/${tokenId}`);
    return response.data;
  },

  triggerPasswordReset: async (userId: string) => {
    const response = await apiClient.post(`/admin/users/${userId}/reset-password`);
    return response.data;
  },

  clearSecurityLockout: async (userId: string) => {
    const response = await apiClient.post(`/admin/users/${userId}/clear-lockout`);
    return response.data;
  },

  getSettings: async () => {
    const response = await apiClient.get('/admin/settings');
    return response.data;
  },

  getOnboardingSchema: async () => {
    const response = await apiClient.get('/admin/settings/onboarding');
    return response.data;
  },
  updateOnboardingSchema: async (schema: any[], enforce: boolean) => {
    const response = await apiClient.put('/admin/settings/onboarding', { schema, enforce });
    return response.data;
  },
  
  updateSettings: async (data: { name: string; customDomain: string; logoUrl: string; themeColor: string }) => {
    const response = await apiClient.put('/admin/settings', data);
    return response.data;
  },

  uploadLogo: async (file: File) => {
    const formData = new FormData();
    formData.append('logo', file); // 'logo' matches our multer uploadLogo.single('logo') configuration

    const response = await apiClient.post('/admin/settings/logo', formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // Override JSON for file uploads
      },
    });
    return response.data; // Returns { success, logoUrl }
  },

  // -- Module Access Map --
  grantBulkModuleAccess: async (moduleId: string, userIds: string[], accessLevel: 'READ' | 'WRITE' = 'READ') => {
    const response = await apiClient.post('/admin/modules/bulk-grant', { moduleId, userIds, accessLevel });
    return response.data;
  },
  
  updateModuleAccessLevel: async (moduleId: string, userId: string, accessLevel: 'READ' | 'WRITE') => {
    const response = await apiClient.put(`/admin/modules/${moduleId}/users/${userId}/access`, { accessLevel });
    return response.data;
  },

  updateModule: async (moduleId: string, name: string, description: string) => {
    const response = await apiClient.put(`/admin/modules/${moduleId}`, { name, description });
    return response.data;
  },

  deleteModule: async (moduleId: string) => {
    const response = await apiClient.delete(`/admin/modules/${moduleId}`);
    return response.data;
  },

  // -- Role Assignments --
  getRoleUsers: async (roleId: string) => {
    const response = await apiClient.get(`/admin/roles/${roleId}/users`);
    return response.data;
  },

  grantBulkRoleAccess: async (roleId: string, userIds: string[]) => {
    const response = await apiClient.post('/admin/roles/bulk-grant', { roleId, userIds });
    return response.data;
  },

  revokeRoleAccess: async (userId: string, roleId: string) => {
    const response = await apiClient.delete(`/admin/users/${userId}/roles/${roleId}`);
    return response.data;
  },

  updateRole: async (roleId: string, name: string, description: string) => {
    const response = await apiClient.put(`/admin/roles/${roleId}`, { name, description });
    return response.data;
  },
  deleteRole: async (roleId: string) => {
    const response = await apiClient.delete(`/admin/roles/${roleId}`);
    return response.data;
  },

  // -- Developer & API Integrations --
  getApiKeys: async () => {
    const response = await apiClient.get('/admin/api-keys');
    return response.data;
  },

  createApiKey: async (name: string) => {
    const response = await apiClient.post('/admin/api-keys', { name });
    return response.data; // Returns { success, message, rawApiKey, keyData }
  },

  revokeApiKey: async (id: string) => {
    const response = await apiClient.delete(`/admin/api-keys/${id}`);
    return response.data;
  },

  // -- Billing & Subscriptions --
  getBillingStatus: async () => {
    const response = await apiClient.get('/admin/billing/status');
    return response.data;
  },

  getAvailablePlans: async () => {
    const response = await apiClient.get('/admin/billing/plans');
    return response.data;
  },

  upgradePlan: async (planCode: string) => {
    // This serves as the mock checkout endpoint
    const response = await apiClient.post('/admin/billing/upgrade', { planCode });
    return response.data;
  },
  
  // -- Webhooks Integrations --
  getWebhooks: async () => {
    const response = await apiClient.get('/admin/webhooks');
    return response.data;
  },

  createWebhook: async (url: string, events: string[]) => {
    const response = await apiClient.post('/admin/webhooks', { url, events });
    return response.data; // Returns { success, endpointId, signingSecret }
  },

  deleteWebhook: async (id: string) => {
    const response = await apiClient.delete(`/admin/webhooks/${id}`);
    return response.data;
  },

  getPendingSyncCount: async () => {
    const response = await apiClient.get('/admin/directory/sync-pending');
    return response.data;
  },

  triggerGlobalSGCSync: async () => {
    // Expected backend response: { success: true, count: 142, details: '...' }
    const response = await apiClient.post('/admin/directory/sync-pending');
    return response.data;
  },
};