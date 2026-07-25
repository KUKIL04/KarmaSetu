import { authentry } from '../services/authentry.service.js';
import { CONFIG } from '../config/constants.js';

export class AuthController {
  static renderLogin(req, res) {
    res.send(`
      <div style="font-family: sans-serif; max-width: 600px; margin: 100px auto; text-align: center;">
        <h1 style="color: #1e293b;">Quantum Ecom</h1>
        <p style="color: #64748b; margin-bottom: 30px;">Secure Employee Portal</p>
        <a href="${CONFIG.getLoginUrl()}" style="padding: 12px 24px; background: #0f172a; color: white; text-decoration: none; border-radius: 8px; font-weight: bold;">
          Log in with AuthEntry SSO
        </a>
      </div>
    `);
  }

  static async handleCallback(req, res) {
    const { code } = req.query;
    if (!code) return res.status(400).send('No authorization code provided.');

    try {
      // Exchange code via SDK
      const authData = await authentry.auth.exchangeCode(code);
      
      const isProduction = process.env.NODE_ENV === 'production';

      // 1. The Short-Lived Access Token (15 Minutes)
      res.cookie('tenant_session', authData.accessToken, { 
        httpOnly: true, 
        secure: isProduction,
        maxAge: 15 * 60 * 1000 
      });

      // 2. The Long-Lived Refresh Token (7 Days)
      res.cookie('tenant_refresh', authData.refreshToken, { 
        httpOnly: true, 
        secure: isProduction,
        maxAge: 7 * 24 * 60 * 60 * 1000 
      });

      res.redirect('/portal/dashboard');
    } catch (error) {
      console.error('Exchange Error:', error);
      res.status(401).send('Authentication Exchange Failed.');
    }
  }

  static logout(req, res) {
    res.clearCookie('tenant_session');
    res.clearCookie('tenant_refresh');
    res.redirect('/');
  }
}