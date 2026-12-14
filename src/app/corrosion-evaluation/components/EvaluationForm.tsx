'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  ChevronDown,
  Plus,
  Trash2,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Ruler,
  Download,
  Plane,
  Map,
} from 'lucide-react';
import { CorrosionRecord, getWingSections, getSparsForWingSection, getRibsForSpar, findRecord, PLATE_ZONES } from '@/lib/wingcorrData';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { createClient } from '@/lib/supabase/client';


interface EvaluationLine {
  id: string;
  wingSection: string;
  spar: string;
  rib: string;
  zone: string;
  measuredThickness: string;
  corrosionId: string;
  sparLocation: string;
}

interface EvaluationResult {
  lineId: string;
  wingSection: string;
  spar: string;
  rib: string;
  zone: string;
  measuredThickness: number;
  minAllowable: number;
  nominalThickness: number;
  reductionLimit: number;
  documentRef: string;
  documentRevision?: string;
  drawingRef: string;
  withinLimits: boolean;
  corrosionId: string;
}

interface EvaluationFormProps {
  records: CorrosionRecord[];
}

let lineCounter = 0;
function newLineId() {
  lineCounter += 1;
  return `line-${lineCounter}`;
}

function createEmptyLine(): EvaluationLine {
  return { id: newLineId(), wingSection: '', spar: '', rib: '', zone: '', measuredThickness: '', corrosionId: '', sparLocation: '' };
}

// In-memory cache — survives client-side navigation, cleared on full page refresh
let cachedLines: EvaluationLine[] | null = null;
let cachedResults: EvaluationResult[] | null = null;

export default function EvaluationForm({ records }: EvaluationFormProps) {
  const [lines, setLines] = useState<EvaluationLine[]>(() => cachedLines ?? [createEmptyLine()]);
  const [results, setResults] = useState<EvaluationResult[] | null>(() => cachedResults);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prefillBanner, setPrefillBanner] = useState<string | null>(null);

  const { selectedAircraft, selectedSide, getPartNumber } = useTailNumber();

  const wingSectionOptions = useMemo(() => getWingSections(records), [records]);

  // Read URL params and pre-fill first line on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const label = sp.get('label');
    const spar = sp.get('spar');
    const rib = sp.get('rib');
    const wingSection = sp.get('wingSection');
    if (!label && !spar && !rib) return;

    setLines((prev) => {
      const firstLine = prev[0];
      const updated: EvaluationLine = {
        ...firstLine,
        wingSection: wingSection ?? firstLine.wingSection,
        spar: spar ?? firstLine.spar,
        rib: rib ?? firstLine.rib,
      };
      const next = [updated, ...prev.slice(1)];
      cachedLines = next;
      return next;
    });

    if (label) {
      setPrefillBanner(`Pre-filled from visual reference: ${label}`);
    }

    // Clean URL without reload
    const url = new URL(window.location.href);
    url.searchParams.delete('label');
    url.searchParams.delete('spar');
    url.searchParams.delete('rib');
    url.searchParams.delete('nominal');
    url.searchParams.delete('limit');
    url.searchParams.delete('wingSection');
    window.history.replaceState({}, '', url.toString());
  }, []);

  const addLine = () => {
    setLines((prev) => {
      const next = [...prev, createEmptyLine()];
      cachedLines = next;
      return next;
    });
    setResults(null);
    cachedResults = null;
  };

  const removeLine = (id: string) => {
    setLines((prev) => {
      const next = prev.filter((l) => l.id !== id);
      cachedLines = next;
      return next;
    });
    setResults(null);
    cachedResults = null;
    setErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const updateLine = (id: string, field: keyof EvaluationLine, value: string) => {
    setLines((prev) => {
      const next = prev.map((l) => {
        if (l.id !== id) return l;
        if (field === 'wingSection') return { ...l, wingSection: value, spar: '', rib: '', zone: '', sparLocation: '' };
        if (field === 'spar') return { ...l, spar: value, rib: '', zone: '' };
        return { ...l, [field]: value };
      });
      cachedLines = next;
      return next;
    });
    setResults(null);
    cachedResults = null;
    setErrors((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleEvaluate = useCallback(async () => {
    const newErrors: Record<string, string> = {};

    lines.forEach((line) => {
      if (!line.corrosionId || line.corrosionId.trim() === '') {
        newErrors[line.id] = 'Enter a Corrosion ID.';
        return;
      }
      const isReinforcementPlate = line.wingSection.toLowerCase() === 'reinforcement plate';
      if (!line.wingSection || !line.spar || (!isReinforcementPlate && !line.rib)) {
        newErrors[line.id] = isReinforcementPlate
          ? 'Select wing section and plate number.' :'Select wing section, spar and rib location.';
        return;
      }
      if (isReinforcementPlate && !line.sparLocation) {
        newErrors[line.id] = 'Select a spar location.';
        return;
      }
      if (isReinforcementPlate && !line.zone) {
        newErrors[line.id] = 'Select a zone (Forward or Aft).';
        return;
      }
      const t = parseFloat(line.measuredThickness);
      if (line.measuredThickness.trim() === '' || isNaN(t) || t <= 0) {
        newErrors[line.id] = 'Enter a valid measured thickness (mm).';
      }
    });

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      setResults(null);
      return;
    }

    setErrors({});

    // Fetch latest document revisions for the document references in use
    const docRevisionMap: Record<string, string> = {};
    {
      const docNumbers = [
        ...new Set(
          lines
            .map((l) => {
              const isRPLine = l.wingSection.toLowerCase() === 'reinforcement plate';
              return findRecord(records, l.spar, l.rib, l.wingSection, isRPLine ? l.zone : null)?.documentRef1?.trim();
            })
            .filter(Boolean) as string[]
        ),
      ];
      if (docNumbers.length > 0) {
        const { data: docData } = await createClient()
          .from('documents')
          .select('document_number, revision')
          .in('document_number', docNumbers);
        (docData ?? []).forEach((d: any) => {
          if (d.revision) docRevisionMap[d.document_number] = d.revision;
        });
      }
    }

    // Fetch part numbers for each unique wing section if aircraft is selected
    const wingPartMap: Record<string, string> = {};
    if (selectedAircraft) {
      const REINFORCEMENT_PLATE = 'Reinforcement Plate';

      const uniqueKeys = [
        ...new Set(
          lines
            .filter((l) => l.wingSection)
            .map((l) =>
              l.wingSection.toLowerCase() === 'reinforcement plate' && l.sparLocation
                ? `${l.wingSection}|${l.sparLocation}`
                : l.wingSection
            )
        ),
      ];

      const msn = selectedAircraft.msn;
      const msnInt = parseInt(msn, 10);
      const supabase = createClient();

      await Promise.all(
        uniqueKeys.map(async (key) => {
          const [ws, sparLoc] = key.includes('|') ? key.split('|') : [key, undefined];
          if (!isNaN(msnInt)) {
            if (ws.toLowerCase() === 'reinforcement plate' && sparLoc) {
              const { data } = await supabase
                .from('aircraft_parts')
                .select('part_number, revision')
                .lte('msn_from', msnInt)
                .gte('msn_to', msnInt)
                .eq('side', selectedSide)
                .ilike('wing_section', ws)
                .ilike('spar_location', sparLoc)
                .maybeSingle();
              if (data?.part_number) {
                wingPartMap[key] = data.revision
                  ? `${data.part_number} / ${data.revision}`
                  : `${data.part_number} / -`;
              }
            } else {
              const { data } = await supabase
                .from('aircraft_parts')
                .select('part_number, revision')
                .lte('msn_from', msnInt)
                .gte('msn_to', msnInt)
                .eq('side', selectedSide)
                .ilike('wing_section', ws)
                .maybeSingle();
              if (data?.part_number) {
                wingPartMap[key] = data.revision
                  ? `${data.part_number} / ${data.revision}`
                  : `${data.part_number} / -`;
              }
            }
          }
        })
      );
    }

    const evaluated: EvaluationResult[] = lines.map((line) => {
      const isRP = line.wingSection.toLowerCase() === 'reinforcement plate';
      const record = findRecord(records, line.spar, line.rib, line.wingSection, isRP ? line.zone : null);
      const measured = parseFloat(line.measuredThickness);

      const REINFORCEMENT_PLATE = 'Reinforcement Plate';
      const partKey =
        line.wingSection.toLowerCase() === 'reinforcement plate' && line.sparLocation
          ? `${line.wingSection}|${line.sparLocation}`
          : line.wingSection;

      const drawingRef = wingPartMap[partKey] ?? (record?.drawingRef1 ?? '');

      if (!record) {
        return {
          lineId: line.id,
          wingSection: line.wingSection,
          spar: line.spar,
          rib: line.rib,
          zone: line.zone,
          measuredThickness: measured,
          minAllowable: 0,
          nominalThickness: 0,
          reductionLimit: 0,
          documentRef: 'No record found',
          documentRevision: undefined,
          drawingRef,
          withinLimits: false,
          corrosionId: line.corrosionId,
        };
      }

      const minAllowable = record.nominalThickness1 - record.reductionLimit1;
      return {
        lineId: line.id,
        wingSection: line.wingSection,
        spar: line.spar,
        rib: line.rib,
        zone: line.zone,
        measuredThickness: measured,
        minAllowable,
        nominalThickness: record.nominalThickness1,
        reductionLimit: record.reductionLimit1,
        documentRef: record.documentRef1,
        documentRevision: docRevisionMap[record.documentRef1?.trim?.() ?? ''] ?? undefined,
        drawingRef,
        withinLimits: measured >= minAllowable,
        corrosionId: line.corrosionId,
      };
    });

    setResults(evaluated);
    cachedResults = evaluated;
  }, [lines, records, selectedAircraft, selectedSide, getPartNumber]);

  const passCount = results?.filter((r) => r.withinLimits).length ?? 0;
  const failCount = results ? results.length - passCount : 0;

  const generateTextReport = () => {
    if (!results) return;

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const separator = '='.repeat(60);
    const divider = '-'.repeat(60);

    const reportLines: string[] = [
      separator,
      '         WING CORROSION EVALUATION REPORT',
      separator,
      `Date       : ${dateStr}`,
      `Time       : ${timeStr}`,
    ];

    if (selectedAircraft) {
      reportLines.push(`Aircraft   : ${selectedAircraft.tailNumber}`);
      reportLines.push(`MSN        : ${selectedAircraft.msn}`);
      reportLines.push(`Wing Side  : ${selectedSide} Wing`);
    }

    reportLines.push(
      `Areas      : ${results.length}`,
      `Within Limits : ${passCount}`,
      `Out of Limits : ${failCount}`,
      separator,
      '',
    );

    results.forEach((r, idx) => {
      const status = r.withinLimits ? 'WITHIN LIMITS' : 'OUT OF LIMITS';
      reportLines.push(`AREA ${idx + 1}:`);
      reportLines.push(`Corrosion ID       : ${r.corrosionId || 'N/A'}`);
      reportLines.push(`Location           : ${r.wingSection}, ${r.spar}${r.zone ? ` (${r.zone})` : ''}${r.rib ? `, ${r.rib}` : ''}`);
      if (r.documentRef !== 'No record found') {
        reportLines.push(`Nominal Thickness  : ${r.nominalThickness.toFixed(2)} mm`);
        reportLines.push(`Reduction Limit    : ${r.reductionLimit.toFixed(2)} mm`);
        reportLines.push(`Lowest Measured Thickness : ${r.measuredThickness.toFixed(2)} mm`);
      }
      reportLines.push(`Status             : ${status}`);
      if (!r.withinLimits) reportLines.push(`Action             : *** RAISE TO ENGINEERING ***`);
      if (r.drawingRef) reportLines.push(`Drawing Reference  : ${r.drawingRef}`);
      reportLines.push(`Document Reference : ${r.documentRef}${r.documentRevision ? ` / Rev ${r.documentRevision}` : ''}`);
      reportLines.push(divider);
      reportLines.push('');
    });

    reportLines.push('NOTE: Always confirm against the current document revision');
    reportLines.push('before performing maintenance. For reference only.');
    reportLines.push(separator);

    const blob = new Blob([reportLines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `corrosion-evaluation-${now.toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Pre-fill banner from visual reference */}
      {prefillBanner && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-primary/8 border border-primary/20 rounded-lg">
          <div className="flex items-center gap-2">
            <Map size={13} className="text-primary shrink-0" />
            <span className="text-xs font-semibold text-primary">{prefillBanner}</span>
          </div>
          <button
            onClick={() => setPrefillBanner(null)}
            className="text-muted-foreground hover:text-foreground text-xs"
            aria-label="Dismiss banner"
          >
            ✕
          </button>
        </div>
      )}

      {/* Aircraft banner */}
      {selectedAircraft ? (
        <div className="flex items-center gap-2 bg-primary/8 border border-primary/20 rounded-lg px-4 py-2.5">
          <Plane size={14} className="text-primary shrink-0" />
          <span className="text-sm font-semibold text-primary">{selectedAircraft.tailNumber}</span>
          <span className="text-xs text-muted-foreground">· MSN {selectedAircraft.msn}</span>
          <span className="text-xs font-bold text-primary ml-1">· {selectedSide} Wing</span>
        </div>
      ) : null}

      {/* Measurement Lines — each row is an independent form card */}
      <div className="space-y-3">
        {lines.map((line, idx) => (
          <MeasurementRow
            key={line.id}
            line={line}
            index={idx + 1}
            wingSectionOptions={wingSectionOptions}
            records={records}
            error={errors[line.id]}
            onUpdate={updateLine}
            onRemove={lines.length > 1 ? () => removeLine(line.id) : undefined}
            selectedAircraft={selectedAircraft}
            selectedSide={selectedSide}
          />
        ))}
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between">
        <button
          onClick={addLine}
          className="flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
          aria-label="Add measurement line"
        >
          <Plus size={15} />
          Add Line
        </button>
        <button
          onClick={handleEvaluate}
          className="flex items-center gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-primary-foreground font-semibold text-sm px-5 py-2 rounded-lg transition-all duration-150 shadow-sm"
          aria-label="Evaluate all measurement lines"
        >
          <ClipboardCheck size={15} />
          Evaluate
        </button>
      </div>

      {/* Report */}
      {results && (
        <div className="bg-card rounded-xl shadow-card border border-border overflow-hidden">
          {/* Report header */}
          <div className="bg-primary px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-primary-foreground text-xs font-semibold tracking-widest uppercase mb-0.5">
                Evaluation Report
              </p>
              <h2 className="text-primary-foreground text-base font-bold leading-tight">
                {results.length} Area{results.length !== 1 ? 's' : ''} Evaluated
                {selectedAircraft && (
                  <span className="text-sm font-normal opacity-80 ml-2">
                    · {selectedAircraft.tailNumber} (MSN {selectedAircraft.msn}) · {selectedSide} Wing
                  </span>
                )}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {passCount > 0 && (
                <span className="flex items-center gap-1 bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 rounded-full px-3 py-1 text-xs font-semibold">
                  <CheckCircle2 size={12} />
                  {passCount} Within Limits
                </span>
              )}
              {failCount > 0 && (
                <span className="flex items-center gap-1 bg-red-500/20 border border-red-400/40 text-red-100 rounded-full px-3 py-1 text-xs font-semibold">
                  <XCircle size={12} />
                  {failCount} Out of Limits
                </span>
              )}
              <button
                onClick={generateTextReport}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 active:scale-[0.97] text-primary-foreground text-xs font-semibold px-3 py-1.5 rounded-lg transition-all duration-150 border border-white/20"
                aria-label="Download text report"
              >
                <Download size={13} />
                Download Report
              </button>
            </div>
          </div>

          {/* Result rows */}
          <div className="divide-y divide-border">
            {results.map((result, idx) => (
              <ResultRow key={result.lineId} result={result} index={idx + 1} />
            ))}
          </div>

          {/* Warning */}
          <div className="border-t border-border px-4 py-3 flex items-start gap-2 bg-amber-50/50">
            <AlertTriangle size={13} className="text-warning mt-0.5 shrink-0" />
            <p className="text-xs text-warning leading-relaxed">
              <span className="font-semibold">Always verify:</span> Confirm against the current document revision before performing maintenance. This evaluation is for reference only.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Measurement Row — independent form card ─── */
interface MeasurementRowProps {
  line: EvaluationLine;
  index: number;
  wingSectionOptions: string[];
  records: CorrosionRecord[];
  error?: string;
  onUpdate: (id: string, field: keyof EvaluationLine, value: string) => void;
  onRemove?: () => void;
  selectedAircraft?: { tailNumber: string; msn: string } | null;
  selectedSide?: string;
}

function MeasurementRow({ line, index, wingSectionOptions, records, error, onUpdate, onRemove, selectedAircraft, selectedSide }: MeasurementRowProps) {
  const isReinforcementPlate = line.wingSection.toLowerCase() === 'reinforcement plate';

  const [sparLocationOptions, setSparLocationOptions] = useState<string[]>([]);
  const [loadingSparLocations, setLoadingSparLocations] = useState(false);

  // Load spar locations from aircraft_parts when Reinforcement Plate + aircraft selected
  useEffect(() => {
    if (!isReinforcementPlate || !selectedAircraft) {
      setSparLocationOptions([]);
      return;
    }
    setLoadingSparLocations(true);
    const supabase = createClient();
    const msnInt = parseInt(selectedAircraft.msn, 10);

    let query = supabase
      .from('aircraft_parts')
      .select('spar_location')
      .eq('side', selectedSide ?? 'LH')
      .ilike('wing_section', line.wingSection)
      .not('spar_location', 'is', null)
      .order('spar_location', { ascending: true });

    if (!isNaN(msnInt)) {
      query = query.lte('msn_from', msnInt).gte('msn_to', msnInt);
    }

    query.then(({ data }) => {
      const unique = [...new Set((data ?? []).map((r: any) => r.spar_location).filter(Boolean))];
      setSparLocationOptions(unique);
      setLoadingSparLocations(false);
    });
  }, [isReinforcementPlate, selectedAircraft, selectedSide, line.wingSection]);

  const sparOptions = useMemo(() => {
    if (!line.wingSection) return [];
    return getSparsForWingSection(records, line.wingSection);
  }, [line.wingSection, records]);

  const ribOptions = useMemo(() => {
    if (!line.spar || isReinforcementPlate) return [];
    return getRibsForSpar(records, line.spar, line.wingSection);
  }, [line.spar, line.wingSection, isReinforcementPlate, records]);

  return (
    <div className={`bg-card rounded-xl border ${error ? 'border-danger/50 bg-red-50/20' : 'border-border'} shadow-card overflow-hidden`}>
      {/* Row header */}
      <div className="flex items-center justify-between px-4 py-2 bg-secondary/40 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold shrink-0">
            {index}
          </div>
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Measurement Area {index}
          </span>
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-danger hover:bg-danger/10 transition-colors"
            aria-label={`Remove line ${index}`}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {/* Form fields */}
      <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* Corrosion ID */}
        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            Corrosion ID <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={line.corrosionId}
            onChange={(e) => onUpdate(line.id, 'corrosionId', e.target.value)}
            placeholder="e.g. 2091234-A1"
            className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 placeholder:text-muted-foreground/50"
            aria-label={`Corrosion ID for line ${index}`}
          />
        </div>

        {/* Wing Section */}
        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            Wing Section <span className="text-danger">*</span>
          </label>
          <div className="relative">
            <select
              value={line.wingSection}
              onChange={(e) => onUpdate(line.id, 'wingSection', e.target.value)}
              className="w-full appearance-none bg-background border border-border rounded-md px-3 py-2 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50"
              aria-label={`Wing section for line ${index}`}
            >
              <option value="">— Select Wing Section —</option>
              {wingSectionOptions.map((ws) => (
                <option key={ws} value={ws}>{ws}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
        </div>

        {/* Spar Location / Plate Number */}
        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            {isReinforcementPlate ? 'Plate Number' : 'Spar Location'} <span className="text-danger">*</span>
          </label>
          <div className="relative">
            <select
              value={line.spar}
              onChange={(e) => onUpdate(line.id, 'spar', e.target.value)}
              disabled={!line.wingSection}
              className="w-full appearance-none bg-background border border-border rounded-md px-3 py-2 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border"
              aria-label={`${isReinforcementPlate ? 'Plate number' : 'Spar location'} for line ${index}`}
            >
              <option value="">
                {line.wingSection
                  ? isReinforcementPlate
                    ? '— Select Plate Number —' :'— Select Spar —' :'— Select wing section first —'}
              </option>
              {sparOptions.map((spar) => (
                <option key={spar} value={spar}>{spar}</option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
        </div>

        {/* Spar Location dropdown — only for Reinforcement Plate, after Plate Number selected */}
        {isReinforcementPlate && line.spar && (
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Spar Location <span className="text-danger">*</span>
            </label>
            <div className="relative">
              {loadingSparLocations ? (
                <div className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-muted-foreground flex items-center gap-2">
                  <span className="animate-spin inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full" />
                  Loading…
                </div>
              ) : (
                <>
                  <select
                    value={line.sparLocation}
                    onChange={(e) => onUpdate(line.id, 'sparLocation', e.target.value)}
                    className="w-full appearance-none bg-background border border-border rounded-md px-3 py-2 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50"
                    aria-label={`Spar location for line ${index}`}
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

        {/* Rib Location — only rendered for non-Reinforcement Plate rows */}
        {!isReinforcementPlate && (
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Rib Location <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <select
                value={line.rib}
                onChange={(e) => onUpdate(line.id, 'rib', e.target.value)}
                disabled={!line.spar}
                className="w-full appearance-none bg-background border border-border rounded-md px-3 py-2 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 cursor-pointer hover:border-primary/50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border"
                aria-label={`Rib location for line ${index}`}
              >
                <option value="">{line.spar ? '— Select Rib —' : '— Select spar first —'}</option>
                {ribOptions.map((rib) => (
                  <option key={rib} value={rib}>{rib}</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        )}

        {/* Zone selector — only for Reinforcement Plate, shown after Spar Location is selected */}
        {isReinforcementPlate && line.sparLocation && (
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              Zone <span className="text-danger">*</span>
            </label>
            <div className="flex items-center gap-1 bg-secondary/50 border border-border rounded-lg p-0.5">
              {PLATE_ZONES.map((zone) => (
                <button
                  key={zone}
                  type="button"
                  onClick={() => onUpdate(line.id, 'zone', zone)}
                  className={`flex-1 py-1.5 rounded-md text-xs font-bold transition-all duration-150 ${
                    line.zone === zone
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  }`}
                  aria-label={`Select ${zone} zone for line ${index}`}
                  aria-pressed={line.zone === zone}
                >
                  {zone}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Measured Thickness */}
        <div>
          <label className="block text-xs font-semibold text-foreground mb-1.5">
            Lowest Measured Thickness (mm) <span className="text-danger">*</span>
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={line.measuredThickness}
            onChange={(e) => onUpdate(line.id, 'measuredThickness', e.target.value)}
            placeholder="e.g. 2.85"
            className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-ring transition-all duration-150 placeholder:text-muted-foreground/50"
            aria-label={`Lowest measured thickness for line ${index}`}
          />
        </div>
      </div>

      {error && (
        <div className="px-4 pb-3">
          <p className="text-xs text-danger flex items-center gap-1">
            <AlertTriangle size={11} />
            {error}
          </p>
        </div>
      )}
    </div>
  );
}

/* ─── Result Row ─── */
function ResultRow({ result, index }: { result: EvaluationResult; index: number }) {
  const withinLimits = result.withinLimits;
  const noRecord = result.documentRef === 'No record found';
  const isReinforcementPlate = result.wingSection.toLowerCase() === 'reinforcement plate';

  return (
    <div className={`px-4 py-4 ${withinLimits ? 'bg-emerald-50/30' : 'bg-red-50/30'}`}>
      <div className="flex items-start gap-4">
        {/* Status icon */}
        <div className="shrink-0 mt-0.5">
          {withinLimits ? (
            <CheckCircle2 size={20} className="text-emerald-600" />
          ) : (
            <XCircle size={20} className="text-danger" />
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <span className="text-xs font-bold text-muted-foreground">#{index}</span>
            <span className="text-sm font-bold text-foreground">
              {result.wingSection} · {result.spar}{!isReinforcementPlate && result.rib ? ` · ${result.rib}` : ''}{isReinforcementPlate && result.zone ? ` · ${result.zone}` : ''}
            </span>
            {result.corrosionId && (
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full border bg-amber-50 border-amber-300 text-amber-700">
                ID: {result.corrosionId}
              </span>
            )}
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
                withinLimits
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-700' :'bg-red-100 border-red-300 text-danger'
              }`}
            >
              {withinLimits ? '✓ Within Limits' : '✗ Out of Limits'}
            </span>
            {!withinLimits && (
              <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border bg-orange-100 border-orange-400 text-orange-700">
                <AlertTriangle size={11} />
                Raise to Engineering
              </span>
            )}
          </div>

          {/* Thickness values */}
          {!noRecord && (
            <div className="flex flex-wrap gap-3 mb-2">
              <ThicknessChip
                label="Measured"
                value={result.measuredThickness}
                color="text-foreground"
                bg="bg-secondary/60 border-border"
              />
              <ThicknessChip
                label="Min Allowable"
                value={result.minAllowable}
                color="text-emerald-700"
                bg="bg-emerald-50 border-emerald-200"
              />
              <ThicknessChip
                label="Nominal"
                value={result.nominalThickness}
                color="text-primary"
                bg="bg-primary/5 border-primary/20"
              />
              <ThicknessChip
                label="Reduction Limit"
                value={result.reductionLimit}
                color="text-danger"
                bg="bg-red-50 border-red-200"
              />
            </div>
          )}

          {/* References */}
          <div className="flex flex-wrap gap-2">
            {result.drawingRef && (
              <span className="flex items-center gap-1.5 text-xs bg-accent/10 border border-accent/30 rounded-md px-2.5 py-1 font-mono text-primary font-semibold">
                <Ruler size={11} className="text-accent shrink-0" />
                {result.drawingRef}
              </span>
            )}
            <span className="flex items-center gap-1.5 text-xs bg-muted border border-border rounded-md px-2.5 py-1 font-mono text-foreground">
              <FileText size={11} className="text-muted-foreground shrink-0" />
              {result.documentRef}{result.documentRevision ? ` / Rev ${result.documentRevision}` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ThicknessChip({
  label,
  value,
  color,
  bg,
}: {
  label: string;
  value: number;
  color: string;
  bg: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 border rounded-md px-2.5 py-1 ${bg}`}>
      <span className="text-xs text-muted-foreground">{label}:</span>
      <span className={`text-sm font-bold tabular-nums ${color}`}>{value.toFixed(2)}</span>
      <span className="text-xs text-muted-foreground">mm</span>
    </div>
  );
}
