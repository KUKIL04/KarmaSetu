export const renderDashboard = ({ session, rbac, employees = [], recentOrders = [], auditLogs = [], products = [] }) => `
  <div style="font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; min-height: 100vh; margin: 0; padding: 40px;">
    <div style="max-width: 1200px; margin: 0 auto;">
      
      <!-- HEADER -->
      <header style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 24px 32px; border-radius: 12px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1); margin-bottom: 32px;">
        <div>
          <h1 style="margin: 0; color: #0f172a; font-size: 24px; font-weight: 800;">Quantum Ecom Workspace</h1>
          <p style="margin: 4px 0 0 0; color: #64748b; font-size: 14px;">Sandbox Environment Integrated with AuthEntry IDP</p>
        </div>
        <div style="text-align: right;">
          <strong style="color: #334155; font-size: 16px;">${session.firstName} ${session.lastName}</strong><br/>
          <span style="font-size: 12px; color: #0ea5e9; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
            ${session.roles?.join(', ') || 'Staff Member'}
          </span>
          <br/>
          <a href="/logout" style="color: #ef4444; font-size: 13px; text-decoration: none; font-weight: bold; display: inline-block; margin-top: 8px;">Secure Logout</a>
        </div>
      </header>

      <div style="display: grid; grid-template-columns: 2fr 1fr; gap: 24px;">
        
        <!-- MAIN CONTENT AREA: ORDER MANAGEMENT -->
        <div style="background: white; padding: 24px; border-radius: 12px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">

          <!-- INVENTORY MANAGEMENT MODULE -->
          <div style="background: white; padding: 24px; border-radius: 12px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1); margin-bottom: 24px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
              <h3 style="margin: 0; color: #1e293b;">🏷️ Inventory Management</h3>
              ${rbac.inventory.canWrite ? `<span style="background: #10b981; color: white; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Write Access</span>` : `<span style="background: #e2e8f0; color: #64748b; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Read-Only</span>`}
            </div>
            
            ${rbac.inventory.hasAccess ? `
              
              <!-- Product Creation Form (Requires WRITE access AND Product Manager Role) -->
              ${rbac.inventory.canWrite && rbac.isProductManager ? `
                <form action="/portal/products" method="POST" style="display: flex; gap: 12px; margin-bottom: 20px; padding-bottom: 20px; border-bottom: 1px dashed #e2e8f0;">
                  <input type="text" name="sku" placeholder="SKU (e.g., PROD-01)" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; flex: 1;"/>
                  <input type="text" name="name" placeholder="Product Name" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; flex: 2;"/>
                  <input type="number" step="0.01" name="price" placeholder="Price (₹)" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100px;"/>
                  <input type="number" name="stock" placeholder="Stock" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100px;"/>
                  <button type="submit" style="background: #0f172a; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer;">Add Item</button>
                </form>
              ` : (rbac.inventory.canWrite ? `
                <div style="background: #fffbeb; border: 1px solid #fde68a; padding: 12px; border-radius: 6px; margin-bottom: 20px;">
                  <span style="color: #92400e; font-size: 12px; font-weight: bold;">Role Restriction:</span>
                  <span style="color: #92400e; font-size: 12px;"> You require the <b>Product Manager</b> role to add or delete catalog items.</span>
                </div>
              ` : '')}

              <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
                  <thead>
                    <tr style="border-bottom: 2px solid #e2e8f0; color: #64748b;">
                      <th style="padding: 12px 8px;">SKU</th>
                      <th style="padding: 12px 8px;">Name</th>
                      <th style="padding: 12px 8px;">Price</th>
                      <th style="padding: 12px 8px;">Stock Qty</th>
                      <th style="padding: 12px 8px;">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${products.length > 0 ? products.map(prod => `
                      <tr style="border-bottom: 1px solid #f1f5f9;" id="prod-row-${prod.id}">
                        <td style="padding: 16px 8px; font-family: monospace; color: #0f172a;">${prod.sku}</td>
                        <td style="padding: 16px 8px; color: #334155;">${prod.name}</td>
                        <td style="padding: 16px 8px; font-weight: 600;">₹${prod.price}</td>
                        <td style="padding: 16px 8px;">${prod.stock} Units</td>
                        <td style="padding: 16px 8px;">
                          <!-- DELETE (Requires Product Manager) -->
                          <button 
                            onclick="deleteProduct('${prod.id}')"
                            title="${rbac.isProductManager ? '' : 'Requires Product Manager Role'}"
                            ${!rbac.isProductManager ? 'disabled' : ''} 
                            style="background: ${rbac.isProductManager ? '#ef4444' : '#e2e8f0'}; color: ${rbac.isProductManager ? 'white' : '#94a3b8'}; border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: ${rbac.isProductManager ? 'pointer' : 'not-allowed'};"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    `).join('') : '<tr><td colspan="5" style="padding: 24px; text-align: center; color: #94a3b8;">No products in inventory.</td></tr>'}
                  </tbody>
                </table>
              </div>
            ` : `<div style="text-align: center; padding: 40px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc;"><p style="color: #64748b; font-weight: 500;">You do not have access to Inventory Management.</p></div>`}
          </div>

          <!-- CLIENT-SIDE SCRIPT FOR INVENTORY -->
          <script>
            async function deleteProduct(productId) {
              if (!confirm('Are you sure you want to permanently delete this product from the catalog?')) return;
              
              try {
                const response = await fetch('/portal/products/' + productId, { method: 'DELETE' });
                const data = await response.json();

                if (data.success) {
                  // Remove the row from the DOM instantly
                  const row = document.getElementById('prod-row-' + productId);
                  row.parentNode.removeChild(row);
                } else {
                  alert(data.error || 'Failed to delete product.');
                }
              } catch (err) {
                alert('Network error communicating with the server.');
              }
            }
          </script>

          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
            <h3 style="margin: 0; color: #1e293b;">👥 Core HR Directory</h3>
            ${rbac.directory.canWrite 
              ? `<span style="background: #10b981; color: white; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Write Access</span>` 
              : `<span style="background: #e2e8f0; color: #64748b; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Read-Only</span>`
            }
          </div>

          ${rbac.directory.hasAccess ? `
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
                <thead>
                  <tr style="border-bottom: 2px solid #e2e8f0; color: #64748b;">
                    <th style="padding: 12px 8px;">Employee</th>
                    <th style="padding: 12px 8px;">Roles</th>
                    <th style="padding: 12px 8px;">Status</th>
                    <th style="padding: 12px 8px;">SDK Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${employees.length > 0 ? employees.map(emp => `
                    <tr style="border-bottom: 1px solid #f1f5f9;" id="emp-row-${emp.id}">
                      <td style="padding: 16px 8px;">
                        <strong style="color: #0f172a;">${emp.first_name || ''} ${emp.last_name || ''}</strong><br/>
                        <span style="color: #64748b; font-size: 11px;">${emp.email}</span>
                      </td>
                      <td style="padding: 16px 8px; color: #334155;">
                        ${(emp.roles || []).join(', ') || '<span style="color:#cbd5e1">None</span>'}
                      </td>
                      <td style="padding: 16px 8px;" id="emp-status-${emp.id}">
                        <span style="background: ${emp.status === 'ACTIVE' ? '#dcfce7' : '#fee2e2'}; color: ${emp.status === 'ACTIVE' ? '#166534' : '#991b1b'}; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #cbd5e1;">
                          ${emp.status}
                        </span>
                      </td>
                      <td style="padding: 16px 8px; display: flex; gap: 8px;">
                      <!-- LIVE CHECK BUTTON (Requires READ access) -->
                      <button onclick="liveCheck('${emp.id}')" style="background: white; border: 1px solid #cbd5e1; padding: 6px 10px; border-radius: 4px; cursor: pointer; font-size: 11px; font-weight: bold;">
                        Live Check
                      </button>
                      
                      <!-- SYNC BUTTON (Requires HR Manager Role) -->
                      <button onclick="forceSync('${emp.id}')" 
                        title="${rbac.isHR ? '' : 'Requires HR Manager Role'}"
                        ${!rbac.isHR ? 'disabled' : ''} 
                        style="background: ${rbac.isHR ? '#3b82f6' : '#e2e8f0'}; color: ${rbac.isHR ? 'white' : '#94a3b8'}; border: none; padding: 6px 10px; border-radius: 4px; cursor: ${rbac.isHR ? 'pointer' : 'not-allowed'}; font-size: 11px; font-weight: bold;">
                        Sync State
                      </button>

                      <!-- SUSPEND BUTTON (Requires HR Manager Role) -->
                      <button onclick="suspendUser('${emp.id}')" 
                        title="${rbac.isHR ? '' : 'Requires HR Manager Role'}"
                        ${!rbac.isHR || emp.status === 'SUSPENDED' ? 'disabled' : ''} 
                        style="background: ${rbac.isHR && emp.status !== 'SUSPENDED' ? '#ef4444' : '#e2e8f0'}; color: ${rbac.isHR && emp.status !== 'SUSPENDED' ? 'white' : '#94a3b8'}; border: none; padding: 6px 10px; border-radius: 4px; cursor: ${rbac.isHR && emp.status !== 'SUSPENDED' ? 'pointer' : 'not-allowed'}; font-size: 11px; font-weight: bold;" id="suspend-btn-${emp.id}">
                        Suspend
                      </button>
                    </td>
                    </tr>
                  `).join('') : '<tr><td colspan="4" style="text-align: center; padding: 24px; color: #94a3b8;">No synced employees found.</td></tr>'}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="text-align: center; padding: 40px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc;">
              <p style="color: #64748b; font-weight: 500;">You do not have access to the Core HR Directory module.</p>
            </div>
          `}
        </div>

        <script>
          async function suspendUser(userId) {
            if (!confirm("Are you sure you want to terminate this user's active sessions globally?")) return;
            
            try {
              const response = await fetch('/portal/directory/' + userId + '/suspend', { method: 'POST' });
              const data = await response.json();

              if (data.success) {
                document.getElementById('emp-status-' + userId).innerHTML = '<span style="background: #fee2e2; color: #991b1b; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #cbd5e1;">SUSPENDED</span>';
                const btn = document.getElementById('suspend-btn-' + userId);
                btn.disabled = true;
                btn.style.background = '#e2e8f0';
                btn.style.color = '#94a3b8';
                btn.style.cursor = 'not-allowed';
              } else {
                alert('Action Failed: ' + data.error);
              }
            } catch (err) {
              alert('Network communication error.');
            }
          }

          async function forceSync(userId) {
            try {
              const response = await fetch('/portal/directory/' + userId + '/sync', { method: 'POST' });
              const data = await response.json();
              
              if (data.success) {
                alert('Emergency sync payload successfully dispatched from IDP to the webhook queue.');
              } else {
                alert('Action Failed: ' + data.error);
              }
            } catch (err) {
              alert('Network communication error.');
            }
          }

          async function liveCheck(userId) {
            try {
              const response = await fetch('/portal/directory/' + userId + '/live', { method: 'GET' });
              const data = await response.json();
              
              if (data.success) {
                alert('Live IDP State for ' + data.user.email + '\\n\\nStatus: ' + data.user.status + '\\nRoles: ' + data.user.roles.join(', ') + '\\nIs Admin: ' + data.user.isAdmin);
              } else {
                alert('Action Failed: ' + data.error);
              }
            } catch (err) {
              alert('Network communication error.');
            }
          }
        </script>

        <!-- ORDER MANAGEMENT MODULE -->
        <div style="background: white; padding: 24px; border-radius: 12px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1); margin-bottom: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
            <h3 style="margin: 0; color: #1e293b;">📦 E-Commerce Order Fulfillment</h3>
            ${rbac.orders.canWrite 
              ? `<span style="background: #10b981; color: white; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Write Access</span>` 
              : `<span style="background: #e2e8f0; color: #64748b; padding: 4px 12px; border-radius: 99px; font-size: 12px; font-weight: bold;">Read-Only</span>`
            }
          </div>
          
          ${rbac.orders.hasAccess ? `
            <!-- Order Creation Form (Only visible if WRITE access) -->
            ${rbac.orders.canWrite ? `
              <form action="/portal/orders" method="POST" style="display: flex; gap: 12px; margin-bottom: 20px; padding-bottom: 20px; border-bottom: 1px dashed #e2e8f0;">
                <input type="email" name="customerEmail" placeholder="Customer Email" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; flex: 2;"/>
                <input type="number" step="0.01" name="totalAmount" placeholder="Total Amount (₹)" required style="padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; flex: 1;"/>
                <button type="submit" style="background: #0f172a; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer;">Create Order</button>
              </form>
            ` : ''}

            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 13px;">
                <thead>
                  <tr style="border-bottom: 2px solid #e2e8f0; color: #64748b;">
                    <th style="padding: 12px 8px;">Order ID</th>
                    <th style="padding: 12px 8px;">Customer</th>
                    <th style="padding: 12px 8px;">Amount</th>
                    <th style="padding: 12px 8px;">Status</th>
                    <th style="padding: 12px 8px; min-width: 200px;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentOrders.length > 0 ? recentOrders.map(order => `
                    <tr style="border-bottom: 1px solid #f1f5f9;" id="order-row-${order.id}">
                      <td style="padding: 16px 8px; font-family: monospace; color: #0f172a;">...${order.id.slice(-6)}</td>
                      <td style="padding: 16px 8px; color: #334155;">${order.customer_email}</td>
                      <td style="padding: 16px 8px; font-weight: 600;">₹${order.total_amount}</td>
                      <td style="padding: 16px 8px;" id="order-status-${order.id}">
                        ${order.status === 'COMPLETED' ? `<span style="background: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #bbf7d0;">COMPLETED</span>` : ''}
                        ${order.status === 'PENDING' ? `<span style="background: #fef3c7; color: #92400e; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #fde68a;">PENDING</span>` : ''}
                        ${order.status === 'CANCELLED' ? `<span style="background: #fee2e2; color: #991b1b; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #fecaca;">CANCELLED</span>` : ''}
                      </td>
                      <td style="padding: 16px 8px; display: flex; gap: 8px;">
                      <!-- PROCESS (Requires Fulfillment Specialist) -->
                      <button 
                        onclick="updateOrderStatus('${order.id}', 'process')"
                        title="${rbac.isFulfillment ? '' : 'Requires Fulfillment Specialist Role'}"
                        class="action-btn-${order.id}"
                        ${!rbac.isFulfillment || order.status !== 'PENDING' ? 'disabled' : ''} 
                        style="background: ${rbac.isFulfillment && order.status === 'PENDING' ? '#0f172a' : '#e2e8f0'}; color: ${rbac.isFulfillment && order.status === 'PENDING' ? 'white' : '#94a3b8'}; border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: ${rbac.isFulfillment && order.status === 'PENDING' ? 'pointer' : 'not-allowed'};"
                      >
                        Process
                      </button>
                      
                      <!-- CANCEL (Requires Fulfillment Specialist) -->
                      <button 
                        onclick="updateOrderStatus('${order.id}', 'cancel')"
                        title="${rbac.isFulfillment ? '' : 'Requires Fulfillment Specialist Role'}"
                        class="action-btn-${order.id}"
                        ${!rbac.isFulfillment || order.status !== 'PENDING' ? 'disabled' : ''} 
                        style="background: ${rbac.isFulfillment && order.status === 'PENDING' ? '#f59e0b' : '#e2e8f0'}; color: ${rbac.isFulfillment && order.status === 'PENDING' ? 'white' : '#94a3b8'}; border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: ${rbac.isFulfillment && order.status === 'PENDING' ? 'pointer' : 'not-allowed'};"
                      >
                        Cancel
                      </button>

                      <!-- DELETE (Requires Financial Controller) -->
                      <button 
                        onclick="deleteOrder('${order.id}')"
                        title="${rbac.isFinance ? '' : 'Requires Financial Controller Role'}"
                        ${!rbac.isFinance ? 'disabled' : ''} 
                        style="background: ${rbac.isFinance ? '#ef4444' : '#e2e8f0'}; color: ${rbac.isFinance ? 'white' : '#94a3b8'}; border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; font-weight: bold; cursor: ${rbac.isFinance ? 'pointer' : 'not-allowed'};"
                      >
                        Delete
                      </button>
                    </td>
                    </tr>
                  `).join('') : '<tr><td colspan="5" style="padding: 24px; text-align: center; color: #94a3b8;">No recent orders found.</td></tr>'}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="text-align: center; padding: 40px; border: 1px dashed #cbd5e1; border-radius: 8px; background: #f8fafc;">
              <p style="color: #64748b; font-weight: 500;">You do not have access to the Order Management module.</p>
            </div>
          `}
        </div>

        <!-- CLIENT-SIDE SCRIPT FOR ORDER MANAGEMENT -->
        <script>
          async function updateOrderStatus(orderId, action) {
            try {
              const response = await fetch('/portal/orders/' + orderId + '/' + action, { method: 'POST' });
              const data = await response.json();

              if (data.success) {
                // Update Status Badge dynamically
                const badgeHtml = data.status === 'COMPLETED' 
                  ? '<span style="background: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #bbf7d0;">COMPLETED</span>'
                  : '<span style="background: #fee2e2; color: #991b1b; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; border: 1px solid #fecaca;">CANCELLED</span>';
                
                document.getElementById('order-status-' + orderId).innerHTML = badgeHtml;
                
                // Disable Process and Cancel buttons since state is final
                const buttons = document.querySelectorAll('.action-btn-' + orderId);
                buttons.forEach(btn => {
                  btn.disabled = true;
                  btn.style.background = '#e2e8f0';
                  btn.style.color = '#94a3b8';
                  btn.style.cursor = 'not-allowed';
                });
              } else {
                alert(data.error || 'Failed to update order.');
              }
            } catch (err) {
              alert('Network error communicating with the server.');
            }
          }

          async function deleteOrder(orderId) {
            if (!confirm('Are you sure you want to permanently delete this order?')) return;
            
            try {
              const response = await fetch('/portal/orders/' + orderId, { method: 'DELETE' });
              const data = await response.json();

              if (data.success) {
                // Remove the row from the DOM instantly
                const row = document.getElementById('order-row-' + orderId);
                row.parentNode.removeChild(row);
              } else {
                alert(data.error || 'Failed to delete order.');
              }
            } catch (err) {
              alert('Network error communicating with the server.');
            }
          }
        </script>

        <!-- SIDEBAR AREA: SECURITY & AUDIT -->
        <div>
          ${rbac.isAdmin ? `
            <div style="background: white; padding: 24px; border-radius: 12px; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1); margin-bottom: 24px;">
              <h3 style="margin: 0 0 16px 0; color: #0f172a; font-size: 16px;">🛡️ Local Audit Ledger</h3>
              <p style="color: #64748b; font-size: 13px; margin-bottom: 16px;">Synchronized via AuthEntry Webhooks</p>
              
              <div style="display: flex; flex-direction: column; gap: 12px;">
                ${auditLogs.length > 0 ? auditLogs.map(log => `
                  <div style="border-left: 3px solid #3b82f6; padding-left: 12px; font-size: 13px;">
                    <strong style="color: #0f172a; display: block;">${log.event_type}</strong>
                    <span style="color: #64748b;">${log.actor_email}</span>
                    <div style="color: #94a3b8; font-size: 11px; margin-top: 4px;">${new Date(log.created_at).toLocaleString()} | IP: ${log.ip_address}</div>
                  </div>
                `).join('') : '<p style="color: #94a3b8; font-size: 13px;">No events received yet.</p>'}
              </div>
            </div>

            <!-- ADMIN DIRECTORY ACTIONS -->
            <div style="background: #0f172a; padding: 24px; border-radius: 12px; color: white;">
              <h3 style="margin: 0 0 12px 0; font-size: 16px;">Quick Provisioning</h3>
              <form action="/portal/invite" method="POST" style="margin: 0; display: flex; flex-direction: column; gap: 12px;">
                <input type="email" name="email" placeholder="Employee Email Address" required style="padding: 10px; border: 1px solid #334155; border-radius: 6px; background: #1e293b; color: white; font-size: 14px; outline: none;"/>
                <button type="submit" style="background: #3b82f6; color: white; border: none; padding: 10px; border-radius: 6px; font-weight: bold; cursor: pointer; transition: background 0.2s;">
                  Dispatch Invite via SDK
                </button>
              </form>
            </div>
          ` : `
            <div style="background: #f8fafc; padding: 24px; border-radius: 12px; border: 1px dashed #cbd5e1; text-align: center;">
              <h3 style="margin: 0 0 8px 0; color: #64748b; font-size: 16px;">Admin Tools Locked</h3>
              <p style="margin: 0; color: #94a3b8; font-size: 13px;">Elevated privileges required.</p>
            </div>
          `}
        </div>

      </div>
    </div>
  </div>
`;

// Helper to render locked modules uniformly
export const lockedWidget = (title) => `
  <div style="background: #f8fafc; padding: 24px; border-radius: 16px; border: 1px dashed #cbd5e1; opacity: 0.6; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; min-height: 200px;">
    <span style="font-size: 24px; margin-bottom: 12px;">🔒</span>
    <h3 style="margin: 0 0 8px 0; color: #64748b;">${title}</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 13px; max-width: 80%;">Contact your IT administrator to request access to this module.</p>
  </div>
`;