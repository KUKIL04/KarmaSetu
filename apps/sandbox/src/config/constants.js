export const CONFIG = {
  PORT: 5000,
  AUTHENTRY_API_KEY: 'ae_live_6835f5560e4e140748b8e128635f1dfd4e42c3825646e1b28b57af37f1ea6f8d',
  AUTHENTRY_BASE_URL: 'https://sandwich-accessing-vitamin-known.trycloudflare.com/api/v1',
  TARGET_TENANT_ID: '65613b44-64e8-4e01-b534-28083b28619c',
  AUTHENTRY_WEBHOOK_SECRET: 'wh_sec_e443ba98379e90ac21ddb8a07ad870f44c0f408063d657c6',
  getLoginUrl: function() {
    return `https://usage-clubs-harold-basketball.trycloudflare.com/login?redirectUri=http://localhost:${this.PORT}/${this.TARGET_TENANT_ID}`;
  }
};