'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Loader2, Save, AlertCircle, Check, ChevronDown } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useTailNumber } from '@/contexts/TailNumberContext';

interface PolygonPoint {
  x: number;
  y: number;
}

export interface EditableHotzone {
  id: string;
  label: string;
  wing_section: string | null;
  side: string | null;
  spar_location: string | null;
  stringer: string | null;
  rib: string | null;
  nominal_thickness: number;
  reduction_limit: number;
  note: string | null;
  raise_to_engineering?: boolean | null;
  hotzone_notes?: string | null;
}

interface HotzoneDrawingFormProps {
  points: PolygonPoint[];
  zoneKey: string;
  onSaved: () => void;
  onCancel: () => void;
  editingHotzone?: EditableHotzone | null;
  onDirtyChange?: (dirty: boolean) => void;
  registerSave?: (fn: (() => Promise<boolean>) | null) => void;
}

export default function HotzoneDrawingForm({
  points,
  zoneKey,
  onSaved,
  onCancel,
  editingHotzone = null,
  onDirtyChange,
  registerSave,
}: HotzoneDrawingFormProps) {
  const { selectedAircraft, selectedSide } = useTailNumber();
  const isEditing = !!editingHotzone;

  // Wing section dropdown state
  const [wingSection, setWingSection] = useState(editingHotzone?.wing_section ?? '');
  const [wingSectionOptions, setWingSectionOptions] = useState<string[]>([]);
  const [loadingWingSections, setLoadingWingSections] = useState(false);

  // Spar Location dropdown state — only for Reinforcement Plate
  const [sparLocation, setSparLocation] = useState(editingHotzone?.spar_location ?? '');
  const [sparLocationOptions, setSparLocationOptions] = useState<string[]>([]);
  const [loadingSparLocations, setLoadingSparLocations] = useState(false);

  // Local side selector — defaults to context side but overridable per hotzone
  const [side, setSide] = useState<'LH' | 'RH'>(
    (editingHotzone?.side === 'LH' || editingHotzone?.side === 'RH'
      ? editingHotzone.side
      : selectedSide) as 'LH' | 'RH'
  );

  const [spar, setSpar] = useState(editingHotzone?.stringer ?? '');
  const [rib, setRib] = useState(editingHotzone?.rib ?? '');
  const [nominalThickness, setNominalThickness] = useState(
    editingHotzone ? String(editingHotzone.nominal_thickness) : ''
  );
  const [reductionLimit, setReductionLimit] = useState(
    editingHotzone ? String(editingHotzone.reduction_limit) : ''
  );
  const [docReference, setDocReference] = useState(editingHotzone?.note ?? '');
  const [documentOptions, setDocumentOptions] = useState<{ id: string; document_number: string; revision: string | null }[]>([]);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [raiseToEngineering, setRaiseToEngineering] = useState<boolean>(
    editingHotzone?.raise_to_engineering ?? false
  );
  const [hotzoneNotes, setHotzoneNotes] = useState(editingHotzone?.hotzone_notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Load wing sections from aircraft_parts filtered by tail number + side
  useEffect(() => {
    if (!selectedAircraft) {
      setWingSectionOptions([]);
      return;
    }
    setLoadingWingSections(true);
    const supabase = createClient();
    const msnInt = parseInt(selectedAircraft.msn, 10);

    let query = supabase
      .from('aircraft_parts')
      .select('wing_section')
      .eq('side', side)
      .order('wing_section', { ascending: true });

    if (!isNaN(msnInt)) {
      query = query.lte('msn_from', msnInt).gte('msn_to', msnInt);
    } else {
      query = query.eq('tail_number', selectedAircraft.tailNumber);
    }

    query.then(({ data }) => {
      const unique = [...new Set((data ?? []).map((r: any) => r.wing_section).filter(Boolean))];
      setWingSectionOptions(unique);
      setLoadingWingSections(false);
    });
  }, [selectedAircraft, side]);

  // Load spar locations from aircraft_parts when Reinforcement Plate is selected
  const isReinforcementPlate = wingSection.toLowerCase() === 'reinforcement plate';

  useEffect(() => {
    if (!isReinforcementPlate || !selectedAircraft) {
      setSparLocationOptions([]);
      if (!isEditing) setSparLocation('');
      return;
    }
    setLoadingSparLocations(true);
    const supabase = createClient();
    const msnInt = parseInt(selectedAircraft.msn, 10);

    let query = supabase
      .from('aircraft_parts')
      .select('spar_location')
      .eq('side', side)
      .ilike('wing_section', wingSection)
      .not('spar_location', 'is', null)
      .order('spar_location', { ascending: true });

    if (!isNaN(msnInt)) {
      query = query.lte('msn_from', msnInt).gte('msn_to', msnInt);
    } else {
      query = query.eq('tail_number', selectedAircraft.tailNumber);
    }

    query.then(({ data }) => {
      const unique = [...new Set((data ?? []).map((r: any) => r.spar_location).filter(Boolean))];
      setSparLocationOptions(unique);
      setLoadingSparLocations(false);
    });
  }, [isReinforcementPlate, selectedAircraft, side, wingSection]);

  // Load documents for the Doc Reference dropdown
  useEffect(() => {
    setLoadingDocuments(true);
    const supabase = createClient();
    supabase
      .from('documents')
      .select('id, document_number, revision')
      .order('document_number', { ascending: true })
      .then(({ data }) => {
        setDocumentOptions((data as { id: string; document_number: string; revision: string | null }[]) ?? []);
        setLoadingDocuments(false);
      });
  }, []);

  const nominalNum = parseFloat(nominalThickness);
  const reductionNum = parseFloat(reductionLimit);

  const fieldsValid =
    wingSection.trim() !== '' &&
    spar.trim() !== '' &&
    rib.trim() !== '' &&
    nominalThickness.trim() !== '' &&
    reductionLimit.trim() !== '' &&
    !isNaN(nominalNum) &&
    !isNaN(reductionNum) &&
    (!isReinforcementPlate || sparLocation.trim() !== '');

  const handleSave = async (): Promise<boolean> => {
    if (!fieldsValid) {
      setError('All fields are required before saving.');
      return false;
    }
    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();

      const label = `${spar.trim()} / ${rib.trim()}`;
      const fields = {
        label,
        points,
        wing_section: wingSection.trim(),
        side,
        stringer: spar.trim(),
        rib: rib.trim(),
        nominal_thickness: nominalNum,
        reduction_limit: reductionNum,
        note: docReference.trim() || null,
        document_id: documentOptions.find((d) => d.document_number === docReference.trim())?.id ?? null,
        raise_to_engineering: raiseToEngineering,
        hotzone_notes: hotzoneNotes.trim() || null,
        spar_location: isReinforcementPlate ? sparLocation.trim() || null : null,
      };

      if (editingHotzone) {
        const { error: updateErr } = await supabase
          .from('zone_hotzones')
          .update({ ...fields, updated_at: new Date().toISOString() })
          .eq('id', editingHotzone.id);
        if (updateErr) throw updateErr;
      } else {
        const { error: hotzoneErr } = await supabase.from('zone_hotzones').insert({
          zone_key: zoneKey,
          corrosion_record_id: null,
          display_order: 0,
          ...fields,
        });
        if (hotzoneErr) throw hotzoneErr;
      }

      setSaved(true);
      setTimeout(() => {
        onSaved();
      }, 600);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : (err as any)?.message ?? 'Failed to save hotzone.';
      setError(msg);
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Expose dirty state + save handle to the parent (used by the editor-switch prompt)
  const isDirty = isEditing
    ? wingSection !== (editingHotzone?.wing_section ?? '') ||
      sparLocation !== (editingHotzone?.spar_location ?? '') ||
      side !== ((editingHotzone?.side === 'LH' || editingHotzone?.side === 'RH' ? editingHotzone.side : selectedSide) as string) ||
      spar !== (editingHotzone?.stringer ?? '') ||
      rib !== (editingHotzone?.rib ?? '') ||
      nominalThickness !== String(editingHotzone?.nominal_thickness ?? '') ||
      reductionLimit !== String(editingHotzone?.reduction_limit ?? '') ||
      docReference !== (editingHotzone?.note ?? '') ||
      hotzoneNotes !== (editingHotzone?.hotzone_notes ?? '') ||
      raiseToEngineering !== (editingHotzone?.raise_to_engineering ?? false)
    : wingSection.trim() !== '' ||
      spar.trim() !== '' ||
      rib.trim() !== '' ||
      nominalThickness.trim() !== '' ||
      reductionLimit.trim() !== '' ||
      docReference.trim() !== '' ||
      hotzoneNotes.trim() !== '' ||
      raiseToEngineering;

  const saveRef = React.useRef(handleSave);
  saveRef.current = handleSave;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    registerSave?.(() => saveRef.current());
    return () => {
      registerSave?.(null);
      onDirtyChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inputClass = (val: string) =>
    `w-full px-3 py-2 rounded-lg border text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors ${
      val.trim() === '' ? 'border-danger/60' : 'border-border'
    }`;

  return (
    <div className="absolute inset-0 z-30 flex items-start justify-center bg-black/40 backdrop-blur-sm overflow-y-auto py-4">
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-primary">
          <div className="flex items-center gap-2">
            <Save size={16} className="text-white/80" />
            <div>
              <p className="text-white font-bold text-sm leading-tight">{isEditing ? 'Edit Hotzone' : 'New Hotzone'}</p>
              <p className="text-white/60 text-xs mt-0.5">{points.length} points {isEditing ? 'in boundary' : 'drawn'}</p>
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
          {!selectedAircraft && (
            <div className="flex items-center gap-2 text-xs text-warning font-medium bg-warning/10 border border-warning/30 rounded-lg px-3 py-2">
              <AlertCircle size={12} className="shrink-0" />
              No aircraft selected — wing section list unavailable.
            </div>
          )}

          {/* Side Selector — LH / RH */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Side <span className="text-danger">*</span>
            </label>
            <div className="flex rounded-lg border border-border overflow-hidden">
              {(['LH', 'RH'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => { setSide(s); setWingSection(''); setSparLocation(''); setError(null); }}
                  className={`flex-1 py-2 text-sm font-semibold transition-colors ${
                    side === s
                      ? 'bg-primary text-white' :'bg-background text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Wing Section — dropdown from aircraft_parts */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Wing Section <span className="text-danger">*</span>
            </label>
            <div className="relative">
              {loadingWingSections ? (
                <div className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 size={12} className="animate-spin" />
                  Loading…
                </div>
              ) : (
                <>
                  <select
                    value={wingSection}
                    onChange={(e) => { setWingSection(e.target.value); setSparLocation(''); setError(null); }}
                    className={`w-full appearance-none px-3 py-2 pr-8 rounded-lg border text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors cursor-pointer ${
                      wingSection.trim() === '' ? 'border-danger/60' : 'border-border'
                    }`}
                  >
                    <option value="">
                      {wingSectionOptions.length === 0
                        ? '— No parts found for this aircraft/side —'
                        : '— Select Wing Section —'}
                    </option>
                    {wingSectionOptions.map((ws) => (
                      <option key={ws} value={ws}>{ws}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                </>
              )}
            </div>
            {selectedAircraft && (
              <p className="text-[10px] text-muted-foreground mt-1">
                Filtered for {selectedAircraft.tailNumber} · {side} wing
              </p>
            )}
          </div>

          {/* Spar Location — only shown when Reinforcement Plate is selected */}
          {isReinforcementPlate && (
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Spar Location <span className="text-danger">*</span>
              </label>
              <div className="relative">
                {loadingSparLocations ? (
                  <div className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-muted-foreground flex items-center gap-2">
                    <Loader2 size={12} className="animate-spin" />
                    Loading…
                  </div>
                ) : (
                  <>
                    <select
                      value={sparLocation}
                      onChange={(e) => { setSparLocation(e.target.value); setError(null); }}
                      className={`w-full appearance-none px-3 py-2 pr-8 rounded-lg border text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors cursor-pointer ${
                        sparLocation.trim() === '' ? 'border-danger/60' : 'border-border'
                      }`}
                    >
                      <option value="">
                        {sparLocationOptions.length === 0
                          ? '— No spar locations found —' :'— Select Spar Location —'}
                      </option>
                      {sparLocationOptions.map((sl) => (
                        <option key={sl} value={sl}>{sl}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  </>
                )}
              </div>
            </div>
          )}

          {/* Spar */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Spar <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={spar}
              onChange={(e) => { setSpar(e.target.value); setError(null); }}
              placeholder="e.g. Front Spar"
              className={inputClass(spar)}
            />
          </div>

          {/* Rib */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Rib <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={rib}
              onChange={(e) => { setRib(e.target.value); setError(null); }}
              placeholder="e.g. Rib 3"
              className={inputClass(rib)}
            />
          </div>

          {/* Nominal Thickness & Reduction Limit */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Nominal Thickness <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={nominalThickness}
                  onChange={(e) => { setNominalThickness(e.target.value); setError(null); }}
                  placeholder="e.g. 2.5"
                  className={`w-full px-3 py-2 pr-8 rounded-lg border text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors ${
                    nominalThickness.trim() === '' ? 'border-danger/60' : 'border-border'
                  }`}
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none">mm</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Reduction Limit <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={reductionLimit}
                  onChange={(e) => { setReductionLimit(e.target.value); setError(null); }}
                  placeholder="e.g. 0.3"
                  className={`w-full px-3 py-2 pr-8 rounded-lg border text-sm text-foreground bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors ${
                    reductionLimit.trim() === '' ? 'border-danger/60' : 'border-border'
                  }`}
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground pointer-events-none">mm</span>
              </div>
            </div>
          </div>

          {/* Doc Reference */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Doc Reference</label>
            <select
              value={docReference}
              onChange={(e) => { setDocReference(e.target.value); setError(null); }}
              disabled={loadingDocuments}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors"
            >
              <option value="">{loadingDocuments ? 'Loading documents...' : 'Select document'}</option>
              {docReference && !documentOptions.some((d) => d.document_number === docReference) && (
                <option value={docReference}>{docReference}</option>
              )}
              {documentOptions.map((d) => (
                <option key={d.id} value={d.document_number}>
                  {d.document_number}{d.revision ? ` (Rev ${d.revision})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Notes</label>
            <textarea
              value={hotzoneNotes}
              onChange={(e) => { setHotzoneNotes(e.target.value); setError(null); }}
              rows={3}
              placeholder="Optional notes specific to this area"
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-colors resize-y"
            />
          </div>

          {/* Raise to Engineering */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none rounded-lg border border-border bg-background px-3 py-2.5">
            <input
              type="checkbox"
              checked={raiseToEngineering}
              onChange={(e) => { setRaiseToEngineering(e.target.checked); setError(null); }}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
            <span>
              <span className="block text-xs font-semibold text-foreground">Raise to Engineering</span>
              <span className="block text-[10px] text-muted-foreground mt-0.5">
                Evaluations from this hotzone are always flagged for engineering, even when within limits.
              </span>
            </span>
          </label>

          {error && (
            <div className="flex items-center gap-2 text-xs text-danger font-medium">
              <AlertCircle size={12} className="shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex items-center gap-2">
          <button
            onClick={handleSave}
            disabled={saving || saved || !fieldsValid}
            className="flex-1 flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
          >
            {saved ? (
              <><Check size={13} /> Saved!</>
            ) : saving ? (
              <><Loader2 size={13} className="animate-spin" /> Saving…</>
            ) : (
              <><Save size={13} /> {isEditing ? 'Update Hotzone' : 'Save Hotzone'}</>
            )}
          </button>
          <button
            onClick={onCancel}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
