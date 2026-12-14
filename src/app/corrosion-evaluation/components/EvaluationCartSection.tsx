'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { ShoppingCart, Trash2, CheckCircle2, XCircle, AlertTriangle, Loader2, Download, Plane, RefreshCw, ClipboardList, FileText, Users, ChevronDown, Printer, Mail } from 'lucide-react';
import { useEvaluationCart, CartEntry } from '@/contexts/EvaluationCartContext';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase/client';

interface UserOption {
  id: string;
  username: string;
  employeeId: string;
}

export default function EvaluationCartSection() {
  const { cartEntries, removeEntry, loadCartForMsn, loading, clearCart, viewingUserId, setViewingUserId, viewingUserEntries, loadingViewingUser } = useEvaluationCart();
  const { selectedAircraft } = useTailNumber();
  const { profile, isAdmin, user } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [partNumbers, setPartNumbers] = useState<Record<string, { partNumber: string; revision?: string | null }>>({});
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [allUsers, setAllUsers] = useState<UserOption[]>([]);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [viewingUserProfile, setViewingUserProfile] = useState<UserOption | null>(null);
  const [emailSending, setEmailSending] = useState(false);
  const [emailStatus, setEmailStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [emailError, setEmailError] = useState<string | null>(null);

  // Load all users for admin dropdown
  useEffect(() => {
    if (!isAdmin) return;
    const supabase = createClient();
    supabase
      .from('user_profiles')
      .select('id, username, employee_id')
      .order('username', { ascending: true })
      .then(({ data }: any) => {
        if (data) {
          setAllUsers(data.map((u: any) => ({ id: u.id, username: u.username, employeeId: u.employee_id })));
        }
      });
  }, [isAdmin]);

  // Track viewing user profile
  useEffect(() => {
    if (viewingUserId) {
      const u = allUsers.find((u) => u.id === viewingUserId);
      setViewingUserProfile(u || null);
    } else {
      setViewingUserProfile(null);
    }
  }, [viewingUserId, allUsers]);

  // Load cart from Supabase when aircraft is selected
  // The EvaluationCartContext auto-loads the cart when user + aircraft are ready.
  // This effect only triggers a manual reload when the user clicks Refresh (loaded resets to false).
  const loadedMsnRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedAircraft?.msn) return;
    // Use user.id (immediately available from auth session) instead of profile?.id
    // which loads asynchronously and may be null on first render, causing all users
    // to share the same cache key temporarily.
    const key = `${selectedAircraft.msn}::${user?.id ?? ''}`;
    // On first mount or after a manual refresh, trigger a reload
    if (!loaded || loadedMsnRef.current !== key) {
      loadedMsnRef.current = key;
      loadCartForMsn(selectedAircraft.msn).then(() => setLoaded(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAircraft?.msn, loaded, user?.id]);

  // Determine which entries to display
  const displayEntries = viewingUserId ? viewingUserEntries : cartEntries;
  const displayLoading = viewingUserId ? loadingViewingUser : loading;

  // Fetch part numbers for all unique wing sections in the cart
  useEffect(() => {
    if (!selectedAircraft || displayEntries.length === 0) {
      setPartNumbers({});
      return;
    }

    const msn = selectedAircraft.msn;
    const msnInt = parseInt(msn, 10);
    if (isNaN(msnInt)) return;

    const supabase = createClient();

    const uniquePairs = [
      ...new Map(
        displayEntries
          .filter((e) => e.wingSection && e.wingside)
          .map((e) => {
            const isRP = e.wingSection?.toLowerCase() === 'reinforcement plate';
            const key = isRP && e.sparLocation
              ? `${e.wingSection}|${e.wingside}|${e.sparLocation}`
              : `${e.wingSection}|${e.wingside}`;
            return [key, { ws: e.wingSection as string, side: e.wingside, sparLocation: isRP ? e.sparLocation : undefined }];
          })
      ).values(),
    ];

    Promise.all(
      uniquePairs.map(async ({ ws, side, sparLocation }) => {
        const isRP = ws.toLowerCase() === 'reinforcement plate';
        const key = isRP && sparLocation
          ? `${ws}|${side}|${sparLocation}`
          : `${ws}|${side}`;

        let query = supabase
          .from('aircraft_parts')
          .select('part_number, revision')
          .lte('msn_from', msnInt)
          .gte('msn_to', msnInt)
          .eq('side', side)
          .eq('wing_section', ws);

        if (isRP && sparLocation) {
          query = query.ilike('spar_location', sparLocation);
        }

        const { data } = await query.maybeSingle();
        return { key, partNumber: data ? { partNumber: data.part_number, revision: data.revision } : null };
      })
    ).then((results) => {
      const map: Record<string, { partNumber: string; revision?: string | null }> = {};
      results.forEach(({ key, partNumber }) => {
        if (partNumber) map[key] = partNumber;
      });
      setPartNumbers(map);
    });
  }, [selectedAircraft, displayEntries]);

  const handleRefresh = () => {
    if (selectedAircraft?.msn) {
      setLoaded(false);
      setPartNumbers({});
    }
  };

  const handleClearAll = async () => {
    setClearing(true);
    await clearCart();
    setClearing(false);
    setShowClearConfirm(false);
  };

  const getEntryPartNumber = (entry: CartEntry): { partNumber: string; revision?: string | null } | undefined => {
    if (!entry.wingSection || !entry.wingside) return undefined;
    const isRP = entry.wingSection.toLowerCase() === 'reinforcement plate';
    const key = isRP && entry.sparLocation
      ? `${entry.wingSection}|${entry.wingside}|${entry.sparLocation}`
      : `${entry.wingSection}|${entry.wingside}`;
    return partNumbers[key];
  };

  const passCount = displayEntries.filter((e) => e.withinLimits).length;
  const failCount = displayEntries.length - passCount;

  // Determine whose info to show in report
  const reportTechName = viewingUserProfile?.username ?? profile?.username ?? '';
  const reportEmpId = viewingUserProfile?.employeeId ?? profile?.employeeId ?? '';

  const buildReportLines = useCallback(() => {
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const sep = '='.repeat(60);
    const div = '-'.repeat(60);

    const lines: string[] = [
      sep,
      '      WING CORROSION EVALUATION REPORT (HOTSPOT QUEUE)',
      sep,
      `Date       : ${dateStr}`,
      `Time       : ${timeStr}`,
    ];
    if (reportTechName) lines.push(`Technician : ${reportTechName}`);
    if (reportEmpId) lines.push(`Employee ID: ${reportEmpId}`);
    if (selectedAircraft) {
      lines.push(`Aircraft   : ${selectedAircraft.tailNumber}`);
      lines.push(`MSN        : ${selectedAircraft.msn}`);
    }
    lines.push(`Areas      : ${displayEntries.length}`);
    lines.push(`Within Limits : ${passCount}`);
    lines.push(`Out of Limits : ${failCount}`);
    lines.push(sep, '');

    displayEntries.forEach((entry, idx) => {
      const status = entry.withinLimits ? 'WITHIN LIMITS' : 'OUT OF LIMITS';
      const minAllowable = entry.nominalThickness - entry.reductionLimit;
      const pn = getEntryPartNumber(entry);
      lines.push(`AREA ${idx + 1}:`);
      lines.push(`Corrosion ID       : ${entry.corrosionId}`);
      lines.push(`Hotspot            : ${entry.hotspotLabel}`);
      if (entry.zoneLabel) lines.push(`Zone               : ${entry.zoneLabel}`);
      if (entry.wingSection) lines.push(`Wing Section       : ${entry.wingSection}`);
      if (entry.stringer) lines.push(`Spar               : ${entry.stringer}`);
      if (entry.rib) lines.push(`Rib                : ${entry.rib}`);
      lines.push(`Nominal Thickness  : ${entry.nominalThickness.toFixed(2)} mm`);
      lines.push(`Min Allowable      : ${minAllowable.toFixed(2)} mm`);
      lines.push(`Reduction Limit    : ${entry.reductionLimit.toFixed(2)} mm`);
      lines.push(`Lowest Measured    : ${entry.measuredThickness.toFixed(2)} mm`);
      if (pn) {
        const drawingRef = `${pn.partNumber} / Rev ${pn.revision ?? '-'}`;
        lines.push(`Part Number        : ${drawingRef}`);
      }
      if (entry.note) lines.push(`Document Ref       : ${entry.note}${entry.documentRevision ? ` / Rev ${entry.documentRevision}` : ''}`);
      if (entry.hotzoneNotes) {
        const noteLines = entry.hotzoneNotes.split(/\r?\n/);
        lines.push(`Notes              : ${noteLines[0]}`);
        noteLines.slice(1).forEach((l) => lines.push(`                     ${l}`));
      }
      lines.push(`Status             : ${status}`);
      if (!entry.withinLimits || entry.raiseToEngineering) lines.push(`Action             : *** RAISE TO ENGINEERING ***`);
      lines.push(div, '');
    });

    lines.push('NOTE: Always confirm against the current document revision.');
    lines.push(sep);
    return lines;
  }, [displayEntries, reportTechName, reportEmpId, selectedAircraft, passCount, failCount, getEntryPartNumber]);

  const handlePrint = () => {
    if (displayEntries.length === 0) return;
    window.print();
  };

  const generateReport = () => {
    if (displayEntries.length === 0) return;
    const now = new Date();
    const lines = buildReportLines();
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `corrosion-evaluation-${now.toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleEmailToEngineering = async () => {
    if (displayEntries.length === 0) return;
    setEmailSending(true);
    setEmailStatus('idle');
    setEmailError(null);

    try {
      const lines = buildReportLines();
      const reportText = lines.join('\n');
      const supabase = createClient();

      const { error } = await supabase.functions.invoke('send-evaluation-email', {
        body: {
          reportText,
          techName: reportTechName,
          empId: reportEmpId,
          tailNumber: selectedAircraft?.tailNumber ?? '',
          msn: selectedAircraft?.msn ?? '',
          passCount,
          failCount,
          totalCount: displayEntries.length,
        },
      });

      if (error) {
        setEmailStatus('error');
        setEmailError(error.message ?? 'Failed to send email');
      } else {
        setEmailStatus('success');
        setTimeout(() => setEmailStatus('idle'), 4000);
      }
    } catch (err: any) {
      setEmailStatus('error');
      setEmailError(err?.message ?? 'Unexpected error');
    } finally {
      setEmailSending(false);
    }
  };

  if (!selectedAircraft) {
    return (
      <div className="bg-card border border-border rounded-xl px-5 py-6 flex items-center gap-3 text-muted-foreground">
        <Plane size={16} className="shrink-0" />
        <p className="text-sm">Select an aircraft to view queued evaluations.</p>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      {/* Header */}
      <div className="bg-primary px-4 py-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <ClipboardList size={16} className="text-white/80" />
          <div>
            <p className="text-white font-bold text-sm leading-tight">
              Evaluation Queue
              <span className="ml-2 text-xs font-normal text-white/70">
                {selectedAircraft.tailNumber} · MSN {selectedAircraft.msn}
              </span>
            </p>
            <p className="text-white/60 text-xs mt-0.5">
              {viewingUserProfile
                ? `Viewing: ${viewingUserProfile.username} (${viewingUserProfile.employeeId})`
                : profile
                ? `${profile.username} · ${profile.employeeId}`
                : 'Submitted from hotspot popups'
              } · {displayEntries.length} entr{displayEntries.length === 1 ? 'y' : 'ies'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {passCount > 0 && (
            <span className="flex items-center gap-1 bg-emerald-500/20 border border-emerald-400/40 text-emerald-100 rounded-full px-2.5 py-0.5 text-xs font-semibold">
              <CheckCircle2 size={11} />
              {passCount} OK
            </span>
          )}
          {failCount > 0 && (
            <span className="flex items-center gap-1 bg-red-500/20 border border-red-400/40 text-red-100 rounded-full px-2.5 py-0.5 text-xs font-semibold">
              <XCircle size={11} />
              {failCount} OOL
            </span>
          )}
          <button
            onClick={handleRefresh}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Refresh from database"
          >
            <RefreshCw size={13} />
          </button>
          {/* Clear All — only for own cart */}
          {!viewingUserId && cartEntries.length > 0 && (
            <button
              onClick={() => setShowClearConfirm(true)}
              className="flex items-center gap-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-100 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border border-red-400/30"
            >
              <Trash2 size={12} />
              Clear All
            </button>
          )}
          {/* Print */}
          <button
            onClick={handlePrint}
            disabled={displayEntries.length === 0}
            className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border border-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Print evaluation"
          >
            <Printer size={12} />
            Print
          </button>
          {/* Download Report */}
          <button
            onClick={generateReport}
            disabled={displayEntries.length === 0}
            className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border border-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
            title="Download report as text file"
          >
            <Download size={12} />
            Download Report
          </button>
          {/* Email to Engineering */}
          <button
            onClick={handleEmailToEngineering}
            disabled={displayEntries.length === 0 || emailSending}
            className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${
              emailStatus === 'success' ?'bg-emerald-500/30 border-emerald-400/50 text-emerald-100'
                : emailStatus === 'error' ?'bg-red-500/30 border-red-400/50 text-red-100' :'bg-white/15 hover:bg-white/25 text-white border-white/20'
            }`}
            title="Email report to engineering"
          >
            {emailSending ? (
              <Loader2 size={12} className="animate-spin" />
            ) : emailStatus === 'success' ? (
              <CheckCircle2 size={12} />
            ) : emailStatus === 'error' ? (
              <XCircle size={12} />
            ) : (
              <Mail size={12} />
            )}
            {emailSending ? 'Sending…' : emailStatus === 'success' ? 'Sent!' : emailStatus === 'error' ? 'Failed' : 'Email to Engineering'}
          </button>
        </div>
      </div>

      {/* Email error banner */}
      {emailStatus === 'error' && emailError && (
        <div className="border-b border-border px-4 py-2.5 bg-red-50 flex items-center gap-2">
          <AlertTriangle size={13} className="text-red-600 shrink-0" />
          <p className="text-xs text-red-700 font-medium">{emailError}</p>
          <button onClick={() => { setEmailStatus('idle'); setEmailError(null); }} className="ml-auto text-xs text-red-500 hover:text-red-700 font-semibold">Dismiss</button>
        </div>
      )}

      {/* Admin user selector */}
      {isAdmin && (
        <div className="border-b border-border px-4 py-2.5 bg-secondary/30 flex items-center gap-3">
          <Users size={13} className="text-muted-foreground shrink-0" />
          <span className="text-xs font-semibold text-muted-foreground">View cart as:</span>
          <div className="relative">
            <button
              onClick={() => setUserDropdownOpen((v) => !v)}
              className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-secondary/60 transition-colors"
            >
              {viewingUserProfile ? `${viewingUserProfile.username} (${viewingUserProfile.employeeId})` : 'My Cart'}
              <ChevronDown size={12} className="text-muted-foreground" />
            </button>
            {userDropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-56 bg-card border border-border rounded-xl shadow-lg z-50 overflow-hidden">
                <button
                  onClick={() => { setViewingUserId(null); setUserDropdownOpen(false); }}
                  className={`w-full text-left px-3 py-2 text-xs transition-colors ${!viewingUserId ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-secondary/60 text-foreground'}`}
                >
                  My Cart
                </button>
                {allUsers.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => { setViewingUserId(u.id); setUserDropdownOpen(false); }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between ${viewingUserId === u.id ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-secondary/60 text-foreground'}`}
                  >
                    <span>{u.username}</span>
                    <span className="text-muted-foreground font-mono">{u.employeeId}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Clear All Confirmation */}
      {showClearConfirm && (
        <div className="border-b border-border px-4 py-3 bg-red-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-600 shrink-0" />
            <p className="text-sm text-red-800 font-medium">Clear all {cartEntries.length} evaluation{cartEntries.length !== 1 ? 's' : ''} from your cart? This cannot be undone.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleClearAll}
              disabled={clearing}
              className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all disabled:opacity-60"
            >
              {clearing ? <Loader2 size={11} className="animate-spin" /> : null}
              {clearing ? 'Clearing…' : 'Yes, Clear All'}
            </button>
            <button
              onClick={() => setShowClearConfirm(false)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-lg hover:bg-secondary/60 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      {displayLoading ? (
        <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
          <Loader2 size={16} className="animate-spin" />
          <span className="text-sm">Loading queue…</span>
        </div>
      ) : displayEntries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
          <ShoppingCart size={24} className="opacity-30" />
          <p className="text-sm">No evaluations queued yet.</p>
          <p className="text-xs text-muted-foreground/60">
            Tap a hotspot on a drawing and use the Evaluate button to add entries here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {displayEntries.map((entry, idx) => (
            <CartEntryRow
              key={entry.id}
              entry={entry}
              index={idx + 1}
              partNumber={getEntryPartNumber(entry)}
              onRemove={viewingUserId ? undefined : () => removeEntry(entry.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CartEntryRow({
  entry,
  index,
  partNumber,
  onRemove,
}: {
  entry: CartEntry;
  index: number;
  partNumber?: { partNumber: string; revision?: string | null };
  onRemove?: () => void;
}) {
  const [removing, setRemoving] = useState(false);

  const handleRemove = async () => {
    if (!onRemove) return;
    setRemoving(true);
    await onRemove();
  };

  const minAllowable = entry.nominalThickness - entry.reductionLimit;

  return (
    <div className={`px-4 py-3.5 flex items-start gap-3 ${entry.withinLimits ? 'bg-emerald-50/20' : 'bg-red-50/20'}`}>
      {/* Status icon */}
      <div className="shrink-0 mt-0.5">
        {entry.withinLimits ? (
          <CheckCircle2 size={18} className="text-emerald-600" />
        ) : (
          <XCircle size={18} className="text-destructive" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {/* Title row */}
        <div className="flex items-center gap-2 flex-wrap mb-1.5">
          <span className="text-xs text-muted-foreground font-bold">{index})</span>
          <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full border bg-amber-50 border-amber-300 text-amber-700">
            {entry.corrosionId}
          </span>
          {entry.zoneLabel && (
            <>
              <span className="text-sm font-bold text-foreground">{entry.zoneLabel}</span>
              <span className="text-muted-foreground/40">·</span>
            </>
          )}
          <span className="text-sm font-bold text-foreground">{entry.hotspotLabel}</span>
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${
              entry.withinLimits
                ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-red-100 border-red-300 text-destructive'
            }`}
          >
            {entry.withinLimits ? '✓ Within Limits' : '✗ Out of Limits'}
          </span>
          {(!entry.withinLimits || entry.raiseToEngineering) && (
            <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border bg-orange-100 border-orange-400 text-orange-700">
              <AlertTriangle size={10} />
              Raise to Engineering
            </span>
          )}
        </div>

        {/* Thickness row */}
        <div className="flex flex-wrap gap-2 mb-1.5">
          <ThicknessChip label="Measured" value={entry.measuredThickness} color="text-foreground" bg="bg-secondary/60 border-border" />
          <ThicknessChip label="Min Allowable" value={minAllowable} color="text-emerald-700" bg="bg-emerald-50 border-emerald-200" />
          <ThicknessChip label="Nominal" value={entry.nominalThickness} color="text-primary" bg="bg-primary/5 border-primary/20" />
          <ThicknessChip label="Reduction Limit" value={entry.reductionLimit} color="text-amber-700" bg="bg-amber-50 border-amber-200" />
        </div>

        {/* Part number + Doc ref row */}
        <div className="flex flex-wrap gap-2 mb-1.5">
          {partNumber && (
            <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border bg-primary/5 border-primary/30 text-primary font-semibold font-mono">
              <span className="font-sans font-medium not-italic">Drawing Reference</span>
              {partNumber.partNumber}
              <span> / Rev {partNumber.revision ?? '-'}</span>
            </span>
          )}
          {entry.note && (
            <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border bg-slate-50 border-slate-200 text-slate-700">
              <FileText size={10} />
              {entry.note}{entry.documentRevision ? ` / Rev ${entry.documentRevision}` : ''}
            </span>
          )}
        </div>

        {entry.hotzoneNotes && (
          <div className="mb-1.5 flex items-start gap-1.5 text-xs rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-slate-700">
            <FileText size={10} className="shrink-0 mt-0.5" />
            <p className="whitespace-pre-wrap break-words"><span className="font-semibold">Notes:</span> {entry.hotzoneNotes}</p>
          </div>
        )}

        {/* Location details */}
        {(entry.wingSection || entry.stringer || entry.rib) && (
          <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
            {entry.wingSection && <span className="font-semibold text-foreground/60">{entry.wingSection}</span>}
            {entry.stringer && <><span className="text-muted-foreground/30">·</span><span className="font-mono">{entry.stringer}</span></>}
            {entry.rib && <><span className="text-muted-foreground/30">·</span><span className="font-mono">{entry.rib}</span></>}
          </div>
        )}
      </div>

      {/* Remove button — only for own cart */}
      {onRemove && (
        <button
          onClick={handleRemove}
          disabled={removing}
          className="shrink-0 p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-40"
          aria-label="Remove entry"
        >
          {removing ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
      )}
    </div>
  );
}

function ThicknessChip({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <div className={`flex items-center gap-1 border rounded-md px-2 py-0.5 ${bg}`}>
      <span className="text-[10px] text-muted-foreground">{label}:</span>
      <span className={`text-xs font-bold tabular-nums ${color}`}>{value.toFixed(2)}</span>
      <span className="text-[10px] text-muted-foreground">mm</span>
    </div>
  );
}
