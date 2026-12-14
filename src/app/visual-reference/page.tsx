'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import TopBar from '@/components/TopBar';
import PinModal from '@/components/PinModal';
import { useAdmin } from '@/contexts/AdminContext';
import { useAuth } from '@/contexts/AuthContext';
import { Upload, Loader2, AlertCircle, Edit3, Lock, Trash2, Plus, Check, X, LogOut, Settings, RotateCw, ZoomIn, ZoomOut, Move } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { AnnotationSvgLayer, AnnotationCaptureLayer, AnnotationToolbar, useAnnotations } from '@/components/DrawingAnnotations';

interface ZoneImage {
  id: string;
  zone_key: string;
  zone_label: string;
  zone_group: string;
  rib_from: string | null;
  rib_to: string | null;
  storage_path: string | null;
  display_order: number;
}

interface PolygonPoint {
  x: number; // percentage 0-100
  y: number; // percentage 0-100
}

interface WingZonePolygon {
  id: string;
  zone_key: string;
  wing_side: string;
  label: string;
  points: PolygonPoint[];
  color: string;
  display_order: number;
  label_offset_x: number;
  label_offset_y: number;
  label_font_size: number;
  label_rotation: number;
  label_scale_x: number;
  label_scale_y: number;
}

type WingSide = 'RH' | 'LH';

const ZONE_COLORS = [
  '#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16',
];

const BUCKET = 'drawings';

const DEFAULT_FONT_SIZE = 2.8;
const MIN_FONT_SIZE = 1.2;
const MAX_FONT_SIZE = 8;
const FONT_SIZE_STEP = 0.4;
const ROTATION_STEP = 5;
const SCALE_STEP = 0.1;
const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

export default function VisualReferenceOverviewPage() {
  const router = useRouter();
  const { isAdmin, setIsAdmin, showPinModal, setShowPinModal } = useAdmin();
  const { isAdmin: isAuthAdmin, sessionReady, user } = useAuth();
  const [side, setSide] = useState<WingSide>('LH');
  const annotationState = useAnnotations('overview', side, isAdmin);
  const [zones, setZones] = useState<ZoneImage[]>([]);
  const [polygons, setPolygons] = useState<WingZonePolygon[]>([]);
  const [loading, setLoading] = useState(true);
  const [overviewUrl, setOverviewUrl] = useState<Record<WingSide, string | null>>({ RH: null, LH: null });
  const [uploadingOverview, setUploadingOverview] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [hoveredPolygon, setHoveredPolygon] = useState<string | null>(null);

  // Drawing state
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawPoints, setDrawPoints] = useState<PolygonPoint[]>([]);
  const [drawLabel, setDrawLabel] = useState('');
  const [drawZoneKey, setDrawZoneKey] = useState('');
  const [drawColor, setDrawColor] = useState(ZONE_COLORS[0]);
  const [editingPolygon, setEditingPolygon] = useState<WingZonePolygon | null>(null);
  const [savingPolygon, setSavingPolygon] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showNewZoneForm, setShowNewZoneForm] = useState(false);

  // Zone management state
  const [showZoneManager, setShowZoneManager] = useState(false);
  const [zoneFormMode, setZoneFormMode] = useState<'create' | 'edit'>('create');
  const [editingZone, setEditingZone] = useState<ZoneImage | null>(null);
  const [zoneForm, setZoneForm] = useState({ zone_key: '', zone_label: '', zone_group: '', rib_from: '', rib_to: '' });
  const [savingZone, setSavingZone] = useState(false);
  const [deletingZoneId, setDeletingZoneId] = useState<string | null>(null);
  const [zoneFormError, setZoneFormError] = useState<string | null>(null);

  // Label transform editing state
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [savingLabelId, setSavingLabelId] = useState<string | null>(null);
  // Track drag state for label repositioning
  const labelDragRef = useRef<{
    polyId: string;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  // Zone visibility toggle
  const [showZones, setShowZones] = useState(true);

  // Admin: zone details popup + collapsible zone list
  const [activePolygon, setActivePolygon] = useState<WingZonePolygon | null>(null);
  const [zoneListOpen, setZoneListOpen] = useState(false);

  const overviewInputRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Read URL param / sessionStorage for side after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const urlSide = new URLSearchParams(window.location.search).get('side');
    if (urlSide === 'LH' || urlSide === 'RH') {
      setSide(urlSide as WingSide);
      return;
    }
    const saved = sessionStorage.getItem('wing_selected_side');
    if (saved === 'LH' || saved === 'RH') {
      setSide(saved as WingSide);
    }
  }, []);

  // Persist selected side to sessionStorage whenever it changes
  useEffect(() => {
    sessionStorage.setItem('wing_selected_side', side);
  }, [side]);

  // Load data — wait for session to be confirmed before hitting Supabase
  useEffect(() => {
    if (!sessionReady) return;
    async function load() {
      setLoading(true);
      // Safety timeout: never stay stuck on spinner for more than 8 seconds
      const timeout = setTimeout(() => setLoading(false), 8000);
      try {
        const supabase = createClient();
        const { data: zoneData } = await supabase
          .from('zone_images')
          .select('*')
          .order('display_order', { ascending: true });
        setZones(zoneData ?? []);

        const { data: polyData } = await supabase
          .from('wing_zone_polygons')
          .select('*')
          .order('display_order', { ascending: true });
        setPolygons((polyData ?? []).map(normalizePolygon));

        // Load overview images — check all supported extensions
        const urls: Record<WingSide, string | null> = { RH: null, LH: null };
        const { data: files, error: listError } = await supabase.storage.from(BUCKET).list('overview');
        if (!listError && files && files.length > 0) {
          for (const s of ['RH', 'LH'] as WingSide[]) {
            const prefix = `wing-overview-${s.toLowerCase()}`;
            const match = files.find((f) => f.name.startsWith(prefix));
            if (match) {
              const path = `overview/${match.name}`;
              const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path);
              if (urlData?.publicUrl) urls[s] = urlData.publicUrl;
            }
          }
        }
        setOverviewUrl(urls);
      } catch {
        // silent
      } finally {
        clearTimeout(timeout);
        setLoading(false);
      }
    }
    load();
  }, [sessionReady]);

  // Reload polygons when side changes
  useEffect(() => {
    async function loadPolygons() {
      const supabase = createClient();
      const { data } = await supabase
        .from('wing_zone_polygons')
        .select('*')
        .order('display_order', { ascending: true });
      setPolygons((data ?? []).map(normalizePolygon));
    }
    loadPolygons();
  }, [side]);

  function normalizePolygon(p: Partial<WingZonePolygon> & { id: string }): WingZonePolygon {
    return {
      ...p,
      label_offset_x: p.label_offset_x ?? 0,
      label_offset_y: p.label_offset_y ?? 0,
      label_font_size: p.label_font_size ?? DEFAULT_FONT_SIZE,
      label_rotation: p.label_rotation ?? 0,
      label_scale_x: p.label_scale_x ?? 1,
      label_scale_y: p.label_scale_y ?? 1,
    } as WingZonePolygon;
  }

  const currentPolygons = polygons.filter((p) => p.wing_side === side);
  const currentOverviewUrl = overviewUrl[side];

  // Get SVG-relative percentage coordinates from mouse/touch event
  const getSvgPct = useCallback((clientX: number, clientY: number): PolygonPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    };
  }, []);

  const handleSvgClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!isDrawing) return;
      const pt = getSvgPct(e.clientX, e.clientY);
      if (!pt) return;

      // Check if clicking near first point to close polygon
      if (drawPoints.length >= 3) {
        const first = drawPoints[0];
        const dx = pt.x - first.x;
        const dy = pt.y - first.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 3) {
          return;
        }
      }
      setDrawPoints((prev) => [...prev, pt]);
    },
    [isDrawing, drawPoints, getSvgPct]
  );

  const handleClosePolygon = () => {
    if (drawPoints.length < 3) return;
    setShowNewZoneForm(true);
  };

  const handleSavePolygon = async () => {
    if (!drawLabel.trim() || !drawZoneKey || drawPoints.length < 3) return;
    setSavingPolygon(true);
    try {
      const supabase = createClient();
      const payload = {
        zone_key: drawZoneKey,
        wing_side: side,
        label: drawLabel.trim(),
        points: drawPoints,
        color: drawColor,
        display_order: currentPolygons.length,
        updated_at: new Date().toISOString(),
      };

      if (editingPolygon) {
        const { data } = await supabase
          .from('wing_zone_polygons')
          .update(payload)
          .eq('id', editingPolygon.id)
          .select()
          .single();
        if (data) {
          setPolygons((prev) => prev.map((p) => (p.id === editingPolygon.id ? normalizePolygon(data) : p)));
        }
      } else {
        const { data } = await supabase
          .from('wing_zone_polygons')
          .insert(payload)
          .select()
          .single();
        if (data) {
          setPolygons((prev) => [...prev, normalizePolygon(data)]);
        }
      }

      // Reset draw state
      setIsDrawing(false);
      setDrawPoints([]);
      setDrawLabel('');
      setDrawZoneKey('');
      setDrawColor(ZONE_COLORS[0]);
      setEditingPolygon(null);
      setShowNewZoneForm(false);
    } catch {
      // silent
    } finally {
      setSavingPolygon(false);
    }
  };

  const handleDeletePolygon = async (id: string) => {
    setDeletingId(id);
    try {
      const supabase = createClient();
      await supabase.from('wing_zone_polygons').delete().eq('id', id);
      setPolygons((prev) => prev.filter((p) => p.id !== id));
      setActivePolygon((cur) => (cur?.id === id ? null : cur));
    } finally {
      setDeletingId(null);
    }
  };

  const handleEditPolygon = (poly: WingZonePolygon) => {
    setEditingPolygon(poly);
    setDrawPoints(poly.points);
    setDrawLabel(poly.label);
    setDrawZoneKey(poly.zone_key);
    setDrawColor(poly.color);
    setIsDrawing(true);
    setShowNewZoneForm(false);
    setEditingLabelId(null);
  };

  // Opens the pre-filled zone details form without entering redraw mode
  const handleEditZoneDetails = (poly: WingZonePolygon) => {
    setEditingPolygon(poly);
    setDrawPoints(poly.points);
    setDrawLabel(poly.label);
    setDrawZoneKey(poly.zone_key);
    setDrawColor(poly.color);
    setIsDrawing(false);
    setShowNewZoneForm(true);
    setEditingLabelId(null);
    setActivePolygon(null);
  };

  const handleCancelDraw = () => {
    setIsDrawing(false);
    setDrawPoints([]);
    setDrawLabel('');
    setDrawZoneKey('');
    setDrawColor(ZONE_COLORS[0]);
    setEditingPolygon(null);
    setShowNewZoneForm(false);
  };

  // ── Label transform helpers ──────────────────────────────────────────────

  const updateLabelTransform = useCallback(
    (polyId: string, patch: Partial<Pick<WingZonePolygon, 'label_offset_x' | 'label_offset_y' | 'label_font_size' | 'label_rotation' | 'label_scale_x' | 'label_scale_y'>>) => {
      setPolygons((prev) =>
        prev.map((p) => (p.id === polyId ? { ...p, ...patch } : p))
      );
    },
    []
  );

  const saveLabelTransform = useCallback(async (poly: WingZonePolygon) => {
    setSavingLabelId(poly.id);
    try {
      const supabase = createClient();
      await supabase
        .from('wing_zone_polygons')
        .update({
          label_offset_x: poly.label_offset_x,
          label_offset_y: poly.label_offset_y,
          label_font_size: poly.label_font_size,
          label_rotation: poly.label_rotation,
          label_scale_x: poly.label_scale_x,
          label_scale_y: poly.label_scale_y,
          updated_at: new Date().toISOString(),
        })
        .eq('id', poly.id);
    } catch {
      // silent
    } finally {
      setSavingLabelId(null);
    }
  }, []);

  // Mouse drag handlers for label repositioning
  const handleLabelDragStart = useCallback(
    (e: React.MouseEvent, poly: WingZonePolygon) => {
      e.stopPropagation();
      e.preventDefault();
      labelDragRef.current = {
        polyId: poly.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffsetX: poly.label_offset_x,
        startOffsetY: poly.label_offset_y,
      };
    },
    []
  );

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!labelDragRef.current) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dx = ((e.clientX - labelDragRef.current.startClientX) / rect.width) * 100;
      const dy = ((e.clientY - labelDragRef.current.startClientY) / rect.height) * 100;
      updateLabelTransform(labelDragRef.current.polyId, {
        label_offset_x: labelDragRef.current.startOffsetX + dx,
        label_offset_y: labelDragRef.current.startOffsetY + dy,
      });
    },
    [updateLabelTransform]
  );

  const handleSvgMouseUp = useCallback(
    async (e: React.MouseEvent<SVGSVGElement>) => {
      if (!labelDragRef.current) return;
      const polyId = labelDragRef.current.polyId;
      labelDragRef.current = null;
      const poly = polygons.find((p) => p.id === polyId);
      if (poly) await saveLabelTransform(poly);
    },
    [polygons, saveLabelTransform]
  );

  const handleOverviewUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setUploadError('Please select a JPG, PNG or WebP image.');
      return;
    }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png';
    const storagePath = `overview/wing-overview-${side.toLowerCase()}.${ext}`;
    setUploadingOverview(true);
    setUploadError(null);
    try {
      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file, { upsert: true, contentType: file.type });
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
      if (urlData?.publicUrl) {
        setOverviewUrl((prev) => ({ ...prev, [side]: urlData.publicUrl + `?t=${Date.now()}` }));
      }
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingOverview(false);
      if (overviewInputRef.current) overviewInputRef.current.value = '';
    }
  };

  const handleZoneClick = (zoneKey: string) => {
    if (isDrawing) return;
    if (isAdmin && annotationState.tool !== 'select') return;
    router.push(`/visual-reference/${zoneKey}?side=${side}`);
  };

  // Admin: clicking a zone toggles its details popup instead of opening the drawing
  const handleAdminZoneClick = (poly: WingZonePolygon) => {
    if (isDrawing || showNewZoneForm) return;
    if (annotationState.tool !== 'select') return;
    setActivePolygon((cur) => (cur?.id === poly.id ? null : poly));
  };

  // Reset popup / list state when admin mode changes
  useEffect(() => {
    setActivePolygon(null);
    setZoneListOpen(false);
  }, [isAdmin]);

  // Close popup when switching side
  useEffect(() => {
    setActivePolygon(null);
  }, [side]);

  // Build SVG points string from percentage array
  const pointsToSvg = (pts: PolygonPoint[]) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  const handleOpenCreateZone = () => {
    setZoneFormMode('create');
    setEditingZone(null);
    setZoneForm({ zone_key: '', zone_label: '', zone_group: '', rib_from: '', rib_to: '' });
    setZoneFormError(null);
    setShowZoneManager(true);
  };

  const handleOpenEditZone = (zone: ZoneImage) => {
    setZoneFormMode('edit');
    setEditingZone(zone);
    setZoneForm({
      zone_key: zone.zone_key,
      zone_label: zone.zone_label,
      zone_group: zone.zone_group,
      rib_from: zone.rib_from ?? '',
      rib_to: zone.rib_to ?? '',
    });
    setZoneFormError(null);
    setShowZoneManager(true);
  };

  const handleCancelZoneForm = () => {
    setShowZoneManager(false);
    setEditingZone(null);
    setZoneFormError(null);
  };

  const handleSaveZone = async () => {
    if (!zoneForm.zone_key.trim() || !zoneForm.zone_label.trim() || !zoneForm.zone_group.trim()) {
      setZoneFormError('Zone key, label, and group are required.');
      return;
    }
    setSavingZone(true);
    setZoneFormError(null);
    try {
      const supabase = createClient();
      const payload = {
        zone_key: zoneForm.zone_key.trim().toLowerCase().replace(/\s+/g, '-'),
        zone_label: zoneForm.zone_label.trim(),
        zone_group: zoneForm.zone_group.trim(),
        rib_from: zoneForm.rib_from.trim() || null,
        rib_to: zoneForm.rib_to.trim() || null,
        updated_at: new Date().toISOString(),
      };
      if (zoneFormMode === 'edit' && editingZone) {
        const { data, error } = await supabase
          .from('zone_images')
          .update(payload)
          .eq('id', editingZone.id)
          .select()
          .single();
        if (error) throw error;
        if (data) setZones((prev) => prev.map((z) => (z.id === editingZone.id ? data : z)));
      } else {
        const { data, error } = await supabase
          .from('zone_images')
          .insert({ ...payload, display_order: zones.length })
          .select()
          .single();
        if (error) throw error;
        if (data) setZones((prev) => [...prev, data]);
      }
      setShowZoneManager(false);
      setEditingZone(null);
    } catch (err: unknown) {
      setZoneFormError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingZone(false);
    }
  };

  const handleDeleteZone = async (zone: ZoneImage) => {
    if (!confirm(`Delete zone "${zone.zone_label}"? This cannot be undone.`)) return;
    setDeletingZoneId(zone.id);
    try {
      const supabase = createClient();
      const { error } = await supabase.from('zone_images').delete().eq('id', zone.id);
      if (error) throw error;
      setZones((prev) => prev.filter((z) => z.id !== zone.id));
    } catch {
      // silent
    } finally {
      setDeletingZoneId(null);
    }
  };

  const aviationBg = {
    background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)'
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden" style={aviationBg}>
      {/* Atmospheric depth layers */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 120% 60% at 50% 0%, rgba(10,22,40,0.6) 0%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 40% at 50% 100%, rgba(200,80,20,0.35) 0%, rgba(180,100,40,0.2) 30%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 60% 50% at 15% 85%, rgba(255,160,40,0.2) 0%, rgba(220,100,20,0.1) 40%, transparent 70%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 200% 20% at 50% 62%, rgba(255,255,255,0.04) 0%, transparent 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(5,10,20,0.4) 100%)' }} />
      </div>
      <TopBar />

      {showPinModal && (
        <PinModal
          onSuccess={() => {
            setIsAdmin(true);
            setShowPinModal(false);
          }}
          onClose={() => setShowPinModal(false)}
        />
      )}

      <main className="flex-1 w-full max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-6 relative z-10">
        {/* Header */}
        <div className="mb-5">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">Embraer E190</span>
            <span className="text-white/30">·</span>
            <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">Wing Structures</span>
            <span className="text-white/30">·</span>
            <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">Visual Reference</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-[#E8A020] leading-tight">Wing Zone Overview</h1>
              <p className="mt-1 text-white/70 text-sm">
                {isAdmin
                  ? 'Admin mode — draw freeform polygons to define clickable zones.'
                  : 'Select wing side, then tap a zone on the overview drawing to open the close-up.'}
              </p>
            </div>
            {/* Admin toggle */}
            {isAdmin ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/admin-parts"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200 transition-colors"
                >
                  Parts Management
                </Link>
                <Link
                  href="/admin-documents"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200 transition-colors"
                >
                  Documents
                </Link>
                <button
                  onClick={() => { setIsAdmin(false); handleCancelDraw(); setEditingLabelId(null); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200 transition-colors"
                >
                  <LogOut size={12} />
                  Exit Admin
                </button>
              </div>
            ) : isAuthAdmin ? (
              <button
                onClick={() => setShowPinModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
              >
                <Lock size={12} />
                Admin
              </button>
            ) : null}
          </div>
        </div>

        {/* LH / RH Toggle */}
        <div className="flex items-center gap-3 mb-6">
          <span className="text-sm font-semibold text-white">Wing Side:</span>
          <div className="flex rounded-lg border border-border overflow-hidden shadow-sm">
            {(['LH', 'RH'] as WingSide[]).map((s) => (
              <button
                key={s}
                onClick={() => { setSide(s); handleCancelDraw(); setEditingLabelId(null); }}
                className={`px-6 py-2 text-sm font-bold transition-all duration-150 ${
                  side === s
                    ? 'bg-primary text-primary-foreground shadow-inner'
                    : 'bg-card text-muted-foreground hover:bg-muted'
                }`}
              >
                {s} Wing
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground font-medium">
            {side === 'RH' ? 'Right-Hand Wing' : 'Left-Hand Wing'}
          </span>
        </div>

        {uploadError && (
          <div className="mb-4 flex items-center gap-2 px-4 py-2.5 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive font-medium">
            <AlertCircle size={13} className="shrink-0" />
            {uploadError}
            <button onClick={() => setUploadError(null)} className="ml-auto text-destructive/60 hover:text-destructive">✕</button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 size={28} className="animate-spin text-primary/50" />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Overview image card */}
            <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
              {/* Card header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">{side} Wing — Overview Drawing</span>
                  <span className="text-xs text-muted-foreground">· {currentPolygons.length} zone{currentPolygons.length !== 1 ? 's' : ''}</span>
                  {isAdmin && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                      Admin
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {/* Admin: create annotation button */}
                  {isAdmin && currentOverviewUrl && !isDrawing && (
                    <button
                      onClick={() => annotationState.openToolbar()}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        annotationState.toolbarOpen ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <Edit3 size={11} />
                      Create Annotation
                    </button>
                  )}
                  {/* Admin: draw new zone button */}
                  {isAdmin && currentOverviewUrl && !isDrawing && (
                    <button
                      onClick={() => { setIsDrawing(true); setDrawPoints([]); setEditingPolygon(null); setShowNewZoneForm(false); setEditingLabelId(null); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      <Plus size={11} />
                      Draw Zone
                    </button>
                  )}
                  {/* Toggle zones visibility */}
                  {currentOverviewUrl && currentPolygons.length > 0 && (
                    <button
                      onClick={() => setShowZones((v) => !v)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        showZones
                          ? 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/20' :'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                      }`}
                    >
                      {showZones ? (
                        <>
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                          Zones On
                        </>
                      ) : (
                        <>
                          <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                          Zones Off
                        </>
                      )}
                    </button>
                  )}
                  {/* Admin: upload image */}
                  {isAdmin && (
                    <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all duration-150 border ${
                      uploadingOverview
                        ? 'bg-muted text-muted-foreground border-border cursor-not-allowed'
                        : 'bg-background hover:bg-muted text-foreground border-border'
                    }`}>
                      {uploadingOverview ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />}
                      {uploadingOverview ? 'Uploading…' : currentOverviewUrl ? 'Replace Image' : 'Upload Overview'}
                      <input
                        ref={overviewInputRef}
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        className="hidden"
                        onChange={handleOverviewUpload}
                        disabled={uploadingOverview}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Drawing instructions banner */}
              {isAdmin && isDrawing && (
                <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-4">
                  <div className="text-xs text-amber-800 font-medium">
                    {drawPoints.length === 0
                      ? '📍 Click on the image to place the first point of your polygon'
                      : drawPoints.length < 3
                      ? `📍 ${drawPoints.length} point${drawPoints.length > 1 ? 's' : ''} placed — keep clicking to add more`
                      : `✅ ${drawPoints.length} points — click "Done" to finish the polygon, or keep adding points`}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {drawPoints.length >= 3 && (
                      <button
                        onClick={handleClosePolygon}
                        className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                      >
                        <Check size={11} />
                        Done
                      </button>
                    )}
                    <button
                      onClick={handleCancelDraw}
                      className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-muted text-muted-foreground hover:bg-muted/80 border border-border transition-colors"
                    >
                      <X size={11} />
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Label edit mode banner */}
              {isAdmin && editingLabelId && !isDrawing && (
                <div className="px-5 py-2.5 bg-blue-50 border-b border-blue-200 flex items-center justify-between gap-4">
                  <div className="text-xs text-blue-800 font-medium flex items-center gap-2">
                    <Move size={12} />
                    <span>Drag the label to reposition it. Use the controls below to resize or rotate.</span>
                  </div>
                  <button
                    onClick={() => setEditingLabelId(null)}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors shrink-0"
                  >
                    <Check size={11} />
                    Done
                  </button>
                </div>
              )}

              {/* Image + SVG overlay */}
              {isAdmin && !isDrawing && annotationState.toolbarOpen && (
                <div className="px-5 py-2.5 border-b border-slate-200 bg-white">
                  <AnnotationToolbar state={annotationState} />
                </div>
              )}
              <div className="relative w-full bg-slate-50" style={{ minHeight: 320 }}>
                {currentOverviewUrl ? (
                  <div className="relative w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentOverviewUrl}
                      alt={`${side} Wing overview drawing`}
                      className="w-full h-auto block"
                      style={{ maxHeight: 560, objectFit: 'contain' }}
                      draggable={false}
                    />
                    {/* SVG overlay */}
                    <svg
                      ref={svgRef}
                      className="absolute inset-0 w-full h-full"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ cursor: isDrawing ? 'crosshair' : 'default' }}
                      onClick={handleSvgClick}
                      onMouseMove={handleSvgMouseMove}
                      onMouseUp={handleSvgMouseUp}
                      onMouseLeave={handleSvgMouseUp}
                    >
                      {/* Annotations — rendered first so they sit below zones */}
                      <AnnotationSvgLayer state={annotationState} idPrefix="ov" />

                      {/* Saved polygons */}
                      {showZones && currentPolygons.map((poly) => {
                        const isHovered = hoveredPolygon === poly.id;
                        const isEditingLabel = editingLabelId === poly.id;
                        const cx = poly.points.reduce((s, p) => s + p.x, 0) / (poly.points.length || 1);
                        const cy = poly.points.reduce((s, p) => s + p.y, 0) / (poly.points.length || 1);
                        const lx = cx + (poly.label_offset_x ?? 0);
                        const ly = cy + (poly.label_offset_y ?? 0);
                        const fontSize = poly.label_font_size ?? DEFAULT_FONT_SIZE;
                        const rotation = poly.label_rotation ?? 0;
                        const scaleX = poly.label_scale_x ?? 1;
                        const scaleY = poly.label_scale_y ?? 1;

                        return (
                          <g key={poly.id}>
                            <polygon
                              points={pointsToSvg(poly.points)}
                              fill={poly.color}
                              fillOpacity={isHovered ? 0.55 : 0.3}
                              stroke={poly.color}
                              strokeWidth={isEditingLabel ? 0.7 : isHovered ? 0.6 : 0.4}
                              strokeOpacity={0.9}
                              strokeDasharray={isEditingLabel ? '2 1' : undefined}
                              style={{ transition: 'fill-opacity 0.15s', cursor: isDrawing ? 'crosshair' : 'pointer' }}
                              onMouseEnter={() => setHoveredPolygon(poly.id)}
                              onMouseLeave={() => setHoveredPolygon(null)}
                              onClick={(e) => {
                                if (isDrawing) return;
                                if (editingLabelId) return;
                                e.stopPropagation();
                                if (isAdmin) {
                                  handleAdminZoneClick(poly);
                                  return;
                                }
                                handleZoneClick(poly.zone_key);
                              }}
                            />

                            {/* Label group — draggable in admin label-edit mode */}
                            {poly.points.length > 0 && (
                              <g
                                transform={`translate(${lx}, ${ly}) rotate(${rotation}) scale(${scaleX}, ${scaleY})`}
                                style={{
                                  cursor: isEditingLabel ? 'grab' : 'default',
                                  pointerEvents: isEditingLabel ? 'all' : 'none',
                                }}
                                onMouseDown={isEditingLabel ? (e) => handleLabelDragStart(e, poly) : undefined}
                              >
                                {/* Drag handle background (only in edit mode) */}
                                {isEditingLabel && (
                                  <rect
                                    x={-fontSize * 3}
                                    y={-fontSize * 0.8}
                                    width={fontSize * 6}
                                    height={fontSize * 1.6}
                                    rx={0.5}
                                    fill="rgba(59,130,246,0.15)"
                                    stroke="#3b82f6"
                                    strokeWidth={0.3}
                                    strokeDasharray="1 0.5"
                                  />
                                )}
                                <text
                                  x={0}
                                  y={0}
                                  textAnchor="middle"
                                  dominantBaseline="middle"
                                  fontSize={fontSize}
                                  fontWeight="700"
                                  fill="white"
                                  style={{
                                    filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.6))',
                                    userSelect: 'none',
                                  }}
                                >
                                  {poly.label}
                                </text>
                                {/* Saving indicator */}
                                {savingLabelId === poly.id && (
                                  <circle cx={fontSize * 3.5} cy={0} r={0.8} fill="#3b82f6" opacity={0.8} />
                                )}
                              </g>
                            )}
                          </g>
                        );
                      })}

                      {/* In-progress drawing polygon */}
                      {isDrawing && drawPoints.length > 0 && (
                        <g>
                          {drawPoints.length >= 2 && (
                            <polyline
                              points={pointsToSvg(drawPoints)}
                              fill="none"
                              stroke={drawColor}
                              strokeWidth={0.5}
                              strokeDasharray="2 1"
                              strokeOpacity={0.9}
                            />
                          )}
                          {/* Closing line preview */}
                          {drawPoints.length >= 3 && (
                            <line
                              x1={drawPoints[drawPoints.length - 1].x}
                              y1={drawPoints[drawPoints.length - 1].y}
                              x2={drawPoints[0].x}
                              y2={drawPoints[0].y}
                              stroke={drawColor}
                              strokeWidth={0.4}
                              strokeDasharray="1.5 1"
                              strokeOpacity={0.5}
                            />
                          )}
                          {/* Points */}
                          {drawPoints.map((pt, i) => (
                            <circle
                              key={i}
                              cx={pt.x}
                              cy={pt.y}
                              r={i === 0 ? 1.2 : 0.8}
                              fill={i === 0 ? drawColor : 'white'}
                              stroke={drawColor}
                              strokeWidth={0.4}
                              style={{ pointerEvents: 'none' }}
                            />
                          ))}
                        </g>
                      )}

                      {/* Annotation capture layer (only active while an annotation tool is selected) */}
                      {!isDrawing && <AnnotationCaptureLayer state={annotationState} />}
                    </svg>

                    {/* Hover tooltip (technician view) */}
                    {!isDrawing && !isAdmin && hoveredPolygon && (() => {
                      const poly = currentPolygons.find((p) => p.id === hoveredPolygon);
                      if (!poly) return null;
                      return (
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-foreground/90 text-black text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg pointer-events-none whitespace-nowrap">
                          {poly.label} — tap to open
                        </div>
                      );
                    })()}

                    {/* Admin: zone details popup (Edit details / Delete / Open zone) */}
                    {isAdmin && !isDrawing && !showNewZoneForm && activePolygon && (
                      <div
                        className="absolute bottom-4 right-4 bg-card border border-border rounded-xl shadow-xl z-20 overflow-hidden flex flex-col"
                        style={{ width: '290px', maxWidth: 'calc(100% - 32px)' }}
                      >
                        <div className="flex items-center justify-between px-4 py-3 bg-amber-500 shrink-0">
                          <div className="min-w-0">
                            <p className="text-white font-bold text-sm leading-tight truncate">{activePolygon.label}</p>
                            <p className="text-white/70 text-xs mt-0.5">Admin — manage zone</p>
                          </div>
                          <button onClick={() => setActivePolygon(null)} className="text-white/60 hover:text-white transition-colors" aria-label="Close">
                            <X size={16} />
                          </button>
                        </div>
                        <div className="px-4 py-3 space-y-3">
                          <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: activePolygon.color }} />
                            <div className="min-w-0">
                              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Linked Zone</p>
                              <p className="text-sm font-mono font-semibold text-foreground truncate">
                                {zones.find((z) => z.zone_key === activePolygon.zone_key)?.zone_label ?? activePolygon.zone_key}
                              </p>
                            </div>
                          </div>
                          <div className="text-xs text-muted-foreground">{activePolygon.points.length} boundary points</div>
                          <button
                            onClick={() => router.push(`/visual-reference/${activePolygon.zone_key}?side=${side}`)}
                            className="w-full flex items-center justify-center gap-2 bg-secondary hover:bg-secondary/80 text-foreground border border-border text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98]"
                          >
                            <ZoomIn size={13} /> Open zone
                          </button>
                          <button
                            onClick={() => handleEditZoneDetails(activePolygon)}
                            className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98]"
                          >
                            <Edit3 size={13} /> Edit details
                          </button>
                          <button
                            onClick={() => handleDeletePolygon(activePolygon.id)}
                            disabled={deletingId === activePolygon.id}
                            className="w-full flex items-center justify-center gap-2 bg-destructive hover:bg-destructive/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 disabled:opacity-60 active:scale-[0.98]"
                          >
                            {deletingId === activePolygon.id ? (
                              <><Loader2 size={13} className="animate-spin" /> Deleting…</>
                            ) : (
                              <><Trash2 size={13} /> Delete zone</>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* No image uploaded yet */
                  <div className="flex flex-col items-center justify-center py-16 px-6 gap-4">
                    <div className="w-24 h-16 opacity-20">
                      <svg viewBox="0 0 120 70" fill="none" className="w-full h-full text-foreground">
                        <path d="M10 55 L60 10 L110 55" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                        <path d="M10 55 L110 55" stroke="currentColor" strokeWidth="3" />
                        <rect x="30" y="25" width="20" height="20" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 2" />
                        <rect x="55" y="25" width="20" height="20" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 2" />
                        <rect x="80" y="30" width="15" height="15" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 2" />
                      </svg>
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-foreground mb-1">No overview image uploaded</p>
                      <p className="text-xs text-muted-foreground max-w-xs">
                        {isAdmin
                          ? `Use "Upload Overview" above to add the ${side} wing drawing, then draw zones on it.`
                          : `The ${side} wing overview drawing has not been uploaded yet.`}
                      </p>
                    </div>
                    {/* Fallback zone list */}
                    {zones.length > 0 && (
                      <div className="w-full max-w-lg mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {zones.map((zone) => (
                          <button
                            key={zone.zone_key}
                            onClick={() => handleZoneClick(zone.zone_key)}
                            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-border bg-background hover:bg-muted transition-colors text-left group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground truncate">{zone.zone_label}</p>
                              {zone.rib_from && zone.rib_to && (
                                <p className="text-xs text-muted-foreground font-mono">{zone.rib_from} → {zone.rib_to}</p>
                              )}
                            </div>
                            <svg className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Save polygon form (shown after "Done" is clicked) */}
            {isAdmin && showNewZoneForm && (
              <div className="bg-card border border-amber-200 rounded-2xl p-5 shadow-sm">
                <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                  <Edit3 size={14} className="text-primary" />
                  {editingPolygon ? 'Update Zone' : 'Save New Zone'}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Zone Label *</label>
                    <input
                      type="text"
                      value={drawLabel}
                      onChange={(e) => setDrawLabel(e.target.value)}
                      placeholder="e.g. Front Upper Skin Area 1"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Link to Zone *</label>
                    <select
                      value={drawZoneKey}
                      onChange={(e) => setDrawZoneKey(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      <option value="">Select zone…</option>
                      {zones.map((z) => (
                        <option key={z.zone_key} value={z.zone_key}>{z.zone_label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Colour</label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {ZONE_COLORS.map((c) => (
                        <button
                          key={c}
                          onClick={() => setDrawColor(c)}
                          className={`w-7 h-7 rounded-full border-2 transition-all ${drawColor === c ? 'border-foreground scale-110' : 'border-transparent'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      onClick={handleSavePolygon}
                      disabled={savingPolygon || !drawLabel.trim() || !drawZoneKey}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {savingPolygon ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      {editingPolygon ? 'Update' : 'Save Zone'}
                    </button>
                    <button
                      onClick={handleCancelDraw}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
                    >
                      <X size={13} />
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Admin: zone management list */}
            {isAdmin && currentPolygons.length > 0 && !isDrawing && (
              <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoneListOpen((v) => !v)}
                  aria-expanded={zoneListOpen}
                  className="w-full flex items-center justify-between px-5 py-3 hover:bg-muted/50 transition-colors"
                >
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                    {side} Wing Zones — {currentPolygons.length} defined
                  </span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`text-muted-foreground transition-transform duration-150 ${zoneListOpen ? 'rotate-180' : ''}`}><polyline points="6 9 12 15 18 9"/></svg>
                </button>
                {zoneListOpen && (
                <div className="space-y-2 px-5 pb-5 pt-1">
                  {currentPolygons.map((poly) => {
                    const isEditingLabel = editingLabelId === poly.id;
                    return (
                      <div
                        key={poly.id}
                        className={`rounded-xl border bg-background transition-all ${isEditingLabel ? 'border-blue-300 ring-1 ring-blue-200' : 'border-border'}`}
                      >
                        {/* Zone row */}
                        <div className="flex items-center gap-3 px-3 py-2.5">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: poly.color }} />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">{poly.label}</p>
                            <p className="text-xs text-muted-foreground font-mono">{poly.zone_key} · {poly.points.length} pts</p>
                          </div>
                          {/* Edit label button */}
                          <button
                            onClick={() => setEditingLabelId(isEditingLabel ? null : poly.id)}
                            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              isEditingLabel
                                ? 'bg-blue-100 text-blue-700 border border-blue-200' :'text-muted-foreground hover:text-blue-600 hover:bg-blue-50 border border-transparent'
                            }`}
                            title="Edit label position, size, rotation"
                          >
                            <Move size={11} />
                            <span className="hidden sm:inline">Label</span>
                          </button>
                          <button
                            onClick={() => handleEditPolygon(poly)}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                            title="Redraw polygon"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            onClick={() => handleDeletePolygon(poly.id)}
                            disabled={deletingId === poly.id}
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                            title="Delete zone"
                          >
                            {deletingId === poly.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                          </button>
                        </div>

                        {/* Label transform controls (expanded when editing) */}
                        {isEditingLabel && (
                          <div className="px-3 pb-3 pt-1 border-t border-blue-100 bg-blue-50/40">
                            <p className="text-xs font-semibold text-blue-700 mb-2 flex items-center gap-1.5">
                              <Move size={10} />
                              Label Controls — drag label on image to reposition
                            </p>
                            <div className="flex flex-wrap items-center gap-3">
                              {/* Font size */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-muted-foreground font-medium w-14">Size</span>
                                <button
                                  onClick={async () => {
                                    const next = Math.max(MIN_FONT_SIZE, (poly.label_font_size ?? DEFAULT_FONT_SIZE) - FONT_SIZE_STEP);
                                    updateLabelTransform(poly.id, { label_font_size: next });
                                    await saveLabelTransform({ ...poly, label_font_size: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Decrease font size"
                                >
                                  <ZoomOut size={11} />
                                </button>
                                <span className="text-xs font-mono text-foreground w-8 text-center">
                                  {(poly.label_font_size ?? DEFAULT_FONT_SIZE).toFixed(1)}
                                </span>
                                <button
                                  onClick={async () => {
                                    const next = Math.min(MAX_FONT_SIZE, (poly.label_font_size ?? DEFAULT_FONT_SIZE) + FONT_SIZE_STEP);
                                    updateLabelTransform(poly.id, { label_font_size: next });
                                    await saveLabelTransform({ ...poly, label_font_size: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Increase font size"
                                >
                                  <ZoomIn size={11} />
                                </button>
                              </div>

                              {/* Rotation */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-muted-foreground font-medium w-14">Rotate</span>
                                <button
                                  onClick={async () => {
                                    const next = ((poly.label_rotation ?? 0) - ROTATION_STEP + 360) % 360;
                                    updateLabelTransform(poly.id, { label_rotation: next });
                                    await saveLabelTransform({ ...poly, label_rotation: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Rotate counter-clockwise"
                                >
                                  <RotateCw size={11} className="scale-x-[-1]" />
                                </button>
                                <span className="text-xs font-mono text-foreground w-8 text-center">
                                  {Math.round(poly.label_rotation ?? 0)}°
                                </span>
                                <button
                                  onClick={async () => {
                                    const next = ((poly.label_rotation ?? 0) + ROTATION_STEP) % 360;
                                    updateLabelTransform(poly.id, { label_rotation: next });
                                    await saveLabelTransform({ ...poly, label_rotation: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Rotate clockwise"
                                >
                                  <RotateCw size={11} />
                                </button>
                              </div>

                              {/* Horizontal stretch */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-muted-foreground font-medium w-14">Stretch H</span>
                                <button
                                  onClick={async () => {
                                    const next = Math.max(MIN_SCALE, parseFloat(((poly.label_scale_x ?? 1) - SCALE_STEP).toFixed(2)));
                                    updateLabelTransform(poly.id, { label_scale_x: next });
                                    await saveLabelTransform({ ...poly, label_scale_x: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Shrink horizontally"
                                >
                                  <span className="text-xs font-bold leading-none">←→</span>
                                </button>
                                <span className="text-xs font-mono text-foreground w-8 text-center">
                                  {(poly.label_scale_x ?? 1).toFixed(1)}×
                                </span>
                                <button
                                  onClick={async () => {
                                    const next = Math.min(MAX_SCALE, parseFloat(((poly.label_scale_x ?? 1) + SCALE_STEP).toFixed(2)));
                                    updateLabelTransform(poly.id, { label_scale_x: next });
                                    await saveLabelTransform({ ...poly, label_scale_x: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Stretch horizontally"
                                >
                                  <span className="text-xs font-bold leading-none">↔</span>
                                </button>
                              </div>

                              {/* Vertical stretch */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs text-muted-foreground font-medium w-14">Stretch V</span>
                                <button
                                  onClick={async () => {
                                    const next = Math.max(MIN_SCALE, parseFloat(((poly.label_scale_y ?? 1) - SCALE_STEP).toFixed(2)));
                                    updateLabelTransform(poly.id, { label_scale_y: next });
                                    await saveLabelTransform({ ...poly, label_scale_y: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Shrink vertically"
                                >
                                  <span className="text-xs font-bold leading-none">↕</span>
                                </button>
                                <span className="text-xs font-mono text-foreground w-8 text-center">
                                  {(poly.label_scale_y ?? 1).toFixed(1)}×
                                </span>
                                <button
                                  onClick={async () => {
                                    const next = Math.min(MAX_SCALE, parseFloat(((poly.label_scale_y ?? 1) + SCALE_STEP).toFixed(2)));
                                    updateLabelTransform(poly.id, { label_scale_y: next });
                                    await saveLabelTransform({ ...poly, label_scale_y: next });
                                  }}
                                  className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-foreground transition-colors"
                                  title="Stretch vertically"
                                >
                                  <span className="text-xs font-bold leading-none">⇕</span>
                                </button>
                              </div>

                              {/* Reset */}
                              <button
                                onClick={async () => {
                                  const reset = { label_offset_x: 0, label_offset_y: 0, label_font_size: DEFAULT_FONT_SIZE, label_rotation: 0, label_scale_x: 1, label_scale_y: 1 };
                                  updateLabelTransform(poly.id, reset);
                                  await saveLabelTransform({ ...poly, ...reset });
                                }}
                                className="flex items-center gap-1 px-2 py-1 rounded border border-border bg-background hover:bg-muted text-xs text-muted-foreground transition-colors"
                                title="Reset label to default"
                              >
                                <X size={10} />
                                Reset
                              </button>

                              {savingLabelId === poly.id && (
                                <Loader2 size={12} className="animate-spin text-primary/60" />
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            )}

            {/* Admin: Zone Management section */}
            {isAdmin && !isDrawing && (
              <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
                {/* Section header */}
                <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Settings size={14} className="text-primary" />
                    <span className="text-sm font-bold text-foreground">Zone Management</span>
                    <span className="text-xs text-muted-foreground">· {zones.length} zone{zones.length !== 1 ? 's' : ''} total</span>
                  </div>
                  <button
                    onClick={handleOpenCreateZone}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    <Plus size={11} />
                    Add Zone
                  </button>
                </div>

                {/* Create / Edit form */}
                {showZoneManager && (
                  <div className="px-5 py-4 border-b border-amber-200 bg-amber-50/60">
                    <p className="text-xs font-bold text-amber-800 mb-3">
                      {zoneFormMode === 'edit' ? `Editing: ${editingZone?.zone_label}` : 'New Zone'}
                    </p>
                    {zoneFormError && (
                      <div className="mb-3 flex items-center gap-2 px-3 py-2 bg-destructive/10 border border-destructive/20 rounded-lg text-xs text-destructive font-medium">
                        <AlertCircle size={12} className="shrink-0" />
                        {zoneFormError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1">Zone Key *</label>
                        <input
                          type="text"
                          value={zoneForm.zone_key}
                          onChange={(e) => setZoneForm((f) => ({ ...f, zone_key: e.target.value }))}
                          placeholder="e.g. front-upper-skin-1"
                          disabled={zoneFormMode === 'edit'}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60 disabled:cursor-not-allowed font-mono"
                        />
                        <p className="text-xs text-muted-foreground mt-1">Unique identifier (auto-lowercased)</p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1">Zone Label *</label>
                        <input
                          type="text"
                          value={zoneForm.zone_label}
                          onChange={(e) => setZoneForm((f) => ({ ...f, zone_label: e.target.value }))}
                          placeholder="e.g. Front Upper Skin Area 1"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1">Group *</label>
                        <input
                          type="text"
                          value={zoneForm.zone_group}
                          onChange={(e) => setZoneForm((f) => ({ ...f, zone_group: e.target.value }))}
                          placeholder="e.g. Front Upper Skin"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1">Rib From</label>
                        <input
                          type="text"
                          value={zoneForm.rib_from}
                          onChange={(e) => setZoneForm((f) => ({ ...f, rib_from: e.target.value }))}
                          placeholder="e.g. R1"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1">Rib To</label>
                        <input
                          type="text"
                          value={zoneForm.rib_to}
                          onChange={(e) => setZoneForm((f) => ({ ...f, rib_to: e.target.value }))}
                          placeholder="e.g. R5"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 font-mono"
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          onClick={handleSaveZone}
                          disabled={savingZone}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {savingZone ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          {zoneFormMode === 'edit' ? 'Update' : 'Create Zone'}
                        </button>
                        <button
                          onClick={handleCancelZoneForm}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
                        >
                          <X size={13} />
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Zone list */}
                {zones.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <p className="text-sm text-muted-foreground">No zones yet — click "Add Zone" to create the first one.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {zones.map((zone) => (
                      <div key={zone.id} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold text-foreground">{zone.zone_label}</p>
                            <span className="text-xs px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">{zone.zone_key}</span>
                          </div>
                          <div className="flex items-center gap-3 mt-0.5">
                            <p className="text-xs text-muted-foreground">{zone.zone_group}</p>
                            {zone.rib_from && zone.rib_to && (
                              <p className="text-xs text-muted-foreground font-mono">{zone.rib_from} → {zone.rib_to}</p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => handleOpenEditZone(zone)}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                          title="Edit zone"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteZone(zone)}
                          disabled={deletingZoneId === zone.id}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                          title="Delete zone"
                        >
                          {deletingZoneId === zone.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Technician: zone legend (non-admin, image present) */}
            {!isAdmin && currentOverviewUrl && currentPolygons.length > 0 && (
              <div className="bg-card border border-border rounded-xl px-5 py-4">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-3">
                  Zone Legend — tap any zone on the drawing above
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {currentPolygons.map((poly) => {
                    const isHovered = hoveredPolygon === poly.id;
                    return (
                      <button
                        key={poly.id}
                        onClick={() => handleZoneClick(poly.zone_key)}
                        onMouseEnter={() => setHoveredPolygon(poly.id)}
                        onMouseLeave={() => setHoveredPolygon(null)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-150 text-left ${
                          isHovered ? 'bg-muted border-primary/30 shadow-sm' : 'bg-background border-border hover:bg-muted'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: poly.color }} />
                        <p className="text-xs font-semibold text-foreground truncate leading-tight">{poly.label}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
