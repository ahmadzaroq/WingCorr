'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Minus, Type, MousePointer2, Trash2, Loader2, Check, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export type AnnotationKind = 'line' | 'arrow' | 'text';
export type AnnotationTool = 'select' | AnnotationKind;

export interface Annotation {
  id: string;
  drawing_key: string;
  wing_side: string;
  kind: AnnotationKind;
  x1: number;
  y1: number;
  x2: number | null;
  y2: number | null;
  text_content: string | null;
  color: string;
  stroke_width: number;
  font_size: number;
}

interface Pt {
  x: number;
  y: number;
}

export const THICKNESS_OPTIONS: { label: string; value: number }[] = [
  { label: 'Thin', value: 0.2 },
  { label: 'Medium', value: 0.4 },
  { label: 'Thick', value: 0.7 },
  { label: 'Extra', value: 1.0 },
];

const COLOR_SWATCHES = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#000000', '#ffffff'];

/* ------------------------------------------------------------------ */
/* Hook                                                                */
/* ------------------------------------------------------------------ */

export interface AnnotationState {
  annotations: Annotation[];
  tool: AnnotationTool;
  setTool: (t: AnnotationTool) => void;
  color: string;
  setColor: (c: string) => void;
  thickness: number;
  setThickness: (t: number) => void;
  fontSize: number;
  setFontSize: (s: number) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  saving: boolean;
  error: string | null;
  setError: (e: string | null) => void;
  pendingText: { x: number; y: number } | null;
  setPendingText: (p: { x: number; y: number } | null) => void;
  draft: { start: Pt; end: Pt } | null;
  setDraft: (d: { start: Pt; end: Pt } | null) => void;
  createLineOrArrow: (kind: 'line' | 'arrow', a: Pt, b: Pt) => Promise<void>;
  createText: (p: Pt, text: string) => Promise<void>;
  updateSelected: (patch: Partial<Annotation>) => Promise<void>;
  moveAnnotation: (id: string, patch: Partial<Annotation>, persist: boolean) => Promise<void>;
  deleteSelected: () => Promise<void>;
  active: boolean;
  toolbarOpen: boolean;
  openToolbar: () => void;
  closeToolbar: () => void;
  draftText: string;
  setDraftText: (s: string) => void;
  saveAndCloseToolbar: () => void;
}

function textNaturalWidth(a: Pick<Annotation, 'text_content' | 'font_size'>): number {
  const fs = a.font_size || 2.5;
  return Math.max(2, (a.text_content?.length ?? 1) * fs * 0.6);
}

function textWidth(a: Annotation): number {
  if (a.kind === 'text' && a.x2 !== null && a.x2 !== undefined) {
    return Math.max(1, a.x2 - a.x1);
  }
  return textNaturalWidth(a);
}

export function useAnnotations(drawingKey: string | undefined, side: string, enabled: boolean): AnnotationState {
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [tool, setTool] = useState<AnnotationTool>('select');
  const [color, setColorState] = useState<string>('#ef4444');
  const [thickness, setThicknessState] = useState<number>(0.4);
  const [fontSize, setFontSizeState] = useState<number>(3);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingText, setPendingText] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<{ start: Pt; end: Pt } | null>(null);
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [draftText, setDraftText] = useState('');
  const annotationsRef = useRef<Annotation[]>([]);
  annotationsRef.current = annotations;

  // Load for everyone (view-only for non-admins)
  useEffect(() => {
    if (!drawingKey) return;
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: err } = await supabase
          .from('drawing_annotations')
          .select('*')
          .eq('drawing_key', drawingKey)
          .eq('wing_side', side)
          .order('created_at', { ascending: true });
        if (cancelled) return;
        if (err) return;
        setAnnotations((data ?? []) as Annotation[]);
      } catch {
        // silent
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [drawingKey, side]);

  // Reset tool state when leaving admin mode
  useEffect(() => {
    if (!enabled) {
      setTool('select');
      setSelectedId(null);
      setPendingText(null);
      setDraft(null);
      setToolbarOpen(false);
    }
  }, [enabled]);

  const openToolbar = useCallback(() => setToolbarOpen(true), []);
  const closeToolbar = useCallback(() => {
    setToolbarOpen(false);
    setTool('select');
    setSelectedId(null);
    setPendingText(null);
    setDraft(null);
  }, []);

  const selected = annotations.find((a) => a.id === selectedId) ?? null;

  const persistPatch = useCallback(async (id: string, patch: Partial<Annotation>) => {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from('drawing_annotations')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (err) throw err;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save annotation.');
    } finally {
      setSaving(false);
    }
  }, []);

  const setColor = useCallback(
    (c: string) => {
      setColorState(c);
      if (selectedId) {
        setAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, color: c } : a)));
        void persistPatch(selectedId, { color: c });
      }
    },
    [selectedId, persistPatch]
  );

  const setThickness = useCallback(
    (t: number) => {
      setThicknessState(t);
      if (selectedId) {
        const sel = annotationsRef.current.find((a) => a.id === selectedId);
        if (sel && sel.kind !== 'text') {
          setAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, stroke_width: t } : a)));
          void persistPatch(selectedId, { stroke_width: t });
        }
      }
    },
    [selectedId, persistPatch]
  );

  const setFontSize = useCallback(
    (s: number) => {
      if (!Number.isFinite(s) || s <= 0) return;
      const clamped = Math.min(50, Math.max(0.5, s));
      setFontSizeState(clamped);
      if (selectedId) {
        const sel = annotationsRef.current.find((a) => a.id === selectedId);
        if (sel?.kind === 'text') {
          // Keep the current drawn width ratio so typed size changes the height while the squeeze is preserved
          const oldFs = sel.font_size || 2.5;
          let patch: Partial<Annotation> = { font_size: clamped };
          if (sel.x2 !== null && sel.x2 !== undefined) {
            patch.x2 = sel.x1 + Math.max(1, (sel.x2 - sel.x1) * (clamped / oldFs));
          }
          setAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, ...patch } : a)));
          void persistPatch(selectedId, patch);
        }
      }
    },
    [selectedId, persistPatch]
  );

  const insertRow = useCallback(
    async (row: Omit<Annotation, 'id'>) => {
      setSaving(true);
      setError(null);
      try {
        const supabase = createClient();
        const { data, error: err } = await supabase.from('drawing_annotations').insert(row).select().single();
        if (err) throw err;
        if (data) {
          setAnnotations((prev) => [...prev, data as Annotation]);
          setSelectedId((data as Annotation).id);
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to save annotation.');
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const createLineOrArrow = useCallback(
    async (kind: 'line' | 'arrow', a: Pt, b: Pt) => {
      if (!drawingKey) return;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      if (Math.sqrt(dx * dx + dy * dy) < 0.8) return;
      await insertRow({
        drawing_key: drawingKey,
        wing_side: side,
        kind,
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        text_content: null,
        color,
        stroke_width: thickness,
        font_size: 2.5,
      });
    },
    [drawingKey, side, color, thickness, insertRow]
  );

  const createText = useCallback(
    async (p: Pt, text: string) => {
      if (!drawingKey || !text.trim()) return;
      await insertRow({
        drawing_key: drawingKey,
        wing_side: side,
        kind: 'text',
        x1: p.x,
        y1: p.y,
        x2: null,
        y2: null,
        text_content: text.trim(),
        color,
        stroke_width: thickness,
        font_size: fontSize,
      });
    },
    [drawingKey, side, color, thickness, fontSize, insertRow]
  );

  const updateSelected = useCallback(
    async (patch: Partial<Annotation>) => {
      if (!selectedId) return;
      setAnnotations((prev) => prev.map((a) => (a.id === selectedId ? { ...a, ...patch } : a)));
      await persistPatch(selectedId, patch);
    },
    [selectedId, persistPatch]
  );

  const moveAnnotation = useCallback(
    async (id: string, patch: Partial<Annotation>, persist: boolean) => {
      setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      if (persist) await persistPatch(id, patch);
    },
    [persistPatch]
  );

  const deleteSelected = useCallback(async () => {
    if (!selectedId) return;
    const id = selectedId;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.from('drawing_annotations').delete().eq('id', id);
      if (err) throw err;
      setAnnotations((prev) => prev.filter((a) => a.id !== id));
      setSelectedId(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete annotation.');
    } finally {
      setSaving(false);
    }
  }, [selectedId]);

  // Sync swatch/thickness to selection
  useEffect(() => {
    if (selected) {
      setColorState(selected.color);
      if (selected.kind === 'text') {
        setFontSizeState(selected.font_size || 3);
      } else {
        setThicknessState(selected.stroke_width);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return {
    annotations,
    tool,
    setTool: (t) => {
      setTool(t);
      setPendingText(null);
      setDraft(null);
      if (t !== 'select') setSelectedId(null);
    },
    color,
    setColor,
    thickness,
    setThickness,
    fontSize,
    setFontSize,
    selectedId,
    setSelectedId,
    saving,
    error,
    setError,
    pendingText,
    setPendingText,
    draft,
    setDraft,
    createLineOrArrow,
    createText,
    updateSelected,
    moveAnnotation,
    deleteSelected,
    active: enabled && toolbarOpen,
    toolbarOpen,
    openToolbar,
    closeToolbar,
    draftText,
    setDraftText,
    saveAndCloseToolbar: () => {
      if (!toolbarOpen) return;
      if (tool === 'text' && pendingText && draftText.trim()) {
        void createText(pendingText, draftText);
      }
      setDraftText('');
      closeToolbar();
    },
  };
}

/* ------------------------------------------------------------------ */
/* SVG render layer — place FIRST inside the <svg> (below hotzones)    */
/* ------------------------------------------------------------------ */

interface AnnotationSvgLayerProps {
  state: AnnotationState;
  idPrefix: string;
}

export function AnnotationSvgLayer({ state, idPrefix }: AnnotationSvgLayerProps) {
  const { annotations, selectedId, active, tool, draft, color, thickness } = state;

  const renderArrowMarker = (id: string, c: string) => (
    <marker key={id} id={id} viewBox="0 0 10 10" refX="7" refY="5" markerUnits="strokeWidth" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
    </marker>
  );

  const colors = Array.from(new Set([...annotations.filter((a) => a.kind === 'arrow').map((a) => a.color), color]));
  const markerId = (c: string) => `${idPrefix}-arrowhead-${c.replace('#', '')}`;

  return (
    <g style={{ pointerEvents: 'none' }}>
      <defs>{colors.map((c) => renderArrowMarker(markerId(c), c))}</defs>

      {annotations.map((a) => {
        const isSel = selectedId === a.id;
        if (a.kind === 'text') {
          const fs = a.font_size || 2.5;
          const w = textWidth(a);
          const natural = textNaturalWidth(a);
          const squeezed = a.x2 !== null && a.x2 !== undefined;
          return (
            <g key={a.id}>
              {isSel && active && (
                <rect x={a.x1 - 0.5} y={a.y1 - fs} width={w + 1} height={fs * 1.4} fill="rgba(59,130,246,0.12)" stroke="#3b82f6" strokeWidth={0.2} strokeDasharray="0.8 0.5" />
              )}
              <text
                x={a.x1}
                y={a.y1}
                fontSize={fs}
                fontWeight={700}
                fill={a.color}
                stroke={a.color === '#ffffff' ? '#000000' : '#ffffff'}
                strokeWidth={fs * 0.04}
                paintOrder="stroke"
                textLength={squeezed ? w : undefined}
                lengthAdjust={squeezed ? 'spacingAndGlyphs' : undefined}
                style={{ userSelect: 'none' }}
                data-natural-width={natural}
              >
                {a.text_content}
              </text>
            </g>
          );
        }
        const x2 = a.x2 ?? a.x1;
        const y2 = a.y2 ?? a.y1;
        return (
          <g key={a.id}>
            {isSel && active && (
              <line x1={a.x1} y1={a.y1} x2={x2} y2={y2} stroke="#3b82f6" strokeOpacity={0.35} strokeWidth={a.stroke_width + 0.8} strokeLinecap="round" />
            )}
            <line
              x1={a.x1}
              y1={a.y1}
              x2={x2}
              y2={y2}
              stroke={a.color}
              strokeWidth={a.stroke_width}
              strokeLinecap="round"
              markerEnd={a.kind === 'arrow' ? `url(#${markerId(a.color)})` : undefined}
            />
          </g>
        );
      })}

      {/* Draft preview while drawing */}
      {draft && (tool === 'line' || tool === 'arrow') && (
        <line
          x1={draft.start.x}
          y1={draft.start.y}
          x2={draft.end.x}
          y2={draft.end.y}
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeOpacity={0.8}
          markerEnd={tool === 'arrow' ? `url(#${markerId(color)})` : undefined}
        />
      )}
    </g>
  );
}

/* Drag helpers use window listeners so they work regardless of SVG mouse handlers */
function svgPctFromEvent(target: Element | null, clientX: number, clientY: number): Pt | null {
  const svg = (target as SVGElement | null)?.ownerSVGElement ?? (target as SVGSVGElement | null);
  if (!svg) return null;
  const rect = svg.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  return {
    x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
    y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
  };
}

function beginTextResize(
  e: React.MouseEvent,
  a: Annotation,
  edge: 'left' | 'right' | 'top' | 'bottom',
  state: AnnotationState
) {
  const svgEl = (e.currentTarget as SVGElement).ownerSVGElement;
  if (!svgEl) return;
  const origW = textWidth(a);
  const origFs = a.font_size || 2.5;
  const origX1 = a.x1;
  const origRight = a.x1 + origW;
  const baseline = a.y1;
  let last: Partial<Annotation> | null = null;
  const onMove = (ev: MouseEvent) => {
    const p = svgPctFromEvent(svgEl, ev.clientX, ev.clientY);
    if (!p) return;
    let patch: Partial<Annotation> | null = null;
    if (edge === 'right') {
      patch = { x2: Math.max(origX1 + 1, p.x) };
    } else if (edge === 'left') {
      const nx = Math.min(origRight - 1, p.x);
      patch = { x1: nx, x2: origRight };
    } else if (edge === 'top') {
      // Height only: change font size, keep the drawn width
      const nfs = Math.min(50, Math.max(0.5, baseline - p.y));
      patch = { font_size: nfs, x2: origX1 + origW };
    } else {
      const nfs = Math.min(50, Math.max(0.5, origFs + (p.y - baseline) / 0.4));
      patch = { font_size: nfs, x2: origX1 + origW };
    }
    last = patch;
    void state.moveAnnotation(a.id, patch, false);
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    if (last) void state.moveAnnotation(a.id, last, true);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function beginMove(e: React.MouseEvent, a: Annotation, state: AnnotationState) {
  if (!state.active || state.tool !== 'select') return;
  const svgEl = (e.currentTarget as SVGElement).ownerSVGElement;
  if (!svgEl) return;
  const start = svgPctFromEvent(svgEl, e.clientX, e.clientY);
  if (!start) return;
  state.setSelectedId(a.id);
  const orig = { x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 };
  let last: Partial<Annotation> | null = null;
  const onMove = (ev: MouseEvent) => {
    const p = svgPctFromEvent(svgEl, ev.clientX, ev.clientY);
    if (!p) return;
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    let patch: Partial<Annotation> = { x1: orig.x1 + dx, y1: orig.y1 + dy };
    if (orig.x2 !== null && orig.y2 !== null) {
      patch.x2 = orig.x2 + dx;
      patch.y2 = orig.y2 + dy;
    }
    last = patch;
    void state.moveAnnotation(a.id, patch, false);
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    if (last) void state.moveAnnotation(a.id, last, true);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function beginHandleDrag(e: React.MouseEvent, a: Annotation, which: 'start' | 'end', state: AnnotationState) {
  const svgEl = (e.currentTarget as SVGElement).ownerSVGElement;
  if (!svgEl) return;
  let last: Partial<Annotation> | null = null;
  const onMove = (ev: MouseEvent) => {
    const p = svgPctFromEvent(svgEl, ev.clientX, ev.clientY);
    if (!p) return;
    let patch: Partial<Annotation> = which === 'start' ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y };
    last = patch;
    void state.moveAnnotation(a.id, patch, false);
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    if (last) void state.moveAnnotation(a.id, last, true);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

/* ------------------------------------------------------------------ */
/* Capture layer — place LAST inside <svg>; only active when drawing   */
/* ------------------------------------------------------------------ */

interface AnnotationCaptureLayerProps {
  state: AnnotationState;
}

export function AnnotationCaptureLayer({ state }: AnnotationCaptureLayerProps) {
  const { active, tool, pendingText, color, annotations, selectedId } = state;
  const startRef = useRef<Pt | null>(null);

  if (!active) return null;

  // Select mode: transparent hit shapes above zones so admins can pick/move annotations.
  if (tool === 'select') {
    return (
      <g>
        {annotations.map((a) => {
          if (a.kind === 'text') {
            const fs = a.font_size || 2.5;
            const w = textWidth(a);
            const isSel = selectedId === a.id;
            const hs = 1.1;
            const top = a.y1 - fs;
            const h = fs * 1.4;
            const midY = top + h / 2;
            const handle = (key: string, cx: number, cy: number, edge: 'left' | 'right' | 'top' | 'bottom', cursor: string) => (
              <rect
                key={key}
                x={cx - hs / 2}
                y={cy - hs / 2}
                width={hs}
                height={hs}
                fill="#fff"
                stroke="#3b82f6"
                strokeWidth={0.3}
                style={{ pointerEvents: 'all', cursor }}
                onMouseDown={(e) => { e.stopPropagation(); beginTextResize(e, a, edge, state); }}
              />
            );
            return (
              <g key={a.id}>
                <rect
                  x={a.x1 - 0.5}
                  y={top}
                  width={w + 1}
                  height={h}
                  fill="transparent"
                  style={{ pointerEvents: 'all', cursor: 'move' }}
                  onClick={(e) => { e.stopPropagation(); state.setSelectedId(a.id); }}
                  onMouseDown={(e) => { e.stopPropagation(); beginMove(e, a, state); }}
                />
                {isSel && (
                  <>
                    {handle('l', a.x1 - 0.5, midY, 'left', 'ew-resize')}
                    {handle('r', a.x1 + w + 0.5, midY, 'right', 'ew-resize')}
                    {handle('t', a.x1 + w / 2, top, 'top', 'ns-resize')}
                    {handle('b', a.x1 + w / 2, top + h, 'bottom', 'ns-resize')}
                  </>
                )}
              </g>
            );
          }
          const x2 = a.x2 ?? a.x1;
          const y2 = a.y2 ?? a.y1;
          return (
            <g key={a.id}>
              <line
                x1={a.x1}
                y1={a.y1}
                x2={x2}
                y2={y2}
                stroke="transparent"
                strokeWidth={Math.max(2.2, a.stroke_width + 1.6)}
                strokeLinecap="round"
                style={{ pointerEvents: 'stroke', cursor: 'move' }}
                onClick={(e) => { e.stopPropagation(); state.setSelectedId(a.id); }}
                onMouseDown={(e) => { e.stopPropagation(); beginMove(e, a, state); }}
              />
              {selectedId === a.id && (
                <>
                  <circle cx={a.x1} cy={a.y1} r={1.1} fill="#fff" stroke="#3b82f6" strokeWidth={0.3} style={{ pointerEvents: 'all', cursor: 'grab' }}
                    onMouseDown={(e) => { e.stopPropagation(); beginHandleDrag(e, a, 'start', state); }} />
                  <circle cx={x2} cy={y2} r={1.1} fill="#fff" stroke="#3b82f6" strokeWidth={0.3} style={{ pointerEvents: 'all', cursor: 'grab' }}
                    onMouseDown={(e) => { e.stopPropagation(); beginHandleDrag(e, a, 'end', state); }} />
                </>
              )}
            </g>
          );
        })}
      </g>
    );
  }

  const toPct = (e: React.MouseEvent<SVGRectElement>): Pt | null => svgPctFromEvent(e.currentTarget, e.clientX, e.clientY);

  const onDown = (e: React.MouseEvent<SVGRectElement>) => {
    e.stopPropagation();
    if (tool === 'text') return;
    const p = toPct(e);
    if (!p) return;
    startRef.current = p;
    state.setDraft({ start: p, end: p });
  };
  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    if (!startRef.current) return;
    const p = toPct(e);
    if (!p) return;
    state.setDraft({ start: startRef.current, end: p });
  };
  const onUp = (e: React.MouseEvent<SVGRectElement>) => {
    e.stopPropagation();
    if (tool === 'text') {
      const p = toPct(e);
      if (p) state.setPendingText(p);
      return;
    }
    const start = startRef.current;
    startRef.current = null;
    const end = toPct(e);
    state.setDraft(null);
    if (start && end && (tool === 'line' || tool === 'arrow')) {
      void state.createLineOrArrow(tool, start, end);
    }
  };
  const onLeave = () => {
    if (startRef.current) {
      startRef.current = null;
      state.setDraft(null);
    }
  };

  return (
    <g>
      <rect
        x={0}
        y={0}
        width={100}
        height={100}
        fill="transparent"
        style={{ cursor: tool === 'text' ? 'text' : 'crosshair', pointerEvents: 'all', touchAction: 'none' }}
        onMouseDown={onDown}
        onMouseMove={onMove}
        onMouseUp={onUp}
        onMouseLeave={onLeave}
        onClick={(e) => e.stopPropagation()}
      />
      {pendingText && (
        <circle cx={pendingText.x} cy={pendingText.y} r={0.6} fill={color} stroke="#fff" strokeWidth={0.2} style={{ pointerEvents: 'none' }} />
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar (admin only)                                                */
/* ------------------------------------------------------------------ */

interface AnnotationToolbarProps {
  state: AnnotationState;
}

export function AnnotationToolbar({ state }: AnnotationToolbarProps) {
  const { tool, color, thickness, fontSize, selectedId, annotations, saving, error, pendingText } = state;
  const textValue = state.draftText;
  const setTextValue = state.setDraftText;
  const [editText, setEditText] = useState('');
  const [sizeInput, setSizeInput] = useState('');
  const selected = annotations.find((a) => a.id === selectedId) ?? null;
  const showFontSize = tool === 'text' || (tool === 'select' && selected?.kind === 'text');
  const showThickness = !showFontSize;
  const shownFontSize = selected?.kind === 'text' && tool === 'select' ? selected.font_size : fontSize;

  useEffect(() => {
    setSizeInput(String(Math.round((shownFontSize || 0) * 100) / 100));
  }, [shownFontSize, selectedId, tool]);

  const commitSize = () => {
    const n = parseFloat(sizeInput);
    if (!Number.isFinite(n) || n <= 0) {
      setSizeInput(String(Math.round((shownFontSize || 0) * 100) / 100));
      return;
    }
    state.setFontSize(n);
  };

  useEffect(() => {
    if (!pendingText) setTextValue('');
  }, [pendingText]);

  useEffect(() => {
    setEditText(selected?.kind === 'text' ? selected.text_content ?? '' : '');
  }, [selected?.id, selected?.kind, selected?.text_content]);

  const toolBtn = (t: AnnotationTool, label: string, icon: React.ReactNode) => (
    <button
      type="button"
      key={t}
      onClick={() => state.setTool(t)}
      className={`flex items-center gap-1 px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
        tool === t ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  const submitText = async () => {
    if (!pendingText || !textValue.trim()) return;
    await state.createText(pendingText, textValue);
    state.setPendingText(null);
    setTextValue('');
    state.setTool('select');
  };

  if (!state.toolbarOpen) return null;

  return (
    <div className="mb-3 shrink-0 bg-card border border-amber-200 rounded-xl px-3 py-2.5">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-semibold text-amber-700">Annotate:</span>
        <div className="flex rounded-lg border border-amber-200 overflow-hidden">
          {toolBtn('select', 'Select', <MousePointer2 size={11} />)}
          {toolBtn('line', 'Line', <Minus size={11} />)}
          {toolBtn('arrow', 'Arrow', <ArrowUpRight size={11} />)}
          {toolBtn('text', 'Text', <Type size={11} />)}
        </div>

        {/* Colour picker */}
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground font-medium">Colour</span>
          <div className="flex items-center gap-1">
            {COLOR_SWATCHES.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => state.setColor(c)}
                aria-label={`Colour ${c}`}
                className={`w-5 h-5 rounded-full border-2 transition-all ${color.toLowerCase() === c ? 'border-foreground scale-110' : 'border-border'}`}
                style={{ backgroundColor: c }}
              />
            ))}
            <label className="relative w-6 h-6 rounded-md border border-border overflow-hidden cursor-pointer" title="Custom colour">
              <input
                type="color"
                value={color}
                onChange={(e) => state.setColor(e.target.value)}
                className="absolute -inset-1 w-8 h-8 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Thickness / Text size */}
        {showThickness && (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-medium">Thickness</span>
            <div className="flex rounded-lg border border-border overflow-hidden">
              {THICKNESS_OPTIONS.map((o) => (
                <button
                  type="button"
                  key={o.value}
                  onClick={() => state.setThickness(o.value)}
                  className={`px-2 py-1 text-xs font-semibold transition-colors ${
                    Math.abs(thickness - o.value) < 0.01 ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {showFontSize && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="annotation-text-size" className="text-xs text-muted-foreground font-medium">Text size</label>
            <input
              id="annotation-text-size"
              type="number"
              inputMode="decimal"
              min={0.5}
              max={50}
              step={0.5}
              value={sizeInput}
              onChange={(e) => setSizeInput(e.target.value)}
              onBlur={commitSize}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitSize(); } }}
              className="w-20 px-2 py-1 text-xs rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        )}

        {selected && (
          <button
            type="button"
            onClick={() => void state.deleteSelected()}
            disabled={saving}
            className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-destructive/10 text-destructive border border-destructive/20 hover:bg-destructive/20 transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
            Delete
          </button>
        )}
        <button
          type="button"
          onClick={() => state.closeToolbar()}
          aria-label="Close annotation toolbar"
          className={`${selected ? '' : 'ml-auto '}flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors`}
        >
          <X size={11} />
          Close
        </button>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        {tool === 'select' && !selected && 'Select an annotation on the drawing to move, recolour, resize or delete it. Pick a tool to add a new one.'}
        {tool === 'select' && selected && 'Drag to move. Drag the side handles of text to squeeze or stretch it. Colour, thickness and text size changes apply to the selected annotation.'}
        {(tool === 'line' || tool === 'arrow') && 'Press and drag on the drawing from the start point to the end point.'}
        {tool === 'text' && !pendingText && 'Click on the drawing where the text should go.'}
        {tool === 'text' && pendingText && 'Type your text below, then press Add.'}
      </p>

      {tool === 'text' && pendingText && (
        <div className="mt-2 flex items-center gap-2">
          <input
            autoFocus
            type="text"
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void submitText(); if (e.key === 'Escape') state.setPendingText(null); }}
            placeholder="Type annotation text…"
            className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="button"
            onClick={() => void submitText()}
            disabled={saving || !textValue.trim()}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
            Add
          </button>
          <button
            type="button"
            onClick={() => state.setPendingText(null)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
          >
            <X size={11} />
            Cancel
          </button>
        </div>
      )}

      {tool === 'select' && selected?.kind === 'text' && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="text"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="button"
            onClick={() => editText.trim() && void state.updateSelected({ text_content: editText.trim() })}
            disabled={saving || !editText.trim() || editText.trim() === selected.text_content}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            <Check size={11} />
            Update Text
          </button>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-destructive font-medium">{error}</p>}
    </div>
  );
}
