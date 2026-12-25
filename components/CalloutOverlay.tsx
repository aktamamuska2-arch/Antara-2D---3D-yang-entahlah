'use client';

import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import type { SpecimenCallout } from '@/lib/specimens';

export interface ProjectedCalloutItem {
  id: string;
  anchorX: number;
  anchorY: number;
  bubbleX: number;
  bubbleY: number;
  side: 'left' | 'right';
  visible: boolean;
  opacity: number;
}

export interface CalloutOverlayHandle {
  update: (items: ProjectedCalloutItem[], globalOpacity: number) => void;
  hideAll: () => void;
}

interface CalloutOverlayProps {
  callouts: SpecimenCallout[];
  visible: boolean;
}

/**
 * High-precision 3D-tracked speech-bubble annotation layer.
 * Updated imperatively straight from Three.js renderFrame() via ref — zero 60Hz React re-renders!
 * Every bubble faces the user flat-on with razor-sharp HTML typography and a tapered SVG pointer
 * aimed sharply right at the exact projected 3D structural coordinate from ANY 360° camera angle.
 */
const CalloutOverlay = forwardRef<CalloutOverlayHandle, CalloutOverlayProps>(
  function CalloutOverlay({ callouts, visible }, ref) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    const bubbleRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
    const wedgeRefs = useRef<Map<string, SVGPolygonElement | null>>(new Map());
    const ringRefs = useRef<Map<string, SVGCircleElement | null>>(new Map());
    const dotRefs = useRef<Map<string, SVGCircleElement | null>>(new Map());
    const [selectedId, setSelectedId] = useState<string | null>(null);

    useImperativeHandle(ref, () => ({
      hideAll() {
        if (rootRef.current) {
          rootRef.current.style.opacity = '0';
          rootRef.current.style.pointerEvents = 'none';
        }
      },
      update(items, globalOpacity) {
        const root = rootRef.current;
        if (!root) return;

        root.style.opacity = String(globalOpacity);
        root.style.pointerEvents = globalOpacity > 0.25 ? 'none' : 'none';

        for (const item of items) {
          const bubbleEl = bubbleRefs.current.get(item.id);
          const wedgeEl = wedgeRefs.current.get(item.id);
          const ringEl = ringRefs.current.get(item.id);
          const dotEl = dotRefs.current.get(item.id);

          if (!item.visible || globalOpacity <= 0.02) {
            if (bubbleEl) bubbleEl.style.opacity = '0';
            if (wedgeEl) wedgeEl.style.opacity = '0';
            if (ringEl) ringEl.style.opacity = '0';
            if (dotEl) dotEl.style.opacity = '0';
            continue;
          }

          if (bubbleEl) {
            bubbleEl.style.opacity = String(item.opacity);
            bubbleEl.style.pointerEvents = globalOpacity > 0.5 ? 'auto' : 'none';
            // Anchor horizontally to inner edge facing the 3D model, centered vertically
            const tx = item.side === 'left' ? '-100%' : '0%';
            bubbleEl.style.transform = `translate3d(${item.bubbleX.toFixed(1)}px, ${item.bubbleY.toFixed(1)}px, 0) translate(${tx}, -50%)`;
          }

          // Sharp triangular speech-bubble tail pointing directly from bubble edge -> exact 3D anchor!
          if (wedgeEl) {
            const baseSpread = 8;
            const bx = item.bubbleX;
            const by = item.bubbleY;
            const ax = item.anchorX;
            const ay = item.anchorY;
            // Slight overlap (2px) inside bubble border so seam is completely airtight
            const seamX = item.side === 'left' ? bx - 2 : bx + 2;
            wedgeEl.setAttribute(
              'points',
              `${seamX.toFixed(1)},${(by - baseSpread).toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)} ${seamX.toFixed(1)},${(by + baseSpread).toFixed(1)}`,
            );
            wedgeEl.style.opacity = String(item.opacity * 0.96);
          }

          if (ringEl) {
            ringEl.setAttribute('cx', item.anchorX.toFixed(1));
            ringEl.setAttribute('cy', item.anchorY.toFixed(1));
            ringEl.style.opacity = String(item.opacity);
          }
          if (dotEl) {
            dotEl.setAttribute('cx', item.anchorX.toFixed(1));
            dotEl.setAttribute('cy', item.anchorY.toFixed(1));
            dotEl.style.opacity = String(item.opacity);
          }
        }
      },
    }));

    if (!visible) return null;

    return (
      <div
        ref={rootRef}
        data-testid="callout-overlay"
        className="fixed inset-0 z-30 pointer-events-none"
        style={{ opacity: 0 }}
        aria-label="Anotasi struktur model 3D"
      >
        {/* Sharp SVG Speech-Bubble Tails & Exact Anchor Pins */}
        <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
          {callouts.map((c) => {
            const active = selectedId === c.id;
            return (
              <g key={c.id}>
                <polygon
                  ref={(el) => {
                    wedgeRefs.current.set(c.id, el);
                  }}
                  points="0,0 0,0 0,0"
                  fill={active ? '#EFF6FF' : '#FFFFFF'}
                  stroke={active ? '#1D4ED8' : '#94A3B8'}
                  strokeWidth={active ? '1.5' : '1.15'}
                  strokeLinejoin="round"
                  style={{ opacity: 0 }}
                />
                <circle
                  ref={(el) => {
                    ringRefs.current.set(c.id, el);
                  }}
                  cx="0"
                  cy="0"
                  r={active ? '7.5' : '6'}
                  fill="#FFFFFF"
                  stroke="#1D4ED8"
                  strokeWidth="1.5"
                  style={{ opacity: 0 }}
                />
                <circle
                  ref={(el) => {
                    dotRefs.current.set(c.id, el);
                  }}
                  cx="0"
                  cy="0"
                  r={active ? '3.5' : '2.8'}
                  fill="#1D4ED8"
                  style={{ opacity: 0 }}
                />
              </g>
            );
          })}
        </svg>

        {/* Billboarded Always-Readable Speech Bubbles (solid opaque white — no backdrop-filter over WebGL!) */}
        {callouts.map((c) => {
          const active = selectedId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              ref={(el) => {
                bubbleRefs.current.set(c.id, el);
              }}
              onClick={() => setSelectedId((prev) => (prev === c.id ? null : c.id))}
              aria-expanded={active}
              data-testid={`callout-${c.id}`}
              className={`absolute top-0 left-0 text-left rounded-lg border px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 max-w-[162px] sm:max-w-[238px] shadow-[0_8px_24px_rgba(15,23,42,0.14)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                active
                  ? 'bg-blue-50 border-blue-700'
                  : 'bg-white border-neutral-300 hover:border-blue-600'
              }`}
              style={{
                opacity: 0,
                willChange: 'transform, opacity',
              }}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold text-blue-700 tabular-nums shrink-0">
                  {c.index}
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-neutral-900 leading-tight">
                  {c.title}
                </span>
              </div>
              <p
                className={`mt-1 text-[11px] leading-[1.45] text-neutral-600 ${
                  active ? 'block' : 'hidden sm:block'
                }`}
              >
                {c.description}
              </p>
            </button>
          );
        })}
      </div>
    );
  },
);

export default CalloutOverlay;
