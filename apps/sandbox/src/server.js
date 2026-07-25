import express from 'express';
import cookieParser from 'cookie-parser';
import { CONFIG } from './config/constants.js';
import { requireAuth } from './middlewares/requireAuth.js';
import { AuthController } from './controllers/auth.controller.js';
import { PortalController } from './controllers/portal.controller.js'; // The new controller

const app = express();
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