import React, { useState, useEffect, useCallback } from 'react';
import { AdminAPI } from '../../api/admin.api';
import { InputField } from '../../components/ui/InputField';
import { Building2, Globe, Palette, Save, Loader2, Settings, UploadCloud, Terminal, Key, Trash2, Copy, Check, AlertTriangle, Webhook, CheckSquare, Square } from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { useAuth } from '../../hooks/useAuth';

export default function WorkspaceSettings() {
  // Branding States
  const [formData, setFormData] = useState({
    name: '',
    customDomain: '',
    logoUrl: '',
    themeColor: '#C7923E',
  });

  const [tenantId, setTenantId] = useState<string>('');

  // API Key States
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [generatedKey, setGeneratedKey] = useState<{ rawKey: string, name: string } | null>(null);
  const [isFetchingKeys, setIsFetchingKeys] = useState(true);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);

  // Webhook States
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['user.session.revoked']);
  const [generatedWebhookSecret, setGeneratedWebhookSecret] = useState<string | null>(null);
  const [isFetchingWebhooks, setIsFetchingWebhooks] = useState(true);
  const [isGeneratingWebhook, setIsGeneratingWebhook] = useState(false);

  const AVAILABLE_WEBHOOK_EVENTS = [
    'user.session.revoked',
    'user.status.updated',
    'user.password_reset.forced',
    'user.role.granted',
    'user.role.revoked',
    'user.module.granted',
    'user.module.revoked',
    'audit.log.batch',
    'identity.sync.forced'
  ];

  const { refreshBranding } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    fetchSettings();
    fetchApiKeys();
    fetchWebhooks();
  }, []);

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

  const handleToggleEvent = (event: string) => {
    setSelectedEvents(prev => 
      prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event]
    );
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWebhookUrl || selectedEvents.length === 0) return;
    
    setIsGeneratingWebhook(true);
    try {
      const res = await AdminAPI.createWebhook(newWebhookUrl, selectedEvents);
      fetchWebhooks(); // Refresh the table
      setGeneratedWebhookSecret(res.signingSecret);
      setNewWebhookUrl('');
      setSelectedEvents(['user.session.revoked']); // Reset to default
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

  const fetchSettings = async () => {
    try {
      const data = await AdminAPI.getSettings();
      if (data) {
        setTenantId(data.id);
        setFormData({
          name: data.name || '',
          customDomain: data.custom_domain || '',
          logoUrl: data.logo_url || '',
          themeColor: data.theme_color || '#C7923E',
        });
      }
    } catch (err) {
      notify('error', 'Failed to fetch workspace configurations.');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchApiKeys = async () => {
    try {
      const keys = await AdminAPI.getApiKeys();
      setApiKeys(Array.isArray(keys) ? keys : []);
    } catch (err) {
      console.error("Failed to fetch API keys");
    } finally {
      setIsFetchingKeys(false);
    }
  };

  const notify = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: '', text: '' }), 5000);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Drag and Drop Handler
  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const res = await AdminAPI.uploadLogo(file);
      if (res.logoUrl) {
        setFormData(prev => ({ ...prev, logoUrl: res.logoUrl }));
        notify('success', 'Logo uploaded successfully. Remember to save your settings.');
      }
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Failed to upload logo');
    } finally {
      setIsUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.svg'] },
    maxFiles: 1,
    maxSize: 5 * 1024 * 1024 // 5MB
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await AdminAPI.updateSettings(formData);
      notify('success', 'Workspace settings updated successfully.');
      await refreshBranding();
    } catch (err: any) {
      notify('error', err.response?.data?.error || 'Failed to update settings');
    } finally {
      setIsSaving(false);
    }
  };

  // --- API KEY HANDLERS ---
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
    if (!window.confirm("Are you sure you want to revoke this API Key? Any external services using it will immediately lose access.")) return;
    try {
      await AdminAPI.revokeApiKey(id);
      setApiKeys(apiKeys.filter(key => key.id !== id));
      notify('success', 'API Key revoked and permanently destroyed.');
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

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight">Workspace Settings</h1>
        <p className="text-slate-500 mt-2 font-medium">Manage corporate identity, themes, and developer integrations.</p>
      </div>

      {message.text && (
        <div className={`px-4 py-3 rounded-2xl text-sm font-bold uppercase tracking-widest animate-in fade-in slide-in-from-top-2 ${message.type === 'error' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-700'}`}>
          {message.text}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-slate-500 font-bold uppercase tracking-widest">
          <Loader2 className="w-6 h-6 animate-spin mr-3" /> Loading Configurations...
        </div>
      ) : (
        <>
          {/* BRANDING SECTION */}
          <div className="embossed-card p-8 sm:p-10">
            <h2 className="text-xl font-bold text-slate-700 mb-8 flex items-center border-b border-slate-300/50 pb-4">
              <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
                <Settings className="w-5 h-5 text-gamboge-600" />
              </div>
              Branding & Identity
            </h2>

            <form onSubmit={handleSubmit} className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <InputField 
                  label="Company Name" 
                  name="name" 
                  value={formData.name} 
                  onChange={handleChange} 
                  required 
                  icon={<Building2 />} 
                />
                
                <InputField 
                  label="Custom Domain" 
                  name="customDomain" 
                  placeholder="app.yourcompany.com" 
                  value={formData.customDomain} 
                  onChange={handleChange} 
                  icon={<Globe />} 
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 ml-1">
                    Corporate Logo
                  </label>
                  <div 
                    {...getRootProps()} 
                    className={`inner-depth p-6 rounded-3xl flex flex-col items-center justify-center text-center cursor-pointer transition-all border-2 ${
                      isDragActive ? 'border-gamboge-500 bg-gamboge-50/50' : 'border-transparent hover:bg-slate-100'
                    }`}
                  >
                    <input {...getInputProps()} />
                    
                    {isUploading ? (
                      <Loader2 className="w-8 h-8 text-gamboge-500 animate-spin mb-2" />
                    ) : formData.logoUrl ? (
                      <div className="relative group">
                        <img 
                          src={formData.logoUrl.startsWith('http') ? formData.logoUrl : `${import.meta.env.VITE_API_URL?.replace('/api/v1', '')}${formData.logoUrl}`} 
                          alt="Logo Preview" 
                          className="h-16 object-contain mb-2 rounded-lg"
                        />
                        <div className="absolute inset-0 bg-slate-900/50 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <span className="text-white text-[10px] font-bold uppercase tracking-widest">Replace</span>
                        </div>
                      </div>
                    ) : (
                      <UploadCloud className={`w-10 h-10 mb-3 ${isDragActive ? 'text-gamboge-600' : 'text-slate-400'}`} />
                    )}
                    
                    <p className="text-sm font-bold text-slate-700">
                      {isDragActive ? 'Drop image here...' : formData.logoUrl ? 'Update Logo' : 'Drag & Drop Logo'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest mt-1">PNG, JPG, SVG (Max 5MB)</p>
                  </div>
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-3 ml-1">
                    Brand Theme Color
                  </label>
                  <div className="flex space-x-3 group relative">
                    <div className="absolute left-4 top-3 bg-lightgray rounded-lg z-10 pointer-events-none">
                       <Palette className="w-5 h-5 text-slate-400 group-focus-within:text-gamboge-500 transition-colors" />
                    </div>
                    <input 
                      type="color" 
                      name="themeColor" 
                      value={formData.themeColor} 
                      onChange={handleChange} 
                      className="h-[52px] w-16 rounded-2xl cursor-pointer embossed-input p-1.5 pl-8 shrink-0"
                    />
                    <input 
                      type="text" 
                      name="themeColor" 
                      value={formData.themeColor} 
                      onChange={handleChange} 
                      className="flex-1 embossed-input px-4 rounded-2xl text-sm font-bold text-slate-700 uppercase tracking-widest outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-300/50 flex justify-end">
                <button 
                  type="submit" 
                  disabled={isSaving}
                  className="shine-btn flex items-center py-4 px-10 text-white font-bold rounded-2xl text-sm tracking-widest uppercase disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Save className="w-5 h-5 mr-2" />}
                  <span>Save Configuration</span>
                </button>
              </div>
            </form>
          </div>

          {/* DEVELOPER SETTINGS SECTION */}
          <div className="embossed-card p-8 sm:p-10">
            <h2 className="text-xl font-bold text-slate-700 mb-2 flex items-center">
              <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
                <Terminal className="w-5 h-5 text-gamboge-600" />
              </div>
              Developer Integrations
            </h2>
            <p className="text-sm text-slate-500 font-medium mb-8 ml-12">
              Generate API keys to authenticate server-to-server requests using the AuthEntry Node SDK.
            </p>

            {/* NEW: Display Tenant ID for Developers */}
            <div className="ml-12 mb-8 p-4 bg-slate-50 border border-slate-200/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Workspace ID (Tenant ID)</h3>
                <p className="text-sm text-slate-600 mt-1 font-medium">
                  Append this to your login redirect URI as <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800">targetTenantId</code>
                </p>
              </div>
              <div className="flex items-center space-x-3 bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm shrink-0">
                <code className="text-slate-700 font-bold text-sm select-all">
                  {tenantId || 'Loading...'}
                </code>
              </div>
            </div>

            {/* Generate Key Input */}
            <form onSubmit={handleGenerateKey} className="flex flex-col sm:flex-row gap-4 mb-8 pl-12">
              <div className="relative flex-1">
                <Key className="w-4 h-4 absolute left-4 top-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Key Identifier (e.g., Production Server)"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="embossed-input w-full pl-10 pr-4 py-3 rounded-2xl text-sm font-bold text-slate-700 outline-none placeholder-slate-400"
                />
              </div>
              <button
                type="submit"
                disabled={!newKeyName || isGeneratingKey}
                className="shine-btn shrink-0 flex items-center justify-center py-3 px-8 text-white font-bold rounded-2xl text-xs tracking-widest uppercase disabled:opacity-50"
              >
                {isGeneratingKey ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : 'Generate Key'}
              </button>
            </form>

            {/* ONE-TIME RAW KEY DISPLAY */}
            {generatedKey && (
              <div className="ml-12 mb-8 bg-amber-50 border border-amber-200 rounded-3xl p-6 shadow-inner animate-in fade-in slide-in-from-top-4">
                <div className="flex items-start mb-4">
                  <AlertTriangle className="w-6 h-6 text-amber-600 mr-3 shrink-0" />
                  <div>
                    <h3 className="font-bold text-amber-900">Secure Your API Key</h3>
                    <p className="text-sm text-amber-700 mt-1 font-medium">
                      This is the only time this key will be displayed. Copy it now and store it in your secure environment variables.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between bg-white/60 p-4 rounded-2xl border border-amber-200/60">
                  <code className="text-amber-900 font-bold text-sm tracking-wider mr-4 break-all">
                    {generatedKey.rawKey}
                  </code>
                  <button 
                    onClick={copyToClipboard} 
                    className="p-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-xl transition-colors shrink-0"
                    title="Copy to Clipboard"
                  >
                    {keyCopied ? <Check className="w-5 h-5 text-green-600" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            )}

            {/* EXISTING KEYS TABLE */}
            <div className="ml-12">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">Active API Keys</h3>
              
              {isFetchingKeys ? (
                <div className="flex items-center text-slate-500 font-bold uppercase tracking-widest text-xs">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" /> Fetching Keys...
                </div>
              ) : apiKeys.length === 0 ? (
                <div className="inner-depth p-6 rounded-3xl text-center">
                  <Key className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm text-slate-500 font-medium">No active API keys found.</p>
                </div>
              ) : (
                <div className="inner-depth p-2 rounded-3xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-400 text-[10px] uppercase tracking-widest">
                        <th className="py-3 px-4 font-bold">Identifier</th>
                        <th className="py-3 px-4 font-bold">Key Prefix</th>
                        <th className="py-3 px-4 font-bold">Created</th>
                        <th className="py-3 px-4 font-bold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {apiKeys.map(key => (
                        <tr key={key.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors last:border-0">
                          <td className="py-4 px-4 font-bold text-slate-700 text-sm">
                            {key.name}
                          </td>
                          <td className="py-4 px-4 text-sm text-slate-500 font-mono font-bold tracking-wider">
                            {key.key_prefix}••••••••
                          </td>
                          <td className="py-4 px-4 text-xs text-slate-500 font-medium">
                            {new Date(key.created_at).toLocaleDateString()}
                          </td>
                          <td className="py-4 px-4 text-right">
                            <button 
                              onClick={() => handleRevokeKey(key.id)}
                              className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm font-bold p-2 rounded-xl transition-all inline-flex items-center"
                              title="Revoke Key"
                            >
                              <Trash2 className="w-4 h-4" />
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
        </>
      )}
      {/* WEBHOOKS INTEGRATION SECTION */}
      <div className="embossed-card p-8 sm:p-10">
        <h2 className="text-xl font-bold text-slate-700 mb-2 flex items-center">
          <div className="p-2 bg-lightgray rounded-lg mr-3 shadow-inner">
            <Webhook className="w-5 h-5 text-gamboge-600" />
          </div>
          Event Webhooks
        </h2>
        <p className="text-sm text-slate-500 font-medium mb-8 ml-12">
          Subscribe to identity events to instantly sync state with your internal applications.
        </p>

        {/* Create Webhook Form */}
        <form onSubmit={handleCreateWebhook} className="mb-8 ml-12 bg-slate-50 border border-slate-200/60 p-6 rounded-3xl">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 absolute left-4 top-3.5 text-slate-400" />
              <input
                type="url"
                placeholder="https://api.yourcompany.com/webhooks/authentry"
                value={newWebhookUrl}
                onChange={(e) => setNewWebhookUrl(e.target.value)}
                required
                className="embossed-input w-full pl-10 pr-4 py-3 rounded-2xl text-sm font-bold text-slate-700 outline-none placeholder-slate-400"
              />
            </div>
            <button
              type="submit"
              disabled={!newWebhookUrl || selectedEvents.length === 0 || isGeneratingWebhook}
              className="shine-btn shrink-0 flex items-center justify-center py-3 px-8 text-white font-bold rounded-2xl text-xs tracking-widest uppercase disabled:opacity-50"
            >
              {isGeneratingWebhook ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : 'Register Endpoint'}
            </button>
          </div>

          {/* Event Subscriptions Selector */}
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">Subscribed Events</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {AVAILABLE_WEBHOOK_EVENTS.map(event => (
                <button
                  key={event}
                  type="button"
                  onClick={() => handleToggleEvent(event)}
                  className={`flex items-center text-left p-2.5 rounded-xl border text-xs font-bold transition-all ${
                    selectedEvents.includes(event) 
                      ? 'border-gamboge-400 bg-gamboge-50 text-gamboge-800 shadow-sm' 
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {selectedEvents.includes(event) ? (
                    <CheckSquare className="w-4 h-4 mr-2 text-gamboge-600 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 mr-2 text-slate-400 shrink-0" />
                  )}
                  <span className="truncate">{event}</span>
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* ONE-TIME WEBHOOK SECRET DISPLAY */}
        {generatedWebhookSecret && (
          <div className="ml-12 mb-8 bg-amber-50 border border-amber-200 rounded-3xl p-6 shadow-inner animate-in fade-in slide-in-from-top-4">
            <div className="flex items-start mb-4">
              <AlertTriangle className="w-6 h-6 text-amber-600 mr-3 shrink-0" />
              <div>
                <h3 className="font-bold text-amber-900">Endpoint Signing Secret</h3>
                <p className="text-sm text-amber-700 mt-1 font-medium">
                  Store this HMAC-SHA256 secret to verify incoming webhooks. <strong className="text-amber-900 font-extrabold">It will only be displayed once.</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between bg-white/60 p-4 rounded-2xl border border-amber-200/60">
              <code className="text-amber-900 font-bold text-sm tracking-wider mr-4 break-all">
                {generatedWebhookSecret}
              </code>
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(generatedWebhookSecret);
                  notify('success', 'Signing secret copied.');
                }} 
                className="p-2.5 bg-amber-100 hover:bg-amber-200 text-amber-700 rounded-xl transition-colors shrink-0"
              >
                <Copy className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* EXISTING WEBHOOKS TABLE */}
        <div className="ml-12">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">Active Endpoints</h3>
          
          {isFetchingWebhooks ? (
            <div className="flex items-center text-slate-500 font-bold uppercase tracking-widest text-xs">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Fetching Endpoints...
            </div>
          ) : webhooks.length === 0 ? (
            <div className="inner-depth p-6 rounded-3xl text-center">
              <Webhook className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500 font-medium">No webhook endpoints configured.</p>
            </div>
          ) : (
            <div className="inner-depth p-2 rounded-3xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 text-slate-400 text-[10px] uppercase tracking-widest">
                    <th className="py-3 px-4 font-bold">Endpoint URL</th>
                    <th className="py-3 px-4 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {webhooks.map(wh => (
                    <tr key={wh.id} className="border-b border-slate-300/50 hover:bg-slate-50 transition-colors last:border-0">
                      <td className="py-4 px-4 font-bold text-slate-700 text-sm break-all">
                        {wh.url}
                      </td>
                      <td className="py-4 px-4">
                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest ${
                          wh.is_active ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-600 border border-red-200'
                        }`}>
                          {wh.is_active ? 'Active' : 'Failing'}
                        </span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <button 
                          onClick={() => handleDeleteWebhook(wh.id)}
                          className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 shadow-sm font-bold p-2 rounded-xl transition-all inline-flex items-center"
                          title="Delete Webhook"
                        >
                          <Trash2 className="w-4 h-4" />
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
  );
}