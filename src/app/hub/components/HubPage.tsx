'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import AppLogo from '@/components/ui/AppLogo';
import { Plane, ChevronDown, X, CheckCircle, ChevronRight, LogOut, Users, User } from 'lucide-react';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { useAuth } from '@/contexts/AuthContext';
import UserManagement from './UserManagement';

// ── Icons ──────────────────────────────────────────────────────────────────

const WingIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <path d="M8 40 L56 20 L52 28 L16 44 Z" fill="currentColor" opacity="0.9" />
    <path d="M8 40 L56 20 L54 24 L12 42 Z" fill="currentColor" opacity="0.4" />
    <circle cx="10" cy="40" r="3" fill="currentColor" opacity="0.6" />
  </svg>
);

const FuselageIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <ellipse cx="32" cy="32" rx="24" ry="10" fill="currentColor" opacity="0.15" />
    <rect x="8" y="28" width="48" height="8" rx="4" fill="currentColor" opacity="0.9" />
    <ellipse cx="56" cy="32" rx="4" ry="4" fill="currentColor" opacity="0.6" />
    <ellipse cx="8" cy="32" rx="3" ry="3" fill="currentColor" opacity="0.4" />
  </svg>
);

const TailIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <path d="M32 48 L32 20 L48 12 L44 20 L36 24 L36 48 Z" fill="currentColor" opacity="0.9" />
    <path d="M32 36 L16 28 L20 36 L32 40 Z" fill="currentColor" opacity="0.7" />
    <circle cx="32" cy="48" r="3" fill="currentColor" opacity="0.5" />
  </svg>
);

const HStabIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <path d="M12 32 L52 32 L44 24 L20 24 Z" fill="currentColor" opacity="0.9" />
    <path d="M12 32 L52 32 L44 40 L20 40 Z" fill="currentColor" opacity="0.4" />
    <rect x="29" y="20" width="6" height="24" rx="2" fill="currentColor" opacity="0.6" />
  </svg>
);

const DoorIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <rect x="16" y="12" width="32" height="44" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="2" />
    <rect x="18" y="14" width="28" height="40" rx="2" fill="currentColor" opacity="0.08" />
    <circle cx="40" cy="36" r="2.5" fill="currentColor" opacity="0.8" />
    <line x1="32" y1="14" x2="32" y2="54" stroke="currentColor" strokeWidth="1.5" opacity="0.3" />
  </svg>
);

const NacelleIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <ellipse cx="32" cy="32" rx="20" ry="12" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="2" />
    <ellipse cx="32" cy="32" rx="12" ry="7" fill="currentColor" opacity="0.3" />
    <circle cx="32" cy="32" r="4" fill="currentColor" opacity="0.7" />
    <path d="M12 32 Q8 28 10 24" stroke="currentColor" strokeWidth="2" opacity="0.5" fill="none" />
  </svg>
);

const PylonIcon = () => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
    <rect x="26" y="8" width="12" height="36" rx="3" fill="currentColor" opacity="0.9" />
    <path d="M20 44 L44 44 L40 56 L24 56 Z" fill="currentColor" opacity="0.5" />
    <rect x="14" y="20" width="36" height="6" rx="2" fill="currentColor" opacity="0.3" />
  </svg>
);

interface SectionCard {
  id: string;
  label: string;
  sublabel: string;
  description: string;
  href: string;
  available: boolean;
  badge: string;
  accentColor: string;
  bgPattern: string;
  icon: React.ReactNode;
}

const sections: SectionCard[] = [
  {
    id: 'wing',
    label: 'Wings',
    sublabel: 'WingCorr',
    description: 'Corrosion limits for wing surface structures — spar, rib, and reinforcement plate locations.',
    href: '/visual-reference',
    available: true,
    badge: 'Active',
    accentColor: '#0A2E5C',
    bgPattern: 'from-[#0A2E5C]/8 to-[#0A2E5C]/3',
    icon: <WingIcon />,
  },
  {
    id: 'fuselage',
    label: 'Fuselage',
    sublabel: 'FuseCorr',
    description: 'Corrosion limits for fuselage frames, stringers, and skin panels.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <FuselageIcon />,
  },
  {
    id: 'tail',
    label: 'Tail',
    sublabel: 'TailCorr',
    description: 'Vertical stabiliser surface corrosion limits and structural references.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <TailIcon />,
  },
  {
    id: 'hstab',
    label: 'Horizontal Stabiliser',
    sublabel: 'HStabCorr',
    description: 'Horizontal stabiliser surface and structural corrosion limits.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <HStabIcon />,
  },
  {
    id: 'doors',
    label: 'Doors',
    sublabel: 'DoorCorr',
    description: 'Door surround structure, sill, and hinge area corrosion limits.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <DoorIcon />,
  },
  {
    id: 'nacelles',
    label: 'Nacelles',
    sublabel: 'NacelleCorr',
    description: 'Engine nacelle structure and cowling corrosion limits.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <NacelleIcon />,
  },
  {
    id: 'pylons',
    label: 'Pylons',
    sublabel: 'PylonCorr',
    description: 'Engine pylon structural corrosion limits and document references.',
    href: '#',
    available: false,
    badge: 'Coming Soon',
    accentColor: '#5A6A82',
    bgPattern: 'from-[#5A6A82]/6 to-[#5A6A82]/2',
    icon: <PylonIcon />,
  },
];

interface CardRect {
  top: number;
  left: number;
  width: number;
  height: number;
  accentColor: string;
}

export default function HubPage() {
  const router = useRouter();
  const { selectedAircraft, setSelectedAircraft, aircraftList, loadingAircraft } = useTailNumber();
  const { user, profile, loading: authLoading, signOut, isAdmin } = useAuth();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'sections' | 'users'>('sections');
  const [authTimedOut, setAuthTimedOut] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  // Zoom-to-fill animation state
  const [zoomRect, setZoomRect] = useState<CardRect | null>(null);
  const [zoomPhase, setZoomPhase] = useState<'idle' | 'expanding' | 'collapsing'>('idle');
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Auth guard — only redirect once we know for sure there's no user
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  // Safety timeout: if auth takes more than 3 seconds, stop waiting
  useEffect(() => {
    if (!authLoading) return;
    const timer = setTimeout(() => setAuthTimedOut(true), 3000);
    return () => clearTimeout(timer);
  }, [authLoading]);

  // On mount: check if we're returning from a module — play collapse animation
  useEffect(() => {
    const stored = sessionStorage.getItem('hub_zoom_rect');
    if (stored) {
      try {
        const rect: CardRect = JSON.parse(stored);
        sessionStorage.removeItem('hub_zoom_rect');
        // Start from fullscreen, collapse to card rect
        setZoomRect(rect);
        setZoomPhase('collapsing');
      } catch {
        // ignore parse errors
      }
    }
  }, []);

  // After collapse animation completes, reset
  const handleCollapseComplete = useCallback(() => {
    setZoomPhase('idle');
    setZoomRect(null);
  }, []);

  // After expand animation completes, navigate
  const handleExpandComplete = useCallback(() => {
    if (pendingHref) {
      router.push(pendingHref);
    }
  }, [pendingHref, router]);

  const handleCardClick = useCallback(
    (e: React.MouseEvent, section: SectionCard) => {
      e.preventDefault();
      const el = cardRefs.current[section.id];
      if (!el) {
        router.push(section.href);
        return;
      }
      const rect = el.getBoundingClientRect();
      const cardRect: CardRect = {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        accentColor: section.accentColor,
      };
      // Save rect for reverse animation when returning
      sessionStorage.setItem('hub_zoom_rect', JSON.stringify(cardRect));
      if (section.id === 'wing') {
        sessionStorage.removeItem('wing_last_drawing_path');
      }
      setZoomRect(cardRect);
      setPendingHref(section.href);
      setZoomPhase('expanding');
    },
    [router]
  );

  const handleSignOut = async () => {
    setTransitioning(true);
    setTimeout(async () => {
      await signOut();
    }, 480);
  };

  // Show spinner only briefly — if timed out or auth resolved with no user, redirect
  if (authLoading && !authTimedOut) {
    return (
      <div className="h-screen flex items-center justify-center" style={{
        background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)'
      }}>
        <div className="animate-spin w-6 h-6 border-2 border-white/60 border-t-transparent rounded-full" />
      </div>
    );
  }

  // After timeout or loading done — if no user, show nothing (redirect in effect)
  if (!user) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  return (
    <div className="h-screen flex flex-col overflow-hidden relative" style={{
      background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)',
      transition: transitioning ? 'filter 0.45s ease, opacity 0.45s ease' : undefined,
      filter: transitioning ? 'blur(12px)' : undefined,
      opacity: transitioning ? 0 : 1,
    }}>
      {/* Atmospheric depth layers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 120% 60% at 50% 0%, rgba(10,22,40,0.6) 0%, transparent 70%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 100% 40% at 50% 100%, rgba(200,80,20,0.35) 0%, rgba(180,100,40,0.2) 30%, transparent 70%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 60% 50% at 15% 85%, rgba(255,160,40,0.2) 0%, rgba(220,100,20,0.1) 40%, transparent 70%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 200% 20% at 50% 62%, rgba(255,255,255,0.04) 0%, transparent 100%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 180% 15% at 30% 72%, rgba(255,255,255,0.05) 0%, transparent 100%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 160% 18% at 70% 80%, rgba(255,200,120,0.06) 0%, transparent 100%)'
        }} />
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(5,10,20,0.4) 100%)'
        }} />
      </div>

      {/* Header */}
      <header className="w-full bg-[#071020]/80 backdrop-blur-sm border-b border-white/10 shadow-sm shrink-0 relative z-10">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppLogo size={36} />
            <div className="flex flex-col leading-tight">
              <span className="font-sans font-bold text-white text-lg tracking-tight leading-none">StructCorr</span>
              <span className="font-sans text-white/80 text-xs tracking-wide leading-none mt-0.5">
                Embraer E190 · Structural Corrosion Limits
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* User info */}
            {profile && (
              <div className="hidden sm:flex items-center gap-3">
                <div className="flex flex-col items-end leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-white text-sm font-semibold leading-none">{profile.username}</span>
                  </div>
                  <span className="text-white/60 text-xs leading-none mt-0.5">{profile.employeeId}</span>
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

      {/* Main content */}
      <main className="flex-1 min-h-0 w-full max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-6 flex flex-col overflow-y-auto relative z-10">
        {/* Page header */}
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-widest text-white/50 uppercase mb-2">
            Embraer E190 · Structural Inspection Platform
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold leading-tight mb-1" style={{ color: '#E8A020' }}>
                Aircraft Inspection Hub
              </h1>
              <p className="text-white/60 text-sm max-w-xl">
                Select a structural section to access corrosion limits, perform evaluations, and generate maintenance reports.
              </p>
            </div>

            {/* Aircraft selector */}
            <div className="shrink-0 w-full sm:w-72 relative">
              <button
                onClick={() => setDropdownOpen((v) => !v)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium transition-all duration-150 ${
                  selectedAircraft
                    ? 'bg-white/15 border-white/30 text-white hover:bg-white/20' :'bg-white/10 border-white/20 text-white/70 hover:border-white/30 hover:bg-white/15'
                }`}
                aria-label="Select aircraft"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Plane size={16} className={selectedAircraft ? 'text-white shrink-0' : 'text-white/50 shrink-0'} />
                  {selectedAircraft ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-white">{selectedAircraft.tailNumber}</span>
                      <span className="text-xs text-white/60 font-mono">MSN {selectedAircraft.msn}</span>
                    </div>
                  ) : (
                    <span>{loadingAircraft ? 'Loading aircraft…' : '— Select an aircraft —'}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedAircraft && <CheckCircle size={14} className="text-green-400" />}
                  <ChevronDown size={15} className="text-white/50" />
                </div>
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-full bg-[#0d2347]/90 backdrop-blur-md border border-white/20 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/50 uppercase tracking-wide">Select Aircraft</span>
                    <button onClick={() => setDropdownOpen(false)} className="text-white/50 hover:text-white transition-colors" aria-label="Close">
                      <X size={14} />
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {loadingAircraft ? (
                      <div className="px-4 py-6 text-center text-sm text-white/50">Loading aircraft…</div>
                    ) : aircraftList?.length === 0 ? (
                      <div className="px-4 py-6 text-center text-sm text-white/50">No aircraft configured yet.</div>
                    ) : (
                      <>
                        {selectedAircraft && (
                          <button
                            onClick={() => { setSelectedAircraft(null); setDropdownOpen(false); }}
                            className="w-full text-left px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/20 transition-colors border-b border-white/10 flex items-center gap-2"
                          >
                            <X size={13} />
                            Change aircraft
                          </button>
                        )}
                        {aircraftList?.map((ac) => (
                          <button
                            key={ac?.tailNumber}
                            onClick={() => { setSelectedAircraft(ac); setDropdownOpen(false); }}
                            className={`w-full text-left px-4 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                              selectedAircraft?.tailNumber === ac?.tailNumber
                                ? 'bg-white/20 text-white font-semibold' : 'hover:bg-white/10 text-white/80'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Plane size={13} className="text-white/50 shrink-0" />
                              <span className="text-sm font-semibold">{ac?.tailNumber}</span>
                            </div>
                            <span className="text-xs text-white/50 font-mono">MSN {ac?.msn}</span>
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Admin tabs */}
        {isAdmin && (
          <div className="flex items-center gap-1 mb-6 border-b border-white/15">
            <button
              onClick={() => setActiveTab('sections')}
              className={`px-4 py-2.5 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                activeTab === 'sections' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
              }`}
            >
              Sections
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold transition-colors border-b-2 -mb-px ${
                activeTab === 'users' ? 'border-white text-white' : 'border-transparent text-white/50 hover:text-white/80'
              }`}
            >
              <Users size={14} />
              User Management
            </button>
          </div>
        )}

        {/* User Management tab */}
        {isAdmin && activeTab === 'users' ? (
          <UserManagement />
        ) : (
          <>
            {/* No aircraft selected — prompt */}
            {!selectedAircraft && !loadingAircraft && (
              <div className="mb-6 flex items-center gap-3 px-4 py-3.5 bg-amber-500/15 border border-amber-400/30 rounded-xl">
                <Plane size={16} className="text-amber-300 shrink-0" />
                <p className="text-sm text-amber-200 font-medium flex-1">
                  No aircraft selected. Please select an aircraft above to access the inspection modules.
                </p>
              </div>
            )}

            {/* Section label */}
            <div className="flex items-center gap-2 mb-5">
              <span className={`text-sm font-semibold ${selectedAircraft ? 'text-white/90' : 'text-white/50'}`}>
                Select Aircraft Section
              </span>
            </div>

            {/* Section cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-4">
              {sections.map((section) => {
                const isNavigable = section.available && !!selectedAircraft;

                return (
                  <div
                    key={section.id}
                    ref={(el) => { cardRefs.current[section.id] = el; }}
                    onClick={isNavigable ? (e) => handleCardClick(e, section) : undefined}
                    className={`
                      group relative bg-white/8 backdrop-blur-sm border border-white/15 rounded-2xl overflow-hidden
                      flex flex-col transition-all duration-200
                      ${isNavigable
                        ? 'cursor-pointer hover:shadow-lg hover:shadow-black/30 hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/12'
                        : 'cursor-default opacity-50'
                      }
                    `}
                  >
                    <div className="h-1 w-full" style={{ backgroundColor: isNavigable ? section.accentColor : 'rgba(255,255,255,0.15)' }} />
                    <div className={`flex-1 p-4 bg-gradient-to-br ${section.bgPattern}`}>
                      <div className="flex items-start justify-between mb-4">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center p-2"
                          style={{
                            backgroundColor: section.available ? `${section.accentColor}30` : 'rgba(255,255,255,0.08)',
                            color: section.available ? '#ffffff' : 'rgba(255,255,255,0.3)',
                          }}
                        >
                          {section.icon}
                        </div>
                        <span
                          className={`text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full border ${
                            section.available
                              ? 'bg-green-500/20 border-green-400/40 text-green-300' : 'bg-white/5 border-white/15 text-white/40'
                          }`}
                        >
                          {section.badge}
                        </span>
                      </div>
                      <div className="mb-2">
                        <h2 className="text-sm font-bold text-white leading-tight">{section.label}</h2>
                        <p className="text-[10px] font-semibold text-white/50 tracking-wide mt-0.5">{section.sublabel}</p>
                      </div>
                      <p className="text-xs text-white/40 leading-relaxed hidden xl:block">{section.description}</p>
                    </div>
                    <div className={`px-4 py-3 border-t border-white/10 flex items-center justify-between ${isNavigable ? 'bg-white/5' : 'bg-black/10'}`}>
                      {section.available ? (
                        isNavigable ? (
                          <>
                            <span className="text-xs font-semibold text-white/80">Open</span>
                            <ChevronRight size={14} className="text-white/60 transition-transform duration-150 group-hover:translate-x-0.5" />
                          </>
                        ) : (
                          <span className="text-xs text-amber-300/80 font-medium flex items-center gap-1">
                            <Plane size={10} />
                            Select aircraft
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-white/30">Not available</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-10 text-xs text-white/30 text-center">
              StructCorr · Embraer E190 Structural Corrosion Limits Reference · For maintenance use only
            </p>
          </>
        )}
      </main>

      {/* Zoom-to-fill overlay animation */}
      <AnimatePresence>
        {zoomRect && zoomPhase === 'expanding' && (
          <motion.div
            key="zoom-expand"
            className="fixed z-50 pointer-events-none"
            style={{ borderRadius: 16 }}
            initial={{
              top: zoomRect.top,
              left: zoomRect.left,
              width: zoomRect.width,
              height: zoomRect.height,
              backgroundColor: zoomRect.accentColor,
              opacity: 0.85,
            }}
            animate={{
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              borderRadius: 0,
              opacity: 1,
            }}
            transition={{ duration: 0.42, ease: [0.4, 0, 0.2, 1] }}
            onAnimationComplete={handleExpandComplete}
          />
        )}

        {zoomRect && zoomPhase === 'collapsing' && (
          <motion.div
            key="zoom-collapse"
            className="fixed z-50 pointer-events-none"
            style={{ borderRadius: 0 }}
            initial={{
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              backgroundColor: zoomRect.accentColor,
              opacity: 1,
              borderRadius: 0,
            }}
            animate={{
              top: zoomRect.top,
              left: zoomRect.left,
              width: zoomRect.width,
              height: zoomRect.height,
              borderRadius: 16,
              opacity: 0,
            }}
            transition={{ duration: 0.38, ease: [0.4, 0, 0.2, 1] }}
            onAnimationComplete={handleCollapseComplete}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
