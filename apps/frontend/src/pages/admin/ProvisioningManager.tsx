import React, { useState, useEffect } from 'react';
import { AdminAPI } from '../../api/admin.api';
import { InputField } from '../../components/ui/InputField';
import { Link as LinkIcon, Check, Copy, Loader2, UserCheck , X, AlertTriangle} from 'lucide-react';

export default function ProvisioningManager() {
  // Invite States
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteExpireHours, setInviteExpireHours] = useState(24);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedLink, setGeneratedLink] = useState('');
  const [copied, setCopied] = useState(false);

  // Queue & Asset States
  const [users, setUsers] = useState<any[]>([]);
  const [modules, setModules] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  
  // Controlled state for checkbox selections
  const [selections, setSelections] = useState<Record<string, { modules: string[], roles: string[] }>>({});
  const [pendingInvitations, setPendingInvitations] = useState<any[]>([]);
  const [revokeModal, setRevokeModal] = useState<{isOpen: boolean, inviteId: string | null, email: string}>({ isOpen: false, inviteId: null, email: '' });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setIsLoadingQueue(true);
    try {
      const [usersRes, modulesRes, rolesRes, invitesRes] = await Promise.all([
        AdminAPI.getUsers().catch(() => []),
        AdminAPI.getModules().catch(() => []),
        AdminAPI.getRoles().catch(() => []),
        AdminAPI.getPendingInvitations().catch(() => [])
      ]);
      setUsers(Array.isArray(usersRes) ? usersRes : []);
      setModules(Array.isArray(modulesRes) ? modulesRes : []);
      setRoles(Array.isArray(rolesRes) ? rolesRes : []);
      setPendingInvitations(Array.isArray(invitesRes) ? invitesRes : []);
    } catch (err) {
      notify('error', 'Failed to fetch provisioning data.');
    } finally {
      setIsLoadingQueue(false);
    }
  };

  const notify = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: '', text: '' }), 5000);
  };

  const handleGenerateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    try {
      const res = await AdminAPI.inviteUser(inviteEmail, inviteExpireHours);
      if (res.existingUser) {
        // Global User Logic: No link to share, just notify and refresh the queue!
        notify('success', res.message);
        setGeneratedLink(''); 
        fetchData(); // This instantly repopulates the Waiting Room table!
      } else {
        // Show the copyable invite link
        let linkToShare = res.inviteLink;
        if (!linkToShare.includes('http')) {
          linkToShare = `${window.location.origin}/register?token=${res.inviteLink}`;
        }
        setGeneratedLink(linkToShare);
        notify('success', res.message || 'Invitation link generated and dispatched to mail.');
      }
      fetchData();
      setInviteEmail('');
    } catch (err: any) {
      // This will natively catch the 400 error if the user is already in the workspace!
      notify('error', err.response?.data?.error || 'Failed to process invite');
    }
    finally {
      setIsGenerating(false);
    }
  };

  const executeRevokeInvite = async () => {
    if (!revokeModal.inviteId) return;
    
    try {
      await AdminAPI.revokeInvitation(revokeModal.inviteId);
      notify('success', 'Invitation link permanently revoked.');
      fetchData(); // Refresh the tables
      setRevokeModal({ isOpen: false, inviteId: null, email: '' }); // Close modal on success
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Failed to revoke invitation');
    }
  };

  // Custom handler for the new Checkbox UI
  const handleCheckboxChange = (userId: string, type: 'modules' | 'roles', itemId: string, checked: boolean) => {
    setSelections(prev => {
      const userSels = prev[userId] || { modules: [], roles: [] };
      const updatedType = checked 
        ? [...userSels[type], itemId] 
        : userSels[type].filter(id => id !== itemId);
        
      return { ...prev, [userId]: { ...userSels, [type]: updatedType } };
    });
  };

  const handleApproveUser = async (userId: string) => {
    const userSelections = selections[userId] || { modules: [], roles: [] };
    try {
      // Passes both arrays to the upgraded backend endpoint
      await AdminAPI.grantAccess(userId, userSelections.modules, userSelections.roles);
      notify('success', 'User activated and assets assigned.');
      
      setSelections(prev => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      fetchData(); 
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Failed to approve user');
    }
  };

  const pendingUsers = users.filter(u => u.status === 'PENDING');

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">Provisioning & Approvals</h1>
        <p className="text-slate-500 mt-2 font-medium">Generate secure invites and provision workspace access to pending employees.</p>
      </div>

      {message.text && (
        <div className={`px-4 py-3 rounded-2xl text-sm font-bold uppercase tracking-widest ${message.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>
          {message.text}
        </div>
      )}

      {/* Top Section: Side-by-Side Panels */}
      <div className="flex flex-col lg:flex-row gap-8 w-full">
        
        {/* LEFT: Generate Invite Panel */}
        <div className="embossed-card p-8 w-full lg:w-2/5 flex flex-col">
          <h2 className="text-xl font-bold text-slate-700 mb-6 flex items-center">
            <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
              <LinkIcon className="w-5 h-5 text-gamboge-600" />
            </div>
            Generate Invitation
          </h2>
          <form onSubmit={handleGenerateInvite} className="space-y-4 flex-grow">
            <div className="flex gap-4">
              <div className="flex-1">
                <InputField label="Employee Email" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
              </div>
              <div className="w-1/3">
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Expiry</label>
                <select 
                  value={inviteExpireHours} 
                  onChange={(e) => setInviteExpireHours(Number(e.target.value))} 
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 outline-none focus:border-gamboge-500"
                >
                  <option value={12}>12 Hours</option>
                  <option value={24}>24 Hours</option>
                  <option value={48}>48 Hours</option>
                  <option value={168}>7 Days</option>
                </select>
              </div>
            </div>
            <button 
              type="submit" 
              disabled={isGenerating || !inviteEmail}
              className="shine-btn w-full flex justify-center items-center py-4 text-white font-bold rounded-2xl text-sm tracking-widest uppercase mt-4 disabled:opacity-50"
            >
              {isGenerating ? (
                <><Loader2 className="w-5 h-5 animate-spin mr-2" /> Dispatching...</>
              ) : (
                'Create Secure Link'
              )}
            </button>
          </form>

          {generatedLink && (
            <div className="mt-6 p-5 inner-depth rounded-2xl animate-in fade-in slide-in-from-top-4">
              <p className="text-xs text-slate-500 mb-2 font-bold uppercase tracking-widest">Share this link:</p>
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-300">
                <code className="text-gamboge-700 text-sm truncate mr-4 font-semibold">{generatedLink}</code>
                <button onClick={() => { navigator.clipboard.writeText(generatedLink); setCopied(true); setTimeout(() => setCopied(false), 2000); }} className="text-slate-400 hover:text-slate-700 p-2 shrink-0">
                  {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Sent & Active Invitations */}
        <div className="embossed-card p-8 w-full lg:w-3/5">
          <h2 className="text-xl font-bold text-slate-700 mb-6 flex items-center">
            <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
              <LinkIcon className="w-5 h-5 text-gamboge-600" />
            </div>
            Active Sent Links
          </h2>
          
          {isLoadingQueue ? (
             <div className="flex items-center justify-center py-12 text-slate-500 font-bold uppercase tracking-widest text-sm">
               <Loader2 className="w-5 h-5 animate-spin mr-3" /> Loading Links...
             </div>
          ) : (
            <div className="inner-depth p-4 rounded-3xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[500px]">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-500 text-[10px] uppercase tracking-widest">
                    <th className="py-3 px-4 font-bold">Email Target</th>
                    <th className="py-3 px-4 font-bold">Expires At</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingInvitations.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-slate-500 font-medium text-sm">
                        No pending links.
                      </td>
                    </tr>
                  ) : (
                    pendingInvitations.map(invite => (
                      <tr key={invite.id} className="border-b border-slate-300/50 hover:bg-slate-50">
                        <td className="py-4 px-4">
                          <div className="font-bold text-slate-700 text-sm">{invite.email}</div>
                          <div className="text-[10px] text-slate-400 font-semibold mt-1">Sent: {new Date(invite.created_at).toLocaleDateString()}</div>
                        </td>
                        <td className="py-4 px-4 text-xs font-semibold text-gamboge-600">
                          {new Date(invite.expires_at).toLocaleString()}
                        </td>
                        <td className="py-4 px-4 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <span className="px-2 py-1 bg-blue-100 text-blue-700 font-bold text-[10px] rounded-md uppercase tracking-wider">
                              Unused
                            </span>
                            <button 
                              onClick={() => setRevokeModal({ isOpen: true, inviteId: invite.id, email: invite.email })}
                              className="text-xs font-bold text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors"
                            >
                              Revoke
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Approvals Queue */}
      <div className="embossed-card p-8">
        <h2 className="text-xl font-bold text-slate-700 mb-6 flex items-center">
          <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
            <UserCheck className="w-5 h-5 text-gamboge-600" />
          </div>
          Waiting Room Approvals ({pendingUsers.length})
        </h2>

        {isLoadingQueue ? (
          <div className="flex items-center justify-center py-12 text-slate-500 font-bold uppercase tracking-widest">
            <Loader2 className="w-6 h-6 animate-spin mr-3" /> Loading Queue...
          </div>
        ) : (
          <div className="inner-depth p-4 rounded-3xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-300 text-slate-500 text-xs uppercase tracking-widest">
                  <th className="py-4 px-6 font-bold w-1/4">Employee</th>
                  <th className="py-4 px-6 font-bold w-1/4">Assign Roles</th>
                  <th className="py-4 px-6 font-bold w-1/4">Assign Modules</th>
                  <th className="py-4 px-6 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {pendingUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-slate-500 font-medium">
                      No users currently in the waiting room.
                    </td>
                  </tr>
                ) : (
                  pendingUsers.map(user => (
                    <tr key={user.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors">
                      <td className="py-5 px-6">
                        <div className="font-bold text-slate-700">{user.first_name} {user.last_name}</div>
                        <div className="text-xs text-slate-500 font-medium">{user.email}</div>
                        <div className="text-[10px] text-gamboge-600 font-mono mt-1 font-bold">ID: {user.id.split('-')[0]}</div>
                      </td>
                      
                      {/* Sleek Pill UI for Roles */}
                      <td className="py-5 px-6 align-top">
                        <div className="flex flex-wrap gap-2 max-w-[280px]">
                          {roles.map(role => {
                            const isSelected = selections[user.id]?.roles?.includes(role.id);
                            return (
                              <button
                                key={role.id}
                                onClick={() => handleCheckboxChange(user.id, 'roles', role.id, !isSelected)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                                  isSelected 
                                    ? 'bg-gamboge-100 border-gamboge-500 text-gamboge-700 shadow-sm' 
                                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                {role.name}
                              </button>
                            );
                          })}
                          {roles.length === 0 && <span className="text-xs text-slate-400 font-medium">No roles available</span>}
                        </div>
                      </td>

                      {/* Sleek Pill UI for Modules */}
                      <td className="py-5 px-6 align-top">
                        <div className="flex flex-wrap gap-2 max-w-[280px]">
                          {modules.map(mod => {
                            const isSelected = selections[user.id]?.modules?.includes(mod.id);
                            return (
                              <button
                                key={mod.id}
                                onClick={() => handleCheckboxChange(user.id, 'modules', mod.id, !isSelected)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                                  isSelected 
                                    ? 'bg-gamboge-100 border-gamboge-500 text-gamboge-700 shadow-sm' 
                                    : 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-100'
                                }`}
                              >
                                {mod.name}
                              </button>
                            );
                          })}
                          {modules.length === 0 && <span className="text-xs text-slate-400 font-medium">No modules available</span>}
                        </div>
                      </td>

                      <td className="py-5 px-6 text-right align-middle">
                        <button 
                          onClick={() => handleApproveUser(user.id)}
                          className="bg-green-100 hover:bg-green-200 text-green-700 shadow-sm font-bold py-3 px-6 rounded-xl text-xs uppercase tracking-widest transition-all"
                        >
                          Activate
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* Custom Revoke Confirmation Modal */}
      {revokeModal.isOpen && revokeModal.inviteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="embossed-card p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start mb-6">
              <div className="flex items-center">
                <div className="p-3 rounded-2xl mr-4 shadow-inner bg-red-100 text-red-600">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800 tracking-tight">
                    Revoke Active Link
                  </h3>
                  <p className="text-xs font-bold text-slate-500 mt-1 truncate max-w-[200px]">
                    Target: {revokeModal.email}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setRevokeModal({ isOpen: false, inviteId: null, email: '' })}
                className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="inner-depth p-4 rounded-3xl mb-6 text-sm font-medium text-slate-600 leading-relaxed">
              This will <strong className="text-red-500">instantly invalidate</strong> the pending invitation link for this employee. Any attempts to use this specific link to join the workspace will fail.
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setRevokeModal({ isOpen: false, inviteId: null, email: '' })}
                className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-sm tracking-widest uppercase transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={executeRevokeInvite}
                className="flex-1 py-3 px-4 bg-red-500 hover:bg-red-600 text-white font-bold rounded-2xl text-sm tracking-widest uppercase transition-colors shadow-sm"
              >
                Revoke Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}