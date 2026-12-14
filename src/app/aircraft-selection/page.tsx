'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plane, ChevronRight, CheckCircle, Loader2 } from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { useAuth } from '@/contexts/AuthContext';

export default function AircraftSelectionPage() {
  const router = useRouter();
  const { aircraftList, loadingAircraft, setSelectedAircraft, selectedAircraft } = useTailNumber();
  const { user, profile, loading: authLoading, signOut } = useAuth();
  const [hoveredTail, setHoveredTail] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const handleSelect = (ac: { tailNumber: string; msn: string }) => {
    setConfirming(ac.tailNumber);
    setSelectedAircraft(ac);
    setTimeout(() => {
      router.push('/hub');
    }, 400);
  };

  if (authLoading) {
    return (
      <div className="h-screen bg-background flex items-center justify-center">
        <Loader2 size={24} className="animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="h-screen flex flex-col overflow-hidden relative" style={{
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
      {/* Header */}
      <header className="w-full bg-[#071020]/80 backdrop-blur-sm border-b border-white/10 shadow-sm shrink-0 relative z-10">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppLogo size={32} />
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-white text-base tracking-tight leading-none">StructCorr</span>
              <span className="text-white/70 text-xs leading-none mt-0.5">Embraer E190 · Structural Corrosion Limits</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {profile && (
              <div className="hidden sm:flex flex-col items-end leading-tight">
                <span className="text-white text-sm font-semibold leading-none">{profile.username}</span>
                <span className="text-white/60 text-xs leading-none mt-0.5">{profile.employeeId}</span>
              </div>
            )}
            <button
              onClick={signOut}
              className="flex items-center gap-1.5 text-white/70 hover:text-white text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-white/10 transition-colors border border-white/20 hover:border-white/40"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 min-h-0 overflow-y-auto relative z-10">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-8">
          {/* Page header */}
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/10 mb-5">
              <Plane size={28} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">Select Aircraft</h1>
            <p className="text-white/60 text-sm max-w-sm mx-auto leading-relaxed">
              Choose the aircraft you are working on. All evaluations will be tied to the selected MSN.
            </p>
          </div>

          {/* Aircraft list */}
          <div className="flex flex-col gap-3">
            {loadingAircraft ? (
              <div className="flex items-center justify-center py-16 gap-3 text-white/60">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-sm">Loading aircraft…</span>
              </div>
            ) : aircraftList.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-white/60 text-sm">No aircraft configured yet.</p>
                <p className="text-white/40 text-xs mt-1">Contact your administrator to add aircraft.</p>
              </div>
            ) : (
              aircraftList.map((ac) => {
                const isSelected = selectedAircraft?.tailNumber === ac.tailNumber;
                const isConfirming = confirming === ac.tailNumber;
                return (
                  <button
                    key={ac.tailNumber}
                    onClick={() => handleSelect(ac)}
                    onMouseEnter={() => setHoveredTail(ac.tailNumber)}
                    onMouseLeave={() => setHoveredTail(null)}
                    disabled={!!confirming}
                    className={`w-full flex items-center justify-between gap-4 px-5 py-4 rounded-xl border text-left transition-all duration-150 ${
                      isConfirming
                        ? 'bg-white/20 border-white/40 shadow-lg scale-[0.99]'
                        : isSelected
                        ? 'bg-white/10 border-white/30'
                        : hoveredTail === ac.tailNumber
                        ? 'bg-white/10 border-white/30 shadow-sm -translate-y-0.5'
                        : 'bg-white/5 border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-150 ${
                          isConfirming ? 'bg-white/20' : 'bg-white/10'
                        }`}
                      >
                        <Plane size={18} className="text-white" />
                      </div>
                      <div>
                        <p className="font-bold text-base leading-tight text-white">
                          {ac.tailNumber}
                        </p>
                        <p className="text-xs font-mono mt-0.5 text-white/60">
                          MSN {ac.msn}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      {isConfirming ? (
                        <CheckCircle size={20} className="text-white" />
                      ) : (
                        <ChevronRight
                          size={18}
                          className={`transition-transform duration-150 ${
                            hoveredTail === ac.tailNumber ? 'translate-x-0.5 text-white' : 'text-white/30'
                          }`}
                        />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {!loadingAircraft && aircraftList.length > 0 && (
            <p className="text-center text-xs text-white/40">
              Tap an aircraft to proceed to the inspection hub
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
