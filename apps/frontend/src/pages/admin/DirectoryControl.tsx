import React, { useState, useEffect, useRef } from 'react';
import { AdminAPI } from '../../api/admin.api';
import { useAuth } from '../../hooks/useAuth';
import { Users, Loader2, Activity, Ban, KeyRound, ShieldAlert, AlertTriangle, X, UserX, UserCheck, RefreshCcw, Search, Download, Columns, Eye, ChevronRight, Phone } from 'lucide-react';

export default function DirectoryControl() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [schema, setSchema] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [isProcessing, setIsProcessing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [visibleColumns, setVisibleColumns] = useState<string[]>([]);
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  const [drawerUser, setDrawerUser] = useState<any | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
 
  const columnsMenuRef = useRef<HTMLDivElement>(null);

  const [modal, setModal] = useState<{ 
    isOpen: boolean; type: 'RESET' | 'UNLOCK' | 'TOGGLE_STATUS' | 'SGC_SYNC' | null; user: any | null;
    isPreFlightLoading?: boolean; preFlightData?: { count: number; isDown: boolean } | null;
    syncDetails?: { count?: number; message: string; isDown?: boolean; isError?: boolean } | null; 
  }>({ isOpen: false, type: null, user: null, isPreFlightLoading: false, preFlightData: null, syncDetails: null });

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (columnsMenuRef.current && !columnsMenuRef.current.contains(event.target as Node)) {
        setIsColumnsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleOpenDrawer = (user: any) => {
    setDrawerUser(user);
    setTimeout(() => setIsDrawerOpen(true), 10); 
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setTimeout(() => setDrawerUser(null), 300); 
  };

  // FETCHES BOTH USERS AND SCHEMA CONCURRENTLY
  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [usersRes, schemaRes] = await Promise.all([
        AdminAPI.getUsers(),
        AdminAPI.getOnboardingSchema()
      ]);
      setUsers(Array.isArray(usersRes) ? usersRes : []);
      setSchema(schemaRes.schema || []);
    } catch (err) {
      notify('error', 'Failed to fetch directory data.');
    } finally {
      setIsLoading(false);
    }
  };

  const notify = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: '', text: '' }), 5000);
  };

  const handleOpenSyncModal = async () => {
    setModal({ isOpen: true, type: 'SGC_SYNC', user: null, isPreFlightLoading: true });
    try {
      const data = await AdminAPI.getPendingSyncCount();
      setModal(prev => ({ ...prev, isPreFlightLoading: false, preFlightData: { count: data.count, isDown: data.clientServerWarning } }));
    } catch (err: any) {
      setModal(prev => ({ ...prev, isPreFlightLoading: false, syncDetails: { message: err.response?.data?.error || 'Failed to analyze sync queue.', isError: true } }));
    }
  };

  const executeSecurityAction = async () => {
    if (!modal.type) return;
    setIsProcessing(true);
    try {
      if (modal.type === 'SGC_SYNC') {
        const res = await AdminAPI.triggerGlobalSGCSync();
        setModal(prev => ({ ...prev, syncDetails: { count: res.count, message: res.details, isDown: res.clientServerWarning } }));
        notify('success', `SGC Sync Initialized: ${res.count} payloads queued.`);
        setIsProcessing(false);
        return; 
      }
      if (!modal.user) return;
      if (modal.type === 'RESET') {
        await AdminAPI.triggerPasswordReset(modal.user.id);
        notify('success', 'Credentials invalidated. User notified.');
      } else if (modal.type === 'UNLOCK') {
        await AdminAPI.clearSecurityLockout(modal.user.id);
        notify('success', 'Security lockout cleared. User can login.');
      } else if (modal.type === 'TOGGLE_STATUS') {
        const newStatus = modal.user.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
        await AdminAPI.updateUserStatus(modal.user.id, newStatus);
        notify('success', `User account status updated to ${newStatus}`);
        fetchData();
      }
      setModal({ isOpen: false, type: null, user: null });
    } catch (err: any) {
      if (modal.type === 'SGC_SYNC') {
        setModal(prev => ({ ...prev, syncDetails: { message: err.response?.data?.error || 'Failed to trigger global sync.', isError: true } }));
      } else {
        notify('error', err.response?.data?.error || `Failed to execute ${modal.type} action`);
        setModal({ isOpen: false, type: null, user: null });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleColumn = (fieldId: string) => {
    setVisibleColumns(prev => 
      prev.includes(fieldId) ? prev.filter(id => id !== fieldId) : [...prev, fieldId]
    );
  };

  // THE OMNI-SEARCH ENGINE
  const managedUsers = users.filter(u => u.status !== 'PENDING');
  const filteredUsers = managedUsers.filter(u => {
    const query = searchQuery.toLowerCase();
    if (!query) return true;
    
    // Search standard fields
    if (u.first_name?.toLowerCase().includes(query)) return true;
    if (u.last_name?.toLowerCase().includes(query)) return true;
    if (u.email?.toLowerCase().includes(query)) return true;
    if (u.mobile_no?.toLowerCase().includes(query)) return true;
    
    // Search deep inside JSON custom data!
    if (u.custom_profile_data) {
      return Object.values(u.custom_profile_data).some(val => 
        String(val).toLowerCase().includes(query)
      );
    }
    return false;
  });

  // CSV EXPORT LOGIC (WYSIWYG: Only exports what is currently filtered & visible)
  const handleExportCSV = () => {
    // Build Headers based on visible custom columns
    const customHeaders = visibleColumns.map(colId => schema.find(f => f.id === colId)?.label || colId);
    const headers = ['First Name', 'Middle Name', 'Last Name', 'Email', 'Mobile No', 'Status', ...customHeaders];
    
    // Build Rows using filteredUsers
    const rows = filteredUsers.map(u => {
      const baseInfo = [u.first_name, u.middle_name || '', u.last_name, u.email, u.mobile_no || '', u.status];
      const customInfo = visibleColumns.map(colId => u.custom_profile_data?.[colId] || '');
      
      return [...baseInfo, ...customInfo].map(val => `"${String(val).replace(/"/g, '""')}"`).join(',');
    });

    // Trigger Download
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `directory_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Formats the full name including middle name if it exists
  const getFullName = (u: any) => [u?.first_name, u?.middle_name, u?.last_name].filter(Boolean).join(' ');

  return (
    <div className="w-full pb-12 relative flex h-full overflow-hidden">
      
      {/* MAIN CONTENT AREA */}
      <div className="flex-1 overflow-y-auto">
        {/* STICKY HEADER */}
        <div className="sticky top-0 z-40 px-4 sm:px-8 lg:px-12 py-4 lg:py-6 bg-white/80 backdrop-blur-xl border-b border-slate-200/60 shadow-sm supports-[backdrop-filter]:bg-white/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Users Control</h1>
            <p className="text-sm sm:text-base text-slate-500 mt-1 font-medium">Manage active accounts, revoke access, and handle recoveries.</p>
          </div>
          <button 
            onClick={handleOpenSyncModal}
            className="shine-btn py-3 px-6 text-white font-bold rounded-xl text-xs tracking-widest uppercase flex items-center justify-center shadow-sm w-full sm:w-auto shrink-0 transition-transform hover:scale-105"
          >
            <RefreshCcw className="w-4 h-4 mr-2 shrink-0" /> Global SGC Sync
          </button>
        </div>

        <div className="px-4 sm:px-8 lg:px-12 mt-8 max-w-[1600px] mx-auto space-y-8 pb-12">
          {message.text && (
            <div className={`px-4 py-3 rounded-2xl text-sm font-bold uppercase tracking-widest ${message.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>
              {message.text}
            </div>
          )}

          <div className="embossed-card p-4 sm:p-8">
            {/* DATA GRID TOOLBAR */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-6">
              <h2 className="text-xl font-bold text-slate-700 flex items-center shrink-0">
                <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner"><Users className="w-5 h-5 text-gamboge-600" /></div>
                Active Directory
              </h2>
              
              <div className="flex flex-row items-center gap-2 sm:gap-3 w-full xl:w-auto">
                {/* Omni-Search */}
                <div className="relative flex-1 min-w-[150px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 shrink-0" />
                  <input 
                    type="text"
                    placeholder="Search directory..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 hover:border-slate-300 focus:border-gamboge-500 rounded-xl text-sm font-bold text-slate-700 outline-none transition-all shadow-inner"
                  />
                </div>
                
                {/* Dynamic Columns Dropdown */}
                {schema.length > 0 && (
                  <div className="relative shrink-0" ref={columnsMenuRef}>
                    <button 
                      onClick={() => setIsColumnsMenuOpen(!isColumnsMenuOpen)}
                      title="Toggle Columns"
                      className="w-10 lg:w-auto px-0 lg:px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-600 uppercase tracking-widest transition-colors flex items-center justify-center shadow-sm shrink-0"
                    >
                      <Columns className="w-4 h-4 lg:mr-2 shrink-0" /> <span className="hidden lg:inline">Columns</span>
                    </button>
                    {isColumnsMenuOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200/60 shadow-xl rounded-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2">
                        <div className="px-3 py-2 border-b border-slate-100 mb-1">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Show Custom Fields</p>
                        </div>
                        <div className="max-h-60 overflow-y-auto neumorphic-scrollbar space-y-1 p-1">
                          {schema.map(field => (
                            <label key={field.id} className="flex items-center px-2 py-2 hover:bg-slate-50 rounded-xl cursor-pointer transition-colors">
                              <input 
                                type="checkbox" 
                                checked={visibleColumns.includes(field.id)}
                                onChange={() => toggleColumn(field.id)}
                                className="w-4 h-4 rounded border-slate-300 text-gamboge-600 focus:ring-gamboge-500 accent-gamboge-600 mr-3 shrink-0"
                              />
                              <span className="text-xs font-bold text-slate-600 truncate">{field.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Export Button */}
                <button 
                  onClick={handleExportCSV}
                  title="Export to CSV"
                  className="w-10 lg:w-auto px-0 lg:px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-600 uppercase tracking-widest transition-colors flex items-center justify-center shadow-sm shrink-0"
                >
                  <Download className="w-4 h-4 lg:mr-2 shrink-0" /> <span className="hidden lg:inline">Export</span>
                </button>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-slate-500 font-bold uppercase tracking-widest">
                <Loader2 className="w-6 h-6 animate-spin mr-3 shrink-0" /> Loading Directory...
              </div>
            ) : (
              <div className="inner-depth p-2 sm:p-4 rounded-2xl sm:rounded-3xl overflow-x-auto w-full">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-500 text-[10px] sm:text-xs uppercase tracking-widest whitespace-nowrap">
                      <th className="py-4 px-4 sm:px-6 font-bold">Employee</th>
                      <th className="py-4 px-4 sm:px-6 font-bold">Contact</th>
                      {/* RENDER DYNAMIC COLUMNS */}
                      {visibleColumns.map(colId => {
                        const fieldDef = schema.find(f => f.id === colId);
                        return <th key={colId} className="py-4 px-4 sm:px-6 font-bold text-gamboge-700">{fieldDef?.label}</th>
                      })}
                      <th className="py-4 px-4 sm:px-6 font-bold">Status</th>
                      <th className="py-4 px-4 sm:px-6 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5 + visibleColumns.length} className="py-12 text-center text-slate-500 font-medium">No users match the current filters.</td>
                      </tr>
                    ) : (
                      filteredUsers.map(user => {
                        const isSelf = user.id === currentUser?.id;

                        return (
                        <tr key={user.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors">
                          <td className="py-4 sm:py-5 px-4 sm:px-6 font-bold text-slate-700 whitespace-nowrap">
                            {user.first_name} {user.last_name}
                            {isSelf && <span className="ml-2 bg-gamboge-100 text-gamboge-700 text-[10px] px-2 py-0.5 rounded-full uppercase tracking-widest border border-gamboge-200 shadow-inner">You</span>}
                          </td>
                          <td className="py-4 sm:py-5 px-4 sm:px-6 text-sm text-slate-500 font-medium">
                            {user.email}
                          </td>
                          {/* POPULATE DYNAMIC COLUMNS */}
                          {visibleColumns.map(colId => (
                            <td key={colId} className="py-4 sm:py-5 px-4 sm:px-6 text-sm text-slate-600 font-semibold whitespace-nowrap">
                              {user.custom_profile_data?.[colId] || '-'}
                            </td>
                          ))}
                          <td className="py-4 sm:py-5 px-4 sm:px-6">
                            <span className={`inline-flex items-center px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold tracking-widest uppercase shrink-0 ${
                              user.status === 'ACTIVE' ? 'bg-green-100 text-green-700 shadow-inner' : 'bg-red-100 text-red-600 shadow-inner'
                            }`}>
                              {user.status === 'ACTIVE' ? <Activity className="w-3 h-3 sm:w-4 sm:h-4 mr-1.5 shrink-0"/> : <Ban className="w-3 h-3 sm:w-4 sm:h-4 mr-1.5 shrink-0"/>}
                              {user.status}
                            </span>
                          </td>
                          <td className="py-4 sm:py-5 px-4 sm:px-6 text-right">
                            <div className="flex items-center justify-end space-x-2">
                              {/* Profile Drawer Toggle */}
                              <button 
                                onClick={() => handleOpenDrawer(user)}
                                className="bg-gamboge-50 hover:bg-gamboge-100 text-gamboge-700 border border-gamboge-200 shadow-sm font-bold p-2.5 rounded-xl transition-all shrink-0"
                                title="View Full Profile"
                              >
                                <Eye className="w-4 h-4 shrink-0" />
                              </button>
                              <button 
                                onClick={() => setModal({ isOpen: true, type: 'RESET', user })}
                                disabled={isSelf}
                                className={`shadow-sm font-bold p-2.5 rounded-xl transition-all shrink-0 ${isSelf ? 'bg-slate-100 text-slate-300 cursor-not-allowed' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'}`}
                                title="Force Password Reset"
                              >
                                <KeyRound className="w-4 h-4 shrink-0" />
                              </button>
                              <button 
                                onClick={() => setModal({ isOpen: true, type: 'UNLOCK', user })}
                                disabled={isSelf}
                                className={`shadow-sm font-bold p-2.5 rounded-xl transition-all shrink-0 ${isSelf ? 'bg-slate-100 text-slate-300 cursor-not-allowed' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'}`}
                                title="Clear Security Lockout"
                              >
                                <ShieldAlert className="w-4 h-4 shrink-0" />
                              </button>
                              <button 
                                onClick={() => setModal({ isOpen: true, type: 'TOGGLE_STATUS', user })}
                                disabled={isSelf}
                                className={`font-bold p-2.5 rounded-xl uppercase tracking-widest shadow-sm transition-all shrink-0 ${
                                  isSelf ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-50' :
                                  user.status === 'ACTIVE' ? 'bg-red-50 hover:bg-red-100 text-red-600 border border-red-200' : 'bg-green-50 hover:bg-green-100 text-green-700 border border-green-200'
                                }`}
                                title={user.status === 'ACTIVE' ? 'Revoke Access' : 'Restore Access'}
                              >
                                {user.status === 'ACTIVE' ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )})
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* THE SLIDE-OVER DRAWER */}
      {drawerUser && (
        <>
          <div className={`fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-50 transition-opacity duration-300 ease-in-out ${isDrawerOpen ? 'opacity-100' : 'opacity-0'}`} onClick={handleCloseDrawer}></div>
          <div className={`fixed inset-y-0 right-0 z-[60] w-full max-w-md bg-white shadow-2xl flex flex-col border-l border-slate-200/60 transform transition-transform duration-300 ease-in-out ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}>
            {/* Drawer Header */}
            <div className="p-6 pt-14 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between shrink-0">
              <div className="flex items-center">
                <div className="w-12 h-12 rounded-2xl bg-gamboge-100 text-gamboge-600 flex items-center justify-center font-extrabold text-xl shadow-inner border border-gamboge-200 mr-4 shrink-0">
                  {drawerUser.first_name?.charAt(0)}{drawerUser.last_name?.charAt(0)}
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-slate-800 tracking-tight">{getFullName(drawerUser)}</h2>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-0.5">{drawerUser.email}</p>
                </div>
              </div>
              <button onClick={handleCloseDrawer} className="p-2 hover:bg-slate-200 rounded-full text-slate-400 transition-colors shrink-0">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              
              {/* Status & Identity Block */}
              <div>
                <h3 className="text-[15px] font-extrabold text-slate-400 uppercase tracking-widest mb-3 border-b border-slate-100 pb-2">Global Identity</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-500">Network Status</span>
                    <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${drawerUser.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                      {drawerUser.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-500">Mobile Number</span>
                    <span className="text-sm font-bold text-slate-800 flex items-center">
                      <Phone className="w-3 h-3 mr-1.5 text-slate-400" /> {drawerUser.mobile_no || 'Not Provided'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-500">Joined Date</span>
                    <span className="text-sm font-bold text-slate-800">
                      {new Date(drawerUser.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                  </div>
                  {drawerUser.is_tenant_admin && (
                    <div className="p-3 bg-gamboge-50 border border-gamboge-200 rounded-xl flex items-center text-gamboge-700 mt-2">
                      <ShieldAlert className="w-4 h-4 mr-2 shrink-0" />
                      <span className="text-xs font-bold uppercase tracking-widest">Workspace Administrator</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Dynamic HR Custom Data Block */}
              <div>
                <h3 className="text-[15px] font-extrabold text-slate-400 uppercase tracking-widest mb-3 border-b border-slate-100 pb-2">Workspace Profile</h3>
                {schema.length === 0 ? (
                  <p className="text-xs font-medium text-slate-400 italic">No custom fields configured for this workspace.</p>
                ) : (
                  <div className="space-y-4">
                    {schema.map(field => (
                      <div key={field.id} className="flex flex-col">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">{field.label}</span>
                        <div className="bg-lightgray border border-slate-200 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-700 shadow-sm min-h-[42px] flex items-center">
                          {drawerUser.custom_profile_data?.[field.id] || <span className="text-slate-400 italic font-medium">No data provided</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          </div>
        </>
      )}

      {/* MODAL (Responsive Sizing Applied) */}
      {modal.isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="embossed-card p-6 sm:p-8 w-full max-w-md sm:max-w-lg animate-in fade-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-start mb-6">
              <div className="flex items-center">
                <div className={`p-3 rounded-2xl mr-4 shadow-inner shrink-0 ${
                  modal.syncDetails?.isError ? 'bg-red-100 text-red-600' : modal.type === 'SGC_SYNC' || modal.syncDetails ? 'bg-gamboge-100 text-gamboge-600' : modal.type === 'RESET' || (modal.type === 'TOGGLE_STATUS' && modal.user?.status === 'ACTIVE') ? 'bg-red-100 text-red-600' : 'bg-gamboge-100 text-gamboge-600'
                }`}>
                  {modal.syncDetails?.isError ? <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" /> : null}
                  {!modal.syncDetails?.isError && modal.type === 'SGC_SYNC' && <RefreshCcw className={`w-5 h-5 sm:w-6 sm:h-6 ${isProcessing || modal.isPreFlightLoading ? 'animate-spin' : ''}`} />}
                  {modal.type === 'RESET' && <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6" />}
                  {modal.type === 'UNLOCK' && <ShieldAlert className="w-5 h-5 sm:w-6 sm:h-6" />}
                  {modal.type === 'TOGGLE_STATUS' && (modal.user?.status === 'ACTIVE' ? <UserX className="w-5 h-5 sm:w-6 sm:h-6" /> : <UserCheck className="w-5 h-5 sm:w-6 sm:h-6" />)}
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                    {modal.syncDetails?.isError && 'Operation Failed'}
                    {!modal.syncDetails?.isError && modal.type === 'SGC_SYNC' && 'Global SGC Synchronization'}
                    {modal.type === 'RESET' && 'Force Password Reset'}
                    {modal.type === 'UNLOCK' && 'Clear Security Lockout'}
                    {modal.type === 'TOGGLE_STATUS' && (modal.user?.status === 'ACTIVE' ? 'Revoke Workspace Access' : 'Restore Workspace Access')}
                  </h3>
                  <p className="text-[10px] sm:text-xs font-bold text-slate-500 mt-1 truncate max-w-[200px]">
                    {modal.type === 'SGC_SYNC' ? 'Workspace-Wide Broadcast' : `Target: ${modal.user?.email}`}
                  </p>
                </div>
              </div>
              <button onClick={() => setModal({ isOpen: false, type: null, user: null })} className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="inner-depth p-4 rounded-2xl sm:rounded-3xl mb-6 text-sm font-medium text-slate-600 leading-relaxed min-h-[80px] flex items-center justify-center text-center">
              {modal.type === 'SGC_SYNC' && modal.isPreFlightLoading && (
                <div className="flex flex-col items-center text-slate-500 font-bold uppercase tracking-widest text-xs">
                  <Loader2 className="w-6 h-6 animate-spin mb-3 text-gamboge-500 shrink-0" /> Analyzing directory delta...
                </div>
              )}
              {modal.type === 'SGC_SYNC' && !modal.isPreFlightLoading && modal.preFlightData && !modal.syncDetails && (
                <div className="text-center py-2 space-y-3 w-full">
                  <div className="text-3xl font-extrabold text-slate-800">{modal.preFlightData.count}</div>
                  <div className="text-slate-700 font-bold uppercase tracking-widest text-xs">
                    {modal.preFlightData.count === 0 ? 'Everything Up To Date' : 'Unsynced Data Detected'}
                  </div>
                  {modal.preFlightData.isDown && (
                    <p className="text-xs p-3 rounded-xl font-medium bg-red-50 text-red-600 border border-red-200 mt-2 text-left flex items-start">
                      <AlertTriangle className="w-4 h-4 mr-2 shrink-0 mt-0.5" /> Warning: Recent webhook deliveries have failed. The target server may be unreachable.
                    </p>
                  )}
                  <p className="text-xs text-slate-500 mt-2 font-medium">
                    {modal.preFlightData.count > 0 
                      ? 'This will reconcile missing identities and replay all stranded dead-letter events (including Audit Logs).' 
                      : 'All workspace identity states and audit logs are fully synchronized.'}
                  </p>
                </div>
              )}
              {modal.type === 'SGC_SYNC' && modal.syncDetails?.isError && (
                 <div className="w-full text-center space-y-2">
                   <p className="text-xs p-3 rounded-xl font-bold tracking-wide bg-red-50 text-red-600 border border-red-200 flex items-center text-left">
                     <AlertTriangle className="w-5 h-5 mr-3 shrink-0" /> {modal.syncDetails.message}
                   </p>
                 </div>
              )}
              {modal.type === 'SGC_SYNC' && modal.syncDetails && !modal.syncDetails.isError && (
                <div className="text-center py-2 space-y-3 w-full">
                  <div className={`p-3 rounded-2xl inline-flex items-center justify-center ${modal.syncDetails.isDown ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>
                    {modal.syncDetails.isDown ? <AlertTriangle className="w-8 h-8 shrink-0" /> : <Activity className="w-8 h-8 shrink-0" />}
                  </div>
                  <div className="text-3xl font-extrabold text-slate-800">{modal.syncDetails.count}</div>
                  <div className="text-slate-700 font-bold uppercase tracking-widest text-xs">{modal.syncDetails.isDown ? 'Sync Disrupted — Server Unreachable' : modal.syncDetails.count === 0 ? 'Directory Up To Date' : 'Pending States Queued'}</div>
                  <p className={`text-xs p-3 rounded-xl font-medium ${modal.syncDetails.isDown ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-slate-100 text-slate-500'}`}>{modal.syncDetails.message}</p>
                </div>
              )}
              {modal.type === 'RESET' && <div className="text-left">This will <strong className="text-red-500">instantly terminate all active sessions</strong> and scramble the password.</div>}
              {modal.type === 'UNLOCK' && <div className="text-left">This will clear any active Redis lockouts triggered by failed login attempts.</div>}
              {modal.type === 'TOGGLE_STATUS' && modal.user?.status === 'ACTIVE' && <div className="text-left">Are you sure you want to <strong className="text-red-500">revoke access</strong> for {modal.user?.first_name}?</div>}
              {modal.type === 'TOGGLE_STATUS' && modal.user?.status !== 'ACTIVE' && <div className="text-left">Are you sure you want to <strong className="text-green-600">restore access</strong> for {modal.user?.first_name}?</div>}
            </div>

            <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
              {modal.syncDetails || (modal.type === 'SGC_SYNC' && modal.preFlightData?.count === 0) ? (
                 <button onClick={() => setModal({ isOpen: false, type: null, user: null })} className={`w-full sm:flex-1 py-3 text-white font-bold rounded-2xl text-sm tracking-widest uppercase transition-all ${modal.syncDetails?.isError ? 'bg-slate-800 hover:bg-slate-900' : 'shine-btn'}`}>Acknowledge</button>
              ) : (
                <>
                  <button onClick={() => setModal({ isOpen: false, type: null, user: null })} disabled={isProcessing || modal.isPreFlightLoading} className="w-full sm:flex-1 py-3 text-slate-700 bg-lightgray border border-slate-300 hover:bg-slate-200 shadow-sm font-bold rounded-2xl text-sm tracking-widest uppercase transition-colors">Cancel</button>
                  <button onClick={executeSecurityAction} disabled={isProcessing || modal.isPreFlightLoading} className={`w-full sm:flex-1 py-3 text-white font-bold rounded-2xl text-sm tracking-widest uppercase disabled:opacity-50 flex justify-center items-center ${modal.type === 'RESET' || (modal.type === 'TOGGLE_STATUS' && modal.user?.status === 'ACTIVE') ? 'bg-red-500 hover:bg-red-600' : 'shine-btn'}`}>
                    {isProcessing ? <Loader2 className="w-5 h-5 animate-spin shrink-0" /> : 'Confirm Execution'}
                  </button>
                </>
              )}      
            </div>
          </div>
        </div>
      )}
    </div>
  );
}