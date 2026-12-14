'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useTailNumber } from './TailNumberContext';
import { useAuth } from './AuthContext';

export interface CartEntry {
  id: string; // local temp id
  dbId?: string; // supabase row id after save
  corrosionId: string;
  hotspotLabel: string;
  zoneLabel?: string;
  zoneKey?: string;
  wingSection?: string;
  stringer?: string;
  rib?: string;
  nominalThickness: number;
  reductionLimit: number;
  measuredThickness: number;
  note?: string;
  documentRevision?: string;
  withinLimits: boolean;
  wingside: string;
  sparLocation?: string;
  hotzoneId?: string;
  raiseToEngineering?: boolean;
  hotzoneNotes?: string;
}

interface EvaluationCartContextValue {
  cartEntries: CartEntry[];
  addEntry: (entry: Omit<CartEntry, 'id'>) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  clearCart: () => Promise<void>;
  loadCartForMsn: (msn: string) => Promise<void>;
  loading: boolean;
  // Admin: view another user's cart
  viewingUserId: string | null;
  setViewingUserId: (id: string | null) => void;
  viewingUserEntries: CartEntry[];
  loadingViewingUser: boolean;
}

const EvaluationCartContext = createContext<EvaluationCartContextValue | null>(null);

let localIdCounter = 0;
function nextLocalId() {
  localIdCounter += 1;
  return `local-${localIdCounter}`;
}

// sessionStorage cache helpers for cart data
const CART_CACHE_PREFIX = 'wingcorr_cart_';

function getCachedCart(msn: string, userId: string): CartEntry[] | null {
  try {
    const key = `${CART_CACHE_PREFIX}${msn}_${userId}`;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as CartEntry[];
  } catch {
    return null;
  }
}

function setCachedCart(msn: string, userId: string, entries: CartEntry[]): void {
  try {
    const key = `${CART_CACHE_PREFIX}${msn}_${userId}`;
    sessionStorage.setItem(key, JSON.stringify(entries));
  } catch {}
}

function clearCachedCart(msn: string, userId: string): void {
  try {
    const key = `${CART_CACHE_PREFIX}${msn}_${userId}`;
    sessionStorage.removeItem(key);
  } catch {}
}

export function EvaluationCartProvider({ children }: { children: React.ReactNode }) {
  const [cartEntries, setCartEntries] = useState<CartEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [viewingUserEntries, setViewingUserEntries] = useState<CartEntry[]>([]);
  const [loadingViewingUser, setLoadingViewingUser] = useState(false);
  const { selectedAircraft, selectedSide } = useTailNumber();
  const { user } = useAuth();

  // Track whether we've already loaded the cart for the current msn+user combination
  // Use a ref so token refreshes (same msn + same user.id) don't re-trigger
  const cartLoadedRef = useRef<string | null>(null);

  const enrichWithHotzones = async (entries: CartEntry[], supabase: any): Promise<CartEntry[]> => {
    const zoneKeys = [...new Set(entries.filter((e) => e.zoneKey).map((e) => e.zoneKey as string))];

    let enrichedEntries = entries;

    if (zoneKeys.length > 0) {
      const { data: hotzoneData } = await supabase
        .from('zone_hotzones')
        .select('zone_key, label, note, side, spar_location, hotzone_notes')
        .in('zone_key', zoneKeys);

      if (hotzoneData && hotzoneData.length > 0) {
        const hzMap: Record<string, { note: string | null; side: string | null; spar_location: string | null; hotzone_notes: string | null }> = {};
        hotzoneData.forEach((hz: any) => {
          hzMap[`${hz.zone_key}::${hz.label}`] = { note: hz.note ?? null, side: hz.side ?? null, spar_location: hz.spar_location ?? null, hotzone_notes: hz.hotzone_notes ?? null };
        });

        enrichedEntries = entries.map((entry) => {
          if (entry.zoneKey && entry.hotspotLabel) {
            const key = `${entry.zoneKey}::${entry.hotspotLabel}`;
            if (key in hzMap) {
              return {
                ...entry,
                note: hzMap[key].note ?? entry.note,
                wingside: hzMap[key].side ?? entry.wingside,
                sparLocation: hzMap[key].spar_location ?? entry.sparLocation,
                hotzoneNotes: hzMap[key].hotzone_notes ?? undefined,
              };
            }
          }
          return entry;
        });
      }
    }

    // Resolve the latest document revision live so cart entries always follow it
    const docNumbers = [...new Set(enrichedEntries.map((e) => e.note?.trim()).filter(Boolean) as string[])];
    if (docNumbers.length === 0) return enrichedEntries;

    const { data: docData } = await supabase
      .from('documents')
      .select('document_number, revision')
      .in('document_number', docNumbers);

    const docMap: Record<string, string | null> = {};
    (docData ?? []).forEach((d: any) => {
      docMap[d.document_number] = d.revision ?? null;
    });

    return enrichedEntries.map((entry) => {
      const num = entry.note?.trim();
      if (!num) return entry;
      return { ...entry, documentRevision: docMap[num] ?? undefined };
    });
  };

  const loadCartForMsn = useCallback(async (msn: string) => {
    if (!msn) return;
    const supabase = createClient();
    // Always resolve user ID directly from session — never rely on user state
    // which may still be null during initial auth hydration
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id ?? user?.id;
    if (!userId) return;

    // Show cached data immediately while fetching in background
    const cached = getCachedCart(msn, userId);
    if (cached && cached.length > 0) {
      setCartEntries(cached);
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('evaluation_cart')
        .select('*')
        .eq('msn', msn)
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('loadCartForMsn error:', (error as any).message, (error as any).code);
      }

      if (!error && data) {
        const entries: CartEntry[] = data.map((row: any) => ({
          id: nextLocalId(),
          dbId: row.id,
          corrosionId: row.corrosion_id,
          hotspotLabel: row.hotspot_label,
          zoneLabel: row.zone_label,
          zoneKey: row.zone_key,
          wingSection: row.wing_section,
          stringer: row.stringer,
          rib: row.rib,
          nominalThickness: Number(row.nominal_thickness),
          reductionLimit: Number(row.reduction_limit),
          measuredThickness: Number(row.measured_thickness),
          note: row.note,
          withinLimits: row.within_limits ?? false,
          wingside: row.wing_side ?? 'RH',
          hotzoneId: row.hotzone_id ?? undefined,
          raiseToEngineering: row.raise_to_engineering ?? false,
        }));
        const enriched = await enrichWithHotzones(entries, supabase);
        setCartEntries(enriched);
        // Cache the freshly loaded data
        setCachedCart(msn, userId, enriched);
      }
    } catch (err: any) {
      console.error('loadCartForMsn exception:', err?.message ?? err);
    } finally {
      setLoading(false);
    }
  // user?.id is intentionally omitted — we always read from session directly
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load viewing user's cart (admin only)
  useEffect(() => {
    if (!viewingUserId || !selectedAircraft?.msn) {
      setViewingUserEntries([]);
      return;
    }
    setLoadingViewingUser(true);
    const supabase = createClient();
    supabase
      .from('evaluation_cart')
      .select('*')
      .eq('msn', selectedAircraft.msn)
      .eq('user_id', viewingUserId)
      .order('created_at', { ascending: true })
      .then(async ({ data, error }: any) => {
        if (!error && data) {
          const entries: CartEntry[] = data.map((row: any) => ({
            id: nextLocalId(),
            dbId: row.id,
            corrosionId: row.corrosion_id,
            hotspotLabel: row.hotspot_label,
            zoneLabel: row.zone_label,
            zoneKey: row.zone_key,
            wingSection: row.wing_section,
            stringer: row.stringer,
            rib: row.rib,
            nominalThickness: Number(row.nominal_thickness),
            reductionLimit: Number(row.reduction_limit),
            measuredThickness: Number(row.measured_thickness),
            note: row.note,
            withinLimits: row.within_limits ?? false,
            wingside: row.wing_side ?? 'RH',
            hotzoneId: row.hotzone_id ?? undefined,
            raiseToEngineering: row.raise_to_engineering ?? false,
          }));
          const enriched = await enrichWithHotzones(entries, supabase);
          setViewingUserEntries(enriched);
        }
        setLoadingViewingUser(false);
      });
  }, [viewingUserId, selectedAircraft?.msn]);

  const loadCartForMsnRef = useRef(loadCartForMsn);
  useEffect(() => {
    loadCartForMsnRef.current = loadCartForMsn;
  }, [loadCartForMsn]);

  // Auto-load cart whenever the selected aircraft or user changes.
  // Guard with a ref so token refreshes (same msn + same user.id) don't re-trigger.
  useEffect(() => {
    if (selectedAircraft?.msn && user?.id) {
      const key = `${selectedAircraft.msn}::${user.id}`;
      if (cartLoadedRef.current !== key) {
        cartLoadedRef.current = key;
        loadCartForMsnRef.current(selectedAircraft.msn);
      }
    } else if (!user?.id) {
      // Only clear cart entries when there is truly no user (actual sign-out)
      // Don't clear on token refresh or temporary auth state flicker
      cartLoadedRef.current = null;
      // Don't immediately clear entries — wait for explicit sign-out signal
    }
  }, [selectedAircraft?.msn, user?.id]);

  const addEntry = useCallback(async (entry: Omit<CartEntry, 'id'>) => {
    if (!user) return;
    const localId = nextLocalId();
    const optimistic: CartEntry = { ...entry, id: localId };
    setCartEntries((prev) => {
      const updated = [...prev, optimistic];
      if (selectedAircraft?.msn) {
        setCachedCart(selectedAircraft.msn, user.id, updated);
      }
      return updated;
    });

    if (!selectedAircraft) return;

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('evaluation_cart')
        .insert({
          msn: selectedAircraft.msn,
          tail_number: selectedAircraft.tailNumber,
          wing_side: selectedSide,
          corrosion_id: entry.corrosionId,
          hotspot_label: entry.hotspotLabel,
          zone_label: entry.zoneLabel ?? null,
          zone_key: entry.zoneKey ?? null,
          wing_section: entry.wingSection ?? null,
          stringer: entry.stringer ?? null,
          rib: entry.rib ?? null,
          nominal_thickness: entry.nominalThickness,
          reduction_limit: entry.reductionLimit,
          measured_thickness: entry.measuredThickness,
          note: entry.note ?? null,
          within_limits: entry.withinLimits,
          hotzone_id: entry.hotzoneId ?? null,
          raise_to_engineering: entry.raiseToEngineering ?? false,
          user_id: user.id,
        })
        .select('id')
        .single();

      if (!error && data) {
        setCartEntries((prev) => {
          const updated = prev.map((e) => (e.id === localId ? { ...e, dbId: data.id } : e));
          if (selectedAircraft?.msn) {
            setCachedCart(selectedAircraft.msn, user.id, updated);
          }
          return updated;
        });
      }
    } catch {
      // keep optimistic entry
    }
  }, [selectedAircraft, selectedSide, user]);

  const removeEntry = useCallback(async (id: string) => {
    const entry = cartEntries.find((e) => e.id === id);
    setCartEntries((prev) => {
      const updated = prev.filter((e) => e.id !== id);
      if (selectedAircraft?.msn && user?.id) {
        setCachedCart(selectedAircraft.msn, user.id, updated);
      }
      return updated;
    });

    if (entry?.dbId) {
      try {
        const supabase = createClient();
        await supabase.from('evaluation_cart').delete().eq('id', entry.dbId);
      } catch {
        // silent
      }
    }
  }, [cartEntries, selectedAircraft, user]);

  const clearCart = useCallback(async () => {
    if (!user || !selectedAircraft) {
      setCartEntries([]);
      return;
    }
    clearCachedCart(selectedAircraft.msn, user.id);
    try {
      const supabase = createClient();
      await supabase
        .from('evaluation_cart')
        .delete()
        .eq('user_id', user.id)
        .eq('msn', selectedAircraft.msn);
    } catch {
      // silent
    }
    setCartEntries([]);
  }, [user, selectedAircraft]);

  return (
    <EvaluationCartContext.Provider value={{
      cartEntries,
      addEntry,
      removeEntry,
      clearCart,
      loadCartForMsn,
      loading,
      viewingUserId,
      setViewingUserId,
      viewingUserEntries,
      loadingViewingUser,
    }}>
      {children}
    </EvaluationCartContext.Provider>
  );
}

export function useEvaluationCart() {
  const ctx = useContext(EvaluationCartContext);
  if (!ctx) throw new Error('useEvaluationCart must be used within EvaluationCartProvider');
  return ctx;
}
