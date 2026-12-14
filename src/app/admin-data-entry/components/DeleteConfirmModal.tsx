'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { CorrosionRecord } from '@/lib/wingcorrData';

interface DeleteConfirmModalProps {
  record: CorrosionRecord;
  onConfirm: () => void;
  onClose: () => void;
}

export default function DeleteConfirmModal({
  record,
  onConfirm,
  onClose,
}: DeleteConfirmModalProps) {
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-foreground/40 backdrop-blur-sm modal-overlay-enter"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full max-w-sm bg-card rounded-2xl shadow-modal border border-border modal-content-enter">
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-danger-bg flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle size={18} className="text-danger" />
            </div>
            <div>
              <h2 id="delete-modal-title" className="text-base font-bold text-foreground">
                Delete this record?
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                This action cannot be undone.
              </p>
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

        {/* Record info */}
        <div className="mx-6 mb-5 bg-muted rounded-lg px-4 py-3 border border-border">
          <p className="text-xs text-muted-foreground mb-1">Record to be deleted:</p>
          <p className="text-sm font-semibold text-foreground">
            {record.sparLocation} · {record.ribLocation}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">
            {record.documentRef1}
          </p>
        </div>

        {/* Actions */}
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
            Delete Record
          </button>
        </div>
      </div>
    </div>
  );
}