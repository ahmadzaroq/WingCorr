'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import AdminTopBar from '@/components/AdminTopBar';
import PartsManagementClient from './components/PartsManagementClient';
import { Loader2, Package } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export default function AdminPartsPage() {
  const router = useRouter();
  const routerRef = useRef(router);
  const [authChecked, setAuthChecked] = useState(false);
  const { isAdmin: isAuthAdmin, sessionReady, profile } = useAuth();

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    if (!sessionReady) return;
    if (!isAuthAdmin) {
      routerRef?.current?.replace('/visual-reference');
      return;
    }
    let auth = false;
    try {
      auth = sessionStorage.getItem('wingcorr_admin_mode') === 'true';
    } catch {
      // sessionStorage not available
    }
    if (!auth) {
      routerRef?.current?.replace('/aircraft-selection');
      return;
    }
    setAuthChecked(true);
  }, [sessionReady, isAuthAdmin, profile?.role]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{
        background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)'
      }}>
        <Loader2 size={24} className="animate-spin text-white/50" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden" style={{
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
      <AdminTopBar />

      <main className="flex-1 w-full max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-8 relative z-10">
        {/* Page header */}
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-widest text-white/70 uppercase mb-1">
            Admin Panel
          </p>
          <h1 className="text-2xl font-bold text-[#E8A020] leading-tight">
            Parts Management
          </h1>
          <p className="text-sm text-white/60 mt-1">
            Manage aircraft part numbers and revisions by module. Changes reflect immediately in hotzone popups and evaluations.
          </p>
        </div>

        {/* Module tab — Wings only for now */}
        <div className="flex items-center gap-2 mb-6">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-white/10 border border-white/20 rounded-lg">
            <Package size={15} className="text-white" />
            <span className="text-sm font-semibold text-white">Wings</span>
          </div>
        </div>

        <PartsManagementClient />
      </main>
    </div>
  );
}
