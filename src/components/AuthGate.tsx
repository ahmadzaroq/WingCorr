'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AppLogo from '@/components/ui/AppLogo';

/**
 * Blocks rendering of children until the Supabase session has been resolved.
 * Shows a neutral loading screen during the async session restore window.
 * Once sessionReady is true, children render immediately — no flicker.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { sessionReady } = useAuth();
  // Hard timeout: never block for more than 4 seconds
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (sessionReady) return;
    const t = setTimeout(() => setTimedOut(true), 4000);
    return () => clearTimeout(t);
  }, [sessionReady]);

  if (!sessionReady && !timedOut) {
    return (
      <div
        className="fixed inset-0 flex flex-col items-center justify-center z-[9999]"
        style={{ background: '#071020' }}
      >
        <div className="flex flex-col items-center gap-5">
          <AppLogo size={52} />
          <div className="flex flex-col items-center gap-1.5">
            <span
              className="text-white font-semibold text-lg tracking-tight"
              style={{ fontFamily: 'var(--font-dm-sans)' }}
            >
              WingCorr
            </span>
            <span
              className="text-white/50 text-xs tracking-wide"
              style={{ fontFamily: 'var(--font-dm-sans)' }}
            >
              Restoring session…
            </span>
          </div>
          {/* Subtle spinner */}
          <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white/70 animate-spin" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
