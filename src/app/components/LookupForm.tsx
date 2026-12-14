'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { ChevronDown, Search, AlertTriangle, FileText, Ruler, ArrowDownCircle, Info, ShieldCheck, Plane } from 'lucide-react';
import { CorrosionRecord, getWingSections, getSparsForWingSection, getRibsForSpar, findRecord, PLATE_ZONES } from '@/lib/wingcorrData';
import { useTailNumber, WingSide } from '@/contexts/TailNumberContext';
import { createClient } from '@/lib/supabase/client';

interface LookupFormProps {
  initialRecords: CorrosionRecord[];
}

export default function LookupForm({ initialRecords }: LookupFormProps) {
  const [selectedWingSection, setSelectedWingSection] = useState('');
  const [selectedSpar, setSelectedSpar] = useState('');
  const [selectedRib, setSelectedRib] = useState('');
  const [selectedZone, setSelectedZone] = useState('');
  const [result, setResult] = useState<CorrosionRecord | null | 'not-found'>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [partNumber, setPartNumber] = useState<string | null>(null);
  const [loadingPart, setLoadingPart] = useState(false);

  const { selectedAircraft, selectedSide, setSelectedSide, getPartNumber } = useTailNumber();

  const isReinforcementPlate = selectedWingSection.toLowerCase() === 'reinforcement plate';

  const wingSectionOptions = useMemo(() => getWingSections(initialRecords), [initialRecords]);

  const sparOptions = useMemo(() => {
    if (!selectedWingSection) return [];
    return getSparsForWingSection(initialRecords, selectedWingSection);
  }, [selectedWingSection, initialRecords]);

  const ribOptions = useMemo(() => {
    if (!selectedSpar) return [];
    return getRibsForSpar(initialRecords, selectedSpar, selectedWingSection);
  }, [selectedSpar, selectedWingSection, initialRecords]);

  // Fetch part number whenever tail number, side, wing section, or plate number changes
  useEffect(() => {
    if (!selectedAircraft || !selectedWingSection) {
      setPartNumber(null);
      return;
    }
    // For Reinforcement Plate, we need the plate number (selectedSpar) to look up the part
    if (isReinforcementPlate && !selectedSpar) {
      setPartNumber(null);
      return;
    }

    const msn = selectedAircraft.msn;
    const msnInt = parseInt(msn, 10);
    if (isNaN(msnInt)) {
      setPartNumber(null);
      return;
    }

    setLoadingPart(true);

    const supabase = createClient();

    if (isReinforcementPlate) {
      // Direct query for Reinforcement Plate — filter by spar_location (plate number)
      supabase
        .from('aircraft_parts')
        .select('part_number')
        .lte('msn_from', msnInt)
        .gte('msn_to', msnInt)
        .eq('side', selectedSide)
        .ilike('wing_section', selectedWingSection)
        .ilike('spar_location', selectedSpar)
        .maybeSingle()
        .then(({ data, error }) => {
          setPartNumber(data?.part_number ?? null);
          setLoadingPart(false);
        });
    } else {
      // Use context helper for all other wing sections
      getPartNumber(selectedAircraft.tailNumber, selectedSide, selectedWingSection).then((pn) => {
        setPartNumber(pn);
        setLoadingPart(false);
      });
    }
  }, [selectedAircraft, selectedSide, selectedWingSection, selectedSpar, isReinforcementPlate, getPartNumber]);

  const handleWingSectionChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedWingSection(e.target.value);
    setSelectedSpar('');
    setSelectedRib('');
    setSelectedZone('');
    setResult(null);
    setHasSearched(false);
  };

  const handleSparChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedSpar(e.target.value);
    setSelectedRib('');
    setSelectedZone('');
    setResult(null);
    setHasSearched(false);
  };

  const handleRibChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedRib(e.target.value);
    setResult(null);
    setHasSearched(false);
  };

  const handleShowLimits = () => {
    if (!selectedWingSection || !selectedSpar) return;
    if (!isReinforcementPlate && !selectedRib) return;
    if (isReinforcementPlate && !selectedZone) return;
    const found = findRecord(initialRecords, selectedSpar, selectedRib, selectedWingSection, isReinforcementPlate ? selectedZone : null);
    setResult(found ?? 'not-found');
    setHasSearched(true);
  };

  const canSearch = selectedWingSection !== '' && selectedSpar !== '' && (isReinforcementPlate ? selectedZone !== '' : selectedRib !== '');

  return (
    <div className="flex gap-4 h-full">
      {/* Left column — Selection */}
      <div className="w-72 shrink-0 overflow-y-auto">
        <div className="bg-card rounded-xl shadow-card border border-border p-4">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
              <Search size={14} className="text-primary" />
            </div>
            <h2 className="text-sm font-semibold text-foreground">
              Select Structural Location
            </h2>
          </div>

          {/* Aircraft info banner */}
          {selectedAircraft ? (
            <div className="mb-4 flex items-center gap-2 bg-primary/8 border border-primary/20 rounded-lg px-3 py-2">
              <Plane size={13} className="text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-primary leading-none">{selectedAircraft.tailNumber}</p>
                <p className="text-xs text-muted-foreground leading-none mt-0.5">MSN {selectedAircraft.msn} · <span className="font-semibold text-primary">{selectedSide} Wing</span></p>
              </div>
            </div>
          ) : null}

          <div className="space-y-4">
            {/* LH / RH Wing Side Toggle */}
            <div>
              <label className="block text-sm font-600 text-foreground mb-1.5">
                Wing Side
              </label>
              <div className="flex items-center gap-1 bg-secondary/50 border border-border rounded-lg p-0.5 w-fit">
                {(['LH', 'RH'] as WingSide[]).map((side) => (
                  <button
                    key={side}
                    onClick={() => setSelectedSide(side)}
                    className={`px-5 py-1.5 rounded-md text-xs font-bold transition-all duration-150 ${
                      selectedSide === side
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                    }`}
                    aria-label={`Select ${side} wing`}
                    aria-pressed={selectedSide === side}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>

            {/* Wing Section */}
            <div>
              <label
                htmlFor="wing-section-select"
                className="block text-sm font-600 text-foreground mb-1.5"
              >
                Wing Section
                <span className="text-danger ml-1">*</span>
              </label>
              <div className="relative">
                <select
                  id="wing-section-select"
                  value={selectedWingSection}
                  onChange={handleWingSectionChange}
                  className="w-full appearance-none bg-background border border-border rounded-md px-4 py-2.5 pr-10 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border"
                  aria-label="Select wing section"
                >
                  <option value="">— Select Wing Section —</option>
                  {wingSectionOptions.map((ws) => (
                    <option key={`ws-${ws}`} value={ws}>
                      {ws}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
              </div>
            </div>

            {/* Spar Location */}
            <div>
              <label
                htmlFor="spar-select"
                className="block text-sm font-600 text-foreground mb-1.5"
              >
                {isReinforcementPlate ? 'Plate Number' : 'Spar Location'}
                <span className="text-danger ml-1">*</span>
              </label>
              <div className="relative">
                <select
                  id="spar-select"
                  value={selectedSpar}
                  onChange={handleSparChange}
                  disabled={!selectedWingSection}
                  className="w-full appearance-none bg-background border border-border rounded-md px-4 py-2.5 pr-10 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border"
                  aria-label="Select spar location"
                >
                  <option value="">
                    {selectedWingSection
                      ? isReinforcementPlate
                        ? '— Select Plate Number —' : '— Select Spar —' : '— Select a wing section first —'}
                  </option>
                  {sparOptions.map((spar) => (
                    <option key={`spar-${spar}`} value={spar}>
                      {spar}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
              </div>
            </div>

            {/* Rib Location — hidden for Reinforcement Plate */}
            {!isReinforcementPlate && (
            <div>
              <label
                htmlFor="rib-select"
                className="block text-sm font-600 text-foreground mb-1.5"
              >
                Rib Location
                <span className="text-danger ml-1">*</span>
              </label>
              <div className="relative">
                <select
                  id="rib-select"
                  value={selectedRib}
                  onChange={handleRibChange}
                  disabled={!selectedSpar}
                  className="w-full appearance-none bg-background border border-border rounded-md px-4 py-2.5 pr-10 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border"
                  aria-label="Select rib location"
                >
                  <option value="">
                    {selectedSpar ? '— Select Rib —' : '— Select a spar first —'}
                  </option>
                  {ribOptions.map((rib) => (
                    <option key={`rib-${rib}`} value={rib}>
                      {rib}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
              </div>
            </div>
            )}

            {/* Zone selector — only for Reinforcement Plate, shown after Plate Number is selected */}
            {isReinforcementPlate && selectedSpar && (
              <div>
                <label
                  htmlFor="zone-select"
                  className="block text-sm font-600 text-foreground mb-1.5"
                >
                  Zone
                  <span className="text-danger ml-1">*</span>
                </label>
                <div className="flex items-center gap-1 bg-secondary/50 border border-border rounded-lg p-0.5">
                  {PLATE_ZONES.map((zone) => (
                    <button
                      key={zone}
                      onClick={() => {
                        setSelectedZone(zone);
                        setResult(null);
                        setHasSearched(false);
                      }}
                      className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-all duration-150 ${
                        selectedZone === zone
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                      }`}
                      aria-label={`Select ${zone} zone`}
                      aria-pressed={selectedZone === zone}
                    >
                      {zone}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Show Limits Button */}
            <button
              onClick={handleShowLimits}
              disabled={!canSearch}
              className="w-full bg-primary hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 text-primary-foreground font-semibold text-sm py-2.5 rounded-lg transition-all duration-150 flex items-center justify-center gap-2 shadow-sm"
              aria-label="Show corrosion limits for selected location"
            >
              <ArrowDownCircle size={16} />
              Show Limits
            </button>
          </div>
        </div>
      </div>

      {/* Right column — Results */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        {!hasSearched ? (
          <div className="min-h-48 bg-card rounded-xl border border-border border-dashed flex flex-col items-center justify-center text-center p-6">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
              <Search size={20} className="text-primary/50" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">
              Select a wing section, spar and rib location, then press <span className="font-semibold text-foreground">Show Limits</span>
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Results will appear here
            </p>
          </div>
        ) : result === 'not-found' ? (
          <NoDataState wingSection={selectedWingSection} spar={selectedSpar} rib={selectedRib} />
        ) : result !== null ? (
          <ResultCard
            record={result}
            partNumber={loadingPart ? '…' : (partNumber ?? (selectedAircraft ? 'Not configured' : undefined))}
            aircraft={selectedAircraft}
          />
        ) : null}
      </div>
    </div>
  );
}

/* ─── Result Card ─── */
function ResultCard({
  record,
  partNumber,
  aircraft,
}: {
  record: CorrosionRecord;
  partNumber?: string;
  aircraft: { tailNumber: string; msn: string } | null;
}) {
  return (
    <div className="bg-card rounded-xl shadow-result border border-accent/25 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="bg-primary px-4 py-3 flex items-center justify-between shrink-0">
        <div>
          <p className="text-primary-foreground text-xs font-semibold tracking-widest uppercase mb-0.5">
            Corrosion Limits Result
          </p>
          <h3 className="text-primary-foreground text-base font-bold leading-tight">
            {record.wingSection} · {record.sparLocation} · {record.ribLocation}
          </h3>
        </div>
        <div className="flex flex-col items-end gap-1">
          {aircraft && (
            <div className="flex items-center gap-1.5 bg-white/15 border border-white/25 text-primary-foreground rounded-full px-3 py-1 text-xs font-semibold">
              <Plane size={11} />
              {aircraft.tailNumber} · MSN {aircraft.msn}
            </div>
          )}
          <div className="hidden sm:flex items-center gap-1.5 bg-accent/20 border border-accent/40 text-accent rounded-full px-3 py-1 text-xs font-semibold">
            Embraer E190
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {/* Nominal Thickness */}
        <section>
          <div className="flex items-center gap-2 mb-2">
            <Ruler size={13} className="text-primary" />
            <h4 className="text-xs font-700 text-primary uppercase tracking-wide">
              Nominal Thickness
            </h4>
          </div>
          <ThicknessValueCard
            label="Nominal Thickness"
            value={record.nominalThickness1}
            unit="mm"
            index={1}
          />
        </section>

        <div className="border-t border-border" />

        {/* Reduction Limits */}
        <section>
          <div className="flex items-center gap-2 mb-2">
            <ArrowDownCircle size={13} className="text-danger" />
            <h4 className="text-xs font-700 text-danger uppercase tracking-wide">
              Allowable Thickness Reduction Limit
            </h4>
          </div>
          <ReductionValueCard
            label="Reduction Limit"
            value={record.reductionLimit1}
            unit="mm"
            index={1}
          />
        </section>

        <div className="border-t border-border" />

        {/* Minimum Allowable Thickness */}
        <section>
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck size={13} className="text-emerald-600" />
            <h4 className="text-xs font-700 text-emerald-600 uppercase tracking-wide">
              Minimum Allowable Thickness
            </h4>
          </div>
          <MinAllowableCard
            value={record.nominalThickness1 - record.reductionLimit1}
            unit="mm"
          />
        </section>

        <div className="border-t border-border" />

        {/* Document References */}
        <section>
          <div className="flex items-center gap-2 mb-2">
            <FileText size={13} className="text-muted-foreground" />
            <h4 className="text-xs font-700 text-foreground uppercase tracking-wide">
              REFERENCES
            </h4>
          </div>
          <div className="mb-2">
            <DrawingRefRow
              label="Drawing Reference"
              value={partNumber ?? record.drawingRef1 ?? ''}
              isPartNumber={!!partNumber}
            />
          </div>
          <DocumentRefRow label="Document Reference" value={record.documentRef1} />
        </section>

        {/* Warning note */}
        <div className="flex items-start gap-2 bg-warning-bg border border-amber-200 rounded-lg px-3 py-2">
          <AlertTriangle size={14} className="text-warning mt-0.5 shrink-0" />
          <p className="text-xs text-warning leading-relaxed">
            <span className="font-semibold">Always verify:</span> Confirm against the current
            document revision before performing maintenance. This display is for reference only.
          </p>
        </div>

        {/* Last updated */}
        <p className="text-xs text-muted-foreground text-right">
          Record last updated: {record.lastUpdated}
        </p>
      </div>
    </div>
  );
}

function ThicknessValueCard({
  label,
  value,
  unit,
  index,
}: {
  label: string;
  value: number;
  unit: string;
  index: number;
}) {
  return (
    <div className="bg-secondary/60 border border-border rounded-lg px-4 py-2.5 flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-muted-foreground mb-0.5">{label}</p>
        <p className="text-xl font-bold text-primary tabular-nums leading-none">
          {value.toFixed(2)}
          <span className="text-sm font-medium text-muted-foreground ml-1">{unit}</span>
        </p>
      </div>
      <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
        {index}
      </div>
    </div>
  );
}

function ReductionValueCard({
  label,
  value,
  unit,
  index,
}: {
  label: string;
  value: number;
  unit: string;
  index: number;
}) {
  return (
    <div className="bg-danger-bg border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-danger/70 mb-0.5">{label}</p>
        <p className="text-xl font-bold text-danger tabular-nums leading-none">
          {value.toFixed(2)}
          <span className="text-sm font-medium text-danger/60 ml-1">{unit}</span>
        </p>
      </div>
      <div className="w-7 h-7 rounded-full bg-danger/10 flex items-center justify-center text-danger text-xs font-bold">
        {index}
      </div>
    </div>
  );
}

function MinAllowableCard({ value, unit }: { value: number; unit: string }) {
  return (
    <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between">
      <div>
        <p className="text-xs font-medium text-emerald-700/70 mb-0.5">Minimum Allowable Thickness</p>
        <p className="text-xl font-bold text-emerald-700 tabular-nums leading-none">
          <span className="text-base font-semibold mr-1">≥</span>
          {value.toFixed(2)}
          <span className="text-sm font-medium text-emerald-600/70 ml-1">{unit}</span>
        </p>
      </div>
      <div className="w-7 h-7 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 text-xs font-bold">
        ✓
      </div>
    </div>
  );
}

function DocumentRefRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 bg-muted rounded-lg px-4 py-2">
      <div className="w-1.5 h-1.5 rounded-full bg-primary/50 shrink-0" />
      <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
        <span className="text-xs text-muted-foreground shrink-0">{label}:</span>
        <span className="text-sm font-semibold text-foreground font-mono tracking-tight truncate">
          {value}
        </span>
      </div>
    </div>
  );
}

function DrawingRefRow({ label, value, isPartNumber }: { label: string; value: string; isPartNumber?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-lg px-4 py-2 ${isPartNumber ? 'bg-accent/10 border border-accent/30' : 'bg-muted'}`}>
      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${isPartNumber ? 'bg-accent' : 'bg-accent/70'}`} />
      <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
        <span className="text-xs text-muted-foreground shrink-0">{label}:</span>
        <span className={`text-sm font-semibold font-mono tracking-tight truncate ${isPartNumber ? 'text-primary' : 'text-foreground'}`}>
          {value || '—'}
        </span>
      </div>
    </div>
  );
}

function NoDataState({ wingSection, spar, rib }: { wingSection: string; spar: string; rib: string }) {
  return (
    <div className="bg-card rounded-xl shadow-card border border-border p-6 text-center min-h-48 flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-3">
        <Info size={20} className="text-muted-foreground" />
      </div>
      <h3 className="text-sm font-semibold text-foreground mb-1">
        No record found for this location
      </h3>
      <p className="text-sm text-muted-foreground mb-1">
        <span className="font-medium text-foreground">{wingSection}</span> ·{' '}
        <span className="font-medium text-foreground">{spar}</span> ·{' '}
        <span className="font-medium text-foreground">{rib}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        No corrosion limit data has been entered for this combination.
        Contact your maintenance engineering team.
      </p>
    </div>
  );
}