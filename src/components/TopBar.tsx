'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import AppLogo from '@/components/ui/AppLogo';
import { Plane, LayoutGrid, Map, LogOut, User } from 'lucide-react';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { useEvaluationCart } from '@/contexts/EvaluationCartContext';
import { useAuth } from '@/contexts/AuthContext';

export default function TopBar() {
  const { selectedAircraft } = useTailNumber();
  const { cartEntries } = useEvaluationCart();
  const { profile, signOut } = useAuth();
  const cartCount = cartEntries?.length;
  const [transitioning, setTransitioning] = useState(false);
  const [visualRefHref, setVisualRefHref] = useState('/visual-reference');

  useEffect(() => {
    const saved = sessionStorage.getItem('wing_last_drawing_path');
    if (saved && saved?.startsWith('/visual-reference/')) {
      setVisualRefHref(saved);
    }
  }, []);

  const handleSignOut = async () => {
    setTransitioning(true);
    setTimeout(async () => {
      await signOut();
    }, 480);
  };

  return (
    <>
      {/* Blur-fade overlay for sign out transition */}
      {transitioning && (
        <div
          className="fixed inset-0 z-[9999] pointer-events-none"
          style={{
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(7,16,32,0.6)',
            animation: 'fadeInOverlay 0.45s ease forwards',
          }}
        />
      )}
      <style>{`
        @keyframes fadeInOverlay {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
      <header className="w-full bg-[#071020]/80 backdrop-blur-sm border-b border-white/10 shadow-sm sticky top-0 z-50">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 h-16 flex items-center justify-between">
          {/* Logo + Brand */}
          <div className="flex items-center gap-3">
            <Link
              href="/hub"
              className="flex items-center gap-1.5 text-white/70 hover:text-white transition-colors duration-150 text-xs font-medium mr-1"
              aria-label="Back to hub"
            >
              <LayoutGrid size={14} />
              <span className="hidden sm:inline">Hub</span>
            </Link>
            <span className="text-white/40 text-sm">/</span>
            <Link href={visualRefHref} className="flex items-center gap-3 group ml-1">
              <AppLogo size={36} />
              <div className="flex flex-col leading-tight">
                <span className="font-sans font-700 text-white text-lg tracking-tight leading-none">
                  WingCorr
                </span>
                <span className="font-sans text-white/80 text-xs tracking-wide leading-none mt-0.5">
                  Embraer E190 · Wing Corrosion Limits
                </span>
              </div>
            </Link>
          </div>

          {/* Right side */}
          <div className="flex items-center gap-2">
            <Link
              href={visualRefHref}
              className="text-white hover:text-white text-sm font-medium transition-colors duration-150 px-3 py-1.5 rounded-md hover:bg-white/10 flex items-center gap-1.5"
            >
              <Map size={14} />
              <span className="hidden sm:inline">Visual Ref</span>
            </Link>
            <Link
              href="/corrosion-evaluation"
              className="relative text-white hover:text-white text-sm font-medium transition-colors duration-150 px-3 py-1.5 rounded-md hover:bg-white/10"
            >
              Evaluate
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Selected aircraft */}
            {selectedAircraft && (
              <div className="flex items-center gap-2 bg-accent/20 border border-accent/50 text-white rounded-md px-3 py-1.5">
                <Plane size={14} className="text-accent shrink-0" />
                <span className="text-sm font-semibold">{selectedAircraft?.tailNumber}</span>
                <span className="text-xs font-normal opacity-80 hidden sm:inline">· MSN {selectedAircraft?.msn}</span>
              </div>
            )}

            {/* User info */}
            {profile && (
              <div className="hidden md:flex items-center gap-3">
                <div className="flex flex-col items-end leading-tight">
                  <span className="text-white text-xs font-semibold leading-none">{profile?.username}</span>
                  <span className="text-white/60 text-[10px] leading-none mt-0.5">{profile?.employeeId}</span>
                </div>
                <Link
                  href="/profile"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 hover:text-white transition-colors border border-white/20 hover:border-white/40 text-xs font-medium"
                  title="My Profile"
                >
                  <User size={13} />
                  <span>Profile</span>
                </Link>
              </div>
            )}

            {/* Logout */}
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 text-white/70 hover:text-white text-xs font-medium px-2.5 py-1.5 rounded-lg hover:bg-white/10 transition-colors border border-white/20 hover:border-white/40"
              title="Sign out"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>
    </>
  );
}