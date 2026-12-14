'use client';

import React, { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { X, Loader2, ChevronDown } from 'lucide-react';
import { CorrosionRecord, SPAR_LOCATIONS } from '@/lib/wingcorrData';

interface FormValues {
  sparLocation: string;
  ribLocation: string;
  nominalThickness1: string;
  reductionLimit1: string;
  documentRef1: string;
  drawingRef1: string;
}

interface RecordFormModalProps {
  existingRecord: CorrosionRecord | null;
  existingRecords: CorrosionRecord[];
  onSave: (record: CorrosionRecord) => void;
  onClose: () => void;
}

function generateId(): string {
  return `rec-${Date.now().toString(36)}`;
}

function todayISO(): string {
  const now = new Date(2026, 6, 23); // Use fixed date from context to avoid hydration issues
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function RecordFormModal({
  existingRecord,
  existingRecords,
  onSave,
  onClose,
}: RecordFormModalProps) {
  const formId = useId();
  const isEdit = existingRecord !== null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      sparLocation: existingRecord?.sparLocation ?? '',
      ribLocation: existingRecord?.ribLocation ?? '',
      nominalThickness1: existingRecord?.nominalThickness1?.toString() ?? '',
      reductionLimit1: existingRecord?.reductionLimit1?.toString() ?? '',
      documentRef1: existingRecord?.documentRef1 ?? '',
      drawingRef1: existingRecord?.drawingRef1 ?? '',
    },
  });

  // Lock body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const onSubmit = async (data: FormValues) => {
    await new Promise((r) => setTimeout(r, 400));
    const record: CorrosionRecord = {
      id: existingRecord?.id ?? generateId(),
      wingSection: existingRecord?.wingSection ?? '',
      sparLocation: data.sparLocation.trim(),
      ribLocation: data.ribLocation.trim(),
      nominalThickness1: parseFloat(data.nominalThickness1),
      reductionLimit1: parseFloat(data.reductionLimit1),
      documentRef1: data.documentRef1.trim(),
      drawingRef1: data.drawingRef1.trim(),
      lastUpdated: todayISO(),
    };
    onSave(record);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto py-8 px-4 bg-foreground/40 backdrop-blur-sm modal-overlay-enter"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${formId}-title`}
    >
      <div className="w-full max-w-xl bg-card rounded-2xl shadow-modal border border-border modal-content-enter my-auto">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border">
          <div>
            <h2 id={`${formId}-title`} className="text-lg font-bold text-foreground">
              {isEdit ? 'Edit Corrosion Limit Record' : 'Add New Record'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isEdit
                ? `Editing: ${existingRecord?.sparLocation} · ${existingRecord?.ribLocation}`
                : 'Enter all required fields to create a new location record'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-all duration-150 active:scale-90"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="px-6 py-6 space-y-6 max-h-[70vh] overflow-y-auto">
            {/* Section: Location */}
            <section>
              <h3 className="text-xs font-700 text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-4 h-px bg-border inline-block" />
                Structural Location
                <span className="flex-1 h-px bg-border inline-block" />
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Spar Location */}
                <div>
                  <label htmlFor={`${formId}-spar`} className="block text-sm font-600 text-foreground mb-1.5">
                    Spar Location <span className="text-danger">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    Select or type the spar member name
                  </p>
                  <div className="relative">
                    <select
                      id={`${formId}-spar`}
                      className="w-full appearance-none bg-background border border-border rounded-md px-3 py-2.5 pr-8 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
                      {...register('sparLocation', { required: 'Spar location is required' })}
                    >
                      <option value="">— Select Spar —</option>
                      {SPAR_LOCATIONS.map((s) => (
                        <option key={`form-spar-${s}`} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  </div>
                  {errors.sparLocation && (
                    <p className="mt-1 text-xs text-danger">{errors.sparLocation.message}</p>
                  )}
                </div>

                {/* Rib Location */}
                <div>
                  <label htmlFor={`${formId}-rib`} className="block text-sm font-600 text-foreground mb-1.5">
                    Rib Location <span className="text-danger">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    e.g. Rib 1, Rib 2, Rib 3…
                  </p>
                  <input
                    id={`${formId}-rib`}
                    type="text"
                    placeholder="Rib 1"
                    className="w-full bg-background border border-border rounded-md px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
                    {...register('ribLocation', { required: 'Rib location is required' })}
                  />
                  {errors.ribLocation && (
                    <p className="mt-1 text-xs text-danger">{errors.ribLocation.message}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Section: Nominal Thickness */}
            <section>
              <h3 className="text-xs font-700 text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-4 h-px bg-border inline-block" />
                Nominal Thickness (mm)
                <span className="flex-1 h-px bg-border inline-block" />
              </h3>
              <div className="grid grid-cols-1 gap-4">
                {/* 1st Nominal */}
                <div>
                  <label htmlFor={`${formId}-nt1`} className="block text-sm font-600 text-foreground mb-1.5">
                    Nominal Thickness <span className="text-danger">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    Baseline material thickness in mm
                  </p>
                  <input
                    id={`${formId}-nt1`}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 3.20"
                    className="w-full bg-background border border-border rounded-md px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 tabular-nums"
                    {...register('nominalThickness1', {
                      required: 'Nominal thickness is required',
                      min: { value: 0.01, message: 'Must be greater than 0' },
                      validate: (v) => !isNaN(parseFloat(v)) || 'Must be a valid number',
                    })}
                  />
                  {errors.nominalThickness1 && (
                    <p className="mt-1 text-xs text-danger">{errors.nominalThickness1.message}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Section: Reduction Limits */}
            <section>
              <h3 className="text-xs font-700 text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-4 h-px bg-border inline-block" />
                Thickness Reduction Limit (mm)
                <span className="flex-1 h-px bg-border inline-block" />
              </h3>
              <div className="grid grid-cols-1 gap-4">
                {/* 1st Limit */}
                <div>
                  <label htmlFor={`${formId}-rl1`} className="block text-sm font-600 text-foreground mb-1.5">
                    Reduction Limit <span className="text-danger">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    Maximum allowable material loss in mm
                  </p>
                  <input
                    id={`${formId}-rl1`}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 0.48"
                    className="w-full bg-background border border-border rounded-md px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150 tabular-nums"
                    {...register('reductionLimit1', {
                      required: 'Reduction limit is required',
                      min: { value: 0.01, message: 'Must be greater than 0' },
                      validate: (v) => !isNaN(parseFloat(v)) || 'Must be a valid number',
                    })}
                  />
                  {errors.reductionLimit1 && (
                    <p className="mt-1 text-xs text-danger">{errors.reductionLimit1.message}</p>
                  )}
                </div>
              </div>
            </section>

            {/* Section: Document References */}
            <section>
              <h3 className="text-xs font-700 text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                <span className="w-4 h-px bg-border inline-block" />
                Document References
                <span className="flex-1 h-px bg-border inline-block" />
              </h3>
              <div className="space-y-4">
                {/* 1st Doc */}
                <div>
                  <label htmlFor={`${formId}-dr1`} className="block text-sm font-600 text-foreground mb-1.5">
                    Document Reference <span className="text-danger">*</span>
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    AMM or SRM chapter/revision that authorizes this limit, e.g. AMM 57-11-01 Rev.12
                  </p>
                  <input
                    id={`${formId}-dr1`}
                    type="text"
                    placeholder="AMM 57-11-01 Rev.12"
                    className="w-full bg-background border border-border rounded-md px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
                    {...register('documentRef1', {
                      required: 'Document reference is required',
                      minLength: { value: 3, message: 'Enter a valid document reference' },
                    })}
                  />
                  {errors.documentRef1 && (
                    <p className="mt-1 text-xs text-danger">{errors.documentRef1.message}</p>
                  )}
                </div>

                {/* Drawing Reference */}
                <div>
                  <label htmlFor={`${formId}-dwr1`} className="block text-sm font-600 text-foreground mb-1.5">
                    Drawing Reference
                  </label>
                  <p className="text-xs text-muted-foreground mb-2">
                    Engineering drawing number, e.g. DWG 57-11-001 Sheet 3
                  </p>
                  <input
                    id={`${formId}-dwr1`}
                    type="text"
                    placeholder="DWG 57-11-001 Sheet 3"
                    className="w-full bg-background border border-border rounded-md px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-ring transition-all duration-150"
                    {...register('drawingRef1')}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-border flex items-center justify-end gap-3 bg-muted/30 rounded-b-2xl">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground bg-card border border-border rounded-lg hover:bg-muted transition-all duration-150 active:scale-[0.98]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-primary hover:bg-primary/90 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed text-primary-foreground rounded-lg transition-all duration-150 shadow-sm"
              style={{ minWidth: '120px', justifyContent: 'center' }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Saving…
                </>
              ) : isEdit ? (
                'Save Changes'
              ) : (
                'Add Record'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}