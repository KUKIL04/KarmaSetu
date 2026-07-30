import { HttpClient } from '../httpClient.js';

export class DirectoryModule {
  constructor(private http: HttpClient) {}

  // Hit the dedicated S2S route
  async inviteUser(email: string, expireHours: number = 24) {
    const response = await this.http.client.post('/s2s/directory/invite', { email, expireHours });
    return response.data; 
  }

  // Instantly lock out an employee from the client application
  async suspendUser(userId: string) {
    const response = await this.http.client.put(`/s2s/directory/users/${userId}/suspend`);
    return response.data;
  }

  /**
   * Fetch complete user profile and assigned RBAC modules/roles via S2S API
   */
  async getUser(userId: string) {
    const response = await this.http.client.get(`/s2s/directory/users/${userId}`);
    return response.data.user;
  }

  // Fetch security and audit logs directly into the client's internal dashboard
  async getAuditLogs(limit: number = 50) {
    const response = await this.http.client.get(`/s2s/directory/audit-logs?limit=${limit}`);
    return response.data.logs;
  }

  // --- SGC Sync (State Generation & Consolidation) ---
  
  /**
   * Emergency Manual Override: Forces the auth service to push the absolute latest
   * state of a user to your registered webhook, bypassing any dead-letter queues.
   */
  async syncUser(userId: string) {
    const response = await this.http.client.post(`/s2s/directory/users/${userId}/sync`);
    return response.data; // e.g., { status: 'SYNC_DISPATCHED', syncId: '...' }
  }

  // --- Webhook Management ---

  /**
   * Register a new webhook endpoint for receiving identity events.
   */
  async registerWebhook(url: string, events: string[] = ['user.session.revoked']) {
    const response = await this.http.client.post('/s2s/directory/webhooks', { url, events });
    return response.data; // Returns the endpoint ID and the auto-generated signing_secret
  }
}