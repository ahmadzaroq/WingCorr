'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Search, Trash2, X, ChevronDown, ChevronUp, MapPin, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { createClient } from '@/lib/supabase/client';

interface Hotspot {
  id: string;
  zone_key: string;
  label: string;
  x_pct: number;
  y_pct: number;
  stringer: string | null;
  rib: string | null;
  nominal_thickness: number;
  reduction_limit: number;
  note: string | null;
  corrosion_record_id: string | null;
  wing_section: string | null;
  created_at: string;
}

interface ZoneImage {
  zone_key: string;
  zone_label: string;
}

type SortField = 'zone_key' | 'label' | 'nominal_thickness' | 'reduction_limit' | 'created_at';
type SortDir = 'asc' | 'desc';

interface DeleteHotspotModalProps {
  hotspot: Hotspot;
  onConfirm: () => void;
  onClose: () => void;
}

function DeleteHotspotModal({ hotspot, onConfirm, onClose }: DeleteHotspotModalProps) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-foreground/40 backdrop-blur-sm"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-card rounded-2xl shadow-modal border border-border">
        <div className="flex items-start justify-between px-6 pt-6 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-danger-bg flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle size={18} className="text-danger" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Delete this hotspot?</h2>
              <p className="text-sm text-muted-foreground mt-1">This action cannot be undone.</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-all duration-150 active:scale-90 mt-0.5"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mx-6 mb-5 bg-muted rounded-lg px-4 py-3 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Hotspot to be deleted:</p>
          <p className="text-sm font-semibold text-foreground">{hotspot.label}</p>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">{hotspot.zone_key}</p>
        </div>

        <div className="px-6 pb-6 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg hover:bg-muted transition-all duration-150 active:scale-[0.98]"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-5 py-2.5 text-sm font-semibold bg-danger hover:bg-red-700 active:scale-[0.98] text-white rounded-lg transition-all duration-150 shadow-sm"
          >
            Delete Hotspot
          </button>
        </div>
      </div>
    </div>
  );
}

export default function HotspotManagementClient() {
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [zones, setZones] = useState<ZoneImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterZone, setFilterZone] = useState('');
  const [sortField, setSortField] = useState<SortField>('zone_key');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [deletingHotspot, setDeletingHotspot] = useState<Hotspot | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const supabase = createClient();
      const [hsResult, zoneResult] = await Promise.all([
        supabase.from('zone_hotspots').select('*').order('zone_key').order('display_order'),
        supabase.from('zone_images').select('zone_key, zone_label').order('display_order'),
      ]);
      setHotspots((hsResult.data as Hotspot[]) ?? []);
      setZones((zoneResult.data as ZoneImage[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filteredSorted = useMemo(() => {
    let filtered = hotspots;
    if (filterZone) {
      filtered = filtered.filter((h) => h.zone_key === filterZone);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (h) =>
          h.label.toLowerCase().includes(q) ||
          h.zone_key.toLowerCase().includes(q) ||
          (h.stringer ?? '').toLowerCase().includes(q) ||
          (h.rib ?? '').toLowerCase().includes(q) ||
          (h.wing_section ?? '').toLowerCase().includes(q)
      );
    }
    return [...filtered].sort((a, b) => {
      const aVal = String((a as any)[sortField] ?? '');
      const bVal = String((b as any)[sortField] ?? '');
      const cmp = aVal.localeCompare(bVal, undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [hotspots, searchQuery, filterZone, sortField, sortDir]);

  const handleDeleteConfirm = async () => {
    if (!deletingHotspot) return;
    const supabase = createClient();
    const { error } = await supabase.from('zone_hotspots').delete().eq('id', deletingHotspot.id);
    if (error) {
      toast.error('Failed to delete hotspot. Please try again.');
      setDeletingHotspot(null);
      return;
    }
    setHotspots((prev) => prev.filter((h) => h.id !== deletingHotspot.id));
    toast.success(`Hotspot deleted — ${deletingHotspot.label}`);
    setDeletingHotspot(null);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronUp size={13} className="text-muted-foreground/40" />;
    return sortDir === 'asc' ? (
      <ChevronUp size={13} className="text-primary" />
    ) : (
      <ChevronDown size={13} className="text-primary" />
    );
  };

  const getZoneLabel = (zoneKey: string) => {
    return zones.find((z) => z.zone_key === zoneKey)?.zone_label ?? zoneKey;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={24} className="animate-spin text-primary/50" />
      </div>
    );
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search label, zone, stringer, rib…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-9 py-2.5 bg-card border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Zone filter */}
        <div className="relative">
          <select
            value={filterZone}
            onChange={(e) => setFilterZone(e.target.value)}
            className="appearance-none bg-card border border-border rounded-lg px-4 py-2.5 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 cursor-pointer"
          >
            <option value="">All Zones</option>
            {zones.map((z) => (
              <option key={z.zone_key} value={z.zone_key}>
                {z.zone_label}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        </div>

        {/* Count */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-card border border-border rounded-lg px-4 py-2.5">
          <span className="font-semibold text-foreground tabular-nums">{filteredSorted.length}</span>
          <span>of {hotspots.length} hotspots</span>
        </div>
      </div>

      {/* Info note */}
      <div className="mb-4 flex items-start gap-2.5 bg-primary/5 border border-primary/20 rounded-lg px-4 py-3">
        <MapPin size={14} className="text-primary shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground">
          Hotspots are placed directly on zone drawings via the{' '}
          <span className="font-semibold text-foreground">Visual Reference</span> page in admin mode. Use this table to review and delete existing hotspots.
        </p>
      </div>

      {/* Table */}
      <div className="bg-card rounded-xl shadow-card border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {(
                  [
                    { field: 'zone_key', label: 'Zone' },
                    { field: 'label', label: 'Label' },
                    { field: 'nominal_thickness', label: 'Nominal t (mm)' },
                    { field: 'reduction_limit', label: 'Reduction Limit' },
                    { field: 'created_at', label: 'Created' },
                  ] as { field: SortField; label: string }[]
                ).map(({ field, label }) => (
                  <th
                    key={`th-${field}`}
                    onClick={() => handleSort(field)}
                    className="text-left px-4 py-3 text-xs font-600 text-muted-foreground uppercase tracking-wide cursor-pointer hover:text-foreground select-none whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1.5">
                      {label}
                      <SortIcon field={field} />
                    </div>
                  </th>
                ))}
                <th className="text-left px-4 py-3 text-xs font-600 text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Position
                </th>
                <th className="text-left px-4 py-3 text-xs font-600 text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Stringer / Rib
                </th>
                <th className="text-right px-4 py-3 text-xs font-600 text-muted-foreground uppercase tracking-wide">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSorted.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                        <MapPin size={20} className="text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground mb-1">No hotspots found</p>
                        <p className="text-xs text-muted-foreground">
                          {searchQuery || filterZone
                            ? 'Try adjusting your search or filter criteria' :'No hotspots have been placed yet. Use the Visual Reference page in admin mode to add hotspots.'}
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSorted.map((hotspot, idx) => (
                  <tr
                    key={hotspot.id}
                    className={`border-b border-border last:border-0 hover:bg-muted/40 transition-colors duration-100 group ${
                      idx % 2 === 0 ? '' : 'bg-muted/20'
                    }`}
                  >
                    {/* Zone */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>
                        <p className="text-xs font-semibold text-foreground leading-tight">
                          {getZoneLabel(hotspot.zone_key)}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono mt-0.5">{hotspot.zone_key}</p>
                      </div>
                    </td>
                    {/* Label */}
                    <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <MapPin size={12} className="text-primary shrink-0" />
                        {hotspot.label}
                      </div>
                    </td>
                    {/* Nominal thickness */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="tabular-nums font-semibold text-primary">
                        {Number(hotspot.nominal_thickness).toFixed(2)}
                      </span>
                    </td>
                    {/* Reduction limit */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="tabular-nums font-semibold text-danger">
                        {Number(hotspot.reduction_limit).toFixed(2)}
                      </span>
                    </td>
                    {/* Created */}
                    <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                      {hotspot.created_at ? new Date(hotspot.created_at).toISOString().slice(0, 10) : '—'}
                    </td>
                    {/* Position */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs font-mono text-muted-foreground">
                        {Number(hotspot.x_pct).toFixed(1)}%, {Number(hotspot.y_pct).toFixed(1)}%
                      </span>
                    </td>
                    {/* Stringer / Rib */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-xs text-muted-foreground">
                        {[hotspot.stringer, hotspot.rib].filter(Boolean).join(' / ') || '—'}
                      </span>
                    </td>
                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                        <button
                          onClick={() => setDeletingHotspot(hotspot)}
                          className="p-1.5 rounded-md hover:bg-danger-bg text-muted-foreground hover:text-danger transition-all duration-150 active:scale-90"
                          aria-label={`Delete hotspot ${hotspot.label}`}
                          title="Delete hotspot — this cannot be undone"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deletingHotspot && (
        <DeleteHotspotModal
          hotspot={deletingHotspot}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeletingHotspot(null)}
        />
      )}
    </>
  );
}
