import React, { useState, useEffect } from 'react';
import { AdminAPI } from '../../api/admin.api';
import { ShieldCheck, Users, Loader2, ShieldMinus, Search, Plus, Key, X, CheckSquare, AlertTriangle, Edit3, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FeatureLockBanner } from '../../components/ui/FeatureLockBanner';

export default function RolesManager() {
  const navigate = useNavigate();
  const [isRbacLocked, setIsRbacLocked] = useState(false);

  const [roles, setRoles] = useState<any[]>([]);
  const [selectedRole, setSelectedRole] = useState<any | null>(null);
  const [assignedUsers, setAssignedUsers] = useState<any[]>([]);
  
  const [isLoadingRoles, setIsLoadingRoles] = useState(true);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });
  
  const [isGrantModalOpen, setIsGrantModalOpen] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [unassignedUsers, setUnassignedUsers] = useState<any[]>([]);
  const [selectedToGrant, setSelectedToGrant] = useState<string[]>([]);

  const [isCreateRoleModalOpen, setIsCreateRoleModalOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Edit & Delete State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState({ name: '', description: '' });

  const [revokeModal, setRevokeModal] = useState<{
    isOpen: boolean, userId: string | null, userName: string
  }>({ isOpen: false, userId: null, userName: '' });

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const [res, billingRes] = await Promise.all([
          AdminAPI.getRoles(),
          AdminAPI.getBillingStatus().catch(() => null)
        ]);
        if (billingRes && billingRes.subscription.tier_rank < 10) setIsRbacLocked(true);
        const data = Array.isArray(res) ? res : [];
        setRoles(data);
        if (data.length > 0) handleSelectRole(data[0]);
      } catch (err) { notify('error', 'Failed to fetch access roles.'); } 
      finally { setIsLoadingRoles(false); }
    };
    fetchRoles();
  }, []);

  const notify = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: '', text: '' }), 5000);
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault(); setIsCreating(true);
    try {
      const res = await AdminAPI.createRole(newRoleName, newRoleDesc);
      setRoles(prev => [res, ...prev]);
      notify('success', 'Role created successfully.');
      setIsCreateRoleModalOpen(false); setNewRoleName(''); setNewRoleDesc('');
      handleSelectRole(res);
    } catch (err: any) { notify('error', err.response?.data?.error || 'Failed to create role.'); } 
    finally { setIsCreating(false); }
  };

  const handleUpdateRole = async (e: React.FormEvent) => {
    e.preventDefault(); setIsCreating(true);
    try {
      const res = await AdminAPI.updateRole(selectedRole.id, editFormData.name, editFormData.description);
      const updatedRole = res.role || res;
      setRoles(prev => prev.map(r => r.id === selectedRole.id ? updatedRole : r));
      setSelectedRole(updatedRole);
      notify('success', 'Role details updated.');
      setIsEditModalOpen(false);
    } catch (err: any) { notify('error', err.response?.data?.error || 'Failed to update role.'); } 
    finally { setIsCreating(false); }
  };

  const handleDeleteRole = async () => {
    setIsCreating(true);
    try {
      await AdminAPI.deleteRole(selectedRole.id);
      notify('success', 'Role and all associated assignments purged.');
      const updatedRoles = roles.filter(r => r.id !== selectedRole.id);
      setRoles(updatedRoles);
      setIsDeleteModalOpen(false);
      if (updatedRoles.length > 0) handleSelectRole(updatedRoles[0]);
      else setSelectedRole(null);
    } catch (err: any) { notify('error', err.response?.data?.error || 'Failed to delete role.'); } 
    finally { setIsCreating(false); }
  };

  const handleSelectRole = async (role: any) => {
    setSelectedRole(role); setIsLoadingUsers(true); setSearchQuery('');
    try {
      const assigned = await AdminAPI.getRoleUsers(role.id).catch(() => []);
      const authUsers = Array.isArray(assigned) ? assigned : [];
      setAssignedUsers(authUsers);
      
      const allUsers = await AdminAPI.getUsers().catch(() => []);
      const assignedIds = authUsers.map((u: any) => u.id);
      setUnassignedUsers(Array.isArray(allUsers) ? allUsers.filter((u: any) => !assignedIds.includes(u.id)) : []);
    } catch (err) { notify('error', `Failed to fetch users for ${role.name}`); } 
    finally { setIsLoadingUsers(false); }
  };

  const executeRevokeRole = async () => {
    if (!selectedRole || !revokeModal.userId) return;
    try {
      await AdminAPI.revokeRoleAccess(revokeModal.userId, selectedRole.id); 
      notify('success', 'Role revoked successfully.');
      setAssignedUsers(prev => prev.filter(u => u.id !== revokeModal.userId));
      setRevokeModal({ isOpen: false, userId: null, userName: '' });
    } catch (err: any) { notify('error', err.response?.data?.error || 'Failed to revoke role'); }
  };

  const handleConfirmGrant = async () => {
    if (selectedToGrant.length === 0 || !selectedRole) return;
    try {
      await AdminAPI.grantBulkRoleAccess(selectedRole.id, selectedToGrant);
      notify('success', `Role granted to ${selectedToGrant.length} personnel.`);
      setIsGrantModalOpen(false); setSelectedToGrant([]);
      handleSelectRole(selectedRole);
    } catch (err: any) { notify('error', 'Failed to grant roles.'); }
  };

  const filteredUsers = assignedUsers.filter(u => `${u.first_name} ${u.last_name} ${u.email}`.toLowerCase().includes(searchQuery.toLowerCase()));
  const filteredUnassigned = unassignedUsers.filter(u => `${u.first_name} ${u.last_name} ${u.email}`.toLowerCase().includes(modalSearchQuery.toLowerCase()));

  return (
    <div className="w-full pb-12 relative">
      <div className="sticky top-0 z-40 px-4 sm:px-8 lg:px-12 py-4 lg:py-6 bg-white/80 backdrop-blur-xl border-b border-slate-200/60 shadow-sm supports-[backdrop-filter]:bg-white/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Access Control (RBAC)</h1>
          <p className="text-sm sm:text-base text-slate-500 mt-1 font-medium">Manage custom roles and audit personnel assignments.</p>
        </div>
        <div className={`${isRbacLocked ? 'opacity-40 pointer-events-none grayscale-[50%]' : ''}`}>
          <button onClick={() => setIsCreateRoleModalOpen(true)} className="shine-btn py-3 px-6 text-white font-bold rounded-xl text-xs tracking-widest uppercase flex items-center justify-center shadow-sm w-full sm:w-auto shrink-0 transition-transform hover:scale-105">
            <Plus className="w-4 h-4 mr-2 shrink-0" /> Define Role
          </button>
        </div>
      </div>

      <div className="px-4 sm:px-8 lg:px-12 mt-8 max-w-7xl mx-auto space-y-8">
        {isRbacLocked && (
          <div className="mb-2 relative z-20">
            <FeatureLockBanner title="Advanced RBAC is Locked" description="Upgrade your workspace to define custom roles, map granular permissions, and enforce strict access controls." requiredTier="Premium" onUpgrade={() => navigate('/admin/billing')} />
          </div>
        )}

        {message.text && (
          <div className={`px-4 py-3 rounded-2xl text-sm font-bold uppercase tracking-widest ${message.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>{message.text}</div>
        )}

        <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 transition-all duration-300 ${isRbacLocked ? 'opacity-40 pointer-events-none grayscale-[50%]' : ''}`}>
          
          <div className="lg:col-span-1 space-y-4">
            <div className="flex items-center mb-6 pl-2">
              <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner shrink-0">
                <ShieldCheck className="w-5 h-5 text-gamboge-600" />
              </div>
              <h2 className="text-xl font-bold text-slate-700 tracking-tight">Roles</h2>
            </div>

            {isLoadingRoles ? (
              <div className="flex items-center text-slate-500 font-bold uppercase tracking-widest p-4 text-sm">
                <Loader2 className="w-5 h-5 animate-spin mr-3 shrink-0" /> Loading...
              </div>
            ) : roles.length === 0 ? (
              <div className="embossed-card p-6 text-center">
                <p className="text-slate-500 text-sm font-bold uppercase tracking-widest">No roles defined.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {roles.map(role => (
                  <div key={role.id} onClick={() => handleSelectRole(role)} className={`group relative p-4 sm:p-5 rounded-2xl sm:rounded-3xl cursor-pointer transition-all duration-200 ease-in-out ${selectedRole?.id === role.id ? 'inner-depth border border-slate-200/50 bg-slate-200' : 'bg-slate-50 border border-slate-200/70 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] hover:bg-slate-100/60 hover:border-slate-300'}`}>
                    {selectedRole?.id === role.id && <div className="absolute left-0 top-1/2 -translate-y-1/2 h-10 w-1.5 bg-gamboge-500 rounded-r-full shadow-[0_0_8px_rgba(199,146,62,0.4)]"></div>}
                    <div className={`transition-all duration-200 ${selectedRole?.id === role.id ? 'pl-2' : ''}`}>
                      <h4 className={`font-extrabold tracking-tight text-base sm:text-lg transition-colors truncate ${selectedRole?.id === role.id ? 'text-gamboge-700' : 'text-slate-700 group-hover:text-slate-900'}`}>{role.name}</h4>
                      <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1 truncate">{role.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            {selectedRole ? (
              <div className="embossed-card p-4 sm:p-8 min-h-[500px] flex flex-col">
                <div className="flex flex-col mb-8 gap-4 w-full">
                  <div className="flex justify-between items-start w-full">
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-slate-700 flex items-center flex-wrap break-words">
                        <Users className="w-5 h-5 mr-3 text-gamboge-600 shrink-0" /> Assigned Personnel
                      </h2>
                      <p className="text-[10px] sm:text-sm text-slate-500 font-medium mt-1 break-words">
                        Viewing accounts with the <strong className="text-gamboge-700">{selectedRole.name}</strong> role
                      </p>
                    </div>
                    {/* EDIT & DELETE ACTIONS */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <button onClick={() => { setEditFormData({ name: selectedRole.name, description: selectedRole.description }); setIsEditModalOpen(true); }} className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition-colors shadow-sm" title="Edit Details">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => setIsDeleteModalOpen(true)} className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-xl transition-colors shadow-sm" title="Delete Role">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 absolute left-4 top-3.5 text-slate-400 shrink-0" />
                      <input type="text" placeholder="Filter directory..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="embossed-input w-full pl-10 pr-4 py-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold text-slate-700 placeholder-slate-400 outline-none" />
                    </div>
                    <button onClick={() => setIsGrantModalOpen(true)} className="shine-btn py-3 px-6 text-white font-bold rounded-xl sm:rounded-2xl text-xs tracking-widest uppercase shrink-0 whitespace-nowrap">Grant Role</button>
                  </div>
                </div>

                {isLoadingUsers ? (
                  <div className="flex-1 flex items-center justify-center text-slate-500 font-bold uppercase tracking-widest text-sm">
                    <Loader2 className="w-6 h-6 animate-spin mr-3 shrink-0" /> Fetching Assignments...
                  </div>
                ) : (
                  <div className="flex-1 inner-depth p-2 sm:p-4 rounded-2xl sm:rounded-3xl overflow-x-auto w-full">
                    {filteredUsers.length === 0 ? (
                      <div className="py-12 text-center text-slate-500 font-medium text-sm">{searchQuery ? 'No personnel match your filter.' : 'No users currently assigned.'}</div>
                    ) : (
                      <table className="w-full text-left border-collapse min-w-[500px]">
                        <thead>
                          <tr className="border-b border-slate-300 text-slate-500 text-[10px] sm:text-xs uppercase tracking-widest whitespace-nowrap">
                            <th className="py-4 px-4 sm:px-6 font-bold">Employee</th>
                            <th className="py-4 px-4 sm:px-6 font-bold">Contact</th>
                            <th className="py-4 px-4 sm:px-6 font-bold text-right">Action</th>
                          </tr>
                        </thead>
                          <tbody>
                          {filteredUsers.map(user => (
                            <tr key={user.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors">
                              <td className="py-4 px-4 sm:px-6 whitespace-nowrap">
                                <div className="font-bold text-slate-700 text-sm">{user.first_name} {user.last_name}</div>
                              </td>
                              <td className="py-4 px-4 sm:px-6 text-xs sm:text-sm text-slate-500 font-medium whitespace-nowrap">{user.email}</td>
                              <td className="py-4 px-4 sm:px-6 text-right">
                                <button onClick={() => setRevokeModal({ isOpen: true, userId: user.id, userName: `${user.first_name} ${user.last_name}` })} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm font-bold py-2 px-3 sm:px-4 rounded-xl text-[10px] sm:text-xs uppercase tracking-widest transition-all flex items-center ml-auto shrink-0 whitespace-nowrap">
                                  <ShieldMinus className="w-3 h-3 sm:w-4 sm:h-4 mr-1.5 sm:mr-2 shrink-0" /> Revoke
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="embossed-card p-8 h-full flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 sm:w-20 sm:h-20 inner-depth rounded-full flex items-center justify-center mb-4"><Key className="w-8 h-8 sm:w-10 sm:h-10 text-slate-400 shrink-0" /></div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-700 mb-2">Select a Role</h3>
                <p className="text-slate-500 text-xs sm:text-sm font-medium">Choose an access role from the left to view and manage assignments.</p>
              </div>
            )}
          </div>
        </div>

        {/* MODALS */}
        {isCreateRoleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="embossed-card p-6 sm:p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight flex items-center">Define New Role</h3>
                <button onClick={() => setIsCreateRoleModalOpen(false)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleCreateRole} className="space-y-4">
                <div>
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Role Title</label>
                  <input required type="text" value={newRoleName} onChange={e => setNewRoleName(e.target.value)} className="embossed-input w-full px-4 py-3 rounded-xl text-sm font-bold text-slate-700 outline-none" placeholder="e.g. Finance Auditor" />
                </div>
                <div>
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Description</label>
                  <input required type="text" value={newRoleDesc} onChange={e => setNewRoleDesc(e.target.value)} className="embossed-input w-full px-4 py-3 rounded-xl text-sm font-bold text-slate-700 outline-none" placeholder="Role responsibilities..." />
                </div>
                <div className="pt-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <button type="button" onClick={() => setIsCreateRoleModalOpen(false)} className="w-full sm:flex-1 py-3 text-slate-700 bg-lightgray hover:bg-slate-200 shadow-sm font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase shrink-0">Cancel</button>
                  <button type="submit" disabled={isCreating} className="w-full sm:flex-1 shine-btn py-3 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase disabled:opacity-50 shrink-0">
                    {isCreating ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Create Role'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isEditModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="embossed-card p-6 sm:p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight flex items-center">Edit Role Details</h3>
                <button onClick={() => setIsEditModalOpen(false)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleUpdateRole} className="space-y-4">
                <div>
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Role Title</label>
                  <input required type="text" value={editFormData.name} onChange={e => setEditFormData({...editFormData, name: e.target.value})} className="embossed-input w-full px-4 py-3 rounded-xl text-sm font-bold text-slate-700 outline-none" />
                </div>
                <div>
                  <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Description</label>
                  <input required type="text" value={editFormData.description} onChange={e => setEditFormData({...editFormData, description: e.target.value})} className="embossed-input w-full px-4 py-3 rounded-xl text-sm font-bold text-slate-700 outline-none" />
                </div>
                <div className="pt-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
                  <button type="button" onClick={() => setIsEditModalOpen(false)} className="w-full sm:flex-1 py-3 text-slate-700 bg-lightgray hover:bg-slate-200 shadow-sm font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase shrink-0">Cancel</button>
                  <button type="submit" disabled={isCreating} className="w-full sm:flex-1 shine-btn py-3 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase disabled:opacity-50 shrink-0">
                    {isCreating ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isDeleteModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="embossed-card p-6 sm:p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center">
                  <div className="p-3 rounded-2xl mr-3 sm:mr-4 shadow-inner bg-red-100 text-red-600 shrink-0"><AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" /></div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">Delete Role</h3>
                    <p className="text-[10px] sm:text-xs font-bold text-slate-500 mt-1 truncate max-w-[200px]">{selectedRole?.name}</p>
                  </div>
                </div>
                <button onClick={() => setIsDeleteModalOpen(false)} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 transition-colors shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <div className="inner-depth p-4 rounded-2xl sm:rounded-3xl mb-6 text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                This will <strong className="text-red-500">permanently delete</strong> this role. All {assignedUsers.length} assigned users will instantly lose these permissions.
              </div>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <button onClick={() => setIsDeleteModalOpen(false)} className="w-full sm:flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-colors shrink-0">Cancel</button>
                <button onClick={handleDeleteRole} disabled={isCreating} className="w-full sm:flex-1 py-3 px-4 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-colors shadow-sm shrink-0">
                   {isCreating ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}

        {isGrantModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="embossed-card p-6 sm:p-8 w-full max-w-md sm:max-w-lg flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight flex items-center">
                    <CheckSquare className="w-5 h-5 mr-2 text-gamboge-600 shrink-0" /> Assign Role
                  </h3>
                  <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mt-1 truncate max-w-[200px] sm:max-w-xs">
                    Granting <span className="text-gamboge-700">{selectedRole?.name}</span>
                  </p>
                </div>
                <button onClick={() => { setIsGrantModalOpen(false); setSelectedToGrant([]); }} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 transition-colors shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <div className="relative mb-4 shrink-0">
                <Search className="w-4 h-4 absolute left-4 top-3.5 text-slate-400 shrink-0" />
                <input type="text" placeholder="Search unassigned personnel..." value={modalSearchQuery} onChange={(e) => setModalSearchQuery(e.target.value)} className="embossed-input w-full pl-10 pr-4 py-3 rounded-xl sm:rounded-2xl text-sm font-bold text-slate-700 placeholder-slate-400 outline-none" />
              </div>
              <div className="inner-depth p-2 rounded-2xl sm:rounded-3xl flex-1 overflow-y-auto mb-6">
                {filteredUnassigned.length === 0 ? (
                  <div className="py-8 text-center text-slate-500 text-sm font-medium">{modalSearchQuery ? 'No unassigned users match.' : 'All users already have this role.'}</div>
                ) : (
                  <div className="space-y-1">
                    {filteredUnassigned.map(user => (
                      <label key={user.id} className="flex items-center justify-between p-3 rounded-2xl hover:bg-slate-50 cursor-pointer transition-colors">
                        <div className="overflow-hidden mr-3">
                          <div className="font-bold text-slate-700 text-xs sm:text-sm truncate">{user.first_name} {user.last_name}</div>
                          <div className="text-[10px] sm:text-xs text-slate-500 font-medium truncate">{user.email}</div>
                        </div>
                        <input type="checkbox" checked={selectedToGrant.includes(user.id)} onChange={(e) => { if (e.target.checked) setSelectedToGrant(prev => [...prev, user.id]); else setSelectedToGrant(prev => prev.filter(id => id !== user.id)); }} className="w-4 h-4 sm:w-5 sm:h-5 rounded border-slate-300 text-gamboge-600 focus:ring-gamboge-500 accent-gamboge-600 shrink-0" />
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 shrink-0">
                <button onClick={() => { setIsGrantModalOpen(false); setSelectedToGrant([]); }} className="w-full sm:flex-1 py-3 text-slate-700 bg-lightgray border border-slate-300 hover:bg-slate-200 shadow-sm font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-colors shrink-0">Cancel</button>
                <button onClick={handleConfirmGrant} disabled={selectedToGrant.length === 0} className="w-full sm:flex-1 shine-btn py-3 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase disabled:opacity-50 shrink-0">Assign ({selectedToGrant.length})</button>
              </div>
            </div>
          </div>
        )}

        {revokeModal.isOpen && revokeModal.userId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="embossed-card p-6 sm:p-8 w-full max-w-md animate-in fade-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
              <div className="flex justify-between items-start mb-6">
                <div className="flex items-center">
                  <div className="p-3 rounded-2xl mr-3 sm:mr-4 shadow-inner bg-red-100 text-red-600 shrink-0"><AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" /></div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">Revoke Assignment</h3>
                    <p className="text-[10px] sm:text-xs font-bold text-slate-500 mt-1 truncate max-w-[200px]">Target: {revokeModal.userName}</p>
                  </div>
                </div>
                <button onClick={() => setRevokeModal({ isOpen: false, userId: null, userName: '' })} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 transition-colors shrink-0"><X className="w-5 h-5" /></button>
              </div>
              <div className="inner-depth p-4 rounded-2xl sm:rounded-3xl mb-6 text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                This will <strong className="text-red-500">instantly remove</strong> the <strong className="text-slate-800">{selectedRole?.name}</strong> role.
              </div>
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                <button onClick={() => setRevokeModal({ isOpen: false, userId: null, userName: '' })} className="w-full sm:flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-colors shrink-0">Cancel</button>
                <button onClick={executeRevokeRole} className="w-full sm:flex-1 py-3 px-4 bg-red-500 hover:bg-red-600 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase transition-colors shadow-sm shrink-0">Revoke Role</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}