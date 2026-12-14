'use client';

import React, { useState, useMemo } from 'react';
import { Plus, Search, Pencil, Trash2, X, ChevronUp, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { CorrosionRecord, SPAR_LOCATIONS } from '@/lib/wingcorrData';
import { corrosionService } from '@/lib/services/corrosionService';
import RecordFormModal from './RecordFormModal';
import DeleteConfirmModal from './DeleteConfirmModal';

interface AdminDataEntryClientProps {
  initialRecords: CorrosionRecord[];
}

type SortField = 'sparLocation' | 'ribLocation' | 'nominalThickness1' | 'reductionLimit1' | 'documentRef1' | 'lastUpdated';
type SortDir = 'asc' | 'desc';

export default function AdminDataEntryClient({ initialRecords }: AdminDataEntryClientProps) {
  const [records, setRecords] = useState<CorrosionRecord[]>(initialRecords);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSpar, setFilterSpar] = useState('');
  const [sortField, setSortField] = useState<SortField>('sparLocation');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CorrosionRecord | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<CorrosionRecord | null>(null);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filteredSorted = useMemo(() => {
    let filtered = records;
    if (filterSpar) {
      filtered = filtered.filter((r) => r.sparLocation === filterSpar);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.sparLocation.toLowerCase().includes(q) ||
          r.ribLocation.toLowerCase().includes(q) ||
          r.documentRef1.toLowerCase().includes(q)
      );
    }
    return [...filtered].sort((a, b) => {
      const aVal = String(a[sortField] ?? '');
      const bVal = String(b[sortField] ?? '');
      const cmp = aVal.localeCompare(bVal, undefined, { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [records, searchQuery, filterSpar, sortField, sortDir]);

  const handleAddNew = () => {
    setEditingRecord(null);
    setShowFormModal(true);
  };

  const handleEdit = (record: CorrosionRecord) => {
    setEditingRecord(record);
    setShowFormModal(true);
  };

  const handleSave = async (data: CorrosionRecord) => {
    const saved = await corrosionService.upsert(data);
    if (!saved) {
      toast.error('Failed to save record. Please try again.');
      return;
    }
    if (editingRecord) {
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)));
      toast.success(`Record updated — ${saved.sparLocation} · ${saved.ribLocation}`);
    } else {
      setRecords((prev) => [...prev, saved]);
      toast.success(`Record added — ${saved.sparLocation} · ${saved.ribLocation}`);
    }
    setShowFormModal(false);
    setEditingRecord(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingRecord) return;
    const success = await corrosionService.delete(deletingRecord.id);
    if (!success) {
      toast.error('Failed to delete record. Please try again.');
      setDeletingRecord(null);
      return;
    }
    setRecords((prev) => prev.filter((r) => r.id !== deletingRecord.id));
    toast.success(`Record deleted — ${deletingRecord.sparLocation} · ${deletingRecord.ribLocation}`);
    setDeletingRecord(null);
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronUp size={13} className="text-muted-foreground/40" />;
    return sortDir === 'asc' ? (
      <ChevronUp size={13} className="text-primary" />
    ) : (
      <ChevronDown size={13} className="text-primary" />
    );
  };

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search spar, rib, or document…"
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

        {/* Spar filter */}
        <div className="relative">
          <select
            value={filterSpar}
            onChange={(e) => setFilterSpar(e.target.value)}
            className="appearance-none bg-card border border-border rounded-lg px-4 py-2.5 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 cursor-pointer"
          >
            <option value="">All Spars</option>
            {SPAR_LOCATIONS.map((s) => (
              <option key={`filter-spar-${s}`} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        </div>

        {/* Record count */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-card border border-border rounded-lg px-4 py-2.5">
          <span className="font-semibold text-foreground tabular-nums">{filteredSorted.length}</span>
          <span>of {records.length} records</span>
        </div>

        {/* Add button */}
        <button
          onClick={handleAddNew}
          className="flex items-center gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-primary-foreground font-semibold text-sm px-5 py-2.5 rounded-lg transition-all duration-150 shadow-sm whitespace-nowrap"
        >
          <Plus size={16} />
          Add Record
        </button>
      </div>

      {/* Table */}
      <div className="bg-card rounded-xl shadow-card border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {(
                  [
                    { field: 'sparLocation', label: 'Spar Location' },
                    { field: 'ribLocation', label: 'Rib' },
                    { field: 'nominalThickness1', label: 'Nominal t (mm)' },
                    { field: 'reductionLimit1', label: 'Reduction Limit' },
                    { field: 'documentRef1', label: 'Document Reference' },
                    { field: 'lastUpdated', label: 'Last Updated' },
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
                <th className="text-right px-4 py-3 text-xs font-600 text-muted-foreground uppercase tracking-wide">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSorted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                        <Search size={20} className="text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground mb-1">
                          No records found
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {searchQuery || filterSpar
                            ? 'Try adjusting your search or filter criteria' :'No corrosion limit records have been added yet. Click "Add Record" to get started.'}
                        </p>
                      </div>
                      {!searchQuery && !filterSpar && (
                        <button
                          onClick={handleAddNew}
                          className="mt-2 flex items-center gap-1.5 bg-primary text-primary-foreground text-sm font-semibold px-4 py-2 rounded-lg hover:bg-primary/90 active:scale-[0.98] transition-all duration-150"
                        >
                          <Plus size={15} />
                          Add First Record
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSorted.map((record, idx) => (
                  <tr
                    key={record.id}
                    className={`border-b border-border last:border-0 hover:bg-muted/40 transition-colors duration-100 group ${
                      idx % 2 === 0 ? '' : 'bg-muted/20'
                    }`}
                  >
                    {/* Spar */}
                    <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                      {record.sparLocation}
                    </td>
                    {/* Rib */}
                    <td className="px-4 py-3 text-foreground whitespace-nowrap">
                      {record.ribLocation}
                    </td>
                    {/* Nominal thickness */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="tabular-nums font-semibold text-primary">
                        {record.nominalThickness1.toFixed(2)}
                      </span>
                    </td>
                    {/* Reduction limit */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="tabular-nums font-semibold text-danger">
                        {record.reductionLimit1.toFixed(2)}
                      </span>
                    </td>
                    {/* Document ref */}
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded text-foreground">
                        {record.documentRef1}
                      </span>
                    </td>
                    {/* Last updated */}
                    <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                      {record.lastUpdated}
                    </td>
                    {/* Actions */}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                        <button
                          onClick={() => handleEdit(record)}
                          className="p-1.5 rounded-md hover:bg-primary/10 text-muted-foreground hover:text-primary transition-all duration-150 active:scale-90"
                          aria-label={`Edit ${record.sparLocation} ${record.ribLocation}`}
                          title="Edit record"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          onClick={() => setDeletingRecord(record)}
                          className="p-1.5 rounded-md hover:bg-danger-bg text-muted-foreground hover:text-danger transition-all duration-150 active:scale-90"
                          aria-label={`Delete ${record.sparLocation} ${record.ribLocation}`}
                          title="Delete record — this cannot be undone"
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

      {/* Modals */}
      {showFormModal && (
        <RecordFormModal
          existingRecord={editingRecord}
          existingRecords={records}
          onSave={handleSave}
          onClose={() => {
            setShowFormModal(false);
            setEditingRecord(null);
          }}
        />
      )}

      {deletingRecord && (
        <DeleteConfirmModal
          record={deletingRecord}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeletingRecord(null)}
        />
      )}
    </>
  );
}