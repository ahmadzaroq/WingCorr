'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppLogo from '@/components/ui/AppLogo';
import { createClient } from '@/lib/supabase/client';

export default function SplashPage() {
  const router = useRouter();
  const [progress, setProgress] = useState(0);

  // Two independent flags — navigate when BOTH are true
  const animDoneRef = useRef(false);
  const authDoneRef = useRef(false);
  const hasSessionRef = useRef(false);
  const navigatedRef = useRef(false);

  const tryNavigate = () => {
    if (navigatedRef.current) return;
    if (!animDoneRef.current || !authDoneRef.current) return;
    navigatedRef.current = true;
    router.replace(hasSessionRef.current ? '/hub' : '/login');
  };

  // 1. Animation — runs ONCE on mount, never re-runs
  useEffect(() => {
    const DURATION = 2200;
    const start = performance.now();
    let rafId: number;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min((elapsed / DURATION) * 100, 100);
      setProgress(pct);
      if (pct < 100) {
        rafId = requestAnimationFrame(tick);
      } else {
        animDoneRef.current = true;
        tryNavigate();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // empty deps — runs exactly once

  // 2. Auth check — runs ONCE on mount, never re-runs
  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      // Sign out any active session on every app load/refresh
      if (session?.user) {
        await supabase.auth.signOut();
      }
      hasSessionRef.current = false;
      authDoneRef.current = true;
      tryNavigate();
    }).catch(() => {
      // On error, treat as no session
      hasSessionRef.current = false;
      authDoneRef.current = true;
      tryNavigate();
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // empty deps — runs exactly once

  return (
    <div className="h-screen flex flex-col items-center justify-center overflow-hidden relative" style={{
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

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center gap-8 px-8 text-center">
        {/* Logo */}
        <div className="flex flex-col items-center gap-5">
          <div
            className="w-24 h-24 rounded-3xl flex items-center justify-center shadow-2xl"
            style={{ backgroundColor: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            <AppLogo size={56} />
          </div>

          <div>
            <h1 className="text-4xl font-bold text-white tracking-tight leading-none mb-2">
              StructCorr
            </h1>
            <p className="text-white/60 text-sm font-medium tracking-widest uppercase">
              Embraer E190 · Structural Corrosion Limits
            </p>
          </div>
        </div>

        {/* Tagline */}
        <p className="text-white/50 text-sm max-w-xs leading-relaxed">
          Precision corrosion evaluation for maintenance technicians
        </p>

        {/* Progress bar */}
        <div className="w-48 h-0.5 bg-white/10 rounded-full overflow-hidden mt-4">
          <div
            className="h-full bg-white/60 rounded-full transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Footer */}
      <div className="absolute bottom-8 left-0 right-0 flex justify-center">
        <p className="text-white/25 text-xs tracking-wide">For maintenance use only</p>
      </div>
    </div>
  );
}
