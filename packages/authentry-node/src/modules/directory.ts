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

  // Fetch security and audit logs directly into the client's internal dashboard
  async getAuditLogs(limit: number = 50) {
    const response = await this.http.client.get(`/s2s/directory/audit-logs?limit=${limit}`);
    return response.data.logs;
  }
}