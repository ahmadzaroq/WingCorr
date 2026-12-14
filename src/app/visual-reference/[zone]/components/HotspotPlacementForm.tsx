'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Loader2, Link2, AlertCircle, Check } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  CorrosionRecord,
  getWingSections,
  getSparsForWingSection,
  getRibsForSpar,
} from '@/lib/wingcorrData';

interface PendingHotspot {
  x_pct: number;
  y_pct: number;
}

interface HotspotPlacementFormProps {
  pending: PendingHotspot;
  zoneKey: string;
  onSaved: () => void;
  onCancel: () => void;
}

export default function HotspotPlacementForm({
  pending,
  zoneKey,
  onSaved,
  onCancel,
}: HotspotPlacementFormProps) {
  const [records, setRecords] = useState<CorrosionRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [wingSection, setWingSection] = useState('');
  const [spar, setSpar] = useState('');
  const [rib, setRib] = useState('');
  const [zone, setZone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    async function loadRecords() {
      setLoadingRecords(true);
      const supabase = createClient();
      const { data } = await supabase
        .from('corrosion_records')
        .select('*')
        .order('wing_section')
        .order('spar_location')
        .order('rib_location');
      if (data) {
        setRecords(
          data.map((r: any) => ({
            id: r.id,
            wingSection: r.wing_section ?? '',
            sparLocation: r.spar_location,
            ribLocation: r.rib_location,
            zone: r.zone ?? null,
            nominalThickness1: Number(r.nominal_thickness_1),
            reductionLimit1: parseFloat(String(r.reduction_limit_1).replace(/[^0-9.]/g, '')) || 0,
            documentRef1: r.document_ref_1,
            drawingRef1: r.drawing_ref_1 ?? '',
            lastUpdated: r.last_updated,
          }))
        );
      }
      setLoadingRecords(false);
    }
    loadRecords();
  }, []);

  const wingSections = getWingSections(records);
  const spars = wingSection ? getSparsForWingSection(records, wingSection) : [];
  const ribs = spar ? getRibsForSpar(records, spar, wingSection) : [];

  // Find matching record(s) for the selected combination
  const matchingRecords = records.filter(
    (r) =>
      r.wingSection === wingSection &&
      r.sparLocation === spar &&
      r.ribLocation === rib &&
      (zone ? r.zone === zone : true)
  );

  // Zones available for this spar+rib combo
  const availableZones = [
    ...new Set(
      records
        .filter((r) => r.wingSection === wingSection && r.sparLocation === spar && r.ribLocation === rib && r.zone)
        .map((r) => r.zone as string)
    ),
  ];

  const selectedRecord = matchingRecords.length === 1 ? matchingRecords[0] : null;

  // Reset downstream when upstream changes
  const handleWingSectionChange = (v: string) => {
    setWingSection(v);
    setSpar('');
    setRib('');
    setZone('');
    setError(null);
  };
  const handleSparChange = (v: string) => {
    setSpar(v);
    setRib('');
    setZone('');
    setError(null);
  };
  const handleRibChange = (v: string) => {
    setRib(v);
    setZone('');
    setError(null);
  };

  const handleSave = async () => {
    if (!selectedRecord) {
      setError('Please select a valid Wing Section, Spar, and Rib combination.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const label = `${spar} / ${rib}${zone ? ` (${zone})` : ''}`;
      const nominalVal = isNaN(selectedRecord.nominalThickness1) ? 0 : selectedRecord.nominalThickness1;
      const reductionVal = isNaN(selectedRecord.reductionLimit1) ? 0 : selectedRecord.reductionLimit1;
      const { error: insertErr } = await supabase.from('zone_hotspots').insert({
        zone_key: zoneKey,
        label,
        x_pct: pending.x_pct,
        y_pct: pending.y_pct,
        corrosion_record_id: selectedRecord.id,
        wing_section: wingSection,
        stringer: spar,
        rib,
        nominal_thickness: nominalVal,
        reduction_limit: reductionVal,
        note: selectedRecord.documentRef1 || null,
        display_order: 0,
      });
      if (insertErr) throw insertErr;
      setSaved(true);
      setTimeout(() => {
        onSaved();
      }, 600);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (err as any)?.message ?? 'Failed to save hotspot.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-primary">
          <div className="flex items-center gap-2">
            <Link2 size={16} className="text-white/80" />
            <div>
              <p className="text-white font-bold text-sm leading-tight">Link Hotspot</p>
              <p className="text-white/60 text-xs mt-0.5">
                Position: {pending.x_pct.toFixed(1)}%, {pending.y_pct.toFixed(1)}%
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="text-white/60 hover:text-white transition-colors p-1"
            aria-label="Cancel"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          {loadingRecords ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={20} className="animate-spin text-primary/50" />
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Select the corrosion record to link to this position on the drawing.
              </p>

              {/* Wing Section */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Wing Section</label>
                <select
                  value={wingSection}
                  onChange={(e) => handleWingSectionChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                >
                  <option value="">Select wing section…</option>
                  {wingSections.map((ws) => (
                    <option key={ws} value={ws}>{ws}</option>
                  ))}
                </select>
              </div>

              {/* Spar */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Spar</label>
                <select
                  value={spar}
                  onChange={(e) => handleSparChange(e.target.value)}
                  disabled={!wingSection}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">Select spar…</option>
                  {spars.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Rib */}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Rib</label>
                <select
                  value={rib}
                  onChange={(e) => handleRibChange(e.target.value)}
                  disabled={!spar}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="">Select rib…</option>
                  {ribs.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Zone (only if multiple zones exist for this combo) */}
              {availableZones.length > 1 && (
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Zone</label>
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
                  >
                    <option value="">Select zone…</option>
                    {availableZones.map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Preview matched record */}
              {selectedRecord && (
                <div className="bg-primary/5 border border-primary/20 rounded-lg px-3 py-2.5 space-y-1">
                  <p className="text-[10px] font-semibold text-primary uppercase tracking-wide">Matched Record</p>
                  <div className="flex items-center gap-4">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Nominal</p>
                      <p className="text-sm font-bold text-foreground">{selectedRecord.nominalThickness1.toFixed(1)} mm</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Min Limit</p>
                      <p className="text-sm font-bold text-warning">{selectedRecord.reductionLimit1.toFixed(2)} mm</p>
                    </div>
                    {selectedRecord.documentRef1 && (
                      <div className="min-w-0">
                        <p className="text-[10px] text-muted-foreground">Ref</p>
                        <p className="text-xs font-mono text-foreground truncate">{selectedRecord.documentRef1}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Multiple matches warning */}
              {rib && matchingRecords.length > 1 && !zone && availableZones.length > 1 && (
                <div className="flex items-start gap-2 bg-warning-bg/40 border border-warning/20 rounded-lg px-3 py-2">
                  <AlertCircle size={12} className="text-warning shrink-0 mt-0.5" />
                  <p className="text-xs text-foreground/80">Multiple records match — please select a Zone above.</p>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">
                  <AlertCircle size={12} className="text-destructive shrink-0 mt-0.5" />
                  <p className="text-xs text-destructive">{error}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2 pt-1">
                <button
                  onClick={onCancel}
                  className="flex-1 px-4 py-2 rounded-lg border border-border text-sm font-semibold text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all duration-150"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={!selectedRecord || saving || saved}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 active:scale-[0.98]"
                >
                  {saved ? (
                    <><Check size={14} /> Saved!</>
                  ) : saving ? (
                    <><Loader2 size={14} className="animate-spin" /> Saving…</>
                  ) : (
                    'Place Hotspot'
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
