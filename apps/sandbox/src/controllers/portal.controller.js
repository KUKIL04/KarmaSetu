import { renderDashboard } from '../views/dashboard.view.js';
import { authentry } from '../services/authentry.service.js';
import { pool } from '../config/db.js';

export class PortalController {
  static async getDashboard(req, res) {
    const session = req.session; 
    
    // Evaluate Access Control
    const getAccess = (moduleName) => {
      const mod = session.modules?.find(m => m.name === moduleName);
      return { hasAccess: !!mod, canWrite: mod?.accessLevel === 'WRITE' };
    };

    const rbac = {
      orders: getAccess('Order Management'),
      inventory: getAccess('Inventory Management'),
      directory: getAccess('Core HR Directory'),
      isAdmin: session.roles?.includes('System Administrator') || session.isAdmin,
      isHR: session.roles?.includes('HR Manager'),
      isFulfillment: session.roles?.includes('Fulfillment Specialist'),
      isFinance: session.roles?.includes('Financial Controller'),
      isProductManager: session.roles?.includes('Product Manager') // 👈 NEW ROLE
    };

    const viewData = { rbac, session, recentOrders: [], products: [], auditLogs: [], employees: [] };

    // Fetch Orders
    if (rbac.orders.hasAccess) {
      const orderRes = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 5');
      viewData.recentOrders = orderRes.rows;
    }

    if (rbac.inventory.hasAccess) {
      const prodRes = await pool.query('SELECT * FROM products ORDER BY created_at DESC LIMIT 5');
      viewData.products = prodRes.rows;
    }

    // Fetch Local Employees (Core HR Directory)
    if (rbac.directory.hasAccess) {
      const empRes = await pool.query('SELECT * FROM local_employees ORDER BY first_name ASC');
      viewData.employees = empRes.rows;
    }

    // Fetch Audit Logs
    if (rbac.isAdmin) {
      const auditRes = await pool.query('SELECT * FROM client_audit_logs ORDER BY created_at DESC LIMIT 6');
      viewData.auditLogs = auditRes.rows;
    }

    res.send(renderDashboard(viewData));
  }

  // --- BUSINESS LOGIC METHODS ---

  static async createProduct(req, res) {
    const session = req.session;
    const { sku, name, price, stock } = req.body;

    const inventoryAccess = session.modules?.find(m => m.name === 'Inventory Management');
    if (!inventoryAccess || inventoryAccess.accessLevel !== 'WRITE') {
      return res.status(403).send('Security Exception: WRITE access required for Inventory.');
    }

    if (!session.roles?.includes('Product Manager')) {
      return res.status(403).send('Role Violation: Only a Product Manager can create products.');
    }

    try {
      await pool.query(
        'INSERT INTO products (sku, name, price, stock) VALUES ($1, $2, $3, $4)',
        [sku, name, price, stock]
      );
      res.redirect('/portal/dashboard');
    } catch (err) {
      res.status(500).send('Database Error: SKU might already exist.');
    }
  }

  static async deleteProduct(req, res) {
    const session = req.session;
    const { productId } = req.params;

    const inventoryAccess = session.modules?.find(m => m.name === 'Inventory Management');
    if (!inventoryAccess || inventoryAccess.accessLevel !== 'WRITE') {
      return res.status(403).json({ success: false, error: 'Unauthorized: WRITE access required.' });
    }

    // ROLE CHECK: Only Product Managers can delete items
    if (!session.roles?.includes('Product Manager')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only a Product Manager can delete products.' });
    }

    try {
      const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING id', [productId]);
      if (result.rowCount === 0) return res.status(404).json({ success: false, error: 'Product not found.' });
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
  }

  static async createOrder(req, res) {
    const session = req.session;
    const { customerEmail, totalAmount } = req.body;

    const orderAccess = session.modules?.find(m => m.name === 'Order Management');
    if (!orderAccess || orderAccess.accessLevel !== 'WRITE') {
      return res.status(403).send('Security Exception: WRITE access required for Orders.');
    }

    try {
      await pool.query(
        'INSERT INTO orders (customer_email, total_amount, status) VALUES ($1, $2, $3)',
        [customerEmail, totalAmount, 'PENDING']
      );
      res.redirect('/portal/dashboard');
    } catch (err) {
      res.status(500).send('Database Error: Could not create order.');
    }
  }

  static async processOrder(req, res) {
    const session = req.session;
    const { orderId } = req.params;

    const orderModule = session.modules?.find(m => m.name === 'Order Management');
    if (!orderModule || orderModule.accessLevel !== 'WRITE') {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    try {
      const result = await pool.query(
        'UPDATE orders SET status = $1, processed_by = $2 WHERE id = $3 RETURNING *',
        ['COMPLETED', session.userId, orderId]
      );
      if (result.rowCount === 0) return res.status(404).json({ success: false });
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ success: false });
    }
  }

  // --- ORDER MANAGEMENT METHODS ---

  static async createOrder(req, res) {
    const session = req.session;
    const { customerEmail, totalAmount } = req.body;

    const orderAccess = session.modules?.find(m => m.name === 'Order Management');
    if (!orderAccess || orderAccess.accessLevel !== 'WRITE') {
      return res.status(403).send('Security Exception: WRITE access required for Orders.');
    }

    try {
      await pool.query(
        'INSERT INTO orders (customer_email, total_amount, status) VALUES ($1, $2, $3)',
        [customerEmail, totalAmount, 'PENDING']
      );
      res.redirect('/portal/dashboard');
    } catch (err) {
      res.status(500).send('Database Error: Could not create order.');
    }
  }

  static async processOrder(req, res) {
    const session = req.session;
    const { orderId } = req.params;

    if (!session.roles?.includes('Fulfillment Specialist')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only a Fulfillment Specialist can process orders.' });
    }

    try {
      const result = await pool.query(
        'UPDATE orders SET status = $1, processed_by = $2 WHERE id = $3 RETURNING *',
        ['COMPLETED', session.userId, orderId]
      );
      if (result.rowCount === 0) return res.status(404).json({ success: false, error: 'Order not found.' });
      return res.json({ success: true, status: 'COMPLETED' });
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
  }

  static async cancelOrder(req, res) {
    const session = req.session;
    const { orderId } = req.params;

    if (!session.roles?.includes('Fulfillment Specialist')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only a Fulfillment Specialist can cancel orders.' });
    }

    try {
      const result = await pool.query(
        'UPDATE orders SET status = $1, processed_by = $2 WHERE id = $3 RETURNING *',
        ['CANCELLED', session.userId, orderId]
      );
      if (result.rowCount === 0) return res.status(404).json({ success: false, error: 'Order not found.' });
      return res.json({ success: true, status: 'CANCELLED' });
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
  }

  static async deleteOrder(req, res) {
    const session = req.session;
    const { orderId } = req.params;

    if (!session.roles?.includes('Financial Controller')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only a Financial Controller can permanently delete order records.' });
    }

    try {
      const result = await pool.query('DELETE FROM orders WHERE id = $1 RETURNING id', [orderId]);
      if (result.rowCount === 0) return res.status(404).json({ success: false, error: 'Order not found.' });
      return res.json({ success: true });
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Internal server error.' });
    }
  }

  // --- SDK INTEGRATION METHODS ---

  static async inviteEmployee(req, res) {
    const session = req.session;
    const rbac = { isAdmin: session.roles?.includes('System Administrator') || session.isAdmin };

    if (!rbac.isAdmin) {
      return res.status(403).send('Unauthorized. Only Administrators can invite staff.');
    }

    // Extract the dynamic email from the form submission
    const { email } = req.body;

    if (!email) {
      return res.status(400).send('Recipient email is required.');
    }

    try {
      // The SDK method returns the parsed response data
      const data = await authentry.directory.inviteUser(email, 24); 
      
      // Mimic the Admin UI: Differentiate between a brand new user and an existing global user
      const alertMsg = data.existingUser 
        ? data.message // e.g., "Existing user mapped to Waiting Room and notified."
        : `Invite securely dispatched to ${email} via SDK!`;

      // Success: Alert and redirect
      res.send(`<script>alert("${alertMsg}"); window.location.href="/portal/dashboard";</script>`);
      
    } catch (error) {
      // Mimic the Admin UI Error Handling: 
      const errorMessage = error.response?.data?.error || error.message;
      
      // Gracefully alert the admin and redirect back
      res.send(`<script>alert("Notice: ${errorMessage}"); window.location.href="/portal/dashboard";</script>`);
    }
  }

  static async suspendEmployee(req, res) {
    const session = req.session;
    const { userId } = req.params;

    if (!session.roles?.includes('HR Manager')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only an HR Manager can suspend personnel.' });
    }

    try {
      // Calls the IDP to terminate the user[cite: 54]
      await authentry.directory.suspendUser(userId);
      
      // Update local projection instantly for UX, though the webhook will also catch it
      await pool.query("UPDATE local_employees SET status = 'SUSPENDED' WHERE id = $1", [userId]);
      
      return res.json({ success: true, message: 'Employee suspended successfully.' });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.response?.data?.error || 'SDK Error' });
    }
  }

  static async syncEmployee(req, res) {
    const session = req.session;
    const { userId } = req.params;

   if (!session.roles?.includes('HR Manager')) {
      return res.status(403).json({ success: false, error: 'Role Violation: Only an HR Manager can suspend personnel.' });
    }

    try {
      // Dispatches emergency SGC webhook from IDP[cite: 54]
      await authentry.directory.syncUser(userId);
      return res.json({ success: true, message: 'Forced sync dispatched.' });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.response?.data?.error || 'SDK Error' });
    }
  }

  static async fetchLiveEmployeeState(req, res) {
    const session = req.session;
    const { userId } = req.params;

    const directoryAccess = session.modules?.find(m => m.name === 'Core HR Directory');
    if (!directoryAccess) {
      return res.status(403).json({ success: false, error: 'Unauthorized.' });
    }

    try {
      // Directly queries the IDP database, bypassing local cache[cite: 54]
      const liveUser = await authentry.directory.getUser(userId);
      return res.json({ success: true, user: liveUser });
    } catch (error) {
      return res.status(500).json({ success: false, error: error.response?.data?.error || 'SDK Error' });
    }
  }
}