import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Ruler, X } from 'lucide-react';

interface DragSelection {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

function readAccentColor(): string {
  try {
    const raw = window.localStorage.getItem('dragonland_theme_settings_v1');
    if (!raw) return '#A78BFA';
    const parsed = JSON.parse(raw) as { accentColor?: string };
    if (
      typeof parsed?.accentColor === 'string' &&
      /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor.trim())
    ) {
      return parsed.accentColor.trim().toUpperCase();
    }
  } catch {
    // Fallback to default Landlord violet
  }
  return '#A78BFA';
}

export function RulerOverlay() {
  const accent = readAccentColor();
  const hLineRef = useRef<HTMLDivElement | null>(null);
  const vLineRef = useRef<HTMLDivElement | null>(null);
  const cursorHudRef = useRef<HTMLDivElement | null>(null);
  const cursorTextRef = useRef<HTMLSpanElement | null>(null);

  const [selection, setSelection] = useState<DragSelection | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState(false);

  const isDraggingRef = useRef(false);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const selectionRef = useRef<DragSelection | null>(null);
  selectionRef.current = selection;

  const closeOverlay = useCallback(() => {
    window.dragonland?.closeRulerOverlay();
  }, []);

  const copyDimensions = useCallback(async () => {
    const sel = selectionRef.current;
    if (!sel) return;
    const w = Math.abs(Math.round(sel.endX - sel.startX));
    const h = Math.abs(Math.round(sel.endY - sel.startY));
    if (w === 0 && h === 0) return;

    const text = `${w} × ${h} px`;
    if (window.dragonland) {
      await window.dragonland.copyToClipboard(text);
    } else {
      await navigator.clipboard?.writeText(text);
    }

    setCopiedLabel(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedLabel(false);
      copyTimerRef.current = null;
    }, 1200);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeOverlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectionRef.current) {
          e.preventDefault();
          void copyDimensions();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [closeOverlay, copyDimensions]);

  const updateCrosshairDom = (x: number, y: number) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (hLineRef.current) {
      hLineRef.current.style.transform = `translate3d(0, ${ry}px, 0)`;
      hLineRef.current.style.opacity = '1';
    }
    if (vLineRef.current) {
      vLineRef.current.style.transform = `translate3d(${rx}px, 0, 0)`;
      vLineRef.current.style.opacity = '1';
    }
    if (cursorHudRef.current) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const offsetX = rx + 116 > vw ? -104 : 14;
      const offsetY = ry + 42 > vh ? -34 : 14;
      cursorHudRef.current.style.transform = `translate3d(${rx + offsetX}px, ${ry + offsetY}px, 0)`;
      cursorHudRef.current.style.opacity = '1';
    }
    if (cursorTextRef.current) {
      cursorTextRef.current.textContent = `X: ${rx}  Y: ${ry}`;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const x = e.clientX;
    const y = e.clientY;
    updateCrosshairDom(x, y);

    if (isDraggingRef.current && dragOriginRef.current) {
      setSelection({
        startX: dragOriginRef.current.x,
        startY: dragOriginRef.current.y,
        endX: x,
        endY: y,
      });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const x = e.clientX;
    const y = e.clientY;
    dragOriginRef.current = { x, y };
    isDraggingRef.current = true;
    setIsDragging(true);
    setSelection({ startX: x, startY: y, endX: x, endY: y });
    updateCrosshairDom(x, y);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    isDraggingRef.current = false;
    setIsDragging(false);

    const sel = selectionRef.current;
    if (
      sel &&
      Math.abs(sel.endX - sel.startX) < 3 &&
      Math.abs(sel.endY - sel.startY) < 3
    ) {
      setSelection(null);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (selection) {
      setSelection(null);
    } else {
      closeOverlay();
    }
  };

  const rectLeft = selection ? Math.min(selection.startX, selection.endX) : 0;
  const rectTop = selection ? Math.min(selection.startY, selection.endY) : 0;
  const rectW = selection ? Math.abs(Math.round(selection.endX - selection.startX)) : 0;
  const rectH = selection ? Math.abs(Math.round(selection.endY - selection.startY)) : 0;
  const diagPx = Math.round(Math.hypot(rectW, rectH));
  const hasBox = Boolean(selection && (rectW > 0 || rectH > 0));

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onContextMenu={handleContextMenu}
      className="fixed inset-0 w-screen h-screen overflow-hidden select-none cursor-crosshair"
      style={{ backgroundColor: 'rgba(5, 5, 10, 0.08)' }}
    >
      {/* Horizontal Crosshair Hairline */}
      <div
        ref={hLineRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 w-full h-[1px] opacity-0 will-change-transform"
        style={{
          backgroundColor: `${accent}AA`,
          boxShadow: `0 0 4px ${accent}55`,
        }}
      />

      {/* Vertical Crosshair Hairline */}
      <div
        ref={vLineRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 h-full w-[1px] opacity-0 will-change-transform"
        style={{
          backgroundColor: `${accent}AA`,
          boxShadow: `0 0 4px ${accent}55`,
        }}
      />

      {/* Live (X, Y) Coordinate Pill */}
      <div
        ref={cursorHudRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-30 opacity-0 will-change-transform px-2 py-1 rounded-lg bg-[#09090B]/92 border border-white/15 shadow-lg"
      >
        <span
          ref={cursorTextRef}
          className="text-[10.5px] font-mono font-medium tabular-nums text-white whitespace-nowrap"
        >
          X: 0  Y: 0
        </span>
      </div>

      {/* Drag Measurement Selection Box */}
      {hasBox && (
        <div
          className="pointer-events-none fixed z-20"
          style={{
            left: rectLeft,
            top: rectTop,
            width: Math.max(1, rectW),
            height: Math.max(1, rectH),
            border: `1px solid ${accent}`,
            backgroundColor: `${accent}1F`,
            boxShadow: `0 0 0 1px rgba(0,0,0,0.45), inset 0 0 12px ${accent}22`,
          }}
        >
          {/* Corner Markers */}
          <span
            className="absolute -left-[3px] -top-[3px] w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span
            className="absolute -right-[3px] -top-[3px] w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span
            className="absolute -left-[3px] -bottom-[3px] w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span
            className="absolute -right-[3px] -bottom-[3px] w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: accent }}
          />

          {/* Top Width Dimension Label */}
          {rectW >= 28 && (
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#09090B]/90 border border-white/12 text-[9.5px] font-mono tabular-nums text-white whitespace-nowrap shadow">
              {rectW}px
            </span>
          )}

          {/* Left Height Dimension Label */}
          {rectH >= 24 && (
            <span className="absolute top-1/2 -left-2 -translate-x-full -translate-y-1/2 px-1.5 py-0.5 rounded bg-[#09090B]/90 border border-white/12 text-[9.5px] font-mono tabular-nums text-white whitespace-nowrap shadow">
              {rectH}px
            </span>
          )}

          {/* Floating Summary Badge: Width × Height (px) + Copy Action */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#09090B]/95 border border-white/15 shadow-xl whitespace-nowrap ${
              rectTop + rectH + 38 > window.innerHeight ? '-top-9' : '-bottom-9'
            } ${isDragging ? 'pointer-events-none' : 'pointer-events-auto'}`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="text-[11px] font-mono font-semibold tabular-nums text-white">
              {rectW} × {rectH} <span className="text-zinc-400 font-normal">px</span>
            </span>
            <span className="text-[9.5px] font-mono tabular-nums text-zinc-500">
              ∠{diagPx}px
            </span>
            {!isDragging && (
              <button
                type="button"
                onClick={() => void copyDimensions()}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: `${accent}26`,
                  color: accent,
                }}
              >
                {copiedLabel ? (
                  <>
                    <Check strokeWidth={2.3} className="w-2.5 h-2.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy strokeWidth={1.8} className="w-2.5 h-2.5" />
                    Copy
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Minimalist Top Floating Control Pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#09090B]/92 border border-white/12 shadow-2xl backdrop-blur-md cursor-default"
      >
        <Ruler
          strokeWidth={1.8}
          className="w-3.5 h-3.5 shrink-0"
          style={{ color: accent }}
        />
        <span className="text-[11px] font-medium text-white">
          Screen Ruler
        </span>
        <span className="text-[10px] text-zinc-400">
          Drag untuk ukur · Klik kanan reset ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-white/10 text-zinc-200 font-mono text-[9.5px]">
            ESC
          </kbd>{' '}
          keluar
        </span>
        <button
          type="button"
          onClick={closeOverlay}
          aria-label="Tutup Screen Ruler"
          className="ml-1 w-5 h-5 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <X strokeWidth={2} className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

export default RulerOverlay;
