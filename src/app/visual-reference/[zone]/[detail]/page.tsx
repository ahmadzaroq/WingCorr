'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import TopBar from '@/components/TopBar';
import PinModal from '@/components/PinModal';
import { useAdmin } from '@/contexts/AdminContext';
import { useAuth } from '@/contexts/AuthContext';
import HotzoneDrawingForm from '../components/HotzoneDrawingForm';
import { X, ZoomIn, RotateCcw, Layers, Upload, FileText, AlertCircle, Loader2, ArrowLeft, ClipboardCheck, Info, Shield, Trash2, Plus, Check, ChevronDown, CheckCircle2, XCircle, Edit3, LogOut, Move, AlertTriangle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TransformWrapper, TransformComponent, ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { useEvaluationCart } from '@/contexts/EvaluationCartContext';
import { useTailNumber } from '@/contexts/TailNumberContext';
import { AnnotationSvgLayer, AnnotationCaptureLayer, AnnotationToolbar, useAnnotations } from '@/components/DrawingAnnotations';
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

const BUCKET = 'drawings';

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

export default function ZoneDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const parentZoneKey = params?.zone as string;
  const detailKey = params?.detail as string;
  const side = (searchParams?.get('side') ?? 'RH') as 'RH' | 'LH';

  const [zone, setZone] = useState<ZoneImage | null>(null);
  const [parentZone, setParentZone] = useState<ZoneImage | null>(null);
  const [hotzones, setHotzones] = useState<Hotzone[]>([]);
  const [docRevision, setDocRevision] = useState<string | null>(null);
  const [loadingZone, setLoadingZone] = useState(true);
  const [drawingUrl, setDrawingUrl] = useState<string | null>(null);
  const [activeHotzone, setActiveHotzone] = useState<Hotzone | null>(null);
  const [showHotzones, setShowHotzones] = useState(true);
  const [hotzoneListOpen, setHotzoneListOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [currentScale, setCurrentScale] = useState(1);

  // Drawing reference (part number from aircraft_parts)
  const [drawingReference, setDrawingReference] = useState<string | null>(null);
  const [loadingDrawingRef, setLoadingDrawingRef] = useState(false);

  const { getPartNumber, selectedAircraft } = useTailNumber();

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
      .filter((e) => e.zoneKey === detailKey)
      .forEach((e) => {
        if (e.hotzoneId) ids.add(e.hotzoneId);
        else labels.add(e.hotspotLabel);
      });
    return { evaluatedHotzoneIds: ids, legacyEvaluatedLabels: labels };
  }, [cartEntries, detailKey]);

  // Admin mode state
  const { isAdmin: isAdminMode, setIsAdmin: setIsAdminMode, showPinModal, setShowPinModal } = useAdmin();
  const { isAdmin: isAuthAdmin } = useAuth();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const annotationState = useAnnotations(detailKey ? `l2:${detailKey}` : undefined, side, isAdminMode);

  // Hotzone label editing state
  const [editingHotzone, setEditingHotzone] = useState<Hotzone | null>(null);

  // Hotzone reshape state (admin)
  const [reshapingHotzone, setReshapingHotzone] = useState<Hotzone | null>(null);
  const [reshapePoints, setReshapePoints] = useState<PolygonPoint[]>([]);
  const [savingReshape, setSavingReshape] = useState(false);
  const vertexDragRef = useRef<number | null>(null);

  // Hotzone drawing state
  const [isDrawingHotzone, setIsDrawingHotzone] = useState(false);
  const [hotzoneDrawPoints, setHotzoneDrawPoints] = useState<PolygonPoint[]>([]);
  const [showHotzoneForm, setShowHotzoneForm] = useState(false);

  // Admin editor switch: exactly one editor is always selected
  const [adminEditor, setAdminEditor] = useState<'hotzone' | 'annotation'>('hotzone');
  const [pendingEditor, setPendingEditor] = useState<'hotzone' | 'annotation' | 'nav' | null>(null);
  const [pendingNavHref, setPendingNavHref] = useState<string | null>(null);
  const [switchBusy, setSwitchBusy] = useState(false);
  const [hotzoneFormDirty, setHotzoneFormDirty] = useState(false);
  const hotzoneFormSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerHotzoneFormSave = useCallback((fn: (() => Promise<boolean>) | null) => {
    hotzoneFormSaveRef.current = fn;
  }, []);

  const transformRef = useRef<ReactZoomPanPinchRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  const [imageBounds, setImageBounds] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (parentZoneKey && detailKey) {
      sessionStorage.setItem(
        'wing_last_drawing_path',
        `/visual-reference/${parentZoneKey}/${detailKey}?side=${side}`
      );
    }
  }, [parentZoneKey, detailKey, side]);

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
      setAdminEditor('hotzone');
      setPendingEditor(null);
    }
  }, [isAdminMode]);

  // Keep the annotation toolbar in sync with the selected editor
  useEffect(() => {
    if (!isAdminMode) return;
    if (adminEditor === 'annotation') annotationState.openToolbar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminEditor, isAdminMode]);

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

  useEffect(() => {
    if (!detailKey) return;
    async function load() {
      setLoadingZone(true);
      try {
        const supabase = createClient();
        const [detailResult, hzResult, parentResult] = await Promise.all([
          supabase.from('zone_images').select('*').eq('zone_key', detailKey).single(),
          supabase.from('zone_hotzones').select('*').eq('zone_key', detailKey).order('display_order'),
          supabase.from('zone_images').select('*').eq('zone_key', parentZoneKey).single(),
        ]);
        const zoneData = detailResult.data as ZoneImage | null;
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
        setParentZone(parentResult.data as ZoneImage | null);
      } catch {
        // silent
      } finally {
        setLoadingZone(false);
      }
    }
    load();
  }, [detailKey, parentZoneKey]);

  const reloadHotzones = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from('zone_hotzones')
      .select('*')
      .eq('zone_key', detailKey)
      .order('display_order');
    setHotzones((data as Hotzone[]) ?? []);
  }, [detailKey]);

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
    const storagePath = `zones/${detailKey}.${ext}`;
    setUploading(true);
    setUploadError(null);
    try {
      const supabase = createClient();
      const { error: uploadErr } = await supabase.storage.from(BUCKET).upload(storagePath, file, { upsert: true, contentType: file.type });
      if (uploadErr) throw uploadErr;
      await supabase.from('zone_images').update({ storage_path: storagePath, updated_at: new Date().toISOString() }).eq('zone_key', detailKey);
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

    const withinLimits = measured >= (Number(activeHotzone.nominal_thickness) - Number(activeHotzone.reduction_limit));

    setSubmitting(true);
    try {
      await addEntry({
        corrosionId: corrosionId.trim(),
        hotspotLabel: activeHotzone.label,
        zoneLabel: zone?.zone_label,
        zoneKey: detailKey,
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

  // SVG coordinate helper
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

  const handleSvgClick = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getSvgPct(e.clientX, e.clientY);
    if (!pt) return;

    // Hotzone drawing mode (admin)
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

    // Admin: clicking a hotzone opens the details popup (Edit details / Reshape / Delete)
    if (isAdminMode && adminEditor === 'hotzone' && showHotzones && !reshapingHotzone && !showHotzoneForm) {
      for (const hz of hotzones) {
        if (pointInPolygon(pt.x, pt.y, hz.points)) {
          e.stopPropagation();
          setActiveHotzone(activeHotzone?.id === hz.id ? null : hz);
          return;
        }
      }
    }

    // Technician tap: check hotzones
    if (!isAdminMode) {
      for (const hz of hotzones) {
        if (pointInPolygon(pt.x, pt.y, hz.points)) {
          e.stopPropagation();
          setActiveHotzone(activeHotzone?.id === hz.id ? null : hz);
          return;
        }
      }
    }
  }, [isDrawingHotzone, hotzoneDrawPoints, isAdminMode, adminEditor, showHotzones, reshapingHotzone, showHotzoneForm, hotzones, activeHotzone, getSvgPct]);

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

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (vertexDragRef.current === null) return;
      const pt = getSvgPct(e.clientX, e.clientY);
      const idx = vertexDragRef.current;
      if (pt) setReshapePoints((prev) => prev.map((p, i) => (i === idx ? pt : p)));
    },
    [getSvgPct]
  );

  const handleSvgMouseUp = useCallback(() => {
    vertexDragRef.current = null;
  }, []);

  const handleGoToOverview = () => {
    if (isAdminMode && hasUnsavedWork) {
      setPendingNavHref('overview');
      setPendingEditor('nav');
      return;
    }
    sessionStorage.removeItem('wing_last_drawing_path');
    sessionStorage.setItem('wing_selected_side', side);
    router.push(`/visual-reference?side=${side}`);
  };

  const handleGoBack = () => {
    if (isAdminMode && hasUnsavedWork) {
      setPendingNavHref('level1');
      setPendingEditor('nav');
      return;
    }
    router.push(`/visual-reference/${parentZoneKey}?side=${side}`);
  };

  const handleSwitchCancel = () => {
    setPendingEditor(null);
    setPendingNavHref(null);
  };

  const handleExitAdmin = () => {
    setIsAdminMode(false);
    handleCancelHotzoneDraw();
    handleCancelEditHotzone();
    handleCancelReshape();
    setPendingEditor(null);
  };

  const hasUnsavedHotzoneWork =
    (adminEditor === 'hotzone' && (isDrawingHotzone && hotzoneDrawPoints.length > 0)) ||
    (showHotzoneForm && hotzoneFormDirty);
  const hasUnsavedAnnotationWork =
    adminEditor === 'annotation' && annotationState.tool === 'text' && !!annotationState.pendingText && annotationState.draftText.trim() !== '';
  const hasUnsavedWork = hasUnsavedHotzoneWork || hasUnsavedAnnotationWork;

  const completeEditorSwitch = (target: 'hotzone' | 'annotation' | 'nav') => {
    handleCancelHotzoneDraw();
    handleCancelEditHotzone();
    handleCancelReshape();
    if (target === 'nav') {
      const dest = pendingNavHref;
      setPendingNavHref(null);
      if (dest === 'overview') {
        sessionStorage.removeItem('wing_last_drawing_path');
        sessionStorage.setItem('wing_selected_side', side);
        router.push(`/visual-reference?side=${side}`);
      } else if (dest === 'level1') {
        router.push(`/visual-reference/${parentZoneKey}?side=${side}`);
      }
      return;
    }
    if (target === 'annotation') {
      setAdminEditor('annotation');
      annotationState.openToolbar();
    } else {
      annotationState.closeToolbar();
      setAdminEditor('hotzone');
    }
  };

  const requestEditorSwitch = (target: 'hotzone' | 'annotation') => {
    if (target === adminEditor) return;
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
        if (ok) {
          setPendingEditor(null);
          completeEditorSwitch(target);
        } else {
          setPendingEditor(null);
        }
      } else {
        // Partly drawn hotzone without a form yet cannot be saved — keep the user where they are
        setPendingEditor(null);
      }
    } finally {
      setSwitchBusy(false);
    }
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
          <p className="text-white/60 text-sm">Detail drawing not found.</p>
          <Link href={`/visual-reference/${parentZoneKey}?side=${side}`} className="text-white text-sm font-semibold hover:underline flex items-center gap-1">
            <ArrowLeft size={14} /> Back to close-up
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
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <button
                onClick={handleGoBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/30 hover:bg-white/20 hover:border-white/50 transition-colors"
              >
                <ArrowLeft size={13} />
                Back to Level 1
              </button>
              <button
                onClick={handleGoToOverview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-white border border-white/30 hover:bg-white/20 hover:border-white/50 transition-colors"
              >
                <ArrowLeft size={13} />
                Back to Overview
              </button>
            </div>
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-1 flex-wrap">
              <button
                onClick={handleGoToOverview}
                className="text-xs font-semibold text-white/70 hover:text-white hover:underline transition-colors"
              >
                Overview
              </button>
              <span className="text-white/40">&gt;</span>
              <button
                onClick={handleGoBack}
                className="text-xs font-semibold text-white/70 hover:text-white hover:underline transition-colors truncate max-w-[200px]"
              >
                {parentZone?.zone_label ?? parentZoneKey}
              </button>
              <span className="text-white/40">&gt;</span>
              <span className="text-xs font-semibold text-white truncate max-w-[200px]">
                {zone?.zone_label}
              </span>
              <span className="text-white/30">·</span>
              <span className="text-xs font-semibold tracking-widest text-white/70 uppercase">
                {side} Wing
              </span>
              <span className="text-white/30">·</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-white/10 text-white/70 font-semibold">
                Level 2 Detail
              </span>
            </nav>

            <h1 className="text-xl font-bold text-[#E8A020] leading-tight truncate">
              {zone?.zone_label}
            </h1>
            <p className="mt-0.5 text-white/70 text-xs">
              {isAdminMode
                ? isDrawingHotzone
                  ? 'Admin mode · Click to draw hotzone boundary · Click first point to close' :'Admin mode · Draw hotzone boundaries linked to corrosion records' :'Pinch or scroll to zoom · Drag to pan · Tap inside a hotzone to view thickness limits'}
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

        {/* Admin sub-mode action bar */}
        {isAdminMode && drawingUrl && (
          <div className="mb-3 shrink-0 flex items-center gap-2">
            <span className="text-xs font-semibold text-amber-700">Admin Mode:</span>
            <div className="flex rounded-lg border border-amber-200 overflow-hidden">
              <button
                onClick={() => requestEditorSwitch('hotzone')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  adminEditor === 'hotzone' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Edit3 size={11} className="inline mr-1" />
                Draw Hotzone
              </button>
              <button
                onClick={() => requestEditorSwitch('annotation')}
                className={`px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  adminEditor === 'annotation' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <Edit3 size={11} className="inline mr-1" />
                Create Annotation
              </button>
            </div>
            {adminEditor === 'hotzone' && !isDrawingHotzone && (
              <button
                onClick={() => { setIsDrawingHotzone(true); setHotzoneDrawPoints([]); setShowHotzoneForm(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <Plus size={11} />
                New Hotzone
              </button>
            )}
          </div>
        )}

        {/* Admin: annotation toolbar (annotation editor only) */}
        {isAdminMode && adminEditor === 'annotation' && !isDrawingHotzone && !reshapingHotzone && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-white border border-slate-200 rounded-lg">
            <AnnotationToolbar state={annotationState} />
          </div>
        )}

        {isAdminMode && reshapingHotzone && (
          <div className="mb-3 shrink-0 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-4">
            <div className="text-xs text-amber-800 font-medium flex items-center gap-2">
              <Move size={12} />
              <span>Reshaping &quot;{reshapingHotzone.label}&quot; — drag the corner points to adjust the boundary.</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleSaveReshape}
                disabled={savingReshape}
                className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {savingReshape ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                Save Shape
              </button>
              <button
                onClick={handleCancelReshape}
                className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-muted text-muted-foreground hover:bg-muted/80 border border-border transition-colors"
              >
                <X size={11} />
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Admin: hotzone drawing instructions banner */}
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

        {/* Drawing viewer */}
        <div className={`${isAdminMode ? 'h-[55vh] shrink-0' : 'flex-1 min-h-0'} relative rounded-xl border border-border overflow-hidden bg-[#f0f0ec] shadow-card`}>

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
              panning={{ disabled: isAdminMode && (isDrawingHotzone || !!reshapingHotzone) }}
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
                    alt={`${zone.zone_label} detail drawing`}
                    className="w-full h-full object-contain pointer-events-none"
                    draggable={false}
                  />

                  {/* SVG overlay */}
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
                      cursor: isDrawingHotzone ? 'crosshair' : 'default',
                      pointerEvents: 'all',
                    }}
                    onClick={handleSvgClick}
                    onMouseMove={handleSvgMouseMove}
                    onMouseUp={handleSvgMouseUp}
                    onMouseLeave={handleSvgMouseUp}
                  >
                    {/* Annotations — below hotzones */}
                    <AnnotationSvgLayer state={annotationState} idPrefix="l2" />

                    {/* Hotzones */}
                    {showHotzones && hotzones.filter((hz) => hz.id !== reshapingHotzone?.id).map((hz) => {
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
                            style={{ transition: 'fill-opacity 0.2s, stroke-width 0.2s', cursor: isDrawingHotzone ? 'crosshair' : 'pointer' }}
                          />
                        </g>
                      );
                    })}

                    {/* Reshape: live polygon + draggable corner handles */}
                    {isAdminMode && reshapingHotzone && reshapePoints.length > 0 && (
                      <g>
                        <polygon
                          points={pointsToSvg(reshapePoints)}
                          fill="#f59e0b"
                          fillOpacity={0.25}
                          stroke="#f59e0b"
                          strokeWidth={0.25}
                          strokeDasharray="1.5 0.8"
                          style={{ pointerEvents: 'none' }}
                        />
                        {reshapePoints.map((pt, i) => (
                          <circle
                            key={i}
                            cx={pt.x}
                            cy={pt.y}
                            r={0.9}
                            fill="white"
                            stroke="#f59e0b"
                            strokeWidth={0.25}
                            style={{ cursor: 'grab' }}
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              vertexDragRef.current = i;
                            }}
                          />
                        ))}
                      </g>
                    )}

                    {/* Annotation capture layer (only active while an admin annotation tool is in use) */}
                    {!isDrawingHotzone && !reshapingHotzone && <AnnotationCaptureLayer state={annotationState} />}
                  </svg>

                  {/* No hotzones hint */}
                  {showHotzones && hotzones.length === 0 && !isAdminMode && (
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/50 text-white text-xs px-3 py-1.5 rounded-full pointer-events-none">
                      No hotzones configured for this detail drawing yet
                    </div>
                  )}
                </div>
              </TransformComponent>
            </TransformWrapper>
          )}

          {/* Hotzone link form (admin mode) */}
          {showHotzoneForm && (
            <HotzoneDrawingForm
              points={editingHotzone ? editingHotzone.points : hotzoneDrawPoints}
              zoneKey={detailKey}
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
                    {pendingEditor === 'nav' ? (pendingNavHref === 'level1' ? 'going back to Level 1' : 'going back to the Overview') : `switching to ${pendingEditor === 'annotation' ? 'Create Annotation' : 'Draw Hotzone'}`}.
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

                {/* Document Reference — manually entered note */}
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
              maxHeight="calc(100% - 32px)"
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
                {/* Document Reference — manually entered note */}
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

          {/* Zoom hint */}
          {currentScale === 1 && drawingUrl && !isAdminMode && (
            <div className="absolute bottom-4 left-4 flex items-center gap-1.5 bg-black/50 text-white text-xs px-3 py-1.5 rounded-full pointer-events-none">
              <ZoomIn size={11} />
              Pinch or scroll to zoom
            </div>
          )}
        </div>

        {/* Scrollable list area below the drawing */}
        <div className={`${isAdminMode ? 'mt-3 space-y-3' : 'hidden'}`}>

          {/* Admin: hotzone list (collapsed by default) */}
          {isAdminMode && adminEditor === 'hotzone' && !isDrawingHotzone && !showHotzoneForm && hotzones.length > 0 && (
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
                      onClick={() => handleStartEditHotzone(hz)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                      title="Edit hotzone details"
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      onClick={() => setActiveHotzone(activeHotzone?.id === hz.id ? null : hz)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                      title="View hotzone"
                    >
                      <Info size={12} />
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
    </div>
  );
}
