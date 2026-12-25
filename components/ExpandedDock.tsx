'use client';

import { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  Minimize2,
  Tag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FINISH_LIST,
  type MaterialFinishId,
  type SpecimenSpec,
} from '@/lib/specimens';
import type { BoardPhase } from '@/lib/physics';
import type { CameraPreset } from './SpatialCanvas';

interface ExpandedDockProps {
  spec: SpecimenSpec;
  phase: BoardPhase;
  finishId: MaterialFinishId;
  cameraPreset: CameraPreset;
  soundEnabled: boolean;
  showCallouts: boolean;
  onToggleCallouts: () => void;
  onChangeFinish: (finish: MaterialFinishId) => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onDropAgain: () => void;
  onToggleSound: () => void;
  onMinimize: () => void;
}

const PHASE_COPY: Record<BoardPhase, string> = {
  idle_2d: 'Mode 2D · Halaman Aktif',
  falling: 'Halaman 2D rebah ke belakang menembus balok…',
  settled_3d: 'Rebah di lantai · Seret untuk putar 360°',
  rising: 'Halaman 2D bangkit kembali tegak…',
};

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'isometric', label: 'Isometrik' },
  { id: 'side', label: 'Samping' },
  { id: 'top', label: 'Atas' },
];

export default function ExpandedDock({
  spec,
  phase,
  finishId,
  cameraPreset,
  soundEnabled,
  showCallouts,
  onToggleCallouts,
  onChangeFinish,
  onChangeCamera,
  onDropAgain,
  onToggleSound,
  onMinimize,
}: ExpandedDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  // Keyboard shortcuts: Esc to minimize, R to re-drop, H to collapse/expand controls, L to toggle callouts
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onMinimize();
      } else if (e.key.toLowerCase() === 'r') {
        onDropAgain();
      } else if (e.key.toLowerCase() === 'h') {
        setCollapsed((v) => !v);
      } else if (e.key.toLowerCase() === 'l') {
        onToggleCallouts();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onMinimize, onDropAgain, onToggleCallouts]);

  const isVisible = phase !== 'idle_2d';
  if (!isVisible) return null;

  return (
    <>
      {/* Minimal top HUD bar — single flex row prevents overlap on narrow mobile screens */}
      <div className="fixed top-3 left-3 right-3 sm:top-6 sm:left-6 sm:right-6 z-40 flex items-start justify-between gap-3 pointer-events-none">
        <div className="pointer-events-auto bg-white/95 border border-neutral-200 rounded-lg px-3.5 py-2 sm:px-4 sm:py-2.5 shadow-[0_4px_16px_rgba(17,24,39,0.08)] min-w-0">
          <p className="text-[11px] sm:text-xs font-mono text-neutral-500 tabular-nums truncate">
            Spesimen {spec.indexLabel} · {spec.dimensionsLabel}
          </p>
          <p className="text-sm font-semibold text-neutral-900 truncate">{spec.title}</p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-blue-700 font-medium truncate" aria-live="polite">
            {PHASE_COPY[phase]}
          </p>
        </div>

        <button
          type="button"
          onClick={onMinimize}
          className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 shadow-[0_4px_16px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        >
          <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Kecilkan ke 2D</span>
          <span className="sm:hidden">Kecilkan</span>
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock (zero side-panel occlusion, no backdrop-filter) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(920px,94vw)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 mb-1.5 text-xs font-medium text-neutral-700 bg-white/95 border border-neutral-200 rounded-md shadow-sm hover:text-neutral-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tampilkan Kontrol</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sembunyikan Kontrol</span>
            </>
          )}
        </button>

        <div
          className={`pointer-events-auto w-full bg-white/95 border border-neutral-200 rounded-xl shadow-[0_10px_32px_rgba(17,24,39,0.12)] px-4 py-3 transition-all duration-200 ${
            collapsed
              ? 'opacity-0 translate-y-6 pointer-events-none'
              : 'opacity-100 translate-y-0'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Material Finishes */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-neutral-500 mr-1 hidden sm:inline">
                Material
              </span>
              {FINISH_LIST.map((f) => {
                const selected = f.id === finishId;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeFinish(f.id)}
                    aria-label={`Material ${f.label}`}
                    aria-pressed={selected}
                    title={f.label}
                    className={`w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                      selected
                        ? 'border-blue-700 ring-1 ring-blue-700 scale-105'
                        : 'border-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm border border-black/15"
                      style={{ backgroundColor: f.swatch }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Camera Angle Presets */}
            <div className="flex items-center gap-1 p-0.5 bg-neutral-100 rounded-md border border-neutral-200">
              {CAMERA_OPTIONS.map((cam) => {
                const active = cam.id === cameraPreset;
                return (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onChangeCamera(cam.id)}
                    aria-pressed={active}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                      active
                        ? 'bg-white text-neutral-900 shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {cam.label}
                  </button>
                );
              })}
            </div>

            {/* Re-drop Physics + Callout Label Toggle + Sound Toggle */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleCallouts}
                aria-pressed={showCallouts}
                title="Tampilkan atau sembunyikan label struktur (L)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  showCallouts
                    ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800'
                    : 'bg-white text-neutral-700 border-neutral-300 hover:border-neutral-500'
                }`}
              >
                <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Label</span>
              </button>

              <button
                type="button"
                onClick={onDropAgain}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-900 bg-neutral-100 border border-neutral-300 rounded-md hover:bg-neutral-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Jatuhkan Ulang</span>
              </button>

              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Matikan suara benturan' : 'Nyalakan suara benturan'}
                aria-pressed={soundEnabled}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-neutral-300 bg-white text-neutral-700 hover:text-neutral-900 hover:border-neutral-500 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
