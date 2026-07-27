// apps/superadmin/src/pages/dashboard/FeatureFlags.tsx
import React, { useState } from 'react';
import { Shield, Zap, SlidersHorizontal, Users, Save, Server, Palette, Key, Globe } from 'lucide-react';

export default function FeatureFlags() {
  const tenantStats = {
    free: 142,
    premium: 38
  };

  const [premiumPrice, setPremiumPrice] = useState(49);
  const [isSaving, setIsSaving] = useState(false);

  // LOGICAL FIX: A feature belongs to a single minimum tier ('free' or 'premium')
  const [flags, setFlags] = useState({
    unlimitedMau: { tier: 'premium', label: 'Unlimited Active Users', icon: Users },
    unlimitedApi: { tier: 'premium', label: 'Unlimited API Calls', icon: Server },
    customTheme: { tier: 'premium', label: 'White-label Custom Branding', icon: Palette },
    customDomains: { tier: 'premium', label: 'Custom Domain Routing', icon: Globe },
    advancedRbac: { tier: 'premium', label: 'Custom RBAC Engine', icon: Shield },
    ssoIntegration: { tier: 'premium', label: 'Enterprise SSO (SAML/OIDC)', icon: Key },
    microOverages: { tier: 'premium', label: 'Pay-as-you-go Overages', icon: Zap },
  });

  const setFeatureTier = (featureKey: string, newTier: 'free' | 'premium') => {
    setFlags(prev => ({
      ...prev,
      [featureKey]: {
        ...prev[featureKey as keyof typeof flags],
        tier: newTier
      }
    }));
  };

  const handleSave = () => {
    setIsSaving(true);
    setTimeout(() => setIsSaving(false), 1000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 text-[#0F172A] relative">
      
      {/* Header Area */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-300 pb-6 relative z-10">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">Feature Matrix</h1>
          <p className="text-slate-500 mt-2 text-sm font-medium">
            Configure platform capabilities across subscription tiers.
          </p>
        </div>
        
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center justify-center px-6 py-3 bg-[#0F172A] hover:bg-slate-300 text-[#FFFFFF] rounded-xl font-bold text-xs uppercase tracking-widest transition-all disabled:opacity-50 shadow-lg"
        >
          {isSaving ? <span className="animate-pulse">Deploying...</span> : <><Save className="w-4 h-4 mr-2" /> Deploy Changes</>}
        </button>
      </div>

      {/* Top Metrics & Pricing Adjuster */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
        {/* Free Tier Stats */}
        <div className="bg-[#F0F9FF] border border-[#BAE6FD] rounded-3xl p-6 shadow-sm">
          <h3 className="text-xs font-bold text-[#0284C7] uppercase tracking-widest mb-1">Free Tier</h3>
          <div className="flex items-end justify-between">
            <span className="text-4xl font-black text-[#0C4A6E]">{tenantStats.free}</span>
            <span className="text-sm font-bold text-[#0284C7] mb-1">Tenants</span>
          </div>
        </div>

        {/* Premium Tier Stats */}
        <div className="bg-[#FEFCE8] border border-[#FDE047] rounded-3xl p-6 shadow-sm">
          <h3 className="text-xs font-bold text-[#D97706] uppercase tracking-widest mb-1">Premium Tier</h3>
          <div className="flex items-end justify-between">
            <span className="text-4xl font-black text-[#713F12]">{tenantStats.premium}</span>
            <span className="text-sm font-bold text-[#D97706] mb-1">Tenants</span>
          </div>
        </div>

        {/* Pricing Slider */}
        <div className="bg-white/30 backdrop-blur-md border border-slate-200 rounded-3xl p-6 flex flex-col justify-center shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold text-slate-600 uppercase tracking-widest flex items-center">
              <SlidersHorizontal className="w-4 h-4 mr-2" /> Base Price
            </h3>
            <span className="text-xl font-black text-[#0F172A]">${premiumPrice}/mo</span>
          </div>
          <input 
            type="range" 
            min="9" 
            max="199" 
            step="10"
            value={premiumPrice} 
            onChange={(e) => setPremiumPrice(Number(e.target.value))}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#0F172A]"
          />
        </div>
      </div>

      {/* The Double-Bordered Glass Matrix Card */}
      <div className="relative z-10 p-1 bg-white/20 backdrop-blur-xl rounded-[2rem] border-4 border-double border-slate-300 shadow-2xl">
        <div className="bg-white/60 rounded-3xl overflow-hidden">
          
          {/* Table Header */}
          <div className="grid grid-cols-12 bg-slate-100/50 border-b border-slate-200 text-xs font-bold uppercase tracking-widest text-slate-600">
            <div className="col-span-6 p-5">Platform Feature</div>
            <div className="col-span-6 p-5 text-center">Access Control Level</div>
          </div>

          {/* Table Body */}
          <div className="divide-y divide-slate-200/50">
            {Object.entries(flags).map(([key, feature]) => {
              const isFree = feature.tier === 'free';
              
              return (
                <div key={key} className="grid grid-cols-12 hover:bg-white/20 transition-colors items-center">
                  
                  {/* Feature Name */}
                  <div className="col-span-6 p-5 flex items-center">
                    <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center mr-4 shrink-0">
                      <feature.icon className="w-4 h-4 text-slate-500" />
                    </div>
                    <span className="font-bold text-sm text-[#dac9c6]">{feature.label}</span>
                  </div>

                  {/* Unified Segmented Toggle */}
                  <div className="col-span-6 p-5 flex justify-center border-l border-slate-200/50">
                    <div className="relative flex items-center bg-slate-200/70 p-1 rounded-2xl w-64 h-12 shadow-inner">
                      
                      {/* Background Sliding Indicator */}
                      <div 
                        className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-md transition-all duration-300 ease-out ${
                          isFree ? 'left-1' : 'left-[calc(50%+2px)]'
                        }`}
                      />

                      {/* Free Option (Clickable Area) */}
                      <button 
                        onClick={() => setFeatureTier(key, 'free')}
                        className={`relative z-10 flex-1 h-full flex items-center justify-center text-xs font-bold uppercase tracking-wider rounded-xl transition-colors ${
                          isFree ? 'text-[#0284C7]' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        Free & Up
                      </button>

                      {/* Premium Option (Clickable Area) */}
                      <button 
                        onClick={() => setFeatureTier(key, 'premium')}
                        className={`relative z-10 flex-1 h-full flex items-center justify-center text-xs font-bold uppercase tracking-wider rounded-xl transition-colors ${
                          !isFree ? 'text-[#D97706]' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        Premium Only
                      </button>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}