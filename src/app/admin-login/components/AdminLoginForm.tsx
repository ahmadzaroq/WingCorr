'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';

interface LoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

// BACKEND INTEGRATION POINT: Replace mock credentials check with
// POST /api/auth/login and handle JWT/session response
const MOCK_CREDENTIALS = {
  email: 'admin@wingcorr.aero',
  password: 'WC-E190-Admin#2026',
};

export default function AdminLoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedField, setCopiedField] = useState<'email' | 'password' | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues>({
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  const handleCopy = async (field: 'email' | 'password') => {
    const val = field === 'email' ? MOCK_CREDENTIALS.email : MOCK_CREDENTIALS.password;
    await navigator.clipboard.writeText(val);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleUseCredentials = () => {
    setValue('email', MOCK_CREDENTIALS.email);
    setValue('password', MOCK_CREDENTIALS.password);
  };

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    // Simulate network delay
    await new Promise((resolve) => setTimeout(resolve, 900));

    if (
      data.email === MOCK_CREDENTIALS.email &&
      data.password === MOCK_CREDENTIALS.password
    ) {
      // BACKEND INTEGRATION POINT: Store auth token from API response
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('wingcorr_admin_auth', 'true');
      }
      toast.success('Signed in successfully — welcome, Admin');
      router.push('/admin-data-entry');
    } else {
      setIsLoading(false);
      setError('root', {
        message: 'Invalid credentials — use the demo account below to sign in',
      });
    }
  };

  return (
    <div className="bg-card rounded-xl shadow-card border border-border p-6 md:p-8">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Root error */}
        {errors.root && (
          <div className="mb-5 flex items-center gap-2.5 bg-danger-bg border border-red-200 rounded-lg px-4 py-3">
            <div className="w-1.5 h-1.5 rounded-full bg-danger shrink-0" />
            <p className="text-sm text-danger font-medium">{errors.root.message}</p>
          </div>
        )}

        {/* Email */}
        <div className="mb-5">
          <label htmlFor="login-email" className="block text-sm font-600 text-foreground mb-1.5">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="admin@wingcorr.aero"
            className="w-full bg-background border border-border rounded-md px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150"
            {...register('email', {
              required: 'Email address is required',
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: 'Enter a valid email address',
              },
            })}
          />
          {errors.email && (
            <p className="mt-1.5 text-xs text-danger">{errors.email.message}</p>
          )}
        </div>

        {/* Password */}
        <div className="mb-5">
          <label htmlFor="login-password" className="block text-sm font-600 text-foreground mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="w-full bg-background border border-border rounded-md px-4 py-3 pr-11 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150"
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 6, message: 'Password must be at least 6 characters' },
              })}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors duration-150 p-1"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1.5 text-xs text-danger">{errors.password.message}</p>
          )}
        </div>

        {/* Remember me */}
        <div className="flex items-center gap-2 mb-6">
          <input
            id="remember-me"
            type="checkbox"
            className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
            {...register('rememberMe')}
          />
          <label htmlFor="remember-me" className="text-sm text-muted-foreground cursor-pointer">
            Keep me signed in on this device
          </label>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-primary hover:bg-primary/90 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100 text-primary-foreground font-semibold text-sm py-3.5 rounded-lg transition-all duration-150 flex items-center justify-center gap-2"
          style={{ minHeight: '48px' }}
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Signing in…
            </>
          ) : (
            'Sign in to Admin'
          )}
        </button>
      </form>

      {/* Demo credentials box */}
      <div className="mt-6 border-t border-border pt-5">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
          Demo Credentials
        </p>
        <div className="bg-muted rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground mb-0.5">Email</p>
              <p className="text-sm font-mono font-medium text-foreground truncate">
                {MOCK_CREDENTIALS.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('email')}
              className="shrink-0 p-1.5 rounded-md hover:bg-border transition-colors duration-150 text-muted-foreground hover:text-foreground"
              aria-label="Copy email"
            >
              {copiedField === 'email' ? (
                <Check size={14} className="text-success" />
              ) : (
                <Copy size={14} />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground mb-0.5">Password</p>
              <p className="text-sm font-mono font-medium text-foreground truncate">
                {MOCK_CREDENTIALS.password}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('password')}
              className="shrink-0 p-1.5 rounded-md hover:bg-border transition-colors duration-150 text-muted-foreground hover:text-foreground"
              aria-label="Copy password"
            >
              {copiedField === 'password' ? (
                <Check size={14} className="text-success" />
              ) : (
                <Copy size={14} />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleUseCredentials}
            className="w-full mt-1 text-xs font-semibold text-primary hover:text-primary/80 transition-colors duration-150 py-1.5 rounded-md hover:bg-primary/5 border border-primary/20 hover:border-primary/40"
          >
            Autofill credentials
          </button>
        </div>
      </div>
    </div>
  );
}