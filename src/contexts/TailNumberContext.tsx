'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';

export type WingSide = 'LH' | 'RH';

export interface AircraftInfo {
  tailNumber: string;
  msn: string;
}

interface TailNumberContextValue {
  selectedAircraft: AircraftInfo | null;
  setSelectedAircraft: (aircraft: AircraftInfo | null) => void;
  selectedSide: WingSide;
  setSelectedSide: (side: WingSide) => void;
  aircraftList: AircraftInfo[];
  loadingAircraft: boolean;
  getPartNumber: (tailNumber: string, side: WingSide, wingSection: string, sparLocation?: string) => Promise<string | null>;
}

const TailNumberContext = createContext<TailNumberContextValue | null>(null);

const SESSION_KEY = 'wingcorr_selected_aircraft';
const SESSION_SIDE_KEY = 'wingcorr_selected_side';
const AIRCRAFT_LIST_CACHE_KEY = 'wingcorr_aircraft_list';

export function TailNumberProvider({ children }: { children: React.ReactNode }) {
  const [selectedAircraft, setSelectedAircraftState] = useState<AircraftInfo | null>(null);
  const [selectedSide, setSelectedSideState] = useState<WingSide>('LH');
  const [aircraftList, setAircraftList] = useState<AircraftInfo[]>([]);
  const [loadingAircraft, setLoadingAircraft] = useState(true);
  const aircraftLoadedRef = useRef(false);

  // Restore from sessionStorage on mount
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (stored) {
        setSelectedAircraftState(JSON.parse(stored));
      }
      const storedSide = sessionStorage.getItem(SESSION_SIDE_KEY) as WingSide | null;
      if (storedSide === 'LH' || storedSide === 'RH') {
        setSelectedSideState(storedSide);
      }
      // Restore cached aircraft list immediately so the UI doesn't flash empty
      const cachedList = sessionStorage.getItem(AIRCRAFT_LIST_CACHE_KEY);
      if (cachedList) {
        const parsed = JSON.parse(cachedList) as AircraftInfo[];
        if (parsed.length > 0) {
          setAircraftList(parsed);
          aircraftLoadedRef.current = true;
          setLoadingAircraft(false);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Fetch aircraft list — wait for an authenticated session first
  useEffect(() => {
    const supabase = createClient();

    const fetchAircraft = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        // No session yet — keep loading state, the auth listener will trigger a re-fetch
        return;
      }
      const { data, error } = await supabase
        .from('aircraft')
        .select('tail_number, msn')
        .order('tail_number', { ascending: true });
      if (!error && data) {
        const list = data.map((row) => ({ tailNumber: row.tail_number, msn: row.msn }));
        setAircraftList(list);
        aircraftLoadedRef.current = true;
        // Cache the list in sessionStorage so it survives re-mounts and tab switches
        try {
          sessionStorage.setItem(AIRCRAFT_LIST_CACHE_KEY, JSON.stringify(list));
        } catch {}
      }
      setLoadingAircraft(false);
    };

    fetchAircraft();

    // Re-fetch on auth state changes — but skip TOKEN_REFRESHED to avoid
    // unnecessary re-fetches every time the browser regains focus
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') {
        // Session refreshed — data is still valid, no need to re-fetch
        return;
      }
      if (session) {
        // Only re-fetch on actual sign-in or if list was never loaded
        if (event === 'SIGNED_IN' || !aircraftLoadedRef.current) {
          fetchAircraft();
        }
      } else if (event === 'SIGNED_OUT') {
        // Only clear on explicit sign-out
        aircraftLoadedRef.current = false;
        setAircraftList([]);
        setLoadingAircraft(false);
        try {
          sessionStorage.removeItem(AIRCRAFT_LIST_CACHE_KEY);
        } catch {}
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const setSelectedAircraft = useCallback((aircraft: AircraftInfo | null) => {
    setSelectedAircraftState(aircraft);
    try {
      if (aircraft) {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(aircraft));
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, []);

  const setSelectedSide = useCallback((side: WingSide) => {
    setSelectedSideState(side);
    try {
      sessionStorage.setItem(SESSION_SIDE_KEY, side);
    } catch {
      // ignore
    }
  }, []);

  const getPartNumber = useCallback(
    async (tailNumber: string, side: WingSide, wingSection: string, sparLocation?: string): Promise<string | null> => {
      if (!tailNumber || !side || !wingSection) return null;

      let msn: string | null = null;
      if (selectedAircraft && selectedAircraft.tailNumber === tailNumber) {
        msn = selectedAircraft.msn;
      } else {
        const found = aircraftList.find((a) => a.tailNumber === tailNumber);
        msn = found?.msn ?? null;
      }
      if (!msn) return null;

      const msnInt = parseInt(msn, 10);
      if (isNaN(msnInt)) return null;

      const supabase = createClient();

      const isReinforcementPlate = wingSection.toLowerCase() === 'reinforcement plate';

      let query = supabase
        .from('aircraft_parts')
        .select('part_number, revision')
        .lte('msn_from', msnInt)
        .gte('msn_to', msnInt)
        .eq('side', side)
        .ilike('wing_section', wingSection);

      if (isReinforcementPlate && sparLocation) {
        query = query.ilike('spar_location', sparLocation);
      } else if (!isReinforcementPlate) {
        query = query.is('spar_location', null);
      }

      const { data, error } = await query.single();

      if (error || !data) return null;
      const pn = data.part_number as string;
      const rev = data.revision as string | null;
      return `${pn} / ${rev ?? '-'}`;
    },
    [aircraftList, selectedAircraft]
  );

  return (
    <TailNumberContext.Provider
      value={{
        selectedAircraft,
        setSelectedAircraft,
        selectedSide,
        setSelectedSide,
        aircraftList,
        loadingAircraft,
        getPartNumber,
      }}
    >
      {children}
    </TailNumberContext.Provider>
  );
}

export function useTailNumber() {
  const ctx = useContext(TailNumberContext);
  if (!ctx) throw new Error('useTailNumber must be used within TailNumberProvider');
  return ctx;
}
