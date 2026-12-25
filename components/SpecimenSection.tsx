'use client';

import { useEffect, useRef, useState } from 'react';
import { Maximize2, RotateCcw } from 'lucide-react';
import {
  FINISH_LIST,
  type MaterialFinishId,
  type SpecimenSpec,
} from '@/lib/specimens';

interface SpecimenSectionProps {
  spec: SpecimenSpec;
  finishId: MaterialFinishId;
  isHero?: boolean;
  isExpanded: boolean;
  onRegisterAperture: (id: SpecimenSpec['id'], el: HTMLDivElement | null) => void;
  onRotate: (id: SpecimenSpec['id'], deltaYaw: number) => void;
  onResetOrbit: (id: SpecimenSpec['id']) => void;
  onExpand: (id: SpecimenSpec['id']) => void;
  onChangeFinish: (id: SpecimenSpec['id'], finish: MaterialFinishId) => void;
}

export default function SpecimenSection({
  spec,
  finishId,
  isHero = false,
  isExpanded,
  onRegisterAperture,
  onRotate,
  onResetOrbit,
  onExpand,
  onChangeFinish,
}: SpecimenSectionProps) {
  const apertureRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    onRegisterAperture(spec.id, apertureRef.current);
    return () => onRegisterAperture(spec.id, null);
  }, [spec.id, onRegisterAperture]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    dragStateRef.current = { active: true, x: e.clientX, y: e.clientY };
    setHasInteracted(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.x;
    dragStateRef.current.x = e.clientX;
    dragStateRef.current.y = e.clientY;
    onRotate(spec.id, dx * 0.012);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = 0.18;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHasInteracted(true);
      onRotate(spec.id, -step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHasInteracted(true);
      onRotate(spec.id, step);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onExpand(spec.id);
    }
  }

  const reverseLayout = spec.indexLabel === '02';

  return (
    <article
      id={`spesimen-${spec.id}`}
      className={`${
        isHero ? 'pt-6 pb-14 lg:pt-8 lg:pb-16' : 'py-16 lg:py-24 border-t border-neutral-200'
      }`}
    >
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch ${
          reverseLayout ? 'lg:flex-row-reverse' : ''
        }`}
      >
        {/* Editorial copy column */}
        <div
          className={`flex flex-col justify-between lg:col-span-5 ${
            reverseLayout ? 'lg:order-2' : 'lg:order-1'
          }`}
        >
          <div>
            <p className="text-xs font-mono text-neutral-500 tabular-nums tracking-wide">
              Spesimen {spec.indexLabel} · {spec.dimensionsLabel}
            </p>

            {isHero ? (
              <h1 className="mt-3 font-display text-[clamp(2.25rem,3.8vw,3.4rem)] font-bold leading-[1.08] tracking-[-0.025em] text-neutral-900 [text-wrap:balance]">
                Seluruh halaman 2D ini adalah papan berengsel
              </h1>
            ) : (
              <h2 className="mt-3 font-display text-[clamp(1.75rem,2.6vw,2.35rem)] font-bold leading-[1.14] tracking-[-0.02em] text-neutral-900 [text-wrap:balance]">
                {spec.title}
              </h2>
            )}

            <p className="mt-4 text-[15px] leading-[1.68] text-neutral-600 max-w-[46ch]">
              {spec.description}
            </p>

            <div className="mt-6 pt-5 border-t border-neutral-200 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-neutral-500">Material</p>
                <p className="mt-1 font-medium text-neutral-900">{spec.materialNote}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">Bukaan Lubang</p>
                <p className="mt-1 font-mono text-[13px] font-medium text-neutral-900 tabular-nums">
                  {spec.holeWidth.toFixed(2).replace('.', ',')} ×{' '}
                  {spec.holeDepth.toFixed(2).replace('.', ',')} m
                </p>
              </div>
            </div>
          </div>

          {/* Primary interactive controls */}
          <div className="mt-8 space-y-5">
            <div>
              <p className="text-xs text-neutral-500 mb-2">Pilihan Material</p>
              <div className="grid grid-cols-2 gap-2 max-w-[340px]">
                {FINISH_LIST.map((finish) => {
                  const selected = finish.id === finishId;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => onChangeFinish(spec.id, finish.id)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${
                        selected
                          ? 'bg-neutral-900 text-white border-neutral-900'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-500'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-black/15 shrink-0"
                        style={{ backgroundColor: finish.swatch }}
                        aria-hidden="true"
                      />
                      <span>{finish.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onExpand(spec.id)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
                <span>Perbesar {spec.title}</span>
              </button>

              <button
                type="button"
                onClick={() => onResetOrbit(spec.id)}
                aria-label={`Atur ulang sudut putar ${spec.title}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-md hover:border-neutral-500 hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Atur Ulang</span>
              </button>
            </div>
          </div>
        </div>

        {/* Crisp 2D board framing the real live 3D block inside its cutout aperture ("bolongan") */}
        <div
          className={`lg:col-span-7 flex flex-col ${
            reverseLayout ? 'lg:order-1' : 'lg:order-2'
          }`}
        >
          <div className="relative bg-white border border-neutral-200 rounded-lg p-5 sm:p-6 flex flex-col flex-1 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            {/* Editorial top plate header matching the 3D falling board faceplate */}
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4 pb-3 border-b border-neutral-200">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {spec.indexLabel} · {spec.title}
                </p>
                <p className="text-sm font-medium text-neutral-800">
                  {spec.subtitle}
                </p>
              </div>
              <span className="text-xs font-mono text-blue-700 whitespace-nowrap shrink-0 tabular-nums">
                {spec.boardTagline}
              </span>
            </div>

            {/* Interactive Empty Aperture displaying ONLY the clean spinning 3D block (no miniature board inside!) */}
            <div
              ref={apertureRef}
              role="application"
              tabIndex={0}
              aria-label={`Jendela model 3D ${spec.title}. Seret horizontal untuk memutar balok.`}
              data-testid={`aperture-${spec.id}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleKeyDown}
              className="relative mt-4 flex-1 min-h-[340px] sm:min-h-[420px] lg:min-h-[500px] rounded-md border border-neutral-200/90 bg-[#E7E9EE] select-none touch-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(17,24,39,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,24,39,0.04) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            {/* Footer details */}
            <div className="mt-4 pt-3 border-t border-neutral-200 flex items-center justify-between gap-4 text-xs text-neutral-500">
              <span className="tabular-nums truncate">
                {spec.boardDetails[0]} · {spec.boardDetails[1]}
              </span>
              <span className="font-medium text-neutral-700 whitespace-nowrap shrink-0">
                {hasInteracted ? 'Sudut balok diperbarui' : 'Seret untuk memutar balok'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
