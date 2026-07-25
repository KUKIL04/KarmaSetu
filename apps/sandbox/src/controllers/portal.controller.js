import { renderDashboard } from '../views/dashboard.view.js';
import { authentry } from '../services/authentry.service.js';

export class PortalController {
  static async getDashboard(req, res) {
    const session = req.session; 
    
    // --- ENTERPRISE RBAC EVALUATION ---
    const getAccess = (moduleName) => {
      const mod = session.modules?.find(m => m.name === moduleName);
      return {
        hasAccess: !!mod,
        canWrite: mod?.accessLevel === 'WRITE'
      };
    };

    const rbac = {
      expenses: getAccess('Expense Reimbursement'),
      performance: getAccess('Performance Management'),
      benefits: getAccess('Benefits Administration'),
      time: getAccess('Time & Attendance'),
      directory: getAccess('Core HR Directory'),
      isAdmin: session.roles?.includes('System Administrator') || session.isAdmin
    };

    let auditLogs = [];

    // If the user is an admin, fetch the platform audit logs using the SDK!
    if (rbac.isAdmin) {
      try {
        auditLogs = await authentry.directory.getAuditLogs(5); // Fetch latest 5 events
      } catch (e) {
        console.error("Failed to fetch SDK Audit Logs", e);
      }
    }

    const html = renderDashboard(session, rbac, auditLogs);
    res.send(html);
  }

  static async inviteEmployee(req, res) {
    const session = req.session;
    const rbac = { isAdmin: session.roles?.includes('System Administrator') || session.isAdmin };

    if (!rbac.isAdmin) {
      return res.status(403).send('Unauthorized. Only Administrators can invite staff.');
    }

    // 1. Extract the dynamic email from the form submission
    const { email } = req.body;

    if (!email) {
      return res.status(400).send('Recipient email is required.');
    }

    try {
      // 1. The SDK method returns the parsed response data
      const data = await authentry.directory.inviteUser(email, 24); 
      
      // 2. Mimic the Admin UI: Differentiate between a brand new user and an existing global user
      const alertMsg = data.existingUser 
        ? data.message // e.g., "Existing user mapped to Waiting Room and notified."
        : `Invite securely dispatched to ${email} via SDK!`;

      // 3. Success: Alert and redirect
      res.send(`<script>alert("${alertMsg}"); window.location.href="/portal/dashboard";</script>`);
      
    } catch (error) {
      // 4. Mimic the Admin UI Error Handling: 
      // Extract the precise 400 error message sent by the S2S API (if available)
      const errorMessage = error.response?.data?.error || error.message;
      
      // 5. Instead of crashing with a 500 status code, gracefully alert the admin and redirect back
      res.send(`<script>alert("Notice: ${errorMessage}"); window.location.href="/portal/dashboard";</script>`);
    }
  }
}