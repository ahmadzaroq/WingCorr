'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, Loader2, Pencil, Plus, Trash2, Check, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { toast } from 'sonner';

interface DocumentRow {
  id: string;
  document_number: string;
  revision: string | null;
}

type EditField = 'document_number' | 'revision';

interface EditingCell {
  id: string;
  field: EditField;
  value: string;
}

export default function DocumentsManagementClient() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const [newNumber, setNewNumber] = useState('');
  const [newRevision, setNewRevision] = useState('');
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingCell]);

  async function loadDocuments() {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('documents')
        .select('id, document_number, revision')
        .order('document_number', { ascending: true });
      if (error) throw error;
      setDocuments((data as DocumentRow[]) ?? []);
    } catch {
      toast.error('Failed to load documents. Please refresh.');
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (d) =>
        d.document_number.toLowerCase().includes(q) ||
        (d.revision ?? '').toLowerCase().includes(q)
    );
  }, [documents, search]);

  async function handleAdd() {
    const num = newNumber.trim();
    if (!num) {
      toast.error('Document number is required.');
      return;
    }
    if (documents.some((d) => d.document_number.toLowerCase() === num.toLowerCase())) {
      toast.error('A document with this number already exists.');
      return;
    }
    setAdding(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('documents')
        .insert({ document_number: num, revision: newRevision.trim() || null })
        .select('id, document_number, revision')
        .single();
      if (error) throw error;
      setDocuments((prev) =>
        [...prev, data as DocumentRow].sort((a, b) => a.document_number.localeCompare(b.document_number))
      );
      setNewNumber('');
      setNewRevision('');
      toast.success('Document added.');
    } catch {
      toast.error('Failed to add document.');
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveEdit() {
    if (!editingCell) return;
    const value = editingCell.value.trim();
    const doc = documents.find((d) => d.id === editingCell.id);
    if (!doc) {
      setEditingCell(null);
      return;
    }
    if (editingCell.field === 'document_number') {
      if (!value) {
        toast.error('Document number cannot be empty.');
        return;
      }
      if (documents.some((d) => d.id !== doc.id && d.document_number.toLowerCase() === value.toLowerCase())) {
        toast.error('A document with this number already exists.');
        return;
      }
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const oldNumber = doc.document_number;
      const payload =
        editingCell.field === 'document_number'
          ? { document_number: value, updated_at: new Date().toISOString() }
          : { revision: value || null, updated_at: new Date().toISOString() };
      const { error } = await supabase.from('documents').update(payload).eq('id', doc.id);
      if (error) throw error;

      // Keep the denormalized document reference on linked hotzones in sync
      if (editingCell.field === 'document_number' && value !== oldNumber) {
        await supabase.from('zone_hotzones').update({ note: value }).eq('document_id', doc.id);
      }

      setDocuments((prev) =>
        prev
          .map((d) =>
            d.id === doc.id
              ? editingCell.field === 'document_number'
                ? { ...d, document_number: value }
                : { ...d, revision: value || null }
              : d
          )
          .sort((a, b) => a.document_number.localeCompare(b.document_number))
      );
      setEditingCell(null);
      toast.success('Document updated.');
    } catch {
      toast.error('Failed to update document.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(doc: DocumentRow) {
    if (!window.confirm(`Delete document ${doc.document_number}? Linked hotzones will keep their typed reference but lose the document link.`)) {
      return;
    }
    setDeletingId(doc.id);
    try {
      const supabase = createClient();
      const { error } = await supabase.from('documents').delete().eq('id', doc.id);
      if (error) throw error;
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      toast.success('Document deleted.');
    } catch {
      toast.error('Failed to delete document.');
    } finally {
      setDeletingId(null);
    }
  }

  function renderCell(doc: DocumentRow, field: EditField) {
    const isEditing = editingCell?.id === doc.id && editingCell.field === field;
    const current = field === 'document_number' ? doc.document_number : doc.revision ?? '';
    if (isEditing && editingCell) {
      return (
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={editingCell.value}
            onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveEdit();
              if (e.key === 'Escape') setEditingCell(null);
            }}
            className="px-2 py-1 rounded-md border border-border bg-background text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-44"
          />
          <button
            onClick={handleSaveEdit}
            disabled={saving}
            className="p-1.5 rounded-md bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-50"
            title="Save"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
          </button>
          <button
            onClick={() => setEditingCell(null)}
            className="p-1.5 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200"
            title="Cancel"
          >
            <X size={13} />
          </button>
        </div>
      );
    }
    return (
      <button
        onClick={() => setEditingCell({ id: doc.id, field, value: current })}
        className="group flex items-center gap-2 text-left"
        title="Click to edit"
      >
        <span className={`text-sm font-mono ${current ? 'text-foreground font-semibold' : 'text-muted-foreground italic'}`}>
          {current || 'Not set'}
        </span>
        <Pencil size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </button>
    );
  }

  return (
    <div className="bg-white/95 rounded-xl border border-white/20 shadow-lg overflow-hidden">
      {/* Add + search */}
      <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-end gap-3 justify-between">
        <div className="flex flex-col sm:flex-row sm:items-end gap-2">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Document Number</label>
            <input
              type="text"
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
              placeholder="e.g. NE03-071"
              className="px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-52"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Revision</label>
            <input
              type="text"
              value={newRevision}
              onChange={(e) => setNewRevision(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
              placeholder="e.g. C"
              className="px-3 py-2 rounded-lg border border-border bg-background text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-32"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={adding}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Add Document
          </button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents"
            className="pl-9 pr-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 w-64"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={22} className="animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          {documents.length === 0 ? 'No documents yet. Add one above.' : 'No documents match your search.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-muted/60 border-b border-border">
                <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Document Number</th>
                <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Revision</th>
                <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide w-20 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc) => (
                <tr key={doc.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-2.5">{renderCell(doc, 'document_number')}</td>
                  <td className="px-4 py-2.5">{renderCell(doc, 'revision')}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => handleDelete(doc)}
                      disabled={deletingId === doc.id}
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-50 disabled:opacity-50"
                      title="Delete document"
                    >
                      {deletingId === doc.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
