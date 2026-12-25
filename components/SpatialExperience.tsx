'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import {
  SPECIMENS,
  getSpecimenById,
  type MaterialFinishId,
  type SpecimenId,
} from '@/lib/specimens';
import { checkHingedDoorClearance, type BoardPhase } from '@/lib/physics';
import SpatialCanvas, {
  type CameraPreset,
  type SpatialController,
} from './SpatialCanvas';
import SpecimenSection from './SpecimenSection';
import ExpandedDock from './ExpandedDock';
import CalloutOverlay, { type CalloutOverlayHandle } from './CalloutOverlay';

export default function SpatialExperience() {
  const controllerRef = useRef<SpatialController | null>(null);
  const calloutRef = useRef<CalloutOverlayHandle | null>(null);
  const [activeId, setActiveId] = useState<SpecimenId | null>(null);
  const [phase, setPhase] = useState<BoardPhase>('idle_2d');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showCallouts, setShowCallouts] = useState(true);
  const [finishes, setFinishes] = useState<Record<SpecimenId, MaterialFinishId>>({
    monolit: SPECIMENS[0].defaultFinish,
    gerbang: SPECIMENS[1].defaultFinish,
    menara: SPECIMENS[2].defaultFinish,
  });

  // Lock page scroll while in expanded 3D physics stage
  useEffect(() => {
    const locked = phase !== 'idle_2d';
    document.body.style.overflow = locked ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [phase]);

  const handleControllerReady = useCallback((ctrl: SpatialController) => {
    controllerRef.current = ctrl;
  }, []);

  const handlePhaseChange = useCallback(
    (nextPhase: BoardPhase, nextActive: SpecimenId | null) => {
      setPhase(nextPhase);
      setActiveId(nextActive);
    },
    [],
  );

  const handleRegisterAperture = useCallback(
    (id: SpecimenId, el: HTMLDivElement | null) => {
      controllerRef.current?.registerAperture(id, el);
    },
    [],
  );

  const handleRotate = useCallback((id: SpecimenId, deltaYaw: number) => {
    controllerRef.current?.rotateSpecimen(id, deltaYaw);
  }, []);

  const handleResetOrbit = useCallback((id: SpecimenId) => {
    controllerRef.current?.resetSpecimenOrbit(id);
  }, []);

  const handleExpand = useCallback((id: SpecimenId) => {
    setCameraPreset('isometric');
    setActiveId(id);
    controllerRef.current?.expandSpecimen(id);
  }, []);

  const handleMinimize = useCallback(() => {
    controllerRef.current?.minimize();
  }, []);

  const handleDropAgain = useCallback(() => {
    controllerRef.current?.dropAgain();
  }, []);

  const handleChangeFinish = useCallback(
    (id: SpecimenId, finish: MaterialFinishId) => {
      setFinishes((prev) => ({ ...prev, [id]: finish }));
      controllerRef.current?.setFinish(id, finish);
    },
    [],
  );

  const handleChangeCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  }, []);

  const activeSpec = activeId ? getSpecimenById(activeId) : SPECIMENS[0];

  return (
    <div className="min-h-screen bg-[#F1F2F4] text-neutral-900 overflow-x-clip">
      {/* Persistent single WebGL canvas: scissor-clipped in 2D mode, full-viewport during drop physics */}
      <SpatialCanvas
        activeId={activeId}
        finishes={finishes}
        soundEnabled={soundEnabled}
        showCallouts={showCallouts}
        calloutRef={calloutRef}
        onPhaseChange={handlePhaseChange}
        onControllerReady={handleControllerReady}
      />

      {/* Crisp 3D-tracked speech-bubble annotations aimed sharply at each model structure */}
      <CalloutOverlay
        ref={calloutRef}
        callouts={activeSpec.callouts}
        visible={phase !== 'idle_2d'}
      />

      {/* Strict 3-zone Top Bar Contract — instant visibility switch (no fade cooldown) */}
      <header
        className={`sticky top-0 z-30 bg-[#F1F2F4]/95 border-b border-neutral-200 ${
          phase !== 'idle_2d' ? 'invisible pointer-events-none' : 'visible'
        }`}
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#koleksi"
            className="font-display text-lg font-bold tracking-[-0.02em] text-neutral-900 whitespace-nowrap shrink-0"
          >
            Papan &amp; Balok
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600"
          >
            <a
              href="#koleksi"
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
            >
              Koleksi
            </a>
            <a
              href="#mekanisme"
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
            >
              Mekanisme
            </a>
            <a
              href="#dimensi"
              className="hover:text-neutral-900 transition-colors whitespace-nowrap shrink-0"
            >
              Dimensi
            </a>
          </nav>

          <button
            type="button"
            onClick={() => handleExpand('monolit')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-neutral-900 rounded-md hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Perbesar Balok</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable 2D Editorial Content */}
      <main
        className={`relative z-10 max-w-[1200px] mx-auto px-5 sm:px-8 ${
          phase !== 'idle_2d' ? 'invisible pointer-events-none' : 'visible'
        }`}
      >
        <section id="koleksi" aria-label="Koleksi balok 3D dalam bidang 2D">
          {SPECIMENS.map((spec, idx) => (
            <SpecimenSection
              key={spec.id}
              spec={spec}
              finishId={finishes[spec.id]}
              isHero={idx === 0}
              isExpanded={phase !== 'idle_2d' && activeId === spec.id}
              onRegisterAperture={handleRegisterAperture}
              onRotate={handleRotate}
              onResetOrbit={handleResetOrbit}
              onExpand={handleExpand}
              onChangeFinish={handleChangeFinish}
            />
          ))}
        </section>

        {/* Mechanism walkthrough section (clean editorial whitespace, no nested card soup) */}
        <section
          id="mekanisme"
          className="py-16 lg:py-24 border-t border-neutral-200"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-mono text-neutral-500">Cara Kerja</p>
            <h2 className="mt-2 font-display text-[clamp(1.75rem,2.6vw,2.35rem)] font-bold tracking-[-0.02em] text-neutral-900 [text-wrap:balance]">
              Transisi fisik dari bidang datar ke ruang tiga dimensi
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
            <div className="pt-5 border-t border-neutral-300">
              <p className="text-xs font-mono text-blue-700 tabular-nums">01.</p>
              <h3 className="mt-2 text-base font-semibold text-neutral-900">
                Jendela Bersih Tanpa Penghalang
              </h3>
              <p className="mt-2 text-sm leading-[1.65] text-neutral-600">
                Di mode 2D, area pratinjau hanya menampilkan balok 3D yang bisa diputar
                bebas. Seluruh halaman web di sekelilingnya berperan sebagai bidang
                papan datar yang siap dijatuhkan.
              </p>
            </div>

            <div className="pt-5 border-t border-neutral-300">
              <p className="text-xs font-mono text-blue-700 tabular-nums">02.</p>
              <h3 className="mt-2 text-base font-semibold text-neutral-900">
                Halaman Rebah &amp; Tembus 3D
              </h3>
              <p className="mt-2 text-sm leading-[1.65] text-neutral-600">
                Saat Perbesar ditekan, seluruh tampilan 2D langsung terlipat jatuh ke
                belakang berengsel di tepi bawah layar sementara kamera bergerak mulus
                memperlihatkan balok 3D menembus keluar dari jendela kartu.
              </p>
            </div>

            <div className="pt-5 border-t border-neutral-300">
              <p className="text-xs font-mono text-blue-700 tabular-nums">03.</p>
              <h3 className="mt-2 text-base font-semibold text-neutral-900">
                Bangkit Mulus ke 2D
              </h3>
              <p className="mt-2 text-sm leading-[1.65] text-neutral-600">
                Kapan pun tombol Kecilkan ditekan—bahkan di tengah jatuhan—seluruh
                halaman segera berputar balik tegak lurus dan kembali menjadi
                antarmuka HTML tajam tanpa jeda.
              </p>
            </div>
          </div>
        </section>

        {/* Precision dimensions reference table */}
        <section
          id="dimensi"
          className="py-16 lg:py-24 border-t border-neutral-200"
        >
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-neutral-500">Spesifikasi</p>
              <h2 className="mt-2 font-display text-[clamp(1.65rem,2.4vw,2.1rem)] font-bold tracking-[-0.02em] text-neutral-900">
                Rasio balok dan lintasan ayunan lubang
              </h2>
            </div>
            <p className="text-sm text-neutral-600 max-w-md">
              Seluruh tepi atas lubang dihitung dengan lintasan busur engsel bawah
              agar selalu meluncur bersih melewati sudut tertinggi balok 3D.
            </p>
          </div>

          <div className="mt-8 overflow-x-auto bg-white border border-neutral-200 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs text-neutral-500">
                  <th className="py-3.5 px-5 font-medium">Spesimen</th>
                  <th className="py-3.5 px-5 font-medium">Dimensi Model</th>
                  <th className="py-3.5 px-5 font-medium">Ukuran Papan</th>
                  <th className="py-3.5 px-5 font-medium">Bukaan Lubang</th>
                  <th className="py-3.5 px-5 font-medium text-right">Celah Atas Busur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {SPECIMENS.map((spec) => {
                  const clr = checkHingedDoorClearance(spec);
                  return (
                    <tr key={spec.id} className="hover:bg-neutral-50 transition-colors">
                      <td className="py-4 px-5 font-medium text-neutral-900">
                        <span className="font-mono text-xs text-neutral-400 mr-2 tabular-nums">
                          {spec.indexLabel}
                        </span>
                        {spec.title}
                      </td>
                      <td className="py-4 px-5 font-mono text-[13px] text-neutral-700 tabular-nums">
                        {spec.dimensionsLabel}
                      </td>
                      <td className="py-4 px-5 font-mono text-[13px] text-neutral-700 tabular-nums">
                        {spec.boardWidth.toFixed(1).replace('.', ',')} ×{' '}
                        {spec.boardHeight.toFixed(1).replace('.', ',')} ×{' '}
                        {(spec.boardThickness * 100).toFixed(0)} cm
                      </td>
                      <td className="py-4 px-5 font-mono text-[13px] text-neutral-700 tabular-nums">
                        {spec.holeWidth.toFixed(2).replace('.', ',')} ×{' '}
                        {spec.holeDepth.toFixed(2).replace('.', ',')} m
                      </td>
                      <td className="py-4 px-5 font-mono text-[13px] text-blue-700 font-medium text-right tabular-nums">
                        +{(clr.topCornerMargin * 100).toFixed(0)} cm
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Quiet minimal footer */}
      <footer
        className={`border-t border-neutral-200 ${
          phase !== 'idle_2d' ? 'invisible pointer-events-none' : 'visible'
        }`}
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-neutral-500">
          <p className="font-medium text-neutral-700">Papan &amp; Balok</p>
          <p>Visualisasi spasial 2D dan 3D interaktif dengan fisika papan berlubang.</p>
        </div>
      </footer>

      {/* Expanded 3D Control Dock */}
      <ExpandedDock
        spec={activeSpec}
        phase={phase}
        finishId={finishes[activeSpec.id]}
        cameraPreset={cameraPreset}
        soundEnabled={soundEnabled}
        showCallouts={showCallouts}
        onToggleCallouts={() => setShowCallouts((v) => !v)}
        onChangeFinish={(f) => handleChangeFinish(activeSpec.id, f)}
        onChangeCamera={handleChangeCamera}
        onDropAgain={handleDropAgain}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onMinimize={handleMinimize}
      />
    </div>
  );
}
