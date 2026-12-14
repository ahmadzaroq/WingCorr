'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';

const SESSION_KEY = 'wingcorr_admin_mode';

interface AdminContextValue {
  isAdmin: boolean;
  setIsAdmin: (value: boolean) => void;
  showPinModal: boolean;
  setShowPinModal: (value: boolean) => void;
  enterAdmin: () => void;
  exitAdmin: () => void;
}

const AdminContext = createContext<AdminContextValue>({
  isAdmin: false,
  setIsAdmin: () => {},
  showPinModal: false,
  setShowPinModal: () => {},
  enterAdmin: () => {},
  exitAdmin: () => {},
});

export const useAdmin = () => useContext(AdminContext);

export const AdminProvider = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin: isAuthAdmin, sessionReady } = useAuth();
  const [adminModeState, setAdminModeState] = useState(false);
  const [showPinModal, setShowPinModalState] = useState(false);

  // Restore admin mode from sessionStorage on mount
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (stored === 'true') {
        setAdminModeState(true);
      }
    } catch {
      // sessionStorage not available
    }
  }, []);

  // Once the session is confirmed, drop any admin mode flag for non-admin accounts (technicians)
  useEffect(() => {
    if (!sessionReady) return;
    if (!isAuthAdmin) {
      setAdminModeState(false);
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // sessionStorage not available
      }
    }
  }, [sessionReady, isAuthAdmin]);

  // Technicians can never be in admin mode
  const isAdmin = isAuthAdmin && adminModeState;

  const setIsAdmin = (value: boolean) => {
    const next = value && isAuthAdmin;
    setAdminModeState(next);
    try {
      if (next) {
        sessionStorage.setItem(SESSION_KEY, 'true');
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // sessionStorage not available
    }
  };

  const setShowPinModal = (value: boolean) => {
    setShowPinModalState(value && isAuthAdmin);
  };

  const enterAdmin = () => {
    setIsAdmin(true);
    setShowPinModalState(false);
  };

  const exitAdmin = () => {
    setIsAdmin(false);
  };

  return (
    <AdminContext.Provider value={{ isAdmin, setIsAdmin, showPinModal, setShowPinModal, enterAdmin, exitAdmin }}>
      {children}
    </AdminContext.Provider>
  );
};
