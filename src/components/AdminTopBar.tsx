'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { LogOut, Shield, User } from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

export default function AdminTopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  const [transitioning, setTransitioning] = useState(false);

  const handleExit = () => {
    if (pathname === '/admin-parts' || pathname === '/admin-documents') {
      let lastSide = 'LH';
      if (typeof window !== 'undefined') {
        const saved = sessionStorage.getItem('wing_selected_side');
        if (saved === 'LH' || saved === 'RH') {
          lastSide = saved;
        }
      }
      router?.push(`/visual-reference?side=${lastSide}`);
    } else {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('wingcorr_admin_mode');
      }
      toast?.success('Exited admin mode');
      router?.push('/visual-reference');
    }
  };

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
          <Link href="/" className="flex items-center gap-3">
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

          <div className="flex items-center gap-3">
            {pathname !== '/admin-parts' && pathname !== '/admin-documents' && (
              <div className="hidden sm:flex items-center gap-1.5 bg-amber-400/20 border border-amber-400/40 text-amber-200 rounded-full px-3 py-1 text-xs font-semibold tracking-wide">
                <Shield size={12} />
                ADMIN MODE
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
            <button
              onClick={handleExit}
              className="flex items-center gap-1.5 text-white/80 hover:text-white text-sm font-medium transition-all duration-150 px-3 py-1.5 rounded-md hover:bg-white/10 active:scale-95"
            >
              <LogOut size={15} />
              <span>
                {pathname === '/admin-parts' ?'Exit Parts Management'
                  : pathname === '/admin-documents' ?'Exit Documents' :'Exit Admin'}
              </span>
            </button>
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