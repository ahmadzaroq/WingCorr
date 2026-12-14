import React from 'react';
import type { Metadata, Viewport } from 'next';
import '../styles/tailwind.css';
import { Toaster } from 'sonner';
import { TailNumberProvider } from '@/contexts/TailNumberContext';
import { AdminProvider } from '@/contexts/AdminContext';
import { EvaluationCartProvider } from '@/contexts/EvaluationCartContext';
import { AuthProvider } from '@/contexts/AuthContext';
import AuthGate from '@/components/AuthGate';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'WingCorr — E190 Wing Corrosion Limits Reference',
  description:
    'WingCorr gives Embraer E190 maintenance technicians instant access to wing surface corrosion limits, nominal thickness values, and document references by structural location.',
  icons: {
    icon: [{ url: '/favicon.ico', type: 'image/x-icon' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap"
        />
        <style>{`:root{--font-dm-sans:'DM Sans'}`}</style>

        <script type="module" async src="https://static.rocket.new/rocket-web.js?_cfg=https%3A%2F%2Fwingcorr8978back.builtwithrocket.new&_be=https%3A%2F%2Fappanalytics.rocket.new&_v=0.1.21" />
        <script type="module" defer src="https://static.rocket.new/rocket-shot.js?v=0.0.3" /></head>
      <body style={{ fontFamily: "'DM Sans', sans-serif" }}>
        <AuthProvider>
          <TailNumberProvider>
            <AdminProvider>
              <EvaluationCartProvider>
                <AuthGate>
                  {children}
                </AuthGate>
              </EvaluationCartProvider>
            </AdminProvider>
          </TailNumberProvider>
        </AuthProvider>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              fontFamily: 'var(--font-dm-sans)',
              fontSize: '14px',
            },
          }}
        />
      </body>
    </html>
  );
}