'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import TopBar from '@/components/TopBar';
import PinModal from '@/components/PinModal';
import { useAdmin } from '@/contexts/AdminContext';
import { useAuth } from '@/contexts/AuthContext';
import HotzoneDrawingForm from './components/HotzoneDrawingForm';
import { X, ZoomIn, RotateCcw, Layers, Upload, FileText, AlertCircle, Loader2, ArrowLeft, ClipboardCheck, Info, Shield, Trash2, Plus, Check, Edit3, LogOut, ChevronDown, CheckCircle2, XCircle, Move, ZoomOut, RotateCw, AlertTriangle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TransformWrapper, TransformComponent, ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { useEvaluationCart } from '@/contexts/EvaluationCartContext';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { AnnotationCaptureLayer, AnnotationSvgLayer, AnnotationToolbar, useAnnotations } from '@/components/DrawingAnnotations';
import DraggablePopup from '@/components/DraggablePopup';


interface ZoneImage {
  id: string;
  zone_key: string;
  zone_label: string;
  zone_group: string;
  rib_from: string | null;
  rib_to: string | null;
  storage_path: string | null;
  zone_level: number;
  parent_zone_key: string | null;
}

interface Hotzone {
  id: string;
  zone_key: string;
  label: string;
  points: { x: number; y: number }[];
  corrosion_record_id: string | null;
  wing_section: string | null;
  side: string | null;
  spar_location: string | null;
  stringer: string | null;
  rib: string | null;
  nominal_thickness: number;
  reduction_limit: number;
  note: string | null;
  raise_to_engineering?: boolean | null;
  hotzone_notes?: string | null;
}

interface PolygonPoint {
  x: number;
  y: number;
}

interface Level1ZonePolygon {
  id: string;
  parent_zone_key: string;
  child_zone_key: string;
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

const BUCKET = 'drawings';

const ZONE_COLORS = [
  '#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16',
];

const DEFAULT_FONT_SIZE = 2.8;
const MIN_FONT_SIZE = 1.2;
const MAX_FONT_SIZE = 8;
const FONT_SIZE_STEP = 0.4;
const ROTATION_STEP = 5;
const SCALE_STEP = 0.1;
const MIN_SCALE = 0.2;
const MAX_SCALE = 4;

// Point-in-polygon test (ray casting)
function pointInPolygon(px: number, py: number, polygon: PolygonPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export default function ZoneCloseUpPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const zoneKey = params?.zone as string;
  const side = (searchParams?.get('side') ?? 'RH') as 'RH' | 'LH';

  const [zone, setZone] = useState<ZoneImage | null>(null);
  const [hotzones, setHotzones] = useState<Hotzone[]>([]);
  const [docRevision, setDocRevision] = useState<string | null>(null);
  const [loadingZone, setLoadingZone] = useState(true);
  const [drawingUrl, setDrawingUrl] = useState<string | null>(null);
  const [activeHotzone, setActiveHotzone] = useState<Hotzone | null>(null);
  const [showHotzones, setShowHotzones] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [currentScale, setCurrentScale] = useState(1);

  // Drawing reference (part number from aircraft_parts)
  const [drawingReference, setDrawingReference] = useState<string | null>(null);
  const [loadingDrawingRef, setLoadingDrawingRef] = useState(false);

  const { getPartNumber, selectedAircraft } = useTailNumber();

  // Level 2 zones (detail drawings linked from this close-up)
  const [level2Zones, setLevel2Zones] = useState<ZoneImage[]>([]);
  const [level1Polygons, setLevel1Polygons] = useState<Level1ZonePolygon[]>([]);
  const [hoveredPolygon, setHoveredPolygon] = useState<string | null>(null);

  // Inline evaluate expansion state
  const [evaluateExpanded, setEvaluateExpanded] = useState(false);
  const [corrosionId, setCorrosionId] = useState('');
  const [measuredThickness, setMeasuredThickness] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { addEntry, cartEntries } = useEvaluationCart();

  // Hotzone-specific ids for new entries; labels only for legacy entries saved without a hotzone link
  const { evaluatedHotzoneIds, legacyEvaluatedLabels } = useMemo(() => {
    const ids = new Set<string>();
    const labels = new Set<string>();
    cartEntries
      .filter((e) => e.zoneKey === zoneKey)
      .forEach((e) => {
        if (e.hotzoneId) ids.add(e.hotzoneId);
        else labels.add(e.hotspotLabel);
      });
    return { evaluatedHotzoneIds: ids, legacyEvaluatedLabels: labels };
  }, [cartEntries, zoneKey]);

  // Admin mode state
  const { isAdmin: isAdminMode, setIsAdmin: setIsAdminMode, showPinModal, setShowPinModal } = useAdmin();
  const { isAdmin: isAuthAdmin } = useAuth();
  const annotationState = useAnnotations(zoneKey ? `l1:${zoneKey}` : undefined, side, isAdminMode);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Polygon drawing state (for linking to level 2 zones)
  const [isDrawingZone, setIsDrawingZone] = useState(false);
  const [drawPoints, setDrawPoints] = useState<PolygonPoint[]>([]);
  const [drawColor, setDrawColor] = useState(ZONE_COLORS[0]);
  const [showZoneForm, setShowZoneForm] = useState(false);
  const [drawLabel, setDrawLabel] = useState('');
  const [drawChildZoneKey, setDrawChildZoneKey] = useState('');
  const [editingPolygon, setEditingPolygon] = useState<Level1ZonePolygon | null>(null);
  const [savingPolygon, setSavingPolygon] = useState(false);
  const [deletingPolyId, setDeletingPolyId] = useState<string | null>(null);
  // Polygon label editing state
  const [editingPolygonLabel, setEditingPolygonLabel] = useState<Level1ZonePolygon | null>(null);
  const [editPolygonLabel, setEditPolygonLabel] = useState('');
  const [savingPolygonLabel, setSavingPolygonLabel] = useState(false);

  // Label transform editing state (position, size, rotation, scale)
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

  // Hotzone drawing state
  const [isDrawingHotzone, setIsDrawingHotzone] = useState(false);
  const [hotzoneDrawPoints, setHotzoneDrawPoints] = useState<PolygonPoint[]>([]);
  const [showHotzoneForm, setShowHotzoneForm] = useState(false);

  // Hotzone edit / reshape state (admin)
  const [editingHotzone, setEditingHotzone] = useState<Hotzone | null>(null);
  const [reshapingHotzone, setReshapingHotzone] = useState<Hotzone | null>(null);
  const [reshapePoints, setReshapePoints] = useState<PolygonPoint[]>([]);
  const [savingReshape, setSavingReshape] = useState(false);
  const vertexDragRef = useRef<number | null>(null);

  // Admin sub-mode: 'hotzone' | 'zone'
  const [adminSubMode, setAdminSubMode] = useState<'hotzone' | 'zone'>('hotzone');
  const [pendingEditor, setPendingEditor] = useState<'hotzone' | 'zone' | 'annotation' | 'nav' | null>(null);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const [switchBusy, setSwitchBusy] = useState(false);
  const [hotzoneFormDirty, setHotzoneFormDirty] = useState(false);
  const hotzoneFormSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerHotzoneFormSave = useCallback((fn: (() => Promise<boolean>) | null) => {
    hotzoneFormSaveRef.current = fn;
  }, []);
  const [hotzoneListOpen, setHotzoneListOpen] = useState(false);
  const [zoneListOpen, setZoneListOpen] = useState(false);
  const [detailListOpen, setDetailListOpen] = useState(false);
  const [activeZonePoly, setActiveZonePoly] = useState<Level1ZonePolygon | null>(null);

  const transformRef = useRef<ReactZoomPanPinchRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (zoneKey) {
      sessionStorage.setItem(
        'wing_last_drawing_path',
        `/visual-reference/${zoneKey}?side=${side}`
      );
    }
  }, [zoneKey, side]);

  const [imageBounds, setImageBounds] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    const container = imageContainerRef.current;
    const img = imgRef.current;
    if (!container || !img) return;

    const compute = () => {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (!nw || !nh) return;
      const cRect = container.getBoundingClientRect();
      const cw = cRect.width;
      const ch = cRect.height;
      if (!cw || !ch) return;
      const containerRatio = cw / ch;
      const imageRatio = nw / nh;
      let renderedW: number, renderedH: number;
      if (imageRatio > containerRatio) {
        renderedW = cw;
        renderedH = cw / imageRatio;
      } else {
        renderedH = ch;
        renderedW = ch * imageRatio;
      }
      const left = (cw - renderedW) / 2;
      const top = (ch - renderedH) / 2;
      setImageBounds({ top, left, width: renderedW, height: renderedH });
    };

    const ro = new ResizeObserver(compute);
    ro.observe(container);
    const onLoad = () => compute();
    img.addEventListener('load', onLoad);
    if (img.complete && img.naturalWidth) compute();
    return () => {
      ro.disconnect();
      img.removeEventListener('load', onLoad);
    };
  }, [drawingUrl]);

  useEffect(() => {
    if (!zoneKey) return;
    async function load() {
      setLoadingZone(true);
      try {
        const supabase = createClient();
        const [zoneResult, hzResult, polyResult, level2Result] = await Promise.all([
          supabase.from('zone_images').select('*').eq('zone_key', zoneKey).single(),
          supabase.from('zone_hotzones').select('*').eq('zone_key', zoneKey).order('display_order'),
          supabase.from('level1_zone_polygons').select('*').eq('parent_zone_key', zoneKey).order('display_order'),
          supabase.from('zone_images').select('*').eq('parent_zone_key', zoneKey).eq('zone_level', 2).order('display_order'),
        ]);
        const zoneData = zoneResult.data as ZoneImage | null;
        if (zoneData) {
          setZone(zoneData);
          if (zoneData.storage_path) {
            const { data: urlData } = supabase.storage
              .from(BUCKET)
              .getPublicUrl(zoneData.storage_path);
            if (urlData?.publicUrl) setDrawingUrl(urlData.publicUrl);
          }
        }
        setHotzones((hzResult.data as Hotzone[]) ?? []);
        setLevel1Polygons((polyResult.data ?? []).map(normalizePolygon));
        setLevel2Zones((level2Result.data as ZoneImage[]) ?? []);
      } catch {
        // silent
      } finally {
        setLoadingZone(false);
      }
    }
    load();
  }, [zoneKey]);

  const reloadHotzones = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('zone_hotzones')
      .select('*')
      .eq('zone_key', zoneKey)
      .order('display_order');
    setHotzones((data as Hotzone[]) ?? []);
  }, [zoneKey]);

  // Look up the latest revision of the active hotzone's document
  useEffect(() => {
    const docNumber = activeHotzone?.note?.trim();
    if (!docNumber) {
      setDocRevision(null);
      return;
    }
    let cancelled = false;
    createClient()
      .from('documents')
      .select('revision')
      .eq('document_number', docNumber)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setDocRevision((data as { revision: string | null } | null)?.revision ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeHotzone?.note]);

  const reloadPolygons = useCallback(async () => {
    const supabase = createClient();
    const [polyResult, level2Result] = await Promise.all([
      supabase.from('level1_zone_polygons').select('*').eq('parent_zone_key', zoneKey).order('display_order'),
      supabase.from('zone_images').select('*').eq('parent_zone_key', zoneKey).eq('zone_level', 2).order('display_order'),
    ]);
    setLevel1Polygons((polyResult.data ?? []).map(normalizePolygon));
    setLevel2Zones((level2Result.data as ZoneImage[]) ?? []);
  }, [zoneKey]);

  function normalizePolygon(p: Partial<Level1ZonePolygon> & { id: string }): Level1ZonePolygon {
    return {
      ...p,
      label_offset_x: p.label_offset_x ?? 0,
      label_offset_y: p.label_offset_y ?? 0,
      label_font_size: p.label_font_size ?? DEFAULT_FONT_SIZE,
      label_rotation: p.label_rotation ?? 0,
      label_scale_x: p.label_scale_x ?? 1,
      label_scale_y: p.label_scale_y ?? 1,
    } as Level1ZonePolygon;
  }

  const updateLabelTransform = useCallback(
    (polyId: string, patch: Partial<Pick<Level1ZonePolygon, 'label_offset_x' | 'label_offset_y' | 'label_font_size' | 'label_rotation' | 'label_scale_x' | 'label_scale_y'>>) => {
      setLevel1Polygons((prev) =>
        prev.map((p) => (p.id === polyId ? { ...p, ...patch } : p))
      );
    },
    []
  );

  const saveLabelTransform = useCallback(async (poly: Level1ZonePolygon) => {
    setSavingLabelId(poly.id);
    try {
      const supabase = createClient();
      await supabase
        .from('level1_zone_polygons')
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

  const handleLabelDragStart = useCallback(
    (e: React.MouseEvent, poly: Level1ZonePolygon) => {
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

  // SVG coordinate helper (moved above mouse handlers)
  const getSvgPct = useCallback((clientX: number, clientY: number): PolygonPoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    };
  }, []);

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (vertexDragRef.current !== null) {
        const pt = getSvgPct(e.clientX, e.clientY);
        const idx = vertexDragRef.current;
        if (pt) {
          setReshapePoints((prev) => prev.map((p, i) => (i === idx ? pt : p)));
        }
        return;
      }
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
    [updateLabelTransform, getSvgPct]
  );

  const handleSvgMouseUp = useCallback(
    async (_e: React.MouseEvent<SVGSVGElement>) => {
      if (vertexDragRef.current !== null) {
        vertexDragRef.current = null;
        return;
      }
      if (!labelDragRef.current) return;
      const polyId = labelDragRef.current.polyId;
      labelDragRef.current = null;
      const poly = level1Polygons.find((p) => p.id === polyId);
      if (poly) await saveLabelTransform(poly);
    },
    [level1Polygons, saveLabelTransform]
  );

  const handleZoomIn = () => transformRef.current?.zoomIn(0.5);
  const handleZoomOut = () => transformRef.current?.zoomOut(0.5);
  const handleReset = () => {
    transformRef.current?.resetTransform();
    setActiveHotzone(null);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !zone) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { setUploadError('Please select a JPG, PNG or WebP image.'); return; }
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
    const storagePath = `zones/${zoneKey}.${ext}`;
    setUploading(true);
    setUploadError(null);
    try {
      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage.from(BUCKET).upload(storagePath, file, { upsert: true, contentType: file.type });
      if (uploadErr) throw uploadErr;
      await supabase.from('zone_images').update({ storage_path: storagePath, updated_at: new Date().toISOString() }).eq('zone_key', zoneKey);
      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
      if (urlData?.publicUrl) setDrawingUrl(urlData.publicUrl + `?t=${Date.now()}`);
      setZone((z) => z ? { ...z, storage_path: storagePath } : z);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitEvaluation = async () => {
    if (!activeHotzone) return;
    setSubmitError(null);

    if (!corrosionId.trim()) {
      setSubmitError('Enter a Corrosion ID.');
      return;
    }
    const measured = parseFloat(measuredThickness);
    if (!measuredThickness.trim() || isNaN(measured) || measured <= 0) {
      setSubmitError('Enter a valid measured thickness (mm).');
      return;
    }

    const minAcceptable = Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit);
    const withinLimits = measured >= minAcceptable;

    setSubmitting(true);
    try {
      await addEntry({
        corrosionId: corrosionId.trim(),
        hotspotLabel: activeHotzone.label,
        zoneLabel: zone?.zone_label,
        zoneKey: zoneKey,
        hotzoneId: activeHotzone.id,
        raiseToEngineering: activeHotzone.raise_to_engineering ?? false,
        hotzoneNotes: activeHotzone.hotzone_notes ?? undefined,
        wingSection: activeHotzone.wing_section ?? undefined,
        stringer: activeHotzone.stringer ?? undefined,
        rib: activeHotzone.rib ?? undefined,
        nominalThickness: Number(activeHotzone.nominal_thickness),
        reductionLimit: Number(activeHotzone.reduction_limit),
        measuredThickness: measured,
        note: activeHotzone.note ?? undefined,
        documentRevision: docRevision ?? undefined,
        withinLimits,
        wingside: side,
      });
      setSubmitSuccess(true);
      setTimeout(() => {
        setCorrosionId('');
        setMeasuredThickness('');
        setSubmitSuccess(false);
        setEvaluateExpanded(false);
      }, 1800);
    } catch {
      setSubmitError('Failed to save. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSvgClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getSvgPct(e.clientX, e.clientY);
    if (!pt) return;

    // Hotzone drawing mode
    if (isDrawingHotzone) {
      if (hotzoneDrawPoints.length >= 3) {
        const first = hotzoneDrawPoints[0];
        const dx = pt.x - first.x;
        const dy = pt.y - first.y;
        if (Math.sqrt(dx * dx + dy * dy) < 1.5) {
          setShowHotzoneForm(true);
          return;
        }
      }
      for (let i = 1; i < hotzoneDrawPoints.length; i++) {
        const dx = pt.x - hotzoneDrawPoints[i].x;
        const dy = pt.y - hotzoneDrawPoints[i].y;
        if (Math.sqrt(dx * dx + dy * dy) < 0.4) return;
      }
      setHotzoneDrawPoints((prev) => [...prev, pt]);
      return;
    }

    // Zone polygon drawing mode
    if (isDrawingZone) {
      if (drawPoints.length >= 3) {
        const first = drawPoints[0];
        const dx = pt.x - first.x;
        const dy = pt.y - first.y;
        if (Math.sqrt(dx * dx + dy * dy) < 1.5) {
          setShowZoneForm(true);
          return;
        }
      }
      for (let i = 1; i < drawPoints.length; i++) {
        const dx = pt.x - drawPoints[i].x;
        const dy = pt.y - drawPoints[i].y;
        if (Math.sqrt(dx * dx + dy * dy) < 0.4) return;
      }
      setDrawPoints((prev) => [...prev, pt]);
      return;
    }

    // Admin: clicking a hotzone opens the details popup (Edit details / Reshape / Delete)
    if (isAdminMode && !annotationState.toolbarOpen && adminSubMode === 'hotzone' && showHotzones && !reshapingHotzone && !showHotzoneForm) {
      for (const hz of hotzones) {
        if (pointInPolygon(pt.x, pt.y, hz.points)) {
          e.stopPropagation();
          setActiveHotzone(activeHotzone?.id === hz.id ? null : hz);
          return;
        }
      }
    }

    // Admin: clicking a zone opens the details popup (Edit details / Delete / Open zone)
    if (isAdminMode && !annotationState.toolbarOpen && adminSubMode === 'zone' && !showZoneForm) {
      for (const poly of level1Polygons) {
        if (pointInPolygon(pt.x, pt.y, poly.points)) {
          e.stopPropagation();
          setActiveZonePoly(activeZonePoly?.id === poly.id ? null : poly);
          return;
        }
      }
    }

    // Technician tap: check hotzones first (priority over zone navigation)
    if (!isAdminMode) {
      for (const hz of hotzones) {
        if (pointInPolygon(pt.x, pt.y, hz.points)) {
          e.stopPropagation();
          setActiveHotzone(activeHotzone?.id === hz.id ? null : hz);
          return;
        }
      }
      // No hotzone hit — check zone polygons for navigation
      for (const poly of level1Polygons) {
        if (pointInPolygon(pt.x, pt.y, poly.points)) {
          router.push(`/visual-reference/${zoneKey}/${poly.child_zone_key}?side=${side}`);
          return;
        }
      }
    }
  }, [isDrawingHotzone, isDrawingZone, hotzoneDrawPoints, drawPoints, isAdminMode, adminSubMode, annotationState.toolbarOpen, showHotzones, reshapingHotzone, showHotzoneForm, showZoneForm, hotzones, level1Polygons, activeHotzone, activeZonePoly, getSvgPct, router, zoneKey, side]);

  const pointsToSvg = (pts: PolygonPoint[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

  const handleCloseHotzone = () => {
    if (hotzoneDrawPoints.length < 3) return;
    setShowHotzoneForm(true);
  };

  const handleCancelHotzoneDraw = () => {
    setIsDrawingHotzone(false);
    setHotzoneDrawPoints([]);
    setShowHotzoneForm(false);
  };

  const handleHotzoneSaved = useCallback(async () => {
    setIsDrawingHotzone(false);
    setHotzoneDrawPoints([]);
    setShowHotzoneForm(false);
    setEditingHotzone(null);
    setActiveHotzone(null);
    await reloadHotzones();
  }, [reloadHotzones]);

  const handleStartEditHotzone = (hz: Hotzone) => {
    setReshapingHotzone(null);
    setReshapePoints([]);
    setIsDrawingHotzone(false);
    setHotzoneDrawPoints([]);
    setEditingHotzone(hz);
    setShowHotzoneForm(true);
  };

  const handleCancelEditHotzone = () => {
    setEditingHotzone(null);
    setShowHotzoneForm(false);
    setHotzoneDrawPoints([]);
  };

  const handleStartReshape = (hz: Hotzone) => {
    setIsDrawingHotzone(false);
    setHotzoneDrawPoints([]);
    setShowHotzoneForm(false);
    setEditingHotzone(null);
    setActiveHotzone(null);
    setReshapingHotzone(hz);
    setReshapePoints(hz.points.map((p) => ({ ...p })));
  };

  const handleCancelReshape = () => {
    setReshapingHotzone(null);
    setReshapePoints([]);
    vertexDragRef.current = null;
  };

  const handleSaveReshape = async () => {
    if (!reshapingHotzone || reshapePoints.length < 3) return;
    setSavingReshape(true);
    try {
      const supabase = createClient();
      await supabase
        .from('zone_hotzones')
        .update({ points: reshapePoints, updated_at: new Date().toISOString() })
        .eq('id', reshapingHotzone.id);
      setHotzones((prev) =>
        prev.map((h) => (h.id === reshapingHotzone.id ? { ...h, points: reshapePoints } : h))
      );
      handleCancelReshape();
    } finally {
      setSavingReshape(false);
    }
  };

  const handleDeleteHotzone = async (id: string) => {
    setDeletingId(id);
    try {
      const supabase = createClient();
      await supabase.from('zone_hotzones').delete().eq('id', id);
      setHotzones((prev) => prev.filter((h) => h.id !== id));
      if (activeHotzone?.id === id) setActiveHotzone(null);
    } finally {
      setDeletingId(null);
    }
  };

  const handleClosePolygon = () => {
    if (drawPoints.length < 3) return;
    setShowZoneForm(true);
  };

  const handleSavePolygon = async () => {
    if (!drawLabel.trim() || !drawChildZoneKey || drawPoints.length < 3) return;
    setSavingPolygon(true);
    try {
      const supabase = createClient();
      const payload = {
        parent_zone_key: zoneKey,
        child_zone_key: drawChildZoneKey,
        label: drawLabel.trim(),
        points: drawPoints,
        color: drawColor,
        display_order: level1Polygons.length,
        updated_at: new Date().toISOString(),
      };

      if (editingPolygon) {
        const { data } = await supabase
          .from('level1_zone_polygons')
          .update(payload)
          .eq('id', editingPolygon.id)
          .select()
          .single();
        if (data) {
          setLevel1Polygons((prev) => prev.map((p) => (p.id === editingPolygon.id ? normalizePolygon(data as Level1ZonePolygon) : p)));
        }
      } else {
        const { data } = await supabase
          .from('level1_zone_polygons')
          .insert(payload)
          .select()
          .single();
        if (data) {
          setLevel1Polygons((prev) => [...prev, normalizePolygon(data as Level1ZonePolygon)]);
        }
      }

      setIsDrawingZone(false);
      setDrawPoints([]);
      setDrawLabel('');
      setDrawChildZoneKey('');
      setDrawColor(ZONE_COLORS[0]);
      setEditingPolygon(null);
      setShowZoneForm(false);
    } catch {
      // silent
    } finally {
      setSavingPolygon(false);
    }
  };

  // Opens the pre-filled zone details form without entering redraw mode
  const handleEditZoneDetails = (poly: Level1ZonePolygon) => {
    setEditingPolygon(poly);
    setDrawPoints(poly.points);
    setDrawLabel(poly.label);
    setDrawChildZoneKey(poly.child_zone_key);
    setDrawColor(poly.color);
    setIsDrawingZone(false);
    setShowZoneForm(true);
    setActiveZonePoly(null);
  };

  const handleDeletePolygon = async (id: string) => {
    setDeletingPolyId(id);
    try {
      const supabase = createClient();
      await supabase.from('level1_zone_polygons').delete().eq('id', id);
      setLevel1Polygons((prev) => prev.filter((p) => p.id !== id));
      if (activeZonePoly?.id === id) setActiveZonePoly(null);
    } finally {
      setDeletingPolyId(null);
    }
  };

  const handleEditPolygon = (poly: Level1ZonePolygon) => {
    setEditingPolygon(poly);
    setDrawPoints(poly.points);
    setDrawLabel(poly.label);
    setDrawChildZoneKey(poly.child_zone_key);
    setDrawColor(poly.color);
    setIsDrawingZone(true);
    setShowZoneForm(false);
    setAdminSubMode('zone');
  };
  
  const handleStartEditPolygonLabel = (poly: Level1ZonePolygon) => {
    setEditingPolygonLabel(poly);
    setEditPolygonLabel(poly.label);
  };

  const handleSavePolygonLabel = async () => {
    if (!editingPolygonLabel || !editPolygonLabel.trim()) return;
    setSavingPolygonLabel(true);
    try {
      const supabase = createClient();
      await supabase
        .from('level1_zone_polygons')
        .update({ label: editPolygonLabel.trim(), updated_at: new Date().toISOString() })
        .eq('id', editingPolygonLabel.id);
      setLevel1Polygons((prev) =>
        prev.map((p) => (p.id === editingPolygonLabel.id ? { ...p, label: editPolygonLabel.trim() } : p))
      );
      setEditingPolygonLabel(null);
      setEditPolygonLabel('');
    } catch {
      // silent
    } finally {
      setSavingPolygonLabel(false);
    }
  };

  const handleCancelEditPolygonLabel = () => {
    setEditingPolygonLabel(null);
    setEditPolygonLabel('');
  };

  const handleCancelDraw = () => {
    setIsDrawingZone(false);
    setDrawPoints([]);
    setDrawLabel('');
    setDrawChildZoneKey('');
    setDrawColor(ZONE_COLORS[0]);
    setEditingPolygon(null);
    setShowZoneForm(false);
  };

  const handleExitAdmin = () => {
    setIsAdminMode(false);
    handleCancelDraw();
    handleCancelHotzoneDraw();
    setAdminSubMode('hotzone');
    setEditingLabelId(null);
    setPendingEditor(null);
  };

  const currentEditor: 'hotzone' | 'zone' | 'annotation' = annotationState.toolbarOpen ? 'annotation' : adminSubMode;

  const hasUnsavedHotzoneWork =
    (isDrawingHotzone && hotzoneDrawPoints.length > 0) || (showHotzoneForm && hotzoneFormDirty);
  const hasUnsavedZoneWork =
    (isDrawingZone && drawPoints.length > 0) ||
    (showZoneForm &&
      (editingPolygon
        ? drawLabel !== editingPolygon.label ||
          drawChildZoneKey !== editingPolygon.child_zone_key ||
          drawColor !== editingPolygon.color
        : drawLabel.trim() !== '' || drawChildZoneKey !== '' || drawColor !== ZONE_COLORS[0]));
  const hasUnsavedAnnotationWork =
    currentEditor === 'annotation' &&
    annotationState.tool === 'text' &&
    !!annotationState.pendingText &&
    annotationState.draftText.trim() !== '';
  const hasUnsavedWork = hasUnsavedHotzoneWork || hasUnsavedZoneWork || hasUnsavedAnnotationWork;

  const completeEditorSwitch = (target: 'hotzone' | 'zone' | 'annotation' | 'nav') => {
    handleCancelDraw();
    handleCancelHotzoneDraw();
    handleCancelEditHotzone();
    handleCancelReshape();
    setEditingLabelId(null);
    if (target === 'nav') {
      const href = pendingNavHref;
      setPendingNavHref(null);
      if (href === '/visual-reference') {
        sessionStorage.removeItem('wing_last_drawing_path');
        sessionStorage.setItem('wing_selected_side', side);
        router.push(`/visual-reference?side=${side}`);
      } else if (href) {
        router.push(href);
      }
      return;
    }
    if (target === 'annotation') {
      annotationState.openToolbar();
    } else {
      annotationState.closeToolbar();
      setAdminSubMode(target);
    }
  };

  const requestEditorSwitch = (target: 'hotzone' | 'zone' | 'annotation') => {
    if (target === currentEditor) return;
    if (hasUnsavedWork) {
      setPendingEditor(target);
      return;
    }
    completeEditorSwitch(target);
  };

  const handleSwitchSave = async () => {
    if (!pendingEditor) return;
    const target = pendingEditor;
    setSwitchBusy(true);
    try {
      if (hasUnsavedAnnotationWork) {
        annotationState.saveAndCloseToolbar();
        setPendingEditor(null);
        completeEditorSwitch(target);
      } else if (showHotzoneForm && hotzoneFormSaveRef.current) {
        const ok = await hotzoneFormSaveRef.current();
        setPendingEditor(null);
        if (ok) completeEditorSwitch(target);
      } else if (showZoneForm && drawLabel.trim() && drawChildZoneKey && drawPoints.length >= 3) {
        await handleSavePolygon();
        setPendingEditor(null);
        completeEditorSwitch(target);
      } else {
        // Nothing that can be saved yet (e.g. a partly drawn shape or an incomplete form) — stay in the current editor
        setPendingEditor(null);
      }
    } finally {
      setSwitchBusy(false);
    }
  };

  const handleSwitchCancel = () => {
    setPendingEditor(null);
    setPendingNavHref(null);
  };

  const handleSwitchDiscard = () => {
    if (!pendingEditor) return;
    const target = pendingEditor;
    setPendingEditor(null);
    if (hasUnsavedAnnotationWork) {
      annotationState.setPendingText(null);
      annotationState.setDraftText('');
    }
    completeEditorSwitch(target);
  };

  // Reset evaluate state when hotzone changes
  useEffect(() => {
    setEvaluateExpanded(false);
    setCorrosionId('');
    setMeasuredThickness('');
    setSubmitError(null);
    setSubmitSuccess(false);
  }, [activeHotzone?.id]);

  // Hotzone list starts collapsed every time admin mode is entered
  useEffect(() => {
    if (isAdminMode) {
      setHotzoneListOpen(false);
      setZoneListOpen(false);
      setDetailListOpen(false);
      setAdminSubMode('hotzone');
      setPendingEditor(null);
      annotationState.closeToolbar();
    } else {
      setActiveZonePoly(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminMode]);

  // Close the zone popup when leaving zone sub-mode or starting to draw
  useEffect(() => {
    if (adminSubMode !== 'zone' || isDrawingZone || annotationState.toolbarOpen) setActiveZonePoly(null);
  }, [adminSubMode, isDrawingZone, annotationState.toolbarOpen]);

  // Fetch drawing reference (part number) when activeHotzone changes
  useEffect(() => {
    if (!activeHotzone || !selectedAircraft) {
      setDrawingReference(null);
      return;
    }
    if (!activeHotzone.wing_section) {
      setDrawingReference(null);
      return;
    }
    setLoadingDrawingRef(true);
    const hzSide = (activeHotzone.side ?? side) as 'LH' | 'RH';
    getPartNumber(
      selectedAircraft.tailNumber,
      hzSide,
      activeHotzone.wing_section,
      activeHotzone.spar_location ?? undefined
    ).then((pn) => {
      setDrawingReference(pn);
      setLoadingDrawingRef(false);
    });
  }, [activeHotzone, selectedAircraft, side, getPartNumber]);

  const handleGoToOverview = () => {
    if (isAdminMode && hasUnsavedWork) {
      setPendingNavHref('/visual-reference');
      setPendingEditor('nav');
      return;
    }
    sessionStorage.removeItem('wing_last_drawing_path');
    sessionStorage.setItem('wing_selected_side', side);
    router.push(`/visual-reference?side=${side}`);
  };

  const isDrawingActive = isDrawingHotzone || isDrawingZone;
  const isPanningDisabled = isAdminMode && (isDrawingActive || !!reshapingHotzone);

  const aviationStyle = {
    background: 'linear-gradient(170deg, #0a1628 0%, #0d2347 18%, #112d5a 32%, #1a3a6e 44%, #1e4080 52%, #2a4a7a 58%, #3a5580 63%, #4a6080 67%, #5a6a80 70%, #6a7a8a 73%, #7a8a90 76%, #8a9098 79%, #9a9898 82%, #a89090 85%, #b88878 88%, #c07860 91%, #c86840 94%, #cc5820 97%, #c84810 100%)'
  };
  const atmosphericLayers = (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 120% 60% at 50% 0%, rgba(10,22,40,0.6) 0%, transparent 70%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 40% at 50% 100%, rgba(200,80,20,0.35) 0%, rgba(180,100,40,0.2) 30%, transparent 70%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 60% 50% at 15% 85%, rgba(255,160,40,0.2) 0%, rgba(220,100,20,0.1) 40%, transparent 70%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(5,10,20,0.4) 100%)' }} />
    </div>
  );

  if (loadingZone) {
    return (
      <div className="h-screen flex flex-col relative overflow-hidden" style={aviationStyle}>
        {atmosphericLayers}
        <TopBar />
        <div className="flex-1 flex items-center justify-center relative z-10">
          <Loader2 size={28} className="animate-spin text-white/50" />
        </div>
      </div>
    );
  }

  if (!zone) {
    return (
      <div className="h-screen flex flex-col relative overflow-hidden" style={aviationStyle}>
        {atmosphericLayers}
        <TopBar />
        <div className="flex-1 flex flex-col items-center justify-center gap-4 relative z-10">
          <p className="text-white/60 text-sm">Zone not found.</p>
          <Link href="/visual-reference" className="text-white text-sm font-semibold hover:underline flex items-center gap-1">
            <ArrowLeft size={14} /> Back to overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={isAdminMode ? "min-h-screen flex flex-col overflow-y-auto relative" : "h-screen flex flex-col overflow-hidden relative"} style={aviationStyle}>
      {atmosphericLayers}
      <TopBar />

      <main className={`${isAdminMode ? 'flex flex-col' : 'flex-1 min-h-0 flex flex-col'} w-full max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 py-4 relative z-10`}>
        {/* Page header */}
        <div className="mb-3 shrink-0 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <button
              onClick={handleGoToOverview}
              className="inline-flex items-center gap-1.5 mb-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/30 hover:bg-white/20 hover:border-white/50 transition-colors"
            >
              <ArrowLeft size={13} />
              Back to Overview
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-1 flex-wrap">
              <button
                onClick={handleGoToOverview}
                className="text-xs font-semibold text-white/70 hover:text-white hover:underline transition-colors"
              >
                Overview
              </button>
              <span className="text-white/40">&gt;</span>
              <span className="text-xs font-semibold text-white">
                {zone?.zone_label}
              </span>
              <span className="text-white/30">·</span>
              <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">
                {side} Wing
              </span>
              <span className="text-white/30">·</span>
              <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">
                {zone?.zone_group}
              </span>
              {zone?.rib_from && zone?.rib_to && (
                <>
                  <span className="text-white/30">·</span>
                  <span className="text-xs font-mono text-white/70">
                    {zone.rib_from} → {zone.rib_to}
                  </span>
                </>
              )}
            </nav>
            <h1 className="text-xl font-bold text-[#E8A020] leading-tight truncate">
              {zone?.zone_label}
            </h1>
            <p className="mt-0.5 text-white/70 text-xs">
              {isAdminMode
                ? adminSubMode === 'hotzone'
                  ? isDrawingHotzone
                    ? 'Admin mode · Click to draw hotzone boundary · Click first point to close' :'Admin mode · Draw hotzone boundaries linked to corrosion records'
                  : isDrawingZone
                    ? 'Admin mode · Click to draw zone polygon linking to a detail drawing' :'Admin mode · Draw zone polygons linking to Level 2 detail drawings' :'Pinch or scroll to zoom · Drag to pan · Tap inside a hotzone or zone to view details'}
            </p>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {isAdminMode ? (
              <button
                onClick={handleExitAdmin}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 hover:bg-amber-200 transition-colors"
              >
                <LogOut size={12} />
                Exit Admin
              </button>
            ) : isAuthAdmin ? (
              <button
                onClick={() => setShowPinModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-background text-muted-foreground border border-border hover:border-amber-400/60 hover:text-amber-600 transition-all duration-150"
                title="Enter admin mode"
              >
                <Shield size={13} />
                Admin
              </button>
            ) : null}

            {drawingUrl && (
              <>
                <button
                  onClick={() => setShowHotzones((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all duration-150 ${
                    showHotzones ? 'bg-primary text-white border-primary' : 'bg-background text-muted-foreground border-border hover:border-primary/40'
                  }`}
                >
                  <Layers size={13} />
                  Hotzones
                </button>
                <button onClick={handleReset} className="p-2 rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all duration-150" aria-label="Reset view">
                  <RotateCcw size={15} />
                </button>
              </>
            )}
            {isAdminMode && (
            <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all duration-150 ${uploading ? 'opacity-60 cursor-not-allowed bg-background border-border text-muted-foreground' : 'bg-background border-border text-muted-foreground hover:border-primary/40 hover:text-foreground'}`}>
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              {uploading ? 'Uploading…' : drawingUrl ? 'Replace Image' : 'Upload Image'}
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
            )}
          </div>
        </div>

        {uploadError && (
          <div className="mb-3 shrink-0 flex items-center gap-2 px-4 py-2.5 bg-danger/10 border border-danger/20 rounded-lg text-xs text-danger font-medium">
            <AlertCircle size={13} className="shrink-0" />
            {uploadError}
          </div>
        )}

        {/* Admin sub-mode selector */}
        {isAdminMode && drawingUrl && (
          <div className="mb-3 shrink-0 flex items-center gap-2">
            <span className="text-xs font-semibold text-amber-700">Admin Mode:</span>
            <div className="flex rounded-lg border border-amber-200 overflow-hidden">
              <button
                onClick={() => requestEditorSwitch('hotzone')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  currentEditor === 'hotzone' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Edit3 size={11} className="inline mr-1" />
                Draw Hotzone
              </button>
              <button
                onClick={() => requestEditorSwitch('zone')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  currentEditor === 'zone' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Edit3 size={11} className="inline mr-1" />
                Draw Zone
              </button>
              <button
                onClick={() => requestEditorSwitch('annotation')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  currentEditor === 'annotation' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Edit3 size={11} className="inline mr-1" />
                Create Annotation
              </button>
            </div>
            {currentEditor === 'hotzone' && !isDrawingHotzone && (
              <button
                onClick={() => { setIsDrawingHotzone(true); setHotzoneDrawPoints([]); setShowHotzoneForm(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Plus size={11} />
                New Hotzone
              </button>
            )}
            {currentEditor === 'zone' && !isDrawingZone && (
              <button
                onClick={() => { setIsDrawingZone(true); setDrawPoints([]); setEditingPolygon(null); setShowZoneForm(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Plus size={11} />
                New Zone
              </button>
            )}
          </div>
        )}

        {/* Hotzone drawing instructions banner */}
        {isAdminMode && isDrawingHotzone && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-4">
            <div className="text-xs text-amber-800 font-medium">
              {hotzoneDrawPoints.length === 0
                ? '📍 Click on the image to place the first point of your hotzone boundary'
                : hotzoneDrawPoints.length < 3
                ? `📍 ${hotzoneDrawPoints.length} point${hotzoneDrawPoints.length > 1 ? 's' : ''} placed — keep clicking to add more`
                : `✅ ${hotzoneDrawPoints.length} points — click "Done" to finish or click near first point to close`}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hotzoneDrawPoints.length >= 3 && (
                <button
                  onClick={handleCloseHotzone}
                  className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  <Check size={11} />
                  Done
                </button>
              )}
              <button
                onClick={handleCancelHotzoneDraw}
                className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-muted text-muted-foreground hover:bg-muted/80 border border-border transition-colors"
              >
                <X size={11} />
                Cancel
              </button>
            </div>
          </div>
        )}

        {isAdminMode && currentEditor === 'annotation' && !isDrawingZone && !isDrawingHotzone && !reshapingHotzone && annotationState.toolbarOpen && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-white border border-slate-200 rounded-lg">
            <AnnotationToolbar state={annotationState} />
          </div>
        )}

        {/* Label edit mode banner */}
        {isAdminMode && editingLabelId && !isDrawingZone && !isDrawingHotzone && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between gap-4">
            <div className="text-xs text-blue-800 font-medium flex items-center gap-2">
              <Move size={12} />
              <span>Drag the label on the image to reposition it. Use the controls below to resize or rotate.</span>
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

        {/* Zone drawing instructions banner */}
        {isAdminMode && isDrawingZone && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-4">
            <div className="text-xs text-amber-800 font-medium">
              {drawPoints.length === 0
                ? '📍 Click on the image to place the first point of your zone polygon'
                : drawPoints.length < 3
                ? `📍 ${drawPoints.length} point${drawPoints.length > 1 ? 's' : ''} placed — keep clicking to add more`
                : `✅ ${drawPoints.length} points — click "Done" to finish, or keep adding points`}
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

        {/* Drawing viewer */}
        <div className="shrink-0 relative rounded-xl">
          <div className="h-[55vh] relative rounded-xl border border-border overflow-hidden bg-[#f0f0ec] shadow-card">

            {/* No drawing */}
            {!drawingUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 z-10">
                <div className="flex flex-col items-center gap-3 text-center max-w-sm">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <FileText size={28} className="text-primary/60" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-foreground mb-1">No drawing uploaded yet</h2>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Upload a <span className="font-semibold text-foreground">JPG, PNG or WebP</span> image for <span className="font-semibold text-foreground">{zone.zone_label}</span>.
                    </p>
                  </div>
                  <label className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-lg text-sm font-semibold cursor-pointer hover:bg-primary/90 transition-colors shadow-sm">
                    {uploading ? <><Loader2 size={15} className="animate-spin" />Uploading…</> : <><Upload size={15} />Upload Drawing Image</>}
                    <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className="hidden" onChange={handleUpload} disabled={uploading} />
                  </label>
                </div>
              </div>
            )}

            {/* Drawing with zoom/pan */}
            {drawingUrl && (
              <TransformWrapper
                ref={transformRef}
                initialScale={1}
                minScale={1}
                maxScale={5}
                limitToBounds={true}
                centerOnInit={true}
                onTransformed={(_, state) => setCurrentScale(state.scale)}
                wheel={{ step: 0.05, smoothStep: 0.005 }}
                pinch={{ step: 5 }}
                doubleClick={{ disabled: false, step: 0.7 }}
                smooth={true}
                alignmentAnimation={{ sizeX: 0, sizeY: 0 }}
                zoomAnimation={{ size: 0.1, disabled: false, animationTime: 200, animationType: 'easeOut' }}
                panning={{ disabled: isPanningDisabled }}
              >
                <TransformComponent
                  wrapperStyle={{ width: '100%', height: '100%' }}
                  contentStyle={{ width: '100%', height: '100%' }}
                >
                  <div
                    ref={imageContainerRef}
                    className="w-full h-full relative"
                    style={{ minWidth: '100%', minHeight: '100%' }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={imgRef}
                      src={drawingUrl}
                      alt={`${zone.zone_label} close-up drawing`}
                      className="w-full h-full object-contain pointer-events-none"
                      draggable={false}
                    />

                    {/* SVG overlay — covers rendered image area exactly */}
                    <svg
                      ref={svgRef}
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{
                        position: 'absolute',
                        top: imageBounds ? imageBounds.top : 0,
                        left: imageBounds ? imageBounds.left : 0,
                        width: imageBounds ? imageBounds.width : '100%',
                        height: imageBounds ? imageBounds.height : '100%',
                        cursor: isDrawingActive ? 'crosshair' : 'default',
                        pointerEvents: 'all',
                      }}
                      onClick={handleSvgClick}
                      onMouseMove={handleSvgMouseMove}
                      onMouseUp={handleSvgMouseUp}
                      onMouseLeave={handleSvgMouseUp}
                    >
                      {/* Annotations — below hotzones and zones */}
                      <AnnotationSvgLayer state={annotationState} idPrefix="l1" />

                      {/* Hotzones — light semi-transparent fill, visible boundary */}
                      {showHotzones && hotzones.map((hz) => {
                        const isEvaluated = evaluatedHotzoneIds.has(hz.id) || legacyEvaluatedLabels.has(hz.label);
                        const isActive = activeHotzone?.id === hz.id;
                        return (
                          <g key={hz.id}>
                            <polygon
                              points={pointsToSvg(hz.points)}
                              fill={isEvaluated ? '#ef4444' : (isActive ? '#f97316' : '#fef08a')}
                              fillOpacity={isEvaluated ? (isActive ? 0.45 : 0.18) : (isActive ? 0.5 : 0.1)}
                              stroke={isEvaluated ? '#ef4444' : (isActive ? '#ea580c' : '#eab308')}
                              strokeWidth={isActive ? 0.25 : 0.15}
                              strokeOpacity={isEvaluated ? 0.85 : 0.75}
                              style={{ transition: 'fill-opacity 0.2s, stroke-width 0.2s', cursor: isDrawingActive ? 'crosshair' : 'pointer' }}
                            />
                          </g>
                        );
                      })}

                      {/* In-progress hotzone drawing */}
                      {isDrawingHotzone && hotzoneDrawPoints.length > 0 && (
                        <g>
                          {hotzoneDrawPoints.length >= 2 && (
                            <polyline
                              points={pointsToSvg(hotzoneDrawPoints)}
                              fill="none"
                              stroke="#f59e0b"
                              strokeWidth={0.15}
                              strokeDasharray="2 1"
                              strokeOpacity={0.9}
                            />
                          )}
                          {hotzoneDrawPoints.length >= 3 && (
                            <line
                              x1={hotzoneDrawPoints[hotzoneDrawPoints.length - 1].x}
                              y1={hotzoneDrawPoints[hotzoneDrawPoints.length - 1].y}
                              x2={hotzoneDrawPoints[0].x}
                              y2={hotzoneDrawPoints[0].y}
                              stroke="#f59e0b"
                              strokeWidth={0.12}
                              strokeDasharray="1.5 1"
                              strokeOpacity={0.5}
                            />
                          )}
                          {hotzoneDrawPoints.map((pt, i) => (
                            <circle
                              key={i}
                              cx={pt.x}
                              cy={pt.y}
                              r={i === 0 ? 0.5 : 0.22}
                              fill={i === 0 ? '#f59e0b' : 'white'}
                              stroke="#f59e0b"
                              strokeWidth={0.1}
                              style={{ pointerEvents: 'none' }}
                            />
                          ))}
                        </g>
                      )}

                      {/* Level 1 zone polygons (navigation) */}
                      {level1Polygons.map((poly) => {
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
                              strokeWidth={isEditingLabel ? 0.4 : isHovered ? 0.3 : 0.15}
                              strokeOpacity={0.9}
                              strokeDasharray={isEditingLabel ? '2 1' : undefined}
                              style={{ transition: 'fill-opacity 0.15s', cursor: isDrawingActive ? 'crosshair' : 'pointer' }}
                              onMouseEnter={() => !isDrawingActive && setHoveredPolygon(poly.id)}
                              onMouseLeave={() => setHoveredPolygon(null)}
                              onClick={(e) => {
                                if (isDrawingActive) return;
                                if (isAdminMode) return;
                                e.stopPropagation();
                                router.push(`/visual-reference/${zoneKey}/${poly.child_zone_key}?side=${side}`);
                              }}
                            />
                            {poly.points.length > 0 && (
                              <g
                                transform={`translate(${lx}, ${ly}) rotate(${rotation}) scale(${scaleX}, ${scaleY})`}
                                style={{
                                  cursor: isEditingLabel ? 'grab' : 'default',
                                  pointerEvents: isEditingLabel ? 'all' : 'none',
                                }}
                                onMouseDown={isEditingLabel ? (e) => handleLabelDragStart(e, poly) : undefined}
                              >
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
                                {savingLabelId === poly.id && (
                                  <circle cx={fontSize * 3.5} cy={0} r={0.8} fill="#3b82f6" opacity={0.8} />
                                )}
                              </g>
                            )}
                          </g>
                        );
                      })}

                      {/* In-progress zone polygon drawing */}
                      {isDrawingZone && drawPoints.length > 0 && (
                        <g>
                          {drawPoints.length >= 2 && (
                            <polyline
                              points={pointsToSvg(drawPoints)}
                              fill="none"
                              stroke={drawColor}
                              strokeWidth={0.15}
                              strokeDasharray="2 1"
                              strokeOpacity={0.9}
                            />
                          )}
                          {drawPoints.length >= 3 && (
                            <line
                              x1={drawPoints[drawPoints.length - 1].x}
                              y1={drawPoints[drawPoints.length - 1].y}
                              x2={drawPoints[0].x}
                              y2={drawPoints[0].y}
                              stroke={drawColor}
                              strokeWidth={0.12}
                              strokeDasharray="1.5 1"
                              strokeOpacity={0.5}
                            />
                          )}
                          {drawPoints.map((pt, i) => (
                            <circle
                              key={i}
                              cx={pt.x}
                              cy={pt.y}
                              r={i === 0 ? 0.5 : 0.22}
                              fill={i === 0 ? drawColor : 'white'}
                              stroke={drawColor}
                              strokeWidth={0.1}
                              style={{ pointerEvents: 'none' }}
                            />
                          ))}
                        </g>
                      )}

                      {/* Annotation capture layer (only active while an admin annotation tool is in use) */}
                      {!isDrawingActive && !reshapingHotzone && <AnnotationCaptureLayer state={annotationState} />}
                    </svg>

                    {/* Zone hover tooltip */}
                    {!isDrawingActive && hoveredPolygon && (() => {
                      const poly = level1Polygons.find((p) => p.id === hoveredPolygon);
                      if (!poly) return null;
                      return (
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-foreground/90 text-black text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg pointer-events-none whitespace-nowrap" style={{ zIndex: 20 }}>
                          {poly.label} — tap to open detail
                        </div>
                      );
                    })()}
                  </div>
                </TransformComponent>
              </TransformWrapper>
            )}

            {/* Hotzone link form (admin mode) */}
            {showHotzoneForm && (
              <HotzoneDrawingForm
                points={editingHotzone ? editingHotzone.points : hotzoneDrawPoints}
                zoneKey={zoneKey}
                editingHotzone={editingHotzone}
                onSaved={handleHotzoneSaved}
                onCancel={editingHotzone ? handleCancelEditHotzone : handleCancelHotzoneDraw}
                onDirtyChange={setHotzoneFormDirty}
                registerSave={registerHotzoneFormSave}
              />
            )}

            {/* Unsaved work prompt (admin editor switch) */}
            {isAdminMode && pendingEditor && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
                  <div className="px-5 py-4 bg-amber-500">
                    <p className="text-white font-bold text-sm">Unsaved work</p>
                  </div>
                  <div className="px-5 py-4 space-y-4">
                    <p className="text-sm text-foreground">
                      You have unsaved work in the current editor. Save it, discard it, or stay where you are before{' '}
                      {pendingEditor === 'nav' ? 'going back to the Overview' : `switching to ${pendingEditor === 'annotation' ? 'Create Annotation' : pendingEditor === 'zone' ? 'Draw Zone' : 'Draw Hotzone'}`}.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleSwitchSave}
                        disabled={switchBusy}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
                      >
                        {switchBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                        Save
                      </button>
                      <button
                        onClick={handleSwitchDiscard}
                        disabled={switchBusy}
                        className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20 disabled:opacity-50 transition-colors"
                      >
                        Discard
                      </button>
                      <button
                        onClick={handleSwitchCancel}
                        disabled={switchBusy}
                        className="flex-1 px-3 py-2 rounded-lg text-sm font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 disabled:opacity-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Zone save form */}
            {isAdminMode && showZoneForm && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-sm">
                <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 bg-primary">
                    <div className="flex items-center gap-2">
                      <Edit3 size={16} className="text-white/80" />
                      <p className="text-white font-bold text-sm">{editingPolygon ? 'Update Zone' : 'Save Zone'}</p>
                    </div>
                    <button onClick={handleCancelDraw} className="text-white/60 hover:text-white transition-colors p-1">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="px-5 py-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">Zone Label *</label>
                      <input
                        type="text"
                        value={drawLabel}
                        onChange={(e) => setDrawLabel(e.target.value)}
                        placeholder="e.g. Rib Bay 3–5"
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">Link to Detail Drawing *</label>
                      <select
                        value={drawChildZoneKey}
                        onChange={(e) => setDrawChildZoneKey(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                      >
                        <option value="">Select detail drawing…</option>
                        {level2Zones.map((z) => (
                          <option key={z.zone_key} value={z.zone_key}>{z.zone_label}</option>
                        ))}
                        {level2Zones.length === 0 && (
                          <option disabled value="">No Level 2 drawings yet — create one below</option>
                        )}
                      </select>
                      {level2Zones.length === 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          You need to create a Level 2 detail drawing first. Use the &quot;Add Detail Drawing&quot; button below.
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">Colour</label>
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
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={handleSavePolygon}
                        disabled={savingPolygon || !drawLabel.trim() || !drawChildZoneKey}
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
              </div>
            )}

            {/* Hotzone info panel (technician) */}
            {activeHotzone && drawingUrl && !isAdminMode && (
              <DraggablePopup
                resetKey={`tech-${activeHotzone.id}`}
                anchorPoints={activeHotzone.points}
                expanded={evaluateExpanded}
                resultKey={
                  evaluateExpanded && measuredThickness && !isNaN(parseFloat(measuredThickness))
                    ? (parseFloat(measuredThickness) >= (Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit)) ? 'within' : 'exceeds')
                    : ''
                }
                maxHeight="calc(100% - 32px)"
                headerClassName="bg-primary"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-white font-bold text-sm leading-tight">{activeHotzone.label}</p>
                      <p className="text-white/70 text-xs mt-0.5">{zone.zone_label}</p>
                    </div>
                    <button onClick={() => setActiveHotzone(null)} className="text-white/60 hover:text-white transition-colors shrink-0" aria-label="Close hotzone panel">
                      <X size={16} />
                    </button>
                  </div>
                }
              >
                {/* Scrollable body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
                  {activeHotzone.raise_to_engineering && (
                    <div className="flex items-start gap-2 rounded-lg border border-orange-400 bg-orange-50 px-3 py-2 text-orange-800">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <p className="text-xs font-semibold leading-snug">
                        This area must be raised to Engineering, even if the measured thickness is within limits.
                      </p>
                    </div>
                  )}
                  {/* Thickness cards */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Nominal</p>
                      <p className="text-xl font-bold text-foreground leading-none">
                        {Number(activeHotzone.nominal_thickness).toFixed(1)}
                        <span className="text-xs font-normal text-muted-foreground ml-1">mm</span>
                      </p>
                    </div>
                    <div className="bg-warning-bg/60 rounded-lg px-3 py-2.5 border border-warning/20">
                      <p className="text-[10px] font-semibold text-warning uppercase tracking-wide mb-0.5">Min Limit</p>
                      <p className="text-xl font-bold text-warning leading-none">
                        {(Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit)).toFixed(2)}
                        <span className="text-xs font-normal text-warning/70 ml-1">mm</span>
                      </p>
                    </div>
                  </div>

                  {/* Drawing Reference — part number from aircraft_parts */}
                  <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                    <Info size={13} className="text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Drawing Reference</p>
                      {loadingDrawingRef ? (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Loader2 size={11} className="animate-spin" />
                          <span>Loading…</span>
                        </div>
                      ) : drawingReference ? (
                        <p className="text-sm font-mono font-semibold text-foreground truncate">{drawingReference}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">Not available</p>
                      )}
                    </div>
                  </div>

                  {/* Document Reference — manually entered doc reference */}
                  {activeHotzone.note && (
                    <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                      <FileText size={13} className="text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Document Reference</p>
                        <p className="text-sm font-mono font-semibold text-foreground truncate">{activeHotzone.note}{docRevision ? ` / Rev ${docRevision}` : ''}</p>
                      </div>
                    </div>
                  )}
                  {activeHotzone.hotzone_notes && (
                    <div className="flex items-start gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                      <FileText size={13} className="text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Notes</p>
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">{activeHotzone.hotzone_notes}</p>
                      </div>
                    </div>
                  )}

                  {(activeHotzone.stringer || activeHotzone.rib) && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2">
                      {activeHotzone.wing_section && <span className="font-semibold text-foreground/70">{activeHotzone.wing_section}</span>}
                      {activeHotzone.wing_section && (activeHotzone.stringer || activeHotzone.rib) && <span className="text-muted-foreground/40">·</span>}
                      {activeHotzone.stringer && <span className="font-mono">{activeHotzone.stringer}</span>}
                      {activeHotzone.stringer && activeHotzone.rib && <span className="text-muted-foreground/40">·</span>}
                      {activeHotzone.rib && <span className="font-mono">{activeHotzone.rib}</span>}
                    </div>
                  )}

                  {/* Evaluate button / expanded form */}
                  {!evaluateExpanded ? (
                    <button
                      onClick={() => setEvaluateExpanded(true)}
                      className="w-full flex items-center justify-between gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-white font-semibold text-sm px-4 py-2.5 rounded-lg transition-all duration-150 shadow-sm"
                    >
                      <div className="flex items-center gap-2">
                        <ClipboardCheck size={14} />
                        Evaluate
                      </div>
                      <ChevronDown size={14} />
                    </button>
                  ) : (
                    <div data-evaluate-fields className="border border-primary/20 rounded-lg overflow-hidden">
                      <div className="flex items-center justify-between px-3 py-2 bg-primary/8 border-b border-primary/15">
                        <div className="flex items-center gap-1.5">
                          <ClipboardCheck size={13} className="text-primary" />
                          <span className="text-xs font-bold text-primary">Evaluate Corrosion</span>
                        </div>
                        <button
                          onClick={() => { setEvaluateExpanded(false); setSubmitError(null); }}
                          className="text-muted-foreground hover:text-foreground transition-colors"
                          aria-label="Collapse evaluate"
                        >
                          <X size={13} />
                        </button>
                      </div>

                      <div className="px-3 py-3 space-y-3">
                        <div>
                          <label className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                            Corrosion ID <span className="text-danger">*</span>
                          </label>
                          <input
                            type="text"
                            value={corrosionId}
                            onChange={(e) => setCorrosionId(e.target.value)}
                            placeholder="e.g. COR-001"
                            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                            Lowest Measured Thickness <span className="text-danger">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={measuredThickness}
                              onChange={(e) => setMeasuredThickness(e.target.value)}
                              placeholder="0.00"
                              className="w-full px-3 py-2 pr-10 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">mm</span>
                          </div>
                          {measuredThickness && !isNaN(parseFloat(measuredThickness)) && (
                            <div data-limit-result className={`mt-1.5 flex items-center gap-1.5 text-xs font-semibold ${
                              parseFloat(measuredThickness) >= (Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit))
                                ? 'text-green-600' : 'text-danger'
                            }`}>
                              {parseFloat(measuredThickness) >= (Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit)) ? (
                                <><CheckCircle2 size={11} /> Within limits</>
                              ) : (
                                <><XCircle size={11} /> Exceeds limits (min {(Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit)).toFixed(2)} mm)</>
                              )}
                            </div>
                          )}
                        </div>

                        {submitError && (
                          <p className="text-xs text-danger font-medium flex items-center gap-1.5">
                            <AlertCircle size={11} />
                            {submitError}
                          </p>
                        )}

                        {submitSuccess && (
                          <div className="flex items-center gap-2 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700 font-semibold">
                            <CheckCircle2 size={13} />
                            Added to evaluation queue
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Pinned Submit footer */}
                {evaluateExpanded && !submitSuccess && (
                  <div className="shrink-0 px-4 py-3 border-t border-border bg-card">
                    <button
                      onClick={handleSubmitEvaluation}
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 active:scale-[0.98] text-white font-semibold text-sm px-4 py-2.5 rounded-lg transition-all duration-150 shadow-sm disabled:opacity-60"
                    >
                      {submitting ? (
                        <><Loader2 size={13} className="animate-spin" /> Submitting…</>
                      ) : (
                        <><ClipboardCheck size={13} /> Submit to Evaluation</>
                      )}
                    </button>
                  </div>
                )}
              </DraggablePopup>
            )}

            {/* Admin: hotzone info panel with delete */}
            {activeHotzone && drawingUrl && isAdminMode && (
              <DraggablePopup
                resetKey={`admin-${activeHotzone.id}`}
                anchorPoints={activeHotzone.points}
                maxHeight="calc(55vh - 32px)"
                headerClassName="bg-amber-500"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-white font-bold text-sm leading-tight">{[(activeHotzone.side ?? side), activeHotzone.wing_section].filter(Boolean).join(' ')}</p>
                      <p className="text-white font-bold text-sm leading-tight">{activeHotzone.label}</p>
                      <p className="text-white/70 text-xs mt-0.5">Admin — manage hotzone</p>
                    </div>
                    <button onClick={() => setActiveHotzone(null)} className="text-white/60 hover:text-white transition-colors shrink-0" aria-label="Close">
                      <X size={16} />
                    </button>
                  </div>
                }
              >
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-secondary/50 rounded-lg px-3 py-2.5">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-0.5">Nominal</p>
                      <p className="text-xl font-bold text-foreground leading-none">
                        {Number(activeHotzone.nominal_thickness).toFixed(1)}
                        <span className="text-xs font-normal text-muted-foreground ml-1">mm</span>
                      </p>
                    </div>
                    <div className="bg-warning-bg/60 rounded-lg px-3 py-2.5 border border-warning/20">
                      <p className="text-[10px] font-semibold text-warning uppercase tracking-wide mb-0.5">Min Limit</p>
                      <p className="text-xl font-bold text-warning leading-none">
                        {(Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit)).toFixed(2)}
                        <span className="text-xs font-normal text-warning/70 ml-1">mm</span>
                      </p>
                    </div>
                  </div>
                  {/* Drawing Reference — part number from aircraft_parts */}
                  <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                    <Info size={13} className="text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Drawing Reference</p>
                      {loadingDrawingRef ? (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Loader2 size={11} className="animate-spin" />
                          <span>Loading…</span>
                        </div>
                      ) : drawingReference ? (
                        <p className="text-sm font-mono font-semibold text-foreground truncate">{drawingReference}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">Not available</p>
                      )}
                    </div>
                  </div>
                  {/* Document Reference — manually entered doc reference */}
                  {activeHotzone.note && (
                    <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                      <FileText size={13} className="text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Document Reference</p>
                        <p className="text-sm font-mono font-semibold text-foreground truncate">{activeHotzone.note}{docRevision ? ` / Rev ${docRevision}` : ''}</p>
                      </div>
                    </div>
                  )}
                  {activeHotzone.raise_to_engineering && (
                    <div className="flex items-start gap-2 rounded-lg border border-orange-400 bg-orange-50 px-3 py-2 text-orange-800">
                      <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                      <p className="text-xs font-semibold leading-snug">Raise to Engineering</p>
                    </div>
                  )}
                  {activeHotzone.hotzone_notes && (
                    <div className="flex items-start gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                      <FileText size={13} className="text-muted-foreground shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Notes</p>
                        <p className="text-sm text-foreground whitespace-pre-wrap break-words">{activeHotzone.hotzone_notes}</p>
                      </div>
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {activeHotzone.points.length} boundary points
                  </div>
                  <button
                    onClick={() => handleStartEditHotzone(activeHotzone)}
                    className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98]"
                  >
                    <Edit3 size={13} /> Edit Details
                  </button>
                  <button
                    onClick={() => handleDeleteHotzone(activeHotzone.id)}
                    disabled={deletingId === activeHotzone.id}
                    className="w-full flex items-center justify-center gap-2 bg-danger hover:bg-danger/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 disabled:opacity-60 active:scale-[0.98]"
                  >
                    {deletingId === activeHotzone.id ? (
                      <><Loader2 size={13} className="animate-spin" /> Deleting…</>
                    ) : (
                      <><Trash2 size={13} /> Delete Hotzone</>
                    )}
                  </button>
                </div>
              </DraggablePopup>
            )}

            {/* Admin: zone info panel (Edit details / Delete / Open zone) */}
            {activeZonePoly && drawingUrl && isAdminMode && adminSubMode === 'zone' && !annotationState.toolbarOpen && !showZoneForm && (
              <DraggablePopup
                resetKey={`zone-${activeZonePoly.id}`}
                anchorPoints={activeZonePoly.points}
                maxHeight="calc(55vh - 32px)"
                headerClassName="bg-amber-500"
                header={
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-white font-bold text-sm leading-tight truncate">{activeZonePoly.label}</p>
                      <p className="text-white/70 text-xs mt-0.5">Admin — manage zone</p>
                    </div>
                    <button onClick={() => setActiveZonePoly(null)} className="text-white/60 hover:text-white transition-colors shrink-0" aria-label="Close">
                      <X size={16} />
                    </button>
                  </div>
                }
              >
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
                  <div className="flex items-center gap-2.5 border border-border rounded-lg px-3 py-2.5 bg-background">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: activeZonePoly.color }} />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide leading-none mb-0.5">Linked Detail Drawing</p>
                      <p className="text-sm font-mono font-semibold text-foreground truncate">
                        {level2Zones.find((z) => z.zone_key === activeZonePoly.child_zone_key)?.zone_label ?? activeZonePoly.child_zone_key}
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {activeZonePoly.points.length} boundary points
                  </div>
                  <button
                    onClick={() => router.push(`/visual-reference/${zoneKey}/${activeZonePoly.child_zone_key}?side=${side}`)}
                    className="w-full flex items-center justify-center gap-2 bg-secondary hover:bg-secondary/80 text-foreground border border-border text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98]"
                  >
                    <Layers size={13} /> Open zone
                  </button>
                  <button
                    onClick={() => handleEditZoneDetails(activeZonePoly)}
                    className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 active:scale-[0.98]"
                  >
                    <Edit3 size={13} /> Edit details
                  </button>
                  <button
                    onClick={() => handleDeletePolygon(activeZonePoly.id)}
                    disabled={deletingPolyId === activeZonePoly.id}
                    className="w-full flex items-center justify-center gap-2 bg-danger hover:bg-danger/90 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-all duration-150 disabled:opacity-60 active:scale-[0.98]"
                  >
                    {deletingPolyId === activeZonePoly.id ? (
                      <><Loader2 size={13} className="animate-spin" /> Deleting…</>
                    ) : (
                      <><Trash2 size={13} /> Delete zone</>
                    )}
                  </button>
                </div>
              </DraggablePopup>
            )}

            {/* Zoom hint */}
            {currentScale === 1 && drawingUrl && !isAdminMode && (
              <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-black/50 text-white text-xs px-3 py-1.5 rounded-full pointer-events-none">
                <ZoomIn size={11} />
                Pinch or scroll to zoom
              </div>
            )}
          </div>
        </div>

        {/* Scrollable list area below the drawing */}
        <div className="flex-1 min-h-0 overflow-y-auto mt-3 space-y-3">

            {/* Admin: Level 2 zone management */}
            {isAdminMode && currentEditor === 'zone' && !isDrawingZone && !showZoneForm && (
              <div className="shrink-0 bg-card border border-amber-200 rounded-xl p-4">
                <button
                  type="button"
                  onClick={() => setDetailListOpen((v) => !v)}
                  aria-expanded={detailListOpen}
                  className="w-full flex items-center justify-between hover:bg-amber-50 transition-colors rounded-lg"
                >
                  <span className="text-xs font-bold text-amber-700 uppercase tracking-widest">
                    Detail Drawings ({level2Zones.length})
                  </span>
                  <ChevronDown size={14} className={`text-amber-700 transition-transform duration-150 ${detailListOpen ? 'rotate-180' : ''}`} />
                </button>
                {detailListOpen && (
                  <div className="mt-3">
                    <div className="flex items-center justify-end mb-3">
                      <AddLevel2DrawingButton zoneKey={zoneKey} onCreated={reloadPolygons} />
                    </div>
                    {level2Zones.length > 0 && (
                      <div className="space-y-1.5">
                        {level2Zones.map((z) => (
                          <EditLevel2DrawingRow key={z.zone_key} zone={z} onUpdated={reloadPolygons} />
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {level1Polygons.length > 0 && (
                  <div className="border border-border rounded-xl overflow-hidden mt-3">
                    <button
                      type="button"
                      onClick={() => setZoneListOpen((v) => !v)}
                      aria-expanded={zoneListOpen}
                      className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted/50 transition-colors"
                    >
                      <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Zone Polygons — {level1Polygons.length} drawn</span>
                      <ChevronDown size={14} className={`text-muted-foreground transition-transform duration-150 ${zoneListOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {zoneListOpen && (
                  <div className="px-3 pb-3 pt-1">
                    <div className="space-y-2">
                      {level1Polygons.map((poly) => {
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
                                <p className="text-xs font-semibold text-foreground truncate">{poly.label}</p>
                                <p className="text-[10px] text-muted-foreground font-mono">→ {poly.child_zone_key} · {poly.points.length} pts</p>
                              </div>
                              {/* Edit label position/transform button */}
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
                              {/* Edit label text button */}
                              <button
                                onClick={() => handleStartEditPolygonLabel(poly)}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                                title="Edit label text"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                onClick={() => handleDeletePolygon(poly.id)}
                                disabled={deletingPolyId === poly.id}
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-50"
                                title="Delete zone"
                              >
                                {deletingPolyId === poly.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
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
                  </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Admin: hotzone list (collapsed by default) */}
            {isAdminMode && currentEditor === 'hotzone' && !isDrawingHotzone && !showHotzoneForm && hotzones.length > 0 && (
              <div className="shrink-0 bg-card border border-amber-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHotzoneListOpen((v) => !v)}
                  aria-expanded={hotzoneListOpen}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-amber-50 transition-colors"
                >
                  <span className="text-xs font-bold text-amber-700 uppercase tracking-widest">
                    Hotzones ({hotzones.length})
                  </span>
                  <ChevronDown size={14} className={`text-amber-700 transition-transform duration-150 ${hotzoneListOpen ? 'rotate-180' : ''}`} />
                </button>
                {hotzoneListOpen && (
                <div className="space-y-1.5 px-4 pb-4 pt-1">
                  {hotzones.map((hz) => (
                    <div key={hz.id} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-border bg-background">
                      <div className="w-3 h-3 rounded-sm shrink-0 bg-yellow-200/60 border border-yellow-400" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{hz.label}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">{hz.points.length} pts · {Number(hz.nominal_thickness).toFixed(1)} mm nominal</p>
                      </div>
                      <button
                        onClick={() => setActiveHotzone(activeHotzone?.id === hz.id ? null : hz)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                        title="View hotzone"
                      >
                        <Info size={12} />
                      </button>
                      <button
                        onClick={() => handleStartEditHotzone(hz)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                        title="Edit hotzone details"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        onClick={() => handleDeleteHotzone(hz.id)}
                        disabled={deletingId === hz.id}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/10 transition-colors disabled:opacity-50"
                        title="Delete hotzone"
                      >
                        {deletingId === hz.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                      </button>
                    </div>
                  ))}
                </div>
                )}
              </div>
            )}

            {/* Technician: Level 2 zone legend */}
            {!isAdminMode && drawingUrl && level1Polygons.length > 0 && (
              <div className="shrink-0 bg-card border border-border rounded-xl px-4 py-3">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mb-2">
                  Detail Zones — tap any zone on the drawing above
                </p>
                <div className="flex flex-wrap gap-2">
                  {level1Polygons.map((poly) => {
                    const isHovered = hoveredPolygon === poly.id;
                    return (
                      <button
                        key={poly.id}
                        onClick={() => router.push(`/visual-reference/${zoneKey}/${poly.child_zone_key}?side=${side}`)}
                        onMouseEnter={() => setHoveredPolygon(poly.id)}
                        onMouseLeave={() => setHoveredPolygon(null)}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all duration-150 text-left ${
                          isHovered ? 'bg-muted border-primary/30 shadow-sm' : 'bg-background border-border hover:bg-muted'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: poly.color }} />
                        <p className="text-xs font-semibold text-foreground truncate leading-tight">{poly.label}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
      </main>

      {/* PIN modal for admin access */}
      {showPinModal && (
        <PinModal
          onSuccess={() => {
            setShowPinModal(false);
            setIsAdminMode(true);
          }}
          onClose={() => setShowPinModal(false)}
        />
      )}

      {/* Edit polygon label modal */}
      {editingPolygonLabel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 bg-primary">
              <div className="flex items-center gap-2">
                <Edit3 size={16} className="text-white/80" />
                <p className="text-white font-bold text-sm">Edit Zone Polygon Label</p>
              </div>
              <button onClick={handleCancelEditPolygonLabel} className="text-white/60 hover:text-white transition-colors p-1">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Zone Label *</label>
                <input
                  type="text"
                  value={editPolygonLabel}
                  onChange={(e) => setEditPolygonLabel(e.target.value)}
                  placeholder="e.g. RH Plate 1"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSavePolygonLabel(); if (e.key === 'Escape') handleCancelEditPolygonLabel(); }}
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={handleSavePolygonLabel}
                  disabled={savingPolygonLabel || !editPolygonLabel.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {savingPolygonLabel ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  Save
                </button>
                <button
                  onClick={handleCancelEditPolygonLabel}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
                >
                  <X size={13} />
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Inline helper component for editing a Level 2 detail drawing row
function EditLevel2DrawingRow({ zone, onUpdated }: { zone: ZoneImage; onUpdated: () => void }) {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(zone.zone_label);
  const [ribFrom, setRibFrom] = useState(zone.rib_from ?? '');
  const [ribTo, setRibTo] = useState(zone.rib_to ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    if (!label.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from('zone_images')
        .update({
          zone_label: label.trim(),
          rib_from: ribFrom.trim() || null,
          rib_to: ribTo.trim() || null,
        })
        .eq('zone_key', zone.zone_key);
      if (err) throw err;
      setIsEditing(false);
      onUpdated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update detail drawing.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setLabel(zone.zone_label);
    setRibFrom(zone.rib_from ?? '');
    setRibTo(zone.rib_to ?? '');
    setError(null);
    setIsEditing(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      const supabase = createClient();
      await supabase.from('level1_zone_polygons').delete().eq('child_zone_key', zone.zone_key);
      await supabase.from('zone_hotzones').delete().eq('zone_key', zone.zone_key);
      const { error: err } = await supabase.from('zone_images').delete().eq('zone_key', zone.zone_key);
      if (err) throw err;
      onUpdated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete detail drawing.');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  if (confirmDelete) {
    return (
      <div className="rounded-lg border border-danger/40 bg-danger/5 px-3 py-2 flex items-center gap-2">
        <span className="text-xs text-danger flex-1">Delete &quot;{zone.zone_label}&quot;?</span>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-danger text-white hover:bg-danger/90 disabled:opacity-50 transition-colors"
        >
          {deleting ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
          Delete
        </button>
        <button
          onClick={() => setConfirmDelete(false)}
          disabled={deleting}
          className="flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
        >
          <X size={10} />
          Cancel
        </button>
      </div>
    );
  }

  if (!isEditing) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-background text-xs">
        <span className="font-semibold text-foreground flex-1 truncate">{zone.zone_label}</span>
        {(zone.rib_from || zone.rib_to) && (
          <span className="font-mono text-muted-foreground text-[10px]">
            {zone.rib_from}{zone.rib_from && zone.rib_to ? '–' : ''}{zone.rib_to}
          </span>
        )}
        <button
          onClick={() => setIsEditing(true)}
          className="p-1 rounded text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
          title="Edit drawing details"
        >
          <Edit3 size={11} />
        </button>
        <button
          onClick={() => setConfirmDelete(true)}
          className="p-1 rounded text-muted-foreground hover:text-danger hover:bg-danger/10 transition-colors"
          title="Delete detail drawing"
        >
          <Trash2 size={11} />
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-primary/30 bg-background p-2.5 space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <label className="block text-[10px] font-semibold text-muted-foreground mb-0.5">Label *</label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Rib Bay 3 Detail"
            className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>
        <div className="w-20">
          <label className="block text-[10px] font-semibold text-muted-foreground mb-0.5">Rib From</label>
          <input
            type="text"
            value={ribFrom}
            onChange={(e) => setRibFrom(e.target.value)}
            placeholder="e.g. 3"
            className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>
        <div className="w-20">
          <label className="block text-[10px] font-semibold text-muted-foreground mb-0.5">Rib To</label>
          <input
            type="text"
            value={ribTo}
            onChange={(e) => setRibTo(e.target.value)}
            placeholder="e.g. 5"
            className="w-full px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>
      </div>
      {error && <p className="text-[10px] text-danger">{error}</p>}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleSave}
          disabled={saving || !label.trim()}
          className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
        >
          {saving ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} />}
          Save
        </button>
        <button
          onClick={handleCancel}
          className="flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
        >
          <X size={10} />
          Cancel
        </button>
      </div>
    </div>
  );
}

// Inline helper component for adding a Level 2 detail drawing
function AddLevel2DrawingButton({ zoneKey, onCreated }: { zoneKey: string; onCreated: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!label.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const sanitized = label.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      const autoKey = `${zoneKey}-${sanitized}-${Date.now().toString(36)}`;
      const { error: err } = await supabase.from('zone_images').insert({
        zone_key: autoKey,
        zone_label: label.trim(),
        zone_group: 'Detail',
        zone_level: 2,
        parent_zone_key: zoneKey,
        display_order: 0,
      });
      if (err) throw err;
      setLabel('');
      setShowForm(false);
      onCreated();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create detail drawing.');
    } finally {
      setSaving(false);
    }
  };

  if (!showForm) {
    return (
      <button
        onClick={() => setShowForm(true)}
        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
      >
        <Plus size={11} />
        Add Detail Drawing
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="e.g. Rib Bay 3 Detail"
        className="px-2 py-1 text-xs rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary/30 w-40"
        autoFocus
      />
      {error && <span className="text-[10px] text-danger">{error}</span>}
      <button
        onClick={handleSave}
        disabled={saving || !label.trim()}
        className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors"
      >
        {saving ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} />}
        Save
      </button>
      <button
        onClick={() => { setShowForm(false); setLabel(''); setError(null); }}
        className="flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-muted text-muted-foreground border border-border hover:bg-muted/80 transition-colors"
      >
        <X size={10} />
        Cancel
      </button>
    </div>
  );
}
