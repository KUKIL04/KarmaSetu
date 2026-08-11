import React, { useState, useEffect, useCallback } from 'react';
import { AdminAPI } from '../../api/admin.api';
import { InputField } from '../../components/ui/InputField';
import { FeatureLockBanner } from '../../components/ui/FeatureLockBanner';
import { Building2, Globe, Palette, Save, Loader2, Settings, UploadCloud, Terminal, Key, Trash2, Copy, Check, AlertTriangle, Webhook, CheckSquare, Square } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';

export default function WorkspaceSettings() {
  const [formData, setFormData] = useState({ name: '', customDomain: '', logoUrl: '', themeColor: '#C7923E' });
  const [initialFormData, setInitialFormData] = useState({ name: '', customDomain: '', logoUrl: '', themeColor: '#C7923E' });
  const [tenantId, setTenantId] = useState<string>('');
  const [locks, setLocks] = useState<Record<string, boolean>>({});

  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<{ rawKey: string, name: string } | null>(null);
  const [isFetchingKeys, setIsFetchingKeys] = useState(true);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);

  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['user.session.revoked']);
  const [generatedWebhookSecret, setGeneratedWebhookSecret] = useState<string | null>(null);
  const [isFetchingWebhooks, setIsFetchingWebhooks] = useState(true);
  const [isGeneratingWebhook, setIsGeneratingWebhook] = useState(false);

  const AVAILABLE_WEBHOOK_EVENTS = [
    'user.session.revoked', 'user.status.updated', 'user.password_reset.forced', 
    'user.role.granted', 'user.role.revoked', 'user.module.granted', 
    'user.module.revoked', 'audit.log.batch', 'identity.sync.forced'
  ];

  const { refreshBranding } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const navigate = useNavigate();

  useEffect(() => { 
    fetchSettings(); 
    fetchApiKeys(); 
    fetchWebhooks(); 
  }, []);

  // --- FETCH CALLS ---
  
  const fetchSettings = async () => {
    try {
      const data = await AdminAPI.getSettings();
      if (data) { 
        setTenantId(data.id); 
        const freshData = { 
          name: data.name || '', 
          customDomain: data.customDomain || '', 
          logoUrl: data.logoUrl || '', 
          themeColor: data.themeColor || '#C7923E' 
        };
        setFormData(freshData);
        setInitialFormData(freshData);
        if (data.locks) {
          setLocks(data.locks);
        }
      }
    } catch (err) { 
      notify('error', 'Failed to fetch workspace configurations.'); 
    } finally { 
      setIsLoading(false); 
    }
  };

  const fetchApiKeys = async () => {
    try {
      setIsFetchingKeys(true);
      const keys = await AdminAPI.getApiKeys();
      setApiKeys(Array.isArray(keys) ? keys : []);
    } catch (err) { 
      console.error("Failed to fetch API keys"); 
      notify('error', 'Failed to fetch API Keys.');
    } finally { 
      setIsFetchingKeys(false); 
    }
  };

  const fetchWebhooks = async () => {
    try {
      const data = await AdminAPI.getWebhooks(); 
      setWebhooks(Array.isArray(data) ? data : []);
    } catch (err) { 
      console.error("Failed to fetch webhooks"); 
    } finally { 
      setIsFetchingWebhooks(false); 
    }
  };

  const notify = (type: 'success' | 'error', text: string) => { 
    setMessage({ type, text }); 
    setTimeout(() => setMessage({ type: '', text: '' }), 5000); 
  };

  // --- SETTINGS & BRANDING ACTIONS ---

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => { 
    setFormData({ ...formData, [e.target.name]: e.target.value }); 
  };

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0]; if (!file) return;
    setIsUploading(true);
    try {
      const res = await AdminAPI.uploadLogo(file);
      if (res.logoUrl) { 
        setFormData(prev => ({ ...prev, logoUrl: res.logoUrl })); 
        notify('success', 'Logo uploaded successfully. Remember to save.'); 
      }
    } catch (err: any) { 
      notify('error', err.response?.data?.error || 'Failed to upload logo'); 
    } finally { 
      setIsUploading(false); 
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.svg'] }, maxFiles: 1, maxSize: 5 * 1024 * 1024
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); 
    setIsSaving(true);
    try { 
      await AdminAPI.updateSettings(formData); 
      setInitialFormData(formData);
      notify('success', 'Workspace settings updated.'); 
      await refreshBranding(); 
    } catch (err: any) { 
      notify('error', err.response?.data?.error || 'Failed to update settings'); 
    } finally { 
      setIsSaving(false); 
    }
  };

  // --- API KEY ACTIONS ---

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault(); 
    if (!newKeyName) return; 
    setIsGeneratingKey(true);
    try {
      const res = await AdminAPI.createApiKey(newKeyName);
      setApiKeys([res.keyData, ...apiKeys]); 
      setGeneratedKey({ rawKey: res.rawApiKey, name: res.keyData.name }); 
      setNewKeyName(''); 
      notify('success', 'API Key generated securely.');
    } catch (err: any) { 
      notify('error', err.response?.data?.error || 'Failed to generate API Key'); 
    } finally { 
      setIsGeneratingKey(false); 
    }
  };

  const handleRevokeKey = async (id: string) => {
    if (!window.confirm("Revoke this API Key? External services using it will instantly lose access.")) return;
    try { 
      await AdminAPI.revokeApiKey(id); 
      setApiKeys(apiKeys.filter(key => key.id !== id)); 
      notify('success', 'API Key revoked.'); 
    } catch (err: any) { 
      notify('error', err.response?.data?.error || 'Failed to revoke API Key'); 
    }
  };

  const copyToClipboard = () => {
    if (generatedKey) { 
      navigator.clipboard.writeText(generatedKey.rawKey); 
      setKeyCopied(true); 
      setTimeout(() => setKeyCopied(false), 2000); 
    }
  };

  // --- WEBHOOK ACTIONS ---

  const handleToggleEvent = (event: string) => {
    setSelectedEvents(prev => prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event]);
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault(); 
    if (!newWebhookUrl || selectedEvents.length === 0) return;
    setIsGeneratingWebhook(true);
    try {
      const res = await AdminAPI.createWebhook(newWebhookUrl, selectedEvents);
      fetchWebhooks(); 
      setGeneratedWebhookSecret(res.signingSecret); 
      setNewWebhookUrl(''); 
      setSelectedEvents(['user.session.revoked']); 
      notify('success', 'Webhook endpoint registered.');
    } catch (err: any) { 
      notify('error', err.response?.data?.error || 'Failed to register webhook'); 
    } finally { 
      setIsGeneratingWebhook(false); 
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!window.confirm("Delete this webhook endpoint? Event deliveries will stop immediately.")) return;
    try { 
      await AdminAPI.deleteWebhook(id); 
      setWebhooks(webhooks.filter(wh => wh.id !== id)); 
      notify('success', 'Webhook endpoint deleted.'); 
    } catch (err: any) { 
      notify('error', 'Failed to delete webhook'); 
    }
  };

  return (
    <div className="w-full pb-12 relative">
      <div className="sticky top-0 z-40 px-4 sm:px-8 lg:px-12 py-4 lg:py-6 bg-white/80 backdrop-blur-xl border-b border-slate-200/60 shadow-sm supports-[backdrop-filter]:bg-white/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Workspace Settings</h1>
          <p className="text-sm sm:text-base text-slate-500 mt-1 font-medium">Manage corporate identity, themes, and developer integrations.</p>
        </div>
      </div>

      <div className="px-4 sm:px-8 lg:px-12 mt-8 max-w-4xl mx-auto space-y-8">
        {message.text && (
          <div className={`px-4 py-3 rounded-2xl text-sm font-bold uppercase tracking-widest animate-in fade-in slide-in-from-top-2 ${message.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>
            {message.text}
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-slate-500 font-bold uppercase tracking-widest text-sm">
            <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 animate-spin mr-3 shrink-0" /> Loading Configurations...
          </div>
        ) : (
          <>
            {/* BRANDING SECTION */}
            <div className="embossed-card p-6 sm:p-10 w-full relative overflow-hidden">
              <h2 className="text-lg sm:text-xl font-bold text-slate-700 mb-8 flex items-center border-b border-slate-300/50 pb-4">
                <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner shrink-0"><Settings className="w-5 h-5 text-gamboge-600" /></div> Branding & Identity
              </h2>
              {locks.customTheme && (
                <div className="mb-8 relative z-20">
                  <FeatureLockBanner 
                    title="Custom Branding is Locked" 
                    description="Upgrade your workspace to unlock white-labeling, custom domains, and visual themes."
                    requiredTier="Premium"
                    onUpgrade={() => navigate('/admin/billing')}
                  />
                </div>
              )}
              <div className={`transition-all duration-300 ${locks.customTheme ? 'opacity-40 pointer-events-none select-none grayscale-[50%]' : ''}`}>
                {/* Check if form differs from initial state */}
                {(() => {
                  const isBrandDirty = JSON.stringify(formData) !== JSON.stringify(initialFormData);
                  
                  return (
                    <form onSubmit={handleSubmit} className="space-y-8 w-full relative z-10">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 w-full">
                        <InputField label="Company Name" name="name" value={formData.name} onChange={handleChange} required icon={<Building2 />} />
                        <InputField label="Custom Domain" name="customDomain" placeholder="app.yourcompany.com" value={formData.customDomain} onChange={handleChange} icon={<Globe />} />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 w-full">
                        <div className="w-full">
                          <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 ml-1">Corporate Logo</label>
                          <div {...getRootProps()} className={`inner-depth p-4 sm:p-6 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center text-center cursor-pointer transition-all border-2 w-full ${isDragActive ? 'border-gamboge-500 bg-gamboge-50/50' : 'border-transparent hover:bg-slate-100'}`}>
                            <input {...getInputProps()} disabled={locks.customTheme} />
                            {isUploading ? (
                              <Loader2 className="w-6 h-6 sm:w-8 sm:h-8 text-gamboge-500 animate-spin mb-2 shrink-0" />
                            ) : formData.logoUrl ? (
                              <div className="relative group w-full flex justify-center">
                                <img src={formData.logoUrl.startsWith('http') ? formData.logoUrl : `${import.meta.env.VITE_API_URL?.replace('/api/v1', '')}${formData.logoUrl}`} alt="Logo Preview" className="h-12 sm:h-16 object-contain mb-2 rounded-lg" />
                                <div className="absolute inset-0 bg-slate-900/50 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><span className="text-white text-[10px] font-bold uppercase tracking-widest">Replace</span></div>
                              </div>
                            ) : (
                              <UploadCloud className={`w-8 h-8 sm:w-10 sm:h-10 mb-3 shrink-0 ${isDragActive ? 'text-gamboge-600' : 'text-slate-400'}`} />
                            )}
                            <p className="text-xs sm:text-sm font-bold text-slate-700">{isDragActive ? 'Drop image here...' : formData.logoUrl ? 'Update Logo' : 'Drag & Drop Logo'}</p>
                            <p className="text-[9px] sm:text-[10px] text-slate-500 font-semibold uppercase tracking-widest mt-1">PNG, JPG, SVG (Max 5MB)</p>
                          </div>
                        </div>
                        <div className="w-full">
                          <label className="block text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 ml-1">Brand Theme Color</label>
                          <div className="flex space-x-3 group relative w-full">
                            <div className="absolute left-4 top-3.5 bg-lightgray rounded-lg z-10 pointer-events-none shrink-0"><Palette className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 group-focus-within:text-gamboge-500 transition-colors" /></div>
                            <input type="color" name="themeColor" disabled={locks.customTheme} value={formData.themeColor} onChange={handleChange} className="h-[48px] sm:h-[52px] w-12 sm:w-16 rounded-xl sm:rounded-2xl cursor-pointer embossed-input p-1.5 pl-7 sm:pl-8 shrink-0" />
                            <input type="text" name="themeColor" disabled={locks.customTheme} value={formData.themeColor} onChange={handleChange} className="flex-1 w-full embossed-input px-3 sm:px-4 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold text-slate-700 uppercase tracking-widest outline-none min-w-0" />
                          </div>
                        </div>
                      </div>
                      <div className="pt-6 border-t border-slate-300/50 flex justify-end">
                        <button type="submit" disabled={isSaving || locks.customTheme || !isBrandDirty} className="shine-btn flex items-center justify-center py-3 sm:py-4 px-6 sm:px-10 text-white font-bold rounded-xl sm:rounded-2xl text-xs sm:text-sm tracking-widest uppercase disabled:opacity-50 w-full sm:w-auto shrink-0">
                          {isSaving ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin mr-2 shrink-0" /> : <Save className="w-4 h-4 sm:w-5 sm:h-5 mr-2 shrink-0" />} <span>Save Configuration</span>
                        </button>
                      </div>
                    </form>
                  );
                })()} 
              </div>  
            </div>

            {/* DEVELOPER SETTINGS SECTION */}
            <div className="embossed-card p-6 sm:p-10 w-full">
              <h2 className="text-lg sm:text-xl font-bold text-slate-700 mb-2 flex items-center">
                <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner shrink-0"><Terminal className="w-5 h-5 text-gamboge-600" /></div> Developer Integrations
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mb-6 sm:mb-8 ml-0 sm:ml-12">Generate API keys to authenticate server requests using the AuthEntry Node SDK.</p>

              <div className="ml-0 mb-6 sm:mb-8 p-3 sm:p-4 bg-slate-50 border border-slate-200/60 rounded-xl sm:rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                <div className="overflow-hidden w-full">
                  <h3 className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest">Workspace ID (Tenant ID)</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium truncate w-full">Append to redirect URI as <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">targetTenantId</code></p>
                </div>
                <div className="flex items-center bg-white p-2 sm:p-2.5 rounded-lg sm:rounded-xl border border-slate-200 shadow-sm shrink-0 overflow-x-auto w-full sm:w-auto">
                  <code className="text-slate-700 font-bold text-xs sm:text-sm select-all whitespace-nowrap">{tenantId || 'Loading...'}</code>
                </div>
              </div>

              <form onSubmit={handleGenerateKey} className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-6 sm:mb-8 ml-0 w-full">
                <div className="relative flex-1 w-full">
                  <Key className="w-4 h-4 absolute left-4 top-3.5 text-slate-400 shrink-0" />
                  <input type="text" placeholder="Key Identifier (e.g., Prod Server)" value={newKeyName} onChange={(e) => setNewKeyName(e.target.value)} className="embossed-input w-full pl-10 pr-4 py-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold text-slate-700 outline-none placeholder-slate-400 min-w-0" />
                </div>
                <button type="submit" disabled={!newKeyName || isGeneratingKey} className="shine-btn shrink-0 flex items-center justify-center py-3 px-6 sm:px-8 text-white font-bold rounded-xl sm:rounded-2xl text-[10px] sm:text-xs tracking-widest uppercase disabled:opacity-50 w-full sm:w-auto">
                  {isGeneratingKey ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : 'Generate Key'}
                </button>
              </form>

              {generatedKey && (
                <div className="ml-0 mb-6 sm:mb-8 bg-amber-50 border border-amber-200 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-inner w-full">
                  <div className="flex items-start mb-4">
                    <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600 mr-2 sm:mr-3 shrink-0" />
                    <div>
                      <h3 className="font-bold text-amber-900 text-sm sm:text-base">Secure Your API Key</h3>
                      <p className="text-xs sm:text-sm text-amber-700 mt-1 font-medium">This is the only time this key will be displayed.</p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white/60 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-amber-200/60 w-full overflow-hidden">
                    <code className="text-amber-900 font-bold text-xs sm:text-sm tracking-wider break-all sm:break-normal whitespace-normal sm:whitespace-nowrap overflow-x-auto w-full sm:w-auto">{generatedKey.rawKey}</code>
                    <button onClick={copyToClipboard} className="p-2 sm:p-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-lg sm:rounded-xl transition-colors shrink-0 w-full sm:w-auto flex justify-center" title="Copy">
                      {keyCopied ? <Check className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 shrink-0" /> : <Copy className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="ml-0 w-full">
                <h3 className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 sm:mb-4">Active API Keys</h3>
                {isFetchingKeys ? (
                  <div className="flex items-center text-slate-500 font-bold uppercase tracking-widest text-[10px] sm:text-xs">
                    <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> Fetching Keys...
                  </div>
                ) : apiKeys.length === 0 ? (
                  <div className="inner-depth p-4 sm:p-6 rounded-2xl sm:rounded-3xl text-center w-full">
                    <Key className="w-6 h-6 sm:w-8 sm:h-8 text-slate-300 mx-auto mb-2 sm:mb-3 shrink-0" />
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">No active API keys found.</p>
                  </div>
                ) : (
                  <div className="inner-depth p-1 sm:p-2 rounded-2xl sm:rounded-3xl overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse min-w-[500px]">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-400 text-[9px] sm:text-[10px] uppercase tracking-widest whitespace-nowrap">
                          <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold">Identifier</th>
                          <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold">Key Prefix</th>
                          <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold">Created</th>
                          <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {apiKeys.map(key => (
                          <tr key={key.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors last:border-0">
                            <td className="py-3 sm:py-4 px-3 sm:px-4 font-bold text-slate-700 text-xs sm:text-sm whitespace-nowrap">{key.name}</td>
                            <td className="py-3 sm:py-4 px-3 sm:px-4 text-xs sm:text-sm text-slate-500 font-mono font-bold tracking-wider whitespace-nowrap">{key.key_prefix}••••••••</td>
                            <td className="py-3 sm:py-4 px-3 sm:px-4 text-[10px] sm:text-xs text-slate-500 font-medium whitespace-nowrap">{new Date(key.created_at).toLocaleDateString()}</td>
                            <td className="py-3 sm:py-4 px-3 sm:px-4 text-right">
                              <button onClick={() => handleRevokeKey(key.id)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm font-bold p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-all inline-flex items-center shrink-0">
                                <Trash2 className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* WEBHOOKS SECTION */}
            <div className="embossed-card p-6 sm:p-10 w-full relative overflow-hidden">
              <h2 className="text-lg sm:text-xl font-bold text-slate-700 mb-2 flex items-center">
                <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner shrink-0"><Webhook className="w-5 h-5 text-gamboge-600" /></div> Event Webhooks
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mb-6 sm:mb-8 ml-0 sm:ml-12">Subscribe to identity events to instantly sync state with your internal applications.</p>

              {/* Feature Lock Banner */}
              {locks.webhooksIntegration && (
                <div className="mb-8 relative z-20">
                  <FeatureLockBanner 
                    title="Event Webhooks & SGC Sync are Locked" 
                    description="Upgrade your workspace to the Premium tier to enable real-time event webhooks and state synchronization."
                    requiredTier="Premium"
                    onUpgrade={() => navigate('/admin/billing')}
                  />
                </div>
              )}

              <div className={`transition-all duration-300 relative z-10 ${locks.webhooksIntegration ? 'opacity-40 pointer-events-none select-none grayscale-[50%]' : ''}`}>
                <form onSubmit={handleCreateWebhook} className="mb-6 sm:mb-8 ml-0 bg-slate-50 border border-slate-200/60 p-4 sm:p-6 rounded-2xl sm:rounded-3xl w-full">
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-4 w-full">
                    <div className="relative flex-1 w-full">
                      <Globe className="w-4 h-4 absolute left-4 top-3.5 text-slate-400 shrink-0" />
                      {/* Using text input instead of url to prevent silent native browser validation errors */}
                      <input type="text" placeholder="https://api.yourcompany.com/webhooks" value={newWebhookUrl} onChange={(e) => setNewWebhookUrl(e.target.value)} required className="embossed-input w-full pl-10 pr-4 py-3 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-bold text-slate-700 outline-none placeholder-slate-400 min-w-0" />
                    </div>
                    <button type="submit" disabled={!newWebhookUrl || selectedEvents.length === 0 || isGeneratingWebhook} className="shine-btn shrink-0 flex items-center justify-center py-3 px-6 sm:px-8 text-white font-bold rounded-xl sm:rounded-2xl text-[10px] sm:text-xs tracking-widest uppercase disabled:opacity-50 w-full sm:w-auto">
                      {isGeneratingWebhook ? <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> : 'Register Endpoint'}
                    </button>
                  </div>
                  <div>
                    <p className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">Subscribed Events</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 w-full">
                      {AVAILABLE_WEBHOOK_EVENTS.map(event => (
                        <button key={event} type="button" onClick={() => handleToggleEvent(event)} className={`flex items-center text-left p-2 sm:p-2.5 rounded-lg sm:rounded-xl border text-[10px] sm:text-xs font-bold transition-all w-full overflow-hidden ${selectedEvents.includes(event) ? 'border-gamboge-400 bg-gamboge-50 text-gamboge-800 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'}`}>
                          {selectedEvents.includes(event) ? <CheckSquare className="w-3 h-3 sm:w-4 sm:h-4 mr-2 text-gamboge-600 shrink-0" /> : <Square className="w-3 h-3 sm:w-4 sm:h-4 mr-2 text-slate-400 shrink-0" />}
                          <span className="truncate flex-1">{event}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </form>

                {generatedWebhookSecret && (
                  <div className="ml-0 mb-6 sm:mb-8 bg-amber-50 border border-amber-200 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-inner w-full">
                    <div className="flex items-start mb-4">
                      <AlertTriangle className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600 mr-2 sm:mr-3 shrink-0" />
                      <div>
                        <h3 className="font-bold text-amber-900 text-sm sm:text-base">Endpoint Signing Secret</h3>
                        <p className="text-xs sm:text-sm text-amber-700 mt-1 font-medium">Store this to verify webhooks. <strong className="text-amber-900 font-extrabold">It will only be displayed once.</strong></p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white/60 p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-amber-200/60 w-full overflow-hidden">
                      <code className="text-amber-900 font-bold text-xs sm:text-sm tracking-wider break-all sm:break-normal whitespace-normal sm:whitespace-nowrap overflow-x-auto w-full sm:w-auto">{generatedWebhookSecret}</code>
                      <button onClick={() => { navigator.clipboard.writeText(generatedWebhookSecret); notify('success', 'Signing secret copied.'); }} className="p-2 sm:p-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-lg sm:rounded-xl transition-colors shrink-0 w-full sm:w-auto flex justify-center"><Copy className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" /></button>
                    </div>
                  </div>
                )}

                <div className="ml-0 w-full">
                  <h3 className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 sm:mb-4">Active Endpoints</h3>
                  {isFetchingWebhooks ? (
                    <div className="flex items-center text-slate-500 font-bold uppercase tracking-widest text-[10px] sm:text-xs">
                      <Loader2 className="w-4 h-4 animate-spin mr-2 shrink-0" /> Fetching Endpoints...
                    </div>
                  ) : webhooks.length === 0 ? (
                    <div className="inner-depth p-4 sm:p-6 rounded-2xl sm:rounded-3xl text-center w-full">
                      <Webhook className="w-6 h-6 sm:w-8 sm:h-8 text-slate-300 mx-auto mb-2 sm:mb-3 shrink-0" />
                      <p className="text-xs sm:text-sm text-slate-500 font-medium">No webhook endpoints configured.</p>
                    </div>
                  ) : (
                    <div className="inner-depth p-1 sm:p-2 rounded-2xl sm:rounded-3xl overflow-x-auto w-full">
                      <table className="w-full text-left border-collapse min-w-[500px]">
                        <thead>
                          <tr className="border-b border-slate-300 text-slate-400 text-[9px] sm:text-[10px] uppercase tracking-widest whitespace-nowrap">
                            <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold">Endpoint URL</th>
                            <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold">Status</th>
                            <th className="py-2 sm:py-3 px-3 sm:px-4 font-bold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {webhooks.map(wh => (
                            <tr key={wh.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors last:border-0">
                              <td className="py-3 sm:py-4 px-3 sm:px-4 font-bold text-slate-700 text-xs sm:text-sm break-all">{wh.url}</td>
                              <td className="py-3 sm:py-4 px-3 sm:px-4 whitespace-nowrap">
                                <span className={`px-2 sm:px-2.5 py-1 rounded-lg text-[9px] sm:text-[10px] font-bold uppercase tracking-widest shrink-0 ${wh.is_active ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-600 border border-red-200'}`}>
                                  {wh.is_active ? 'Active' : 'Failing'}
                                </span>
                              </td>
                              <td className="py-3 sm:py-4 px-3 sm:px-4 text-right">
                                <button onClick={() => handleDeleteWebhook(wh.id)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm font-bold p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-all inline-flex items-center shrink-0">
                                  <Trash2 className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}