'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GripHorizontal } from 'lucide-react';

interface AnchorPoint {
  x: number;
  y: number;
}

interface DraggablePopupProps {
  /** Hotzone/zone polygon points in 0-100 percent coordinates, used to open the popup on the opposite side */
  anchorPoints?: AnchorPoint[];
  /** Changing this value resets the popup to its default position (e.g. the selected item id) */
  resetKey: string;
  width?: number;
  maxHeight: string;
  headerClassName: string;
  header: React.ReactNode;
  children: React.ReactNode;
  /** When this becomes true (e.g. the evaluate form expands), the popup shifts to stay in the window and scrolls to the marked fields */
  expanded?: boolean;
  /** Changes when the limit result text appears or switches (e.g. '' | 'within' | 'exceeds'). Empty string means no result. */
  resultKey?: string;
}

const MARGIN = 16;

function DraggablePopup({
  anchorPoints,
  resetKey,
  width = 310,
  maxHeight,
  headerClassName,
  header,
  children,
  expanded = false,
  resultKey = '',
}: DraggablePopupProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const clamp = useCallback((left: number, top: number) => {
    const el = popupRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return { left, top };

    const pw = el.offsetWidth;
    const ph = el.offsetHeight;
    const rect = parent.getBoundingClientRect();

    // Keep within both the parent container and the browser window
    const minLeft = Math.max(0, -rect.left);
    const maxLeft = Math.min(parent.clientWidth, window.innerWidth - rect.left) - pw;
    const minTop = Math.max(0, -rect.top);
    const maxTop = Math.min(parent.clientHeight, window.innerHeight - rect.top) - ph;

    return {
      left: Math.min(Math.max(left, minLeft), Math.max(minLeft, maxLeft)),
      top: Math.min(Math.max(top, minTop), Math.max(minTop, maxTop)),
    };
  }, []);

  // Default position: opposite side of the selected hotzone, reset every time it opens
  useLayoutEffect(() => {
    const el = popupRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;

    const pw = el.offsetWidth;
    const ph = el.offsetHeight;
    const cw = parent.clientWidth;
    const ch = parent.clientHeight;

    let cx = 50;
    let cy = 50;
    if (anchorPoints && anchorPoints.length > 0) {
      cx = anchorPoints.reduce((s, p) => s + p.x, 0) / anchorPoints.length;
      cy = anchorPoints.reduce((s, p) => s + p.y, 0) / anchorPoints.length;
    }

    const openLeft = cx >= 50;
    const left = openLeft ? MARGIN : cw - pw - MARGIN;
    // Vertically align away from the hotzone too when the popup is short relative to the viewer
    const openTop = cy >= 50 && ph < ch * 0.6;
    const top = openTop ? MARGIN : ch - ph - MARGIN;

    setPos(clamp(left, top));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Re-clamp when the window resizes
  useEffect(() => {
    const onResize = () => setPos((p) => (p ? clamp(p.left, p.top) : p));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clamp]);

  // When the popup expands (Evaluate), shift it up inside the window and scroll to the fields
  useLayoutEffect(() => {
    if (!expanded) return;
    setPos((p) => (p ? clamp(p.left, p.top) : p));
    const el = popupRef.current;
    const target = el?.querySelector('[data-evaluate-fields]') as HTMLElement | null;
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  // When the Within/Exceeds limits text appears or switches, keep it and the pinned Submit button in view
  useEffect(() => {
    if (!resultKey) return;
    const frame = requestAnimationFrame(() => {
      const el = popupRef.current;
      if (!el) return;
      setPos((p) => (p ? clamp(p.left, p.top) : p));
      const target = el.querySelector('[data-limit-result]') as HTMLElement | null;
      if (target) {
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultKey]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore presses on interactive controls inside the header (e.g. close button)
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const current = pos ?? { left: 0, top: 0 };
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: current.left,
      originY: current.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.stopPropagation();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPos(clamp(d.originX + (e.clientX - d.startX), d.originY + (e.clientY - d.startY)));
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={popupRef}
      className="absolute bg-card border border-border rounded-xl shadow-modal z-20 overflow-hidden flex flex-col"
      style={{
        width: `${width}px`,
        maxHeight,
        left: pos ? pos.left : 0,
        top: pos ? pos.top : 0,
        visibility: pos ? 'visible' : 'hidden',
        borderRadius: '12px',
        isolation: 'isolate',
        transform: 'translateZ(0)',
        clipPath: 'inset(0 round 12px)',
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        className={`flex items-center justify-between px-4 py-3 shrink-0 cursor-grab active:cursor-grabbing select-none ${headerClassName}`}
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label="Drag to move popup"
      >
        <div className="min-w-0 flex-1">{header}</div>
        <GripHorizontal size={16} className="text-white/60 mx-2 shrink-0" aria-hidden="true" />
      </div>
      {children}
    </div>
  );
}

export default DraggablePopup;
