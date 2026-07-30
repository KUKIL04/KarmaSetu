export const CONFIG = {
  PORT: 5000,
  AUTHENTRY_API_KEY: 'ae_live_6835f5560e4e140748b8e128635f1dfd4e42c3825646e1b28b57af37f1ea6f8d',
  AUTHENTRY_BASE_URL: 'http://localhost:3333/api/v1',
  TARGET_TENANT_ID: '65613b44-64e8-4e01-b534-28083b28619c',
  AUTHENTRY_WEBHOOK_SECRET: 'wh_sec_cd04f4d8dc062057933f3119d7bd9aa7542f4cd4d900c053',
  getLoginUrl: function() {
    return `http://localhost:3000/login?redirectUri=http://localhost:${this.PORT}/callback&targetTenantId=${this.TARGET_TENANT_ID}`;
  }
};