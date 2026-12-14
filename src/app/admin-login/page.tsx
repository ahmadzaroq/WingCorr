import React from 'react';
import AdminLoginForm from './components/AdminLoginForm';
import AppLogo from '@/components/ui/AppLogo';

export default function AdminLoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12 relative overflow-hidden" style={{
      background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)'
    }}>
      {/* Atmospheric depth layers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 120% 60% at 50% 0%, rgba(10,22,40,0.6) 0%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 40% at 50% 100%, rgba(200,80,20,0.35) 0%, rgba(180,100,40,0.2) 30%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 60% 50% at 15% 85%, rgba(255,160,40,0.2) 0%, rgba(220,100,20,0.1) 40%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 200% 20% at 50% 62%, rgba(255,255,255,0.04) 0%, transparent 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 180% 15% at 30% 72%, rgba(255,255,255,0.05) 0%, transparent 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 160% 18% at 70% 80%, rgba(255,200,120,0.06) 0%, transparent 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(5,10,20,0.4) 100%)' }} />
      </div>
      <div className="w-full max-w-md relative z-10">
        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg mb-4" style={{ backgroundColor: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)' }}>
            <AppLogo size={36} />
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white tracking-tight">Admin Sign In</h1>
          <p className="mt-1 text-sm text-white/60">WingCorr · Embraer E190 Administration</p>
        </div>

        <AdminLoginForm />
      </div>
    </div>
  );
}