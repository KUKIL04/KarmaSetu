// apps/superadmin/src/api/superadmin.api.ts
import { adminApiClient } from './client';

export const SuperAdminAPI = {
  // Platform Metrics
  getPlatformStats: async () => {
    const response = await adminApiClient.get('/platform/stats');
    return response.data;
  },

  // Fleet Management
  listTenants: async () => {
    const response = await adminApiClient.get('/platform/tenants');
    return response.data;
  },

  getTenant: async (tenantId: string) => {
    const response = await adminApiClient.get(`/platform/tenants/${tenantId}`);
    return response.data;
  },

  updateTenantStatus: async (tenantId: string, status: 'ACTIVE' | 'FROZEN' | 'PENDING_APPROVAL') => {
    const response = await adminApiClient.put(`/platform/tenants/${tenantId}/status`, { status });
    return response.data;
  },

  updateTenantSubscription: async (tenantId: string, planTier: 'FREE_TIER' | 'PREMIUM_TIER') => {
    const response = await adminApiClient.put(`/platform/tenants/${tenantId}/subscription`, { planTier });
    return response.data;
  },

  // Global Identities & Blacklists
  listGlobalUsers: async () => {
    const response = await adminApiClient.get('/platform/users');
    return response.data;
  },
  
  blacklistUser: async (userId: string, isBlacklisted: boolean) => {
    const response = await adminApiClient.put(`/platform/users/${userId}/blacklist`, { isBlacklisted });
    return response.data;
  },

  // Audit Logs & System Telemetry
  getAuditLogs: async () => {
    const response = await adminApiClient.get('/platform/audits');
    return response.data;
  },

  getSystemTelemetry: async () => {
    const response = await adminApiClient.get('/platform/telemetry');
    return response.data;
  },

  flushTelemetry: async () => {
    const response = await adminApiClient.post('/platform/telemetry/flush');
    return response.data;
  },

  // --- Entitlement & Feature Flags ---
  getFeatureMatrix: async () => {
    const response = await adminApiClient.get('/platform/features'); 
    return response.data;
  },

  createPlanDefinition: async (data: { code: string; name: string; monthlyPriceUsd: number; maxMau: number | null; maxApiRequests: number | null; tierRank: number }) => {
    const response = await adminApiClient.post('/platform/plans', data);
    return response.data;
  },

  updatePlanDefinition: async (planCode: string, data: { monthlyPriceUsd: number; maxMau: number | null; maxApiRequests: number | null }) => {
    const response = await adminApiClient.put(`/platform/plans/${planCode}`, data);
    return response.data;
  },

  updateFeatureFlag: async (featureKey: string, minPlanCode: string) => {
    const response = await adminApiClient.put(`/platform/features/${featureKey}`, { minPlanCode });
    return response.data;
  },
};