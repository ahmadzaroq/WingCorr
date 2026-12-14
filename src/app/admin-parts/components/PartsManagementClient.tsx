'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, ChevronDown, Loader2, Check, Pencil, Layers, RefreshCw } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';

interface AircraftPart {
  id: string;
  msn_from: number;
  msn_to: number;
  side: 'LH' | 'RH';
  wing_section: string;
  spar_location: string | null;
  part_number: string;
  revision: string | null;
}

type EditField = 'part_number' | 'revision';
type BulkMode = 'part_number' | 'wing_section';

interface EditingCell {
  id: string;
  field: EditField;
  value: string;
}

export default function PartsManagementClient() {
  const [parts, setParts] = useState<AircraftPart[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchMsn, setSearchMsn] = useState('');
  const [filterSide, setFilterSide] = useState('');
  const [filterWingSection, setFilterWingSection] = useState('');

  // Inline editing
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Bulk Update mode
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkBy, setBulkBy] = useState<BulkMode>('part_number');
  const [bulkPartNumber, setBulkPartNumber] = useState('');
  const [bulkWingSection, setBulkWingSection] = useState('');
  const [bulkSide, setBulkSide] = useState('');
  const [bulkRevision, setBulkRevision] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    loadParts();
  }, []);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingCell]);

  async function loadParts() {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('aircraft_parts')
        .select('id, msn_from, msn_to, side, wing_section, spar_location, part_number, revision')
        .order('msn_from', { ascending: true })
        .order('side', { ascending: true })
        .order('wing_section', { ascending: true });

      if (error) throw error;
      setParts((data as AircraftPart[]) ?? []);
    } catch {
      toast.error('Failed to load parts. Please refresh.');
    } finally {
      setLoading(false);
    }
  }

  // Unique wing sections for filter dropdown
  const wingsections = useMemo(() => {
    const set = new Set(parts.map((p) => p.wing_section));
    return Array.from(set).sort();
  }, [parts]);

  // Unique part numbers for bulk dropdown
  const uniquePartNumbers = useMemo(() => {
    const set = new Set(parts.map((p) => p.part_number));
    return Array.from(set).sort();
  }, [parts]);

  // Preview of rows that will be affected by bulk update
  const bulkPreviewRows = useMemo(() => {
    if (!bulkMode) return [];
    if (bulkBy === 'part_number') {
      if (!bulkPartNumber) return [];
      return parts.filter((p) => p.part_number === bulkPartNumber);
    } else {
      if (!bulkWingSection || !bulkSide) return [];
      return parts.filter((p) => p.wing_section === bulkWingSection && p.side === bulkSide);
    }
  }, [bulkMode, bulkBy, bulkPartNumber, bulkWingSection, bulkSide, parts]);

  const filtered = useMemo(() => {
    let result = parts;

    if (searchMsn.trim()) {
      const msn = parseInt(searchMsn.trim(), 10);
      if (!isNaN(msn)) {
        result = result.filter((p) => p.msn_from <= msn && p.msn_to >= msn);
      } else {
        result = result.filter(
          (p) =>
            String(p.msn_from).includes(searchMsn.trim()) ||
            String(p.msn_to).includes(searchMsn.trim())
        );
      }
    }

    if (filterSide) {
      result = result.filter((p) => p.side === filterSide);
    }

    if (filterWingSection) {
      result = result.filter((p) => p.wing_section === filterWingSection);
    }

    return result;
  }, [parts, searchMsn, filterSide, filterWingSection]);

  const startEdit = (part: AircraftPart, field: EditField) => {
    if (bulkMode) return; // disable inline edit in bulk mode
    setEditingCell({
      id: part.id,
      field,
      value: field === 'part_number' ? (part.part_number ?? '') : (part.revision ?? ''),
    });
  };

  const cancelEdit = () => {
    setEditingCell(null);
  };

  const commitEdit = async () => {
    if (!editingCell) return;
    const part = parts.find((p) => p.id === editingCell.id);
    if (!part) return;

    const currentValue =
      editingCell.field === 'part_number' ? (part.part_number ?? '') : (part.revision ?? '');

    if (editingCell.value.trim() === currentValue.trim()) {
      setEditingCell(null);
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const updatePayload: Record<string, string | null> = {
        [editingCell.field]: editingCell.value.trim() || null,
      };

      const { error } = await supabase
        .from('aircraft_parts')
        .update(updatePayload)
        .eq('id', editingCell.id);

      if (error) throw error;

      setParts((prev) =>
        prev.map((p) =>
          p.id === editingCell.id
            ? { ...p, [editingCell.field]: editingCell.value.trim() || null }
            : p
        )
      );

      toast.success(
        `${editingCell.field === 'part_number' ? 'Part number' : 'Revision'} updated`
      );
      setEditingCell(null);
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitEdit();
    if (e.key === 'Escape') cancelEdit();
  };

  const handleBulkUpdate = async () => {
    if (bulkPreviewRows.length === 0) {
      toast.error('No matching rows found.');
      return;
    }
    if (!bulkRevision.trim()) {
      toast.error('Please enter a revision value.');
      return;
    }

    setBulkSaving(true);
    try {
      const supabase = createClient();
      const ids = bulkPreviewRows.map((p) => p.id);

      const { error } = await supabase
        .from('aircraft_parts')
        .update({ revision: bulkRevision.trim() })
        .in('id', ids);

      if (error) throw error;

      const newRevision = bulkRevision.trim();
      setParts((prev) =>
        prev.map((p) => (ids.includes(p.id) ? { ...p, revision: newRevision } : p))
      );

      toast.success(`Revision updated for ${ids.length} row${ids.length !== 1 ? 's' : ''}.`);

      // Reset bulk form
      setBulkRevision('');
      setBulkPartNumber('');
      setBulkWingSection('');
      setBulkSide('');
    } catch {
      toast.error('Bulk update failed. Please try again.');
    } finally {
      setBulkSaving(false);
    }
  };

  const exitBulkMode = () => {
    setBulkMode(false);
    setBulkRevision('');
    setBulkPartNumber('');
    setBulkWingSection('');
    setBulkSide('');
  };

  // Highlight rows that match bulk criteria
  const isBulkHighlighted = (part: AircraftPart) => {
    if (!bulkMode || bulkPreviewRows.length === 0) return false;
    return bulkPreviewRows.some((p) => p.id === part.id);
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
      <div className="flex flex-col sm:flex-row gap-3 mb-5 flex-wrap">
        {/* MSN search */}
        <div className="relative flex-1 max-w-xs">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by MSN…"
            value={searchMsn}
            onChange={(e) => setSearchMsn(e.target.value)}
            className="w-full pl-9 pr-9 py-2.5 bg-card border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
          />
          {searchMsn && (
            <button
              onClick={() => setSearchMsn('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Clear MSN search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Side filter */}
        <div className="relative">
          <select
            value={filterSide}
            onChange={(e) => setFilterSide(e.target.value)}
            className="appearance-none bg-card border border-border rounded-lg px-4 py-2.5 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 cursor-pointer"
          >
            <option value="">All Sides</option>
            <option value="LH">LH</option>
            <option value="RH">RH</option>
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        </div>

        {/* Wing section filter */}
        <div className="relative">
          <select
            value={filterWingSection}
            onChange={(e) => setFilterWingSection(e.target.value)}
            className="appearance-none bg-card border border-border rounded-lg px-4 py-2.5 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 cursor-pointer min-w-[160px]"
          >
            <option value="">All Wing Sections</option>
            {wingsections.map((ws) => (
              <option key={ws} value={ws}>
                {ws}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        </div>

        {/* Count */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-card border border-border rounded-lg px-4 py-2.5">
          <span className="font-semibold text-foreground tabular-nums">{filtered.length}</span>
          <span>of {parts.length} parts</span>
        </div>

        {/* Bulk Update toggle */}
        <button
          onClick={() => (bulkMode ? exitBulkMode() : setBulkMode(true))}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 border ml-auto ${
            bulkMode
              ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600' :'bg-card border-border text-foreground hover:bg-muted'
          }`}
        >
          <Layers size={14} />
          {bulkMode ? 'Exit Bulk Mode' : 'Bulk Update'}
        </button>
      </div>

      {/* Bulk Update Panel */}
      {bulkMode && (
        <div className="mb-5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <RefreshCw size={15} className="text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300">Bulk Revision Update</h3>
            <span className="text-xs text-amber-600 dark:text-amber-500 ml-1">— update revision across all matching rows at once</span>
          </div>

          {/* Update by selector */}
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-1 bg-white dark:bg-card border border-amber-200 dark:border-amber-800/40 rounded-lg p-1">
              <button
                onClick={() => { setBulkBy('part_number'); setBulkWingSection(''); setBulkSide(''); }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  bulkBy === 'part_number' ?'bg-amber-500 text-white shadow-sm' :'text-muted-foreground hover:text-foreground'
                }`}
              >
                By Part Number
              </button>
              <button
                onClick={() => { setBulkBy('wing_section'); setBulkPartNumber(''); }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  bulkBy === 'wing_section' ?'bg-amber-500 text-white shadow-sm' :'text-muted-foreground hover:text-foreground'
                }`}
              >
                By Wing Section + Side
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 items-end">
            {/* Criteria inputs */}
            {bulkBy === 'part_number' ? (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-amber-700 dark:text-amber-400">Part Number</label>
                <div className="relative">
                  <select
                    value={bulkPartNumber}
                    onChange={(e) => setBulkPartNumber(e.target.value)}
                    className="appearance-none bg-white dark:bg-card border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400 min-w-[200px]"
                  >
                    <option value="">Select part number…</option>
                    {uniquePartNumbers.map((pn) => (
                      <option key={pn} value={pn}>{pn}</option>
                    ))}
                  </select>
                  <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-amber-700 dark:text-amber-400">Wing Section</label>
                  <div className="relative">
                    <select
                      value={bulkWingSection}
                      onChange={(e) => setBulkWingSection(e.target.value)}
                      className="appearance-none bg-white dark:bg-card border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400 min-w-[160px]"
                    >
                      <option value="">Select section…</option>
                      {wingsections.map((ws) => (
                        <option key={ws} value={ws}>{ws}</option>
                      ))}
                    </select>
                    <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-amber-700 dark:text-amber-400">Side</label>
                  <div className="relative">
                    <select
                      value={bulkSide}
                      onChange={(e) => setBulkSide(e.target.value)}
                      className="appearance-none bg-white dark:bg-card border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-amber-400"
                    >
                      <option value="">Select side…</option>
                      <option value="LH">LH</option>
                      <option value="RH">RH</option>
                    </select>
                    <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  </div>
                </div>
              </>
            )}

            {/* New revision value */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-amber-700 dark:text-amber-400">New Revision</label>
              <input
                type="text"
                placeholder="e.g. Rev B"
                value={bulkRevision}
                onChange={(e) => setBulkRevision(e.target.value)}
                className="bg-white dark:bg-card border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-amber-400 w-36"
              />
            </div>

            {/* Apply button + preview count */}
            <div className="flex items-end gap-2">
              {bulkPreviewRows.length > 0 && (
                <span className="text-xs text-amber-700 dark:text-amber-400 pb-2.5">
                  <span className="font-bold">{bulkPreviewRows.length}</span> row{bulkPreviewRows.length !== 1 ? 's' : ''} will be updated
                </span>
              )}
              <button
                onClick={handleBulkUpdate}
                disabled={bulkSaving || bulkPreviewRows.length === 0 || !bulkRevision.trim()}
                className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
              >
                {bulkSaving ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Check size={13} />
                )}
                Apply to All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hint */}
      {!bulkMode && (
        <p className="text-xs text-muted-foreground mb-3 flex items-center gap-1.5">
          <Pencil size={11} />
          Click any <span className="font-semibold text-foreground">Part Number</span> or <span className="font-semibold text-foreground">Revision</span> cell to edit inline. Press Enter to save, Esc to cancel.
        </p>
      )}
      {bulkMode && (
        <p className="text-xs text-amber-600 dark:text-amber-500 mb-3 flex items-center gap-1.5">
          <Layers size={11} />
          Bulk mode active — matching rows are highlighted below. Inline editing is paused.
        </p>
      )}

      {/* Table */}
      <div className="bg-card rounded-xl shadow-card border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  MSN Range
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Side
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Wing Section
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Spar Location
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Part Number
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                  Revision
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                        <Search size={20} className="text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground mb-1">No parts found</p>
                        <p className="text-xs text-muted-foreground">
                          {searchMsn || filterSide || filterWingSection
                            ? 'Try adjusting your search or filter criteria' :'No parts have been added yet.'}
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((part, idx) => {
                  const highlighted = isBulkHighlighted(part);
                  return (
                    <tr
                      key={part.id}
                      className={`border-b border-border last:border-0 transition-colors duration-100 ${
                        highlighted
                          ? 'bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/40'
                          : idx % 2 === 0
                          ? 'hover:bg-muted/40' :'bg-muted/20 hover:bg-muted/40'
                      }`}
                    >
                      {/* MSN Range */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {part.msn_from} – {part.msn_to}
                        </span>
                      </td>

                      {/* Side */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                            part.side === 'LH' ?'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' :'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                          }`}
                        >
                          {part.side}
                        </span>
                      </td>

                      {/* Wing Section */}
                      <td className="px-4 py-3 text-foreground whitespace-nowrap">
                        {part.wing_section}
                      </td>

                      {/* Spar Location */}
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {part.spar_location ?? (
                          <span className="text-muted-foreground/40 italic text-xs">—</span>
                        )}
                      </td>

                      {/* Part Number — inline editable */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {!bulkMode && editingCell?.id === part.id && editingCell.field === 'part_number' ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={inputRef}
                              type="text"
                              value={editingCell.value}
                              onChange={(e) =>
                                setEditingCell((prev) => prev ? { ...prev, value: e.target.value } : null)
                              }
                              onKeyDown={handleKeyDown}
                              onBlur={commitEdit}
                              className="font-mono text-sm bg-background border border-primary rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-ring w-44"
                              disabled={saving}
                            />
                            {saving ? (
                              <Loader2 size={13} className="animate-spin text-primary shrink-0" />
                            ) : (
                              <button
                                onMouseDown={(e) => { e.preventDefault(); commitEdit(); }}
                                className="text-emerald-600 hover:text-emerald-700 transition-colors"
                                aria-label="Save"
                              >
                                <Check size={14} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(part, 'part_number')}
                            disabled={bulkMode}
                            className={`group flex items-center gap-1.5 font-mono text-sm text-foreground text-left ${
                              bulkMode ? 'cursor-default' : 'hover:text-primary transition-colors'
                            }`}
                            title={bulkMode ? '' : 'Click to edit'}
                          >
                            <span>{part.part_number}</span>
                            {!bulkMode && (
                              <Pencil size={11} className="text-muted-foreground/40 group-hover:text-primary/60 transition-colors shrink-0" />
                            )}
                          </button>
                        )}
                      </td>

                      {/* Revision — inline editable */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        {!bulkMode && editingCell?.id === part.id && editingCell.field === 'revision' ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={inputRef}
                              type="text"
                              value={editingCell.value}
                              onChange={(e) =>
                                setEditingCell((prev) => prev ? { ...prev, value: e.target.value } : null)
                              }
                              onKeyDown={handleKeyDown}
                              onBlur={commitEdit}
                              placeholder="e.g. Rev A"
                              className="font-mono text-sm bg-background border border-primary rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-ring w-28"
                              disabled={saving}
                            />
                            {saving ? (
                              <Loader2 size={13} className="animate-spin text-primary shrink-0" />
                            ) : (
                              <button
                                onMouseDown={(e) => { e.preventDefault(); commitEdit(); }}
                                className="text-emerald-600 hover:text-emerald-700 transition-colors"
                                aria-label="Save"
                              >
                                <Check size={14} />
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(part, 'revision')}
                            disabled={bulkMode}
                            className={`group flex items-center gap-1.5 text-left ${
                              bulkMode ? 'cursor-default' : ''
                            }`}
                            title={bulkMode ? '' : 'Click to edit revision'}
                          >
                            {part.revision ? (
                              <span className={`font-mono text-sm font-semibold ${
                                highlighted
                                  ? 'text-amber-700 dark:text-amber-400' :'text-primary group-hover:text-primary/80 transition-colors'
                              }`}>
                                {part.revision}
                              </span>
                            ) : (
                              <span className={`text-xs italic ${
                                highlighted
                                  ? 'text-amber-500 dark:text-amber-600' :'text-muted-foreground/50 group-hover:text-muted-foreground transition-colors'
                              }`}>
                                {highlighted ? 'Will be set…' : 'Add revision…'}
                              </span>
                            )}
                            {!bulkMode && (
                              <Pencil size={11} className="text-muted-foreground/40 group-hover:text-primary/60 transition-colors shrink-0" />
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
