'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Loader2, Users, Plus, Shield, User, Eye, EyeOff, X, Check, AlertTriangle, Pencil, Trash2, Printer, RefreshCw } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface UserProfile {
  id: string;
  username: string;
  employeeId: string;
  role: 'admin' | 'technician';
  email?: string;
  plaintextPassword?: string;
}

interface CreateUserForm {
  username: string;
  employeeId: string;
  email: string;
  password: string;
  role: 'admin' | 'technician';
}

interface EditUserForm {
  username: string;
  employeeId: string;
  role: 'admin' | 'technician';
}

function generatePassword(length = 12): string {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const special = '!@#$%&*';
  const all = upper + lower + digits + special;
  // Ensure at least one of each required type
  const required = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ];
  const rest = Array.from({ length: length - required.length }, () =>
    all[Math.floor(Math.random() * all.length)]
  );
  return [...required, ...rest].sort(() => Math.random() - 0.5).join('');
}

export default function UserManagement() {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState<CreateUserForm>({
    username: '',
    employeeId: '',
    email: '',
    password: '',
    role: 'technician',
  });

  // Edit state
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editForm, setEditForm] = useState<EditUserForm>({ username: '', employeeId: '', role: 'technician' });
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete state
  const [deleteConfirm, setDeleteConfirm] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('get_all_user_profiles');
      if (error) {
        console.error('get_all_user_profiles RPC error:', error);
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('user_profiles')
          .select('id, username, employee_id, role, created_at');
        if (fallbackError) {
          console.error('Fallback user_profiles query error:', fallbackError);
        } else if (fallbackData) {
          setUsers(fallbackData.map((u: any) => ({
            id: u.id,
            username: u.username,
            employeeId: u.employee_id,
            role: u.role,
            email: undefined,
          })));
        }
      } else if (data) {
        setUsers(data.map((u: any) => ({
          id: u.id,
          username: u.username,
          employeeId: u.employee_id,
          role: u.role,
          email: u.email,
        })));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchUsers();
  }, [isAdmin]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username.trim() || !form.employeeId.trim() || !form.email.trim() || !form.password.trim()) {
      setCreateError('All fields are required.');
      return;
    }
    if (form.password.length < 6) {
      setCreateError('Password must be at least 6 characters.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.email.trim())) {
      setCreateError('Please enter a valid email address.');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const savedPassword = form.password;
      const savedUsername = form.username.trim();

      const res = await fetch('/api/admin/create-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password,
          username: form.username.trim(),
          employeeId: form.employeeId.trim(),
          role: form.role,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create user.');

      setForm({ username: '', employeeId: '', email: '', password: '', role: 'technician' });
      setShowCreateForm(false);

      // Refresh user list and patch in the plaintext password for printing
      const supabase = createClient();
      const { data: refreshed, error: refreshErr } = await supabase.rpc('get_all_user_profiles');
      if (!refreshErr && refreshed) {
        setUsers(refreshed.map((u: any) => ({
          id: u.id,
          username: u.username,
          employeeId: u.employee_id,
          role: u.role,
          email: u.email,
          plaintextPassword: u.username === savedUsername ? savedPassword : undefined,
        })));
      } else {
        await fetchUsers();
      }
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u: UserProfile) => {
    setEditingUser(u);
    setEditForm({ username: u.username, employeeId: u.employeeId, role: u.role });
    setEditError('');
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.username.trim() || !editForm.employeeId.trim()) {
      setEditError('Username and Employee ID are required.');
      return;
    }
    setSaving(true);
    setEditError('');
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('admin_update_user_profile', {
        target_user_id: editingUser.id,
        new_username: editForm.username.trim(),
        new_employee_id: editForm.employeeId.trim(),
        new_role: editForm.role,
      });
      if (error) throw error;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id
            ? { ...u, username: editForm.username.trim(), employeeId: editForm.employeeId.trim(), role: editForm.role }
            : u
        )
      );
      setEditingUser(null);
    } catch (err: any) {
      setEditError(err?.message || 'Failed to update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirm) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc('admin_delete_user', {
        target_user_id: deleteConfirm.id,
      });
      if (error) throw error;
      setUsers((prev) => prev.filter((u) => u.id !== deleteConfirm.id));
      setDeleteConfirm(null);
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete user.');
    } finally {
      setDeleting(false);
    }
  };

  // Selection helpers
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === users.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(users.map((u) => u.id)));
    }
  };

  const selectedUsers = users.filter((u) => selectedIds.has(u.id));

  const handlePrint = () => {
    const printContent = document.getElementById('print-user-list');
    if (!printContent) return;
    const win = window.open('', '_blank', 'width=800,height=600');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>User Orientation Sheet</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: Arial, sans-serif; font-size: 12px; color: #111; padding: 24px; }
            h1 { font-size: 18px; font-weight: bold; margin-bottom: 4px; }
            .subtitle { font-size: 11px; color: #555; margin-bottom: 6px; }
            .notice { font-size: 10px; color: #b45309; background: #fffbeb; border: 1px solid #fde68a; border-radius: 4px; padding: 6px 10px; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th { background: #1e3a5f; color: #fff; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
            td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-size: 12px; vertical-align: top; }
            tr:nth-child(even) td { background: #f9fafb; }
            .pwd { font-family: monospace; font-size: 12px; letter-spacing: 0.05em; }
            .no-pwd { color: #9ca3af; font-style: italic; }
            .footer { margin-top: 24px; font-size: 10px; color: #9ca3af; text-align: right; }
            @media print { body { padding: 12px; } }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
          <div class="footer">Printed on ${new Date().toLocaleString()}</div>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 300);
  };

  if (!isAdmin) return null;

  const allSelected = users.length > 0 && selectedIds.size === users.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < users.length;

  return (
    <>
      {/* Hidden print content */}
      <div id="print-user-list" style={{ display: 'none' }}>
        <h1>User Orientation Sheet</h1>
        <p className="subtitle">WingCorr — {selectedUsers.length} user{selectedUsers.length !== 1 ? 's' : ''} selected</p>
        <p className="notice">⚠ Confidential — For technician orientation use only. Instruct recipients to change their password after first login.</p>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Username</th>
              <th>Employee ID</th>
              <th>Password</th>
            </tr>
          </thead>
          <tbody>
            {selectedUsers.map((u, i) => (
              <tr key={u.id}>
                <td>{i + 1}</td>
                <td>{u.username}</td>
                <td>{u.employeeId}</td>
                <td>
                  {u.plaintextPassword
                    ? <span className="pwd">{u.plaintextPassword}</span>
                    : <span className="no-pwd">Not available — reset required</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-primary px-5 py-4 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Users size={16} className="text-white/80" />
            <div>
              <p className="text-white font-bold text-sm leading-tight">User Management</p>
              <p className="text-white/60 text-xs mt-0.5">{users.length} account{users.length !== 1 ? 's' : ''}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedIds.size > 0 && (
              <button
                onClick={() => setShowPrintPreview(true)}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border border-white/20"
              >
                <Printer size={13} />
                Print Selected ({selectedIds.size})
              </button>
            )}
            <button
              onClick={() => { setShowCreateForm((v) => !v); setCreateError(''); }}
              className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-all border border-white/20"
            >
              <Plus size={13} />
              New Account
            </button>
          </div>
        </div>

        {/* Create form */}
        {showCreateForm && (
          <div className="border-b border-border bg-secondary/30 px-5 py-4">
            <p className="text-sm font-bold text-foreground mb-3">Create New Account</p>
            <form onSubmit={handleCreate} className="space-y-3">
              {createError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  <AlertTriangle size={13} className="text-red-500 shrink-0" />
                  <p className="text-xs text-red-700">{createError}</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Username</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder="e.g. JohnDoe"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Employee ID</label>
                  <input
                    type="text"
                    value={form.employeeId}
                    onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                    placeholder="e.g. EMP-002"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-foreground mb-1">Email Address</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="e.g. john.doe@company.com"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Password</label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                        placeholder="Min. 6 characters"
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                      />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const pwd = generatePassword(12);
                        setForm((f) => ({ ...f, password: pwd }));
                        setShowPassword(true);
                      }}
                      className="flex items-center gap-1 bg-secondary hover:bg-secondary/80 border border-border text-foreground text-xs font-semibold px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                      title="Auto-generate a strong password"
                    >
                      <RefreshCw size={12} />
                      Generate
                    </button>
                  </div>
                  {form.password && (
                    <p className="text-xs text-muted-foreground mt-1">
                      Strength: {form.password.length >= 12 && /[A-Z]/.test(form.password) && /[0-9]/.test(form.password) && /[^A-Za-z0-9]/.test(form.password)
                        ? <span className="text-green-600 font-semibold">Strong</span>
                        : form.password.length >= 8
                        ? <span className="text-yellow-600 font-semibold">Medium</span>
                        : <span className="text-red-500 font-semibold">Weak</span>}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as 'admin' | 'technician' }))}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  >
                    <option value="technician">Technician</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={creating}
                  className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-all disabled:opacity-60"
                >
                  {creating ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  {creating ? 'Creating…' : 'Create Account'}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreateForm(false); setCreateError(''); }}
                  className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors"
                >
                  <X size={12} />
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* User list */}
        {loading ? (
          <div className="flex items-center justify-center py-10 gap-2 text-muted-foreground">
            <Loader2 size={16} className="animate-spin" />
            <span className="text-sm">Loading users…</span>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
            <Users size={24} className="opacity-30" />
            <p className="text-sm">No accounts yet.</p>
          </div>
        ) : (
          <>
            {/* Select-all row */}
            <div className="px-5 py-2.5 border-b border-border bg-secondary/20 flex items-center gap-3">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => { if (el) el.indeterminate = someSelected; }}
                onChange={toggleSelectAll}
                className="w-4 h-4 rounded border-border accent-primary cursor-pointer"
              />
              <span className="text-xs text-muted-foreground font-medium">
                {selectedIds.size === 0 ? 'Select all' : `${selectedIds.size} of ${users.length} selected`}
              </span>
            </div>
            <div className="divide-y divide-border">
              {users.map((u) => (
                <div key={u.id} className={`px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${selectedIds.has(u.id) ? 'bg-primary/5' : ''}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(u.id)}
                      onChange={() => toggleSelect(u.id)}
                      className="w-4 h-4 rounded border-border accent-primary cursor-pointer shrink-0"
                    />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${u.role === 'admin' ? 'bg-primary/15' : 'bg-secondary'}`}>
                      {u.role === 'admin' ? <Shield size={14} className="text-primary" /> : <User size={14} className="text-muted-foreground" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground leading-tight">{u.username}</p>
                      <p className="text-xs text-muted-foreground font-mono">{u.employeeId}</p>
                      {u.email && <p className="text-xs text-muted-foreground truncate">{u.email}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      u.role === 'admin' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-secondary border-border text-muted-foreground'
                    }`}>
                      {u.role === 'admin' ? 'Admin' : 'Technician'}
                    </span>
                    <button
                      onClick={() => openEdit(u)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
                      title="Edit user"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => { setDeleteConfirm(u); setDeleteError(''); }}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete user"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Print Preview Modal */}
      {showPrintPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl shadow-xl max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0">
              <div>
                <p className="text-sm font-bold text-foreground">Print Preview</p>
                <p className="text-xs text-muted-foreground mt-0.5">{selectedUsers.length} user{selectedUsers.length !== 1 ? 's' : ''} selected for printing</p>
              </div>
              <button onClick={() => setShowPrintPreview(false)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>
            <div className="overflow-y-auto flex-1 px-5 py-4">
              {/* Preview table */}
              <div className="border border-border rounded-xl overflow-hidden">
                <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-start gap-2">
                  <AlertTriangle size={13} className="text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-700">Confidential — For technician orientation use only. Instruct recipients to change their password after first login.</p>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-primary text-white">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">#</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">Username</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">Employee ID</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide">Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedUsers.map((u, i) => (
                      <tr key={u.id} className={i % 2 === 0 ? 'bg-background' : 'bg-secondary/20'}>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">{i + 1}</td>
                        <td className="px-4 py-2.5 font-semibold text-foreground">{u.username}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{u.employeeId}</td>
                        <td className="px-4 py-2.5">
                          {u.plaintextPassword
                            ? <span className="font-mono text-xs text-foreground tracking-wide">{u.plaintextPassword}</span>
                            : <span className="text-xs text-muted-foreground italic">Not available — reset required</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-border flex items-center gap-2 shrink-0">
              <button
                onClick={handlePrint}
                className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-all"
              >
                <Printer size={13} />
                Print / Save as PDF
              </button>
              <button
                onClick={() => setShowPrintPreview(false)}
                className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors"
              >
                <X size={12} />
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-xl">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <p className="text-sm font-bold text-foreground">Edit User</p>
              <button onClick={() => setEditingUser(null)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleEdit} className="px-5 py-4 space-y-3">
              {editError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  <AlertTriangle size={13} className="text-red-500 shrink-0" />
                  <p className="text-xs text-red-700">{editError}</p>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Username</label>
                <input
                  type="text"
                  value={editForm.username}
                  onChange={(e) => setEditForm((f) => ({ ...f, username: e.target.value }))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Employee ID</label>
                <input
                  type="text"
                  value={editForm.employeeId}
                  onChange={(e) => setEditForm((f) => ({ ...f, employeeId: e.target.value }))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Role</label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm((f) => ({ ...f, role: e.target.value as 'admin' | 'technician' }))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                >
                  <option value="technician">Technician</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-all disabled:opacity-60"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors"
                >
                  <X size={12} />
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-sm shadow-xl">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <p className="text-sm font-bold text-foreground">Delete User</p>
              <button onClick={() => setDeleteConfirm(null)} className="text-muted-foreground hover:text-foreground">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              {deleteError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  <AlertTriangle size={13} className="text-red-500 shrink-0" />
                  <p className="text-xs text-red-700">{deleteError}</p>
                </div>
              )}
              <p className="text-sm text-foreground">
                Are you sure you want to delete <span className="font-bold">{deleteConfirm.username}</span>? This action cannot be undone.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-all disabled:opacity-60"
                >
                  {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                  {deleting ? 'Deleting…' : 'Delete User'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-secondary/60 transition-colors"
                >
                  <X size={12} />
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
