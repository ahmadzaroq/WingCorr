'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, User, Lock } from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import { useAuth } from '@/contexts/AuthContext';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, user } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  // If a session already exists, redirect away — but never block render waiting for this
  useEffect(() => {
    if (user) {
      router.replace('/hub');
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('Please enter your username and password.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await signIn(username.trim(), password);
      // Trigger blur-fade transition before navigating
      setTransitioning(true);
      setTimeout(() => {
        router.replace('/hub');
      }, 480);
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please try again.');
      setIsLoading(false);
    }
  };

  return (
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{
        background:
          'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)',
        transition: transitioning ? 'filter 0.45s ease, opacity 0.45s ease' : undefined,
        filter: transitioning ? 'blur(12px)' : undefined,
        opacity: transitioning ? 0 : 1,
      }}
    >
      {/* Atmospheric depth layers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Upper sky depth */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 120% 60% at 50% 0%, rgba(10,22,40,0.6) 0%, transparent 70%)'
        }} />
        {/* Horizon glow */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 100% 40% at 50% 100%, rgba(200,80,20,0.35) 0%, rgba(180,100,40,0.2) 30%, transparent 70%)'
        }} />
        {/* Warm sun bloom */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 60% 50% at 15% 85%, rgba(255,160,40,0.2) 0%, rgba(220,100,20,0.1) 40%, transparent 70%)'
        }} />
        {/* Cloud layer 1 — soft upper band */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 200% 20% at 50% 62%, rgba(255,255,255,0.04) 0%, transparent 100%)'
        }} />
        {/* Cloud layer 2 — mid horizon */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 180% 15% at 30% 72%, rgba(255,255,255,0.05) 0%, transparent 100%)'
        }} />
        {/* Cloud layer 3 — lower warm clouds */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 160% 18% at 70% 80%, rgba(255,200,120,0.06) 0%, transparent 100%)'
        }} />
        {/* Subtle vignette */}
        <div className="absolute inset-0" style={{
          background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(5,10,20,0.4) 100%)'
        }} />
      </div>

      {/* Header */}
      <header className="w-full bg-[#071020]/80 backdrop-blur-sm border-b border-white/10 shadow-sm shrink-0 relative z-10">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-3">
          <AppLogo size={32} />
          <div className="flex flex-col leading-tight">
            <span className="font-bold text-white text-base tracking-tight leading-none">StructCorr</span>
            <span className="text-white/70 text-xs leading-none mt-0.5">Embraer E190 · Structural Corrosion Limits</span>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center px-4 py-12 relative z-10">
        <div className="w-full max-w-sm">
          {/* Logo block */}
          <div className="flex flex-col items-center mb-8">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg mb-4"
              style={{ backgroundColor: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)' }}
            >
              <AppLogo size={36} />
            </div>
            <h1 className="text-2xl font-bold text-white leading-tight">Welcome back</h1>
            <p className="text-white/60 text-sm mt-1 text-center">Sign in with your technician credentials</p>
          </div>

          {/* Form card */}
          <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl shadow-xl p-6">
            <form onSubmit={handleSubmit} noValidate>
              {error && (
                <div className="mb-4 flex items-center gap-2.5 bg-red-500/20 border border-red-400/40 rounded-lg px-4 py-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-400 shrink-0" />
                  <p className="text-sm text-red-200 font-medium">{error}</p>
                </div>
              )}

              {/* Username */}
              <div className="mb-4">
                <label htmlFor="username" className="block text-sm font-semibold text-white/90 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-lg pl-9 pr-4 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/40 transition-all duration-150"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="mb-6">
                <label htmlFor="password" className="block text-sm font-semibold text-white/90 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-lg pl-9 pr-11 py-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/40 transition-all duration-150"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white/80 transition-colors p-1"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || transitioning}
                className="w-full bg-white/20 hover:bg-white/30 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold text-sm py-3.5 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 border border-white/30 hover:border-white/50 backdrop-blur-sm"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  'Sign In'
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-white/40 mt-6">
            Contact your administrator if you need access
          </p>
        </div>
      </main>
    </div>
  );
}
