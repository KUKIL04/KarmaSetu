export const CONFIG = {
  PORT: 5000,
  AUTHENTRY_API_KEY: 'ae_live_6835f5560e4e140748b8e128635f1dfd4e42c3825646e1b28b57af37f1ea6f8d',
  AUTHENTRY_BASE_URL: 'https://entrepreneur-talked-packaging-its.trycloudflare.com/api/v1',
  TARGET_TENANT_ID: '65613b44-64e8-4e01-b534-28083b28619c',
  AUTHENTRY_WEBHOOK_SECRET: 'wh_sec_83b3e625413d87986cd11273cac76e2e3d9ebb5f70730b4e',
  getLoginUrl: function() {
    return `https://trade-private-sources-jennifer.trycloudflare.com/login?redirectUri=https://graphics-lot-cage-colored.trycloudflare.com/${this.TARGET_TENANT_ID}`;
  }
};