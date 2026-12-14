'use client';

import React, { useState, useEffect } from 'react';
import { X, Delete, Lock } from 'lucide-react';

// Admin PIN — change this value to set your own PIN
const ADMIN_PIN = '1234';

interface PinModalProps {
  onSuccess: () => void;
  onClose: () => void;
}

export default function PinModal({ onSuccess, onClose }: PinModalProps) {
  const [entered, setEntered] = useState('');
  const [shake, setShake] = useState(false);
  const [error, setError] = useState(false);

  const handleDigit = (d: string) => {
    if (entered.length >= 6) return;
    const next = entered + d;
    setEntered(next);
    setError(false);
    if (next.length === ADMIN_PIN.length) {
      if (next === ADMIN_PIN) {
        onSuccess();
      } else {
        setShake(true);
        setError(true);
        setTimeout(() => {
          setEntered('');
          setShake(false);
        }, 600);
      }
    }
  };

  const handleDelete = () => {
    setEntered((p) => p.slice(0, -1));
    setError(false);
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') handleDigit(e.key);
      else if (e.key === 'Backspace') handleDelete();
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-72 p-6 relative">
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X size={16} />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center mb-5">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center mb-2">
            <Lock size={18} className="text-primary" />
          </div>
          <h2 className="text-base font-bold text-foreground">Admin Access</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Enter your PIN to edit zones</p>
        </div>

        {/* PIN dots */}
        <div className={`flex justify-center gap-3 mb-5 ${shake ? 'animate-[shake_0.5s_ease-in-out]' : ''}`}>
          {Array.from({ length: ADMIN_PIN.length }).map((_, i) => (
            <div
              key={i}
              className={`w-3 h-3 rounded-full border-2 transition-all duration-150 ${
                i < entered.length
                  ? error
                    ? 'bg-destructive border-destructive' :'bg-primary border-primary' :'bg-transparent border-border'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs text-destructive mb-3 font-medium">Incorrect PIN</p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2">
          {digits.map((d, i) => {
            if (d === '') return <div key={i} />;
            if (d === 'del') {
              return (
                <button
                  key={i}
                  onClick={handleDelete}
                  className="h-12 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Delete size={16} />
                </button>
              );
            }
            return (
              <button
                key={i}
                onClick={() => handleDigit(d)}
                className="h-12 rounded-xl bg-muted hover:bg-primary hover:text-primary-foreground font-bold text-lg text-foreground transition-all duration-100 active:scale-95"
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>

      <style jsx>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
      `}</style>
    </div>
  );
}
