import express from 'express';
import cookieParser from 'cookie-parser';
import { CONFIG } from './config/constants.js';
import { requireAuth } from './middlewares/requireAuth.js';
import { AuthController } from './controllers/auth.controller.js';
import { PortalController } from './controllers/portal.controller.js'; // The new controller
import { authentry } from './services/authentry.service.js';

const app = express();

// ---> WEBHOOK RECEIVER <---
app.post('/api/webhooks/authentry', express.raw({ type: 'application/json' }), authentry.webhooks.expressHandler((event, data) => {
  console.log(`🚨 Webhook Received: ${event}`);
  
  switch (event) {
    // --- RED EVENTS (Hard Block) ---
    case 'user.session.revoked':
    case 'user.password_reset.forced':
      if (data?.userId) authentry.auth.blockUserLocally(data.userId);
      break;

    case 'user.status.updated':
      if (data?.userId) {
        if (data.status === 'SUSPENDED') authentry.auth.blockUserLocally(data.userId);
        else if (data.status === 'ACTIVE') authentry.auth.unblockUserLocally(data.userId);
      }
      break;

    // --- YELLOW EVENTS (Soft Sync) ---
    case 'user.role.granted':
    case 'user.role.revoked':
    case 'user.module.granted':
    case 'user.module.revoked':
      // Support single userId or an array of userIds (Bulk operations)
      const targetUsers = data?.userIds || (data?.userId ? [data.userId] : []);
      targetUsers.forEach(id => {
        authentry.auth.markSessionStale(id);
        console.log(`🔄 Flagged user ${id} for silent role sync.`);
      });
      break;

    // --- AUDIT LOGS ---
    case 'audit.log.batch':
      // To answer your question: In a real app, you wouldn't ignore these.
      // You would do something like: await db.insert(data.logs).into('client_audit_table');
      console.log(`📦 Received batch of ${data?.count || 0} audit logs for internal storage.`);
      break;

    default:
      console.log(`ℹ️ Event '${event}' acknowledged.`);
  }
}));

app.use(cookieParser());
app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// --- Authentication Routes ---
app.get('/', AuthController.renderLogin);
app.get('/callback', AuthController.handleCallback);
app.get('/logout', AuthController.logout);

// --- Protected Quantum Ecom Routes ---
app.get('/portal/dashboard', requireAuth, PortalController.getDashboard);
app.post('/portal/invite', requireAuth, PortalController.inviteEmployee);

app.listen(CONFIG.PORT, () => {
  console.log(`📦 Quantum Ecom App running on http://localhost:${CONFIG.PORT}`);
});