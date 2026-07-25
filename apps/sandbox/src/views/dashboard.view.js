// FIXED: Added auditLogs to the function parameters with a default empty array
export const renderDashboard = (session, rbac, auditLogs = []) => `
  <div style="font-family: system-ui, sans-serif; background: #f8fafc; min-height: 100vh; margin: 0; padding: 40px;">
    <div style="max-width: 1100px; margin: 0 auto;">
      
      <!-- HEADER -->
      <header style="display: flex; justify-content: space-between; align-items: center; background: white; padding: 24px 32px; border-radius: 16px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.05); margin-bottom: 32px; border: 1px solid #e2e8f0;">
        <div>
          <h1 style="margin: 0; color: #0f172a; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Quantum Ecom</h1>
          <p style="margin: 4px 0 0 0; color: #64748b; font-size: 14px;">Internal Employee Portal</p>
        </div>
        <div style="text-align: right;">
          <strong style="color: #334155; font-size: 16px;">${session.firstName} ${session.lastName}</strong><br/>
          <span style="font-size: 12px; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">
            ${session.roles?.join(', ') || 'Employee'}
          </span>
          <br/>
          <a href="/logout" style="color: #ef4444; font-size: 13px; text-decoration: none; font-weight: bold; display: inline-block; margin-top: 8px;">Secure Logout</a>
        </div>
      </header>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 24px;">
        
        <!-- 1. CORE HR DIRECTORY -->
        ${rbac.directory.hasAccess ? `
          <div style="background: white; padding: 24px; border-radius: 16px; border-top: 4px solid #3b82f6; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">
            <h3 style="margin: 0 0 12px 0; color: #1e293b;">👥 Core HR Directory</h3>
            <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">Centralized database for employee profiles and org charts.</p>
            <div style="padding: 12px; background: #f1f5f9; border-radius: 8px; margin-bottom: 16px;">
              <p style="margin: 0; font-size: 13px;">Active Employees: <strong>1,248</strong></p>
            </div>
            ${rbac.directory.canWrite 
              ? `<button style="width: 100%; background: #3b82f6; color: white; border: none; padding: 10px; border-radius: 8px; font-weight: bold; cursor: pointer;">Edit Organization Chart</button>` 
              : `<div style="text-align: center; color: #94a3b8; font-size: 12px; font-weight: bold; text-transform: uppercase;">[ Read-Only Access ]</div>`
            }
          </div>
        ` : lockedWidget('Core HR Directory')}

        <!-- 2. TIME & ATTENDANCE -->
        ${rbac.time.hasAccess ? `
          <div style="background: white; padding: 24px; border-radius: 16px; border-top: 4px solid #f59e0b; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">
            <h3 style="margin: 0 0 12px 0; color: #1e293b;">⏱️ Time & Attendance</h3>
            <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">Track check-ins, shift schedules, and working hours.</p>
            <div style="padding: 12px; background: #fffbeb; border-radius: 8px; margin-bottom: 16px; border: 1px solid #fef3c7;">
              <p style="margin: 0; font-size: 13px; color: #b45309;">Pending Approvals: <strong>14 Timesheets</strong></p>
            </div>
            ${rbac.time.canWrite 
              ? `<button style="width: 100%; background: #f59e0b; color: white; border: none; padding: 10px; border-radius: 8px; font-weight: bold; cursor: pointer;">Approve Timesheets</button>` 
              : `<div style="text-align: center; color: #94a3b8; font-size: 12px; font-weight: bold; text-transform: uppercase;">[ Read-Only Access ]</div>`
            }
          </div>
        ` : lockedWidget('Time & Attendance')}

        <!-- 3. EXPENSE REIMBURSEMENT -->
        ${rbac.expenses.hasAccess ? `
          <div style="background: white; padding: 24px; border-radius: 16px; border-top: 4px solid #10b981; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">
            <h3 style="margin: 0 0 12px 0; color: #1e293b;">💸 Expense Reimbursement</h3>
            <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">Review and process business expenses and travel claims.</p>
            <div style="padding: 12px; background: #ecfdf5; border-radius: 8px; margin-bottom: 16px; border: 1px solid #d1fae5;">
              <p style="margin: 0; font-size: 13px; color: #047857;">Pending Claims: <strong>$12,450.00</strong></p>
            </div>
            ${rbac.expenses.canWrite 
              ? `<button style="width: 100%; background: #10b981; color: white; border: none; padding: 10px; border-radius: 8px; font-weight: bold; cursor: pointer;">Process Payouts</button>` 
              : `<div style="text-align: center; color: #94a3b8; font-size: 12px; font-weight: bold; text-transform: uppercase;">[ Read-Only Access ]</div>`
            }
          </div>
        ` : lockedWidget('Expense Reimbursement')}

        <!-- 4. PERFORMANCE MANAGEMENT -->
        ${rbac.performance.hasAccess ? `
          <div style="background: white; padding: 24px; border-radius: 16px; border-top: 4px solid #8b5cf6; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">
            <h3 style="margin: 0 0 12px 0; color: #1e293b;">📈 Performance Management</h3>
            <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">Handle annual appraisals, goal tracking, and reviews.</p>
            <div style="padding: 12px; background: #f5f3ff; border-radius: 8px; margin-bottom: 16px; border: 1px solid #ede9fe;">
              <p style="margin: 0; font-size: 13px; color: #6d28d9;">Active Cycle: <strong>Q3 Appraisals</strong></p>
            </div>
            ${rbac.performance.canWrite 
              ? `<button style="width: 100%; background: #8b5cf6; color: white; border: none; padding: 10px; border-radius: 8px; font-weight: bold; cursor: pointer;">Submit Reviews</button>` 
              : `<div style="text-align: center; color: #94a3b8; font-size: 12px; font-weight: bold; text-transform: uppercase;">[ Read-Only Access ]</div>`
            }
          </div>
        ` : lockedWidget('Performance Management')}

        <!-- 5. BENEFITS ADMINISTRATION -->
        ${rbac.benefits.hasAccess ? `
          <div style="background: white; padding: 24px; border-radius: 16px; border-top: 4px solid #ec4899; box-shadow: 0 1px 3px rgb(0 0 0 / 0.1);">
            <h3 style="margin: 0 0 12px 0; color: #1e293b;">🏥 Benefits Administration</h3>
            <p style="color: #64748b; font-size: 14px; margin-bottom: 20px;">Manage healthcare plans, funds, and perks enrollment.</p>
            <div style="padding: 12px; background: #fdf2f8; border-radius: 8px; margin-bottom: 16px; border: 1px solid #fce7f3;">
              <p style="margin: 0; font-size: 13px; color: #be185d;">Open Enrollment: <strong>Closes in 12 days</strong></p>
            </div>
            ${rbac.benefits.canWrite 
              ? `<button style="width: 100%; background: #ec4899; color: white; border: none; padding: 10px; border-radius: 8px; font-weight: bold; cursor: pointer;">Manage Enrollments</button>` 
              : `<div style="text-align: center; color: #94a3b8; font-size: 12px; font-weight: bold; text-transform: uppercase;">[ Read-Only Access ]</div>`
            }
          </div>
        ` : lockedWidget('Benefits Administration')}

      </div>

      <!-- ADMIN DIRECTORY ACTIONS (CONSOLIDATED) -->
      ${rbac.isAdmin ? `
        <div style="margin-top: 32px; background: white; padding: 24px; border-radius: 16px; border: 1px solid #e2e8f0;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 16px;">
            <div>
              <h3 style="margin: 0 0 4px 0; color: #0f172a;">System Administrator Tools</h3>
              <p style="margin: 0; color: #64748b; font-size: 14px;">Use the AuthEntry SDK to securely manage personnel.</p>
            </div>
            
            <!-- UPDATED: Dynamic form with email input -->
            <form action="/portal/invite" method="POST" style="margin: 0; display: flex; gap: 12px; align-items: center;">
              <input 
                type="email" 
                name="email" 
                placeholder="Enter employee email" 
                required 
                style="padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; width: 250px; outline: none;"
              />
              <button type="submit" style="background: #0f172a; color: white; border: none; padding: 10px 24px; border-radius: 8px; font-weight: bold; cursor: pointer;">
                + Invite Employee
              </button>
            </form>
            
          </div>
          
          <h4 style="margin: 0 0 12px 0; color: #334155;">Recent Security Events (Fetched via SDK)</h4>
          <ul style="list-style: none; padding: 0; margin: 0; font-size: 13px; color: #475569;">
            ${auditLogs.map(log => `
              <li style="padding: 8px 0; border-bottom: 1px dashed #e2e8f0;">
                <strong style="color: #0f172a;">${log.event_type}</strong> : ${log.actor_email || 'SYSTEM'} - ${new Date(log.created_at).toLocaleString()}
                <br/><span style="font-family: monospace; font-size: 11px;">IP: ${log.ip_address}</span>
              </li>
            `).join('') || '<li>No recent activity.</li>'}
          </ul>
        </div>
      ` : ''}

    </div>
  </div>
`;

// Helper to render locked modules uniformly
const lockedWidget = (title) => `
  <div style="background: #f8fafc; padding: 24px; border-radius: 16px; border: 1px dashed #cbd5e1; opacity: 0.6; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; min-height: 200px;">
    <span style="font-size: 24px; margin-bottom: 12px;">🔒</span>
    <h3 style="margin: 0 0 8px 0; color: #64748b;">${title}</h3>
    <p style="margin: 0; color: #94a3b8; font-size: 13px; max-width: 80%;">Contact your IT administrator to request access to this module.</p>
  </div>
`;