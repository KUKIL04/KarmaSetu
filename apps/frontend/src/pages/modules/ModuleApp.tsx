import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { AuthAPI } from '../../api/auth.api';
import { LogOut, User, ShieldCheck, RefreshCw, ArrowRightLeft, Building2, X, ArrowRight, Ban, Rocket, ExternalLink, AlertCircle } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export default function ModuleApp() {
  const { user, login, logout, tenantSettings } = useAuth();
  const navigate = useNavigate();

  // --- Switch Workspace State ---
  const [isSwitchModalOpen, setIsSwitchModalOpen] = useState(false);
  const [availableWorkspaces, setAvailableWorkspaces] = useState<any[]>([]);
  const [switchTempToken, setSwitchTempToken] = useState<string | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);
  const [hasMultipleWorkspaces, setHasMultipleWorkspaces] = useState(false);

  useEffect(() => {
    // Only pre-fetch workspaces if the user is active
    if (user?.status !== 'SUSPENDED') {
      AuthAPI.getAvailableWorkspaces().then(res => {
        if (res.tenants && res.tenants.length > 0) {
          setHasMultipleWorkspaces(true);
          setAvailableWorkspaces(res.tenants);
          setSwitchTempToken(res.tempToken);
        }
      }).catch(() => console.error("Failed to pre-fetch workspaces"));
    }
  }, [user?.status]);

  const handleWorkspaceSelect = async (tenantId: string) => {
    if (!switchTempToken) return;
    setIsSwitching(true);
    try {
      const oldRefreshToken = localStorage.getItem('refreshToken') || undefined;
      const response = await AuthAPI.selectWorkspace(switchTempToken, tenantId, oldRefreshToken);
        
      login(response.accessToken, response.refreshToken, response.user);
      setIsSwitchModalOpen(false);
      window.location.reload(); 
    } catch (error) {
      console.error("Failed to switch workspace", error);
      setIsSwitching(false);
    }
  };

  /// The static launchUrl logic with the dynamic secure code generator
  const handleLaunchApp = async () => {
    try {
      const response = await AuthAPI.requestLaunchCode();
      if (response.redirectUrl) {
        window.location.href = response.redirectUrl; // Instant single-click enterprise landing!
      }
    } catch (error) {
      console.error("Failed to generate secure launch token", error);
    }
  };

  return (
    <div 
      className="min-h-screen text-slate-700 p-4 sm:p-8 font-sans transition-all duration-300 relative"
      style={{
        backgroundColor: '#f8fafc',
        backgroundImage: `
          linear-gradient(135deg, color-mix(in srgb, var(--theme-500) 6%, transparent) 0%, transparent 100%),
          url("data:image/svg+xml,%3Csvg width='24' height='24' viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='2' cy='2' r='1.5' fill='%23cbd5e1' fill-opacity='0.4'/%3E%3C/svg%3E")
        `,
        backgroundAttachment: 'fixed'
      }}
    >
      
      {/* Top Navigation Bar */}
      <nav className="max-w-7xl mx-auto embossed-card p-4 mb-10 flex items-center justify-between bg-white/80 backdrop-blur-md">
        <div className="flex items-center space-x-4 ml-2">
          <div className="w-10 h-10 embossed-badge rounded-full flex items-center justify-center bg-lightgray overflow-hidden">
            {tenantSettings?.logoUrl ? (
              <img 
                src={tenantSettings.logoUrl.startsWith('http') ? tenantSettings.logoUrl : `${import.meta.env.VITE_API_URL?.replace('/api/v1', '')}${tenantSettings.logoUrl}`} 
                alt="Logo" 
                className="w-full h-full object-cover p-1"
                onError={(e) => { 
                  e.currentTarget.style.display = 'none'; 
                  e.currentTarget.insertAdjacentHTML('afterend', `<span style="color: var(--theme-500, #e49b0f)" class="font-extrabold text-lg">${tenantSettings?.name?.charAt(0).toUpperCase() || 'W'}</span>`);
                }}
              />
            ) : (
              <span style={{ color: 'var(--theme-500, #e49b0f)' }} className="font-extrabold text-lg">
                {tenantSettings?.name?.charAt(0).toUpperCase() || 'W'}
              </span>
            )}
          </div>
          <span className="text-xl font-extrabold tracking-tight text-slate-800 uppercase">
            {tenantSettings?.name || 'WORKSPACE'}
          </span>
        </div>
        
        <div className="flex items-center space-x-2 sm:space-x-4 mr-2">
          <div className="hidden md:flex items-center text-xs font-bold text-slate-600 uppercase tracking-widest bg-lightgray px-4 py-2 rounded-xl shadow-inner border border-slate-200">
            <User className="w-4 h-4 mr-2 text-gamboge-600" />
            {user?.firstName} {user?.lastName}
          </div>
          
          {user?.isAdmin && (
            <Link to="/admin" className="text-xs font-bold text-gamboge-600 hover:text-gamboge-700 uppercase tracking-widest transition-colors flex items-center bg-gamboge-50 px-3 py-2 rounded-lg border border-gamboge-100">
              <ShieldCheck className="w-4 h-4 mr-1" /> <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          {hasMultipleWorkspaces && (
            <button 
              onClick={() => setIsSwitchModalOpen(true)} 
              title="Switch Workspace"
              className="flex items-center text-xs font-bold text-slate-500 hover:text-gamboge-600 uppercase tracking-widest transition-colors px-2 py-2 rounded-lg hover:bg-slate-100"
            >
              <ArrowRightLeft className="w-4 h-4 sm:mr-1" />
              <span className="hidden lg:inline">Switch Workspace</span>
            </button>
          )}

          <button onClick={logout} className="flex items-center text-xs font-bold text-slate-500 hover:text-red-500 uppercase tracking-widest transition-colors px-2 py-2 rounded-lg hover:bg-red-50">
            <LogOut className="w-4 h-4 sm:mr-1" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </nav>

      {/* Main Content Dashboard */}
      <main className="max-w-7xl mx-auto">
        {user?.status === 'SUSPENDED' ? (
          /* SUSPENSION LOCKOUT SCREEN */
          <div className="embossed-card p-10 text-center max-w-2xl mx-auto mt-16 bg-white/80 backdrop-blur-sm border border-red-100 animate-in zoom-in-95 duration-300">
            <div className="inner-depth w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6 bg-red-50/50">
                <Ban className="w-10 h-10 text-red-500 drop-shadow-sm" />
            </div>
            <h2 className="text-2xl font-extrabold text-slate-800 mb-3 tracking-tight">Workspace Access Revoked</h2>
            <p className="text-slate-600 text-sm font-medium leading-relaxed mb-6 px-4">
              Your access privileges for this workspace have been temporarily suspended. You cannot launch the application environment or access internal data at this time. 
            </p>
            <div className="inline-flex items-center text-xs font-bold text-slate-500 uppercase tracking-widest bg-lightgray px-6 py-3 rounded-xl shadow-inner border border-slate-200">
              Please contact your HR department for assistance.
            </div>
          </div>
        ) : (
          /* ACTIVE HERO DASHBOARD */
          <div className="flex flex-col items-center justify-center mt-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="text-center mb-10">
              <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-800 tracking-tight mb-4">
                Welcome Back, {user?.firstName}
              </h1>
              <p className="text-slate-500 text-base font-medium tracking-wide max-w-lg mx-auto">
                Your identity is verified and your session is active. Launch your workspace environment to begin.
              </p>
            </div>

            {/* THE LAUNCH HERO CARD */}
            <div className="w-full max-w-2xl embossed-card p-1 bg-white/60 backdrop-blur-md overflow-hidden relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-gamboge-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
              
              <div className="inner-depth rounded-[2rem] p-8 sm:p-12 relative bg-white flex flex-col sm:flex-row items-center justify-between gap-8 border border-slate-100/50">
                
                <div className="flex-1 text-center sm:text-left">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6 mx-auto sm:mx-0 bg-gamboge-50 border border-gamboge-100 text-gamboge-600 shadow-sm">
                    <Rocket className="w-8 h-8" />
                  </div>
                  
                  <h2 className="text-2xl font-extrabold text-slate-800 mb-2 tracking-tight">
                    {tenantSettings?.name || 'Workspace'} Portal
                  </h2>
                  
                  {!tenantSettings?.customDomain && (
                    <div className="flex items-center justify-center sm:justify-start text-amber-600 text-xs font-bold uppercase tracking-widest mb-2 mt-3">
                      <AlertCircle className="w-4 h-4 mr-1.5" /> Using Sandbox Fallback
                    </div>
                  )}

                  <p className="text-slate-500 text-sm font-medium leading-relaxed mt-2 max-w-sm mx-auto sm:mx-0">
                    Access your secure internal dashboards, module configurations, and enterprise operations.
                  </p>
                </div>

                <div className="shrink-0 w-full sm:w-auto">
                  <button 
                    onClick={handleLaunchApp}
                    className="shine-btn w-full sm:w-auto flex items-center justify-center py-4 px-8 text-white font-extrabold rounded-2xl text-sm tracking-widest uppercase shadow-lg shadow-gamboge-500/30 transition-all hover:scale-105"
                  >
                    <span>Launch App</span>
                    <ExternalLink className="w-4 h-4 ml-3" />
                  </button>
                </div>

              </div>
            </div>
          </div>
        )}
      </main>

      {/* WORKSPACE SWITCH MODAL */}
      {isSwitchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-xl font-bold text-slate-800">Switch Workspace</h2>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mt-1">Select an environment</p>
              </div>
              <button 
                onClick={() => setIsSwitchModalOpen(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto neumorphic-scrollbar space-y-3">
              {isSwitching && availableWorkspaces.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                  <RefreshCw className="w-8 h-8 animate-spin mb-4 text-gamboge-500" />
                  <p className="text-sm font-bold uppercase tracking-widest">Scanning Environments...</p>
                </div>
              ) : availableWorkspaces.length === 0 ? (
                <div className="text-center py-8">
                  <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-500 font-medium">You do not belong to any other active workspaces.</p>
                </div>
              ) : (
                availableWorkspaces.map((tenant) => (
                  <button
                    key={tenant.tenantId}
                    onClick={() => handleWorkspaceSelect(tenant.tenantId)}
                    disabled={isSwitching}
                    className="w-full bg-lightgray hover:bg-slate-50 border border-slate-200/60 p-4 rounded-2xl shadow-sm hover:shadow-md transition-all flex items-center group text-left disabled:opacity-50"
                  >
                    <div className="w-10 h-10 inner-depth rounded-xl mr-4 flex flex-shrink-0 items-center justify-center bg-white overflow-hidden">
                      {tenant.logoUrl ? (
                        <img 
                          src={tenant.logoUrl.startsWith('http') ? tenant.logoUrl : `${import.meta.env.VITE_API_URL?.replace('/api/v1', '')}${tenant.logoUrl}`} 
                          alt={tenant.companyName} 
                          className="w-6 h-6 object-contain" 
                        />
                      ) : (
                        <span className="font-extrabold text-lg text-slate-400 group-hover:text-gamboge-500 transition-colors">
                          {tenant.companyName?.charAt(0).toUpperCase() || 'W'}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-slate-700 truncate">{tenant.companyName}</h3>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate uppercase">{tenant.tenantId.split('-')[0]}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-gamboge-500 transform group-hover:translate-x-1 transition-all" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Platform Branding */}
      <div className="mt-16 pb-8 text-center opacity-70 absolute bottom-0 w-full left-0">
        <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
          Powered by <br/>
          <span style={{ color: 'var(--theme-500)' }} className="text-xs tracking-[0.25em] drop-shadow-sm">AUTHENTRY</span>
        </p>
      </div>
    </div>
  );
}