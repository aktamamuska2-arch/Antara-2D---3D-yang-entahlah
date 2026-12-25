'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  MATERIAL_FINISHES,
  SPECIMENS,
  getSpecimenById,
  type MaterialFinishId,
  type SpecimenId,
} from '@/lib/specimens';
import {
  createBoardBackTexture,
  createBoardFaceTexture,
  createContactShadowTexture,
  createMicroGrainTexture,
  createStudioFloorTexture,
} from '@/lib/textures';
import {
  buildSpecimenRig,
  buildViewportDoorRig,
  type SpecimenRig,
  type ViewportDoorRig,
} from '@/lib/geometry';
import {
  VIEWPORT_BOARD_H,
  computeViewportBoardLayout,
  createInitialDoorState,
  isDoorAnimating,
  stepDoorPhysics,
  triggerDoorFall,
  triggerDoorRise,
  type BoardPhase,
  type DoorPhysicsState,
  type ViewportBoardLayout,
} from '@/lib/physics';
import { captureViewportBoardCanvas } from '@/lib/pageSnapshot';
import { spatialAudio } from '@/lib/sound';
import type { CalloutOverlayHandle, ProjectedCalloutItem } from './CalloutOverlay';

export type CameraPreset = 'isometric' | 'side' | 'top';

export interface SpatialController {
  rotateSpecimen: (id: SpecimenId, deltaYaw: number) => void;
  resetSpecimenOrbit: (id: SpecimenId) => void;
  expandSpecimen: (id: SpecimenId) => void;
  dropAgain: () => void;
  minimize: () => void;
  setFinish: (id: SpecimenId, finish: MaterialFinishId) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  registerAperture: (id: SpecimenId, el: HTMLDivElement | null) => void;
}

interface SpatialCanvasProps {
  activeId: SpecimenId | null;
  finishes: Record<SpecimenId, MaterialFinishId>;
  soundEnabled: boolean;
  showCallouts: boolean;
  calloutRef: React.RefObject<CalloutOverlayHandle | null>;
  onPhaseChange: (phase: BoardPhase, activeId: SpecimenId | null) => void;
  onControllerReady: (ctrl: SpatialController) => void;
}

interface CameraPose {
  theta: number;
  phi: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const STAGE_FOV_DEG = 34;

const CAMERA_PRESETS: Record<CameraPreset, { theta: number; phi: number; radius: number; targetY: number }> = {
  isometric: {
    theta: 0.56,
    phi: 0.94,
    radius: 12.6,
    targetY: 0.85,
  },
  side: {
    theta: 1.48,
    phi: 1.24,
    radius: 10.6,
    targetY: 0.9,
  },
  top: {
    theta: 0.08,
    phi: 0.36,
    radius: 12.4,
    targetY: 0.5,
  },
};

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();
const _secondaryColor = new THREE.Color();
const _accentColor = new THREE.Color();
const _projVec = new THREE.Vector3();
const _centerVec = new THREE.Vector3();

export default function SpatialCanvas({
  activeId,
  finishes,
  soundEnabled,
  showCallouts,
  calloutRef,
  onPhaseChange,
  onControllerReady,
}: SpatialCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const onPhaseChangeRef = useRef(onPhaseChange);
  const onControllerReadyRef = useRef(onControllerReady);
  const finishesRef = useRef(finishes);
  const showCalloutsRef = useRef(showCallouts);
  const calloutOverlayRef = useRef(calloutRef);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
  }, [onPhaseChange]);

  useEffect(() => {
    onControllerReadyRef.current = onControllerReady;
  }, [onControllerReady]);

  useEffect(() => {
    finishesRef.current = finishes;
  }, [finishes]);

  useEffect(() => {
    showCalloutsRef.current = showCallouts;
    requestRenderRef.current?.();
  }, [showCallouts]);

  useEffect(() => {
    calloutOverlayRef.current = calloutRef;
  }, [calloutRef]);

  useEffect(() => {
    spatialAudio.enabled = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Detect software WebGL strictly from renderer string
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.autoClear = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'spatial-webgl-canvas');
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

    // 2. Scene, Studio Environment & Warm/Cool Lighting Rig
    const scene = new THREE.Scene();
    const studioBgHex = 0xdde1e7;
    const studioBgColor = new THREE.Color(studioBgHex);
    scene.fog = new THREE.Fog(studioBgHex, 20, 48);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0xbec2c8, 0.92);
    hemiLight.position.set(0, 14, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 1.5);
    keyLight.position.set(7.5, 13, 8.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    const d = 8.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdce8fa, 0.72);
    fillLight.position.set(-8, 6, -3);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.68);
    rimLight.position.set(-3, 8, -10);
    scene.add(rimLight);

    // 3. Cameras
    const cardCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 35);
    const stageCamera = new THREE.PerspectiveCamera(STAGE_FOV_DEG, 1, 0.1, 75);

    // 4. Lightweight Procedural Textures (instant startup!)
    const stoneBump = createMicroGrainTexture(128, 'stone');
    const brushedBump = createMicroGrainTexture(128, 'brushed');
    const floorTex = createStudioFloorTexture(512);
    floorTex.anisotropy = maxAnisotropy;
    const contactShadowTex = createContactShadowTexture(128);

    // 5. Studio Floor & Contact Grounding
    const floorGeo = new THREE.PlaneGeometry(58, 58);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const studioFloor = new THREE.Mesh(floorGeo, floorMat);
    studioFloor.position.set(0, 0, -3);
    studioFloor.receiveShadow = true;
    studioFloor.visible = false;
    scene.add(studioFloor);

    const contactGeo = new THREE.PlaneGeometry(3.0, 3.0);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = 0.014;
    scene.add(contactShadow);

    const boardShadowGeo = new THREE.PlaneGeometry(1.0, 1.0);
    boardShadowGeo.rotateX(-Math.PI / 2);
    const boardShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.24,
    });
    const boardDropShadow = new THREE.Mesh(boardShadowGeo, boardShadowMat);
    boardDropShadow.position.y = 0.006;
    boardDropShadow.visible = false;
    scene.add(boardDropShadow);

    // 6. Impact Dust Puff InstancedMesh around the fallen full-viewport 2D webpage
    const DUST_COUNT = 28;
    const dustGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const dustMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, DUST_COUNT);
    dustMesh.frustumCulled = false;
    dustMesh.visible = false;
    scene.add(dustMesh);

    const dustPool: DustParticle[] = Array.from({ length: DUST_COUNT }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.55,
      scale: 0,
    }));

    function spawnDustBurst(boardW: number, boardH: number, strength: number) {
      dustMesh.visible = true;
      for (let i = 0; i < DUST_COUNT; i++) {
        const p = dustPool[i];
        const edge = i % 3;
        const along = ((Math.floor(i / 3) + 0.5) / (DUST_COUNT / 3) - 0.5) * 0.94;
        if (edge === 0) {
          p.x = along * boardW;
          p.z = -boardH;
          p.vz = -(1.2 + Math.random() * 2.0 * strength);
          p.vx = (Math.random() - 0.5) * 0.9;
        } else if (edge === 1) {
          p.x = -boardW / 2;
          p.z = -(0.5 + (along + 0.5) * (boardH - 0.7));
          p.vx = -(1.0 + Math.random() * 1.6 * strength);
          p.vz = (Math.random() - 0.5) * 0.6;
        } else {
          p.x = boardW / 2;
          p.z = -(0.5 + (along + 0.5) * (boardH - 0.7));
          p.vx = 1.0 + Math.random() * 1.6 * strength;
          p.vz = (Math.random() - 0.5) * 0.6;
        }
        p.y = 0.06;
        p.vy = 0.45 + Math.random() * 0.9 * strength;
        p.life = 0;
        p.maxLife = 0.48 + Math.random() * 0.35;
        p.scale = 0.7 + Math.random() * 0.95 * strength;
        p.active = true;
      }
    }

    function updateDust(dt: number): boolean {
      let anyActive = false;
      for (let i = 0; i < DUST_COUNT; i++) {
        const p = dustPool[i];
        if (!p.active) {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          dustMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          _dummy.position.set(0, -10, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          dustMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyActive = true;
        const progress = p.life / p.maxLife;
        p.vx *= Math.exp(-3.4 * dt);
        p.vz *= Math.exp(-3.4 * dt);
        p.vy -= 1.2 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.03, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const s = p.scale * (1 - progress * progress) * (0.7 + progress * 0.9);
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.scale.set(s * 1.45, s * 0.5, s * 1.45);
        _dummy.updateMatrix();
        dustMesh.setMatrixAt(i, _dummy.matrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;
      if (!anyActive) dustMesh.visible = false;
      return anyActive;
    }

    // 7. Build ONLY the clean 3D specimen blocks (NO mini boards inside 2D cards!)
    const rigs = new Map<SpecimenId, SpecimenRig>();
    const faceTextures: THREE.CanvasTexture[] = [];
    const backTextures: THREE.CanvasTexture[] = [];
    const apertureEls = new Map<SpecimenId, HTMLDivElement | null>();
    const blockYaws = new Map<SpecimenId, { cur: number; target: number }>();

    for (const spec of SPECIMENS) {
      const dummyFaceTex = createBoardFaceTexture(spec, maxAnisotropy);
      const backTex = createBoardBackTexture(spec, maxAnisotropy);
      faceTextures.push(dummyFaceTex);
      backTextures.push(backTex);

      const finish =
        MATERIAL_FINISHES[finishesRef.current[spec.id] ?? spec.defaultFinish];
      const rig = buildSpecimenRig(
        spec,
        finish,
        stoneBump,
        brushedBump,
        dummyFaceTex,
        backTex,
      );
      // Never show the miniature per-card board or hinges — the ENTIRE 2D website IS the board!
      rig.blockGroup.visible = false;
      rig.boardPivot.visible = false;
      rig.hingeBaseGroup.visible = false;
      scene.add(rig.blockGroup);
      rigs.set(spec.id, rig);

      blockYaws.set(spec.id, { cur: spec.defaultYaw, target: spec.defaultYaw });
    }

    // Dynamic full-viewport hinged door rig built right on "Perbesar" with live DOM snapshot
    let activeViewportDoor: ViewportDoorRig | null = null;
    let activeViewportTex: THREE.CanvasTexture | null = null;
    let activeLayout: ViewportBoardLayout | null = null;
    let blockStartLiftY = 0;
    let activeFrontPose: CameraPose = {
      theta: 0,
      phi: Math.PI / 2,
      radius: 9.8,
      targetX: 0,
      targetY: VIEWPORT_BOARD_H / 2,
      targetZ: 0.072,
    };

    function disposeViewportDoor() {
      if (activeViewportDoor) {
        scene.remove(activeViewportDoor.boardPivot);
        scene.remove(activeViewportDoor.hingeBaseGroup);
        activeViewportDoor.geometries.forEach((g) => g.dispose());
        activeViewportDoor.materials.forEach((m) => m.dispose());
        activeViewportDoor = null;
      }
      if (activeViewportTex) {
        activeViewportTex.dispose();
        activeViewportTex = null;
      }
    }

    // 8. Stage Physics & Camera State
    let stageActiveId: SpecimenId | null = null;
    let lastReportedPhase: BoardPhase = 'idle_2d';
    let lastReportedActive: SpecimenId | null = null;
    let door: DoorPhysicsState = createInitialDoorState();

    let userOrbiting = false;
    const camCur: CameraPose = { ...activeFrontPose };
    const camTarget: CameraPose = { ...activeFrontPose };
    let isDraggingStage = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    function computePresetPose(
      preset: CameraPreset,
      layout: ViewportBoardLayout,
    ): CameraPose {
      const p = CAMERA_PRESETS[preset];
      const isNarrow = viewportW < 640;
      // Orbit smoothly from the open side so the full fallen 2D page reads clearly in 3D space
      const sideSign = layout.blockCenterX > 0.25 ? -1 : 1;
      const presetTheta = preset === 'isometric' ? p.theta * sideSign : p.theta * sideSign;
      const distScale = isNarrow ? 0.9 : 1.0;
      return {
        theta: presetTheta,
        phi: p.phi,
        radius: p.radius * distScale,
        targetX: layout.blockCenterX * (isNarrow ? 1.0 : 0.72),
        targetY: p.targetY * layout.blockScale,
        targetZ: layout.blockCenterZ * 0.92,
      };
    }

    function reportStateIfChanged() {
      const effectiveActive = door.phase === 'idle_2d' ? null : stageActiveId;
      if (
        door.phase !== lastReportedPhase ||
        effectiveActive !== lastReportedActive
      ) {
        lastReportedPhase = door.phase;
        lastReportedActive = effectiveActive;
        if (typeof document !== 'undefined') {
          document.body.dataset.phase = door.phase;
          document.body.dataset.specimen = effectiveActive ?? '';
        }
        onPhaseChangeRef.current(door.phase, effectiveActive);
      }
      if (canvasWrapRef.current) {
        canvasWrapRef.current.style.pointerEvents =
          door.phase === 'idle_2d' ? 'none' : 'auto';
      }
    }

    function applyFinishImmediate(id: SpecimenId, finishId: MaterialFinishId) {
      const rig = rigs.get(id);
      if (!rig) return;
      const finish = MATERIAL_FINISHES[finishId];
      _targetColor.setHex(finish.primaryColor);
      _secondaryColor.setHex(finish.secondaryColor);
      _accentColor.setHex(finish.accentColor);

      rig.primaryMaterial.color.copy(_targetColor);
      rig.primaryMaterial.roughness = finish.primaryRoughness;
      rig.primaryMaterial.metalness = finish.primaryMetalness;
      rig.primaryMaterial.clearcoat = finish.id === 'cobalt' ? 0.55 : 0.08;

      rig.secondaryMaterial.color.copy(_secondaryColor);
      rig.accentMaterial.color.copy(_accentColor);
      rig.accentMaterial.roughness = finish.accentRoughness;
      rig.accentMaterial.metalness = finish.accentMetalness;
    }

    // 9. Viewport Sizing & Smooth On-Demand Rendering
    let viewportW = 1;
    let viewportH = 1;
    function resize() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      viewportW = w;
      viewportH = h;
      renderer.setSize(w, h, false);
      stageCamera.aspect = w / h;
      stageCamera.updateProjectionMatrix();
    }
    resize();

    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTickMs = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 16);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 16);
        }
      };
      frameId = window.setTimeout(poll, 4);
    }

    function smoothstep(t: number) {
      const x = Math.max(0, Math.min(1, t));
      return x * x * (3 - 2 * x);
    }

    function renderFrame(dt: number): boolean {
      let needsAnotherFrame = false;

      // Update block yaw spin smoothly for all specimens
      for (const spec of SPECIMENS) {
        const yaw = blockYaws.get(spec.id);
        if (!yaw) continue;
        const k = isSoftwareGl ? 22 : 14;
        yaw.cur += (yaw.target - yaw.cur) * (1 - Math.exp(-k * dt));
        if (Math.abs(yaw.target - yaw.cur) > 0.0015) {
          needsAnotherFrame = true;
        }
      }

      const isExpandedMode = stageActiveId !== null && door.phase !== 'idle_2d';

      if (isExpandedMode && stageActiveId && activeLayout && activeViewportDoor) {
        const spec = getSpecimenById(stageActiveId);
        const rig = rigs.get(stageActiveId);
        const yaw = blockYaws.get(stageActiveId);
        const layout = activeLayout;

        if (rig) {
          const prevPhase = door.phase;
          const step = stepDoorPhysics(door, spec, dt);
          door = step.next;

          if (step.floorHit) {
            spawnDustBurst(layout.boardWidth, layout.boardHeight, door.lastImpactStrength);
            spatialAudio.playFloorImpact(door.lastImpactStrength);
          }

          if (updateDust(dt)) {
            needsAnotherFrame = true;
          }

          // Smooth single-shot camera choreography between dead-on 2D webpage and 3/4 3D view!
          if (!userOrbiting && door.phase !== 'settled_3d') {
            const b = smoothstep(door.stageBlend);
            camCur.theta =
              activeFrontPose.theta + (camTarget.theta - activeFrontPose.theta) * b;
            camCur.phi =
              activeFrontPose.phi + (camTarget.phi - activeFrontPose.phi) * b;
            camCur.radius =
              activeFrontPose.radius + (camTarget.radius - activeFrontPose.radius) * b;
            camCur.targetX =
              activeFrontPose.targetX + (camTarget.targetX - activeFrontPose.targetX) * b;
            camCur.targetY =
              activeFrontPose.targetY + (camTarget.targetY - activeFrontPose.targetY) * b;
            camCur.targetZ =
              activeFrontPose.targetZ + (camTarget.targetZ - activeFrontPose.targetZ) * b;
          } else {
            const camLerp = 1 - Math.exp(-(isSoftwareGl ? 16 : 10) * dt);
            camCur.theta += (camTarget.theta - camCur.theta) * camLerp;
            camCur.phi += (camTarget.phi - camCur.phi) * camLerp;
            camCur.radius += (camTarget.radius - camCur.radius) * camLerp;
            camCur.targetX += (camTarget.targetX - camCur.targetX) * camLerp;
            camCur.targetY += (camTarget.targetY - camCur.targetY) * camLerp;
            camCur.targetZ += (camTarget.targetZ - camCur.targetZ) * camLerp;

            if (
              Math.abs(camTarget.theta - camCur.theta) > 0.002 ||
              Math.abs(camTarget.phi - camCur.phi) > 0.002 ||
              Math.abs(camTarget.radius - camCur.radius) > 0.01
            ) {
              needsAnotherFrame = true;
            }
          }

          if (door.phase === 'idle_2d' && prevPhase !== 'idle_2d') {
            rig.blockGroup.visible = false;
            studioFloor.visible = false;
            boardDropShadow.visible = false;
            disposeViewportDoor();
            activeLayout = null;
            stageActiveId = null;
            userOrbiting = false;
            reportStateIfChanged();
            needsAnotherFrame = true;
          } else {
            reportStateIfChanged();

            renderer.setScissorTest(false);
            renderer.setViewport(0, 0, viewportW, viewportH);
            renderer.setClearColor(studioBgColor, 1);
            renderer.clear(true, true, true);

            studioFloor.visible = true;
            boardDropShadow.visible = true;
            scene.fog = new THREE.Fog(studioBgHex, 20, 48);

            for (const [id, r] of rigs.entries()) {
              r.blockGroup.visible = id === stageActiveId;
            }

            // 3D block stands squarely on the studio floor right behind its cutout hole!
            // Smoothly lowers any initial scrolled aperture framing offset to y=0 over the first beat
            const settleY = blockStartLiftY * (1 - smoothstep(Math.min(1, door.stageBlend * 1.6)));
            rig.blockGroup.scale.setScalar(layout.blockScale);
            rig.blockGroup.position.set(layout.blockCenterX, settleY, layout.blockCenterZ);
            rig.blockGroup.rotation.set(0, yaw ? yaw.cur : spec.defaultYaw, 0);

            contactShadow.visible = true;
            contactShadow.position.set(layout.blockCenterX, 0.015, layout.blockCenterZ);
            contactShadow.scale.set(
              spec.blockWidth * layout.blockScale * 0.92,
              1,
              spec.blockDepth * layout.blockScale * 1.18,
            );
            contactMat.opacity = 0.44;

            // Entire 2D webpage swings backward around its bottom edge hinge (rotation.x = -theta)!
            activeViewportDoor.boardPivot.rotation.set(-door.theta, 0, 0);

            // Soft expanding floor shadow underneath the swinging full-page slab
            const flatRatio = Math.sin(Math.min(door.theta, Math.PI / 2));
            boardDropShadow.position.set(0, 0.006, -(layout.boardHeight / 2) * flatRatio);
            boardDropShadow.scale.set(
              layout.boardWidth * 1.06,
              1,
              Math.max(0.45, layout.boardHeight * flatRatio * 1.06),
            );
            boardShadowMat.opacity = 0.14 + 0.2 * flatRatio;

            // Sweeping 3D camera orbiting from straight-on 2D webpage into 3/4 space
            const sinPhi = Math.sin(camCur.phi);
            stageCamera.position.set(
              camCur.targetX + camCur.radius * sinPhi * Math.sin(camCur.theta),
              camCur.targetY + camCur.radius * Math.cos(camCur.phi),
              camCur.targetZ + camCur.radius * sinPhi * Math.cos(camCur.theta),
            );
            stageCamera.lookAt(camCur.targetX, camCur.targetY, camCur.targetZ);

            renderer.render(scene, stageCamera);

            // Project sharp 3D structural callout anchors cleanly into screen space (every 360° angle!)
            const overlay = calloutOverlayRef.current.current;
            if (overlay) {
              const canShow =
                showCalloutsRef.current &&
                door.phase !== 'rising' &&
                door.phase !== 'idle_2d' &&
                door.stageBlend > 0.42;
              if (!canShow) {
                overlay.hideAll();
              } else {
                const globalOp = Math.min(1, (door.stageBlend - 0.42) / 0.14);
                rig.blockGroup.updateMatrixWorld(true);
                stageCamera.updateMatrixWorld(true);

                // Project model center X so bubbles always spread cleanly left vs right relative to current camera perspective
                _centerVec.set(0, spec.blockHeight * 0.5, 0).applyMatrix4(rig.blockGroup.matrixWorld).project(stageCamera);
                const modelCenterSX = (_centerVec.x * 0.5 + 0.5) * viewportW;
                const isNarrow = viewportW < 640;
                const spreadX = isNarrow ? 58 : Math.min(210, viewportW * 0.155);
                const minGapY = isNarrow ? 56 : 112;
                const topSafe = isNarrow ? 116 : 118;
                const botSafe = isNarrow ? 162 : 172;
                const leftSafe = isNarrow ? 176 : 264;
                const rightSafe = isNarrow ? viewportW - 176 : viewportW - 264;

                const projected: ProjectedCalloutItem[] = spec.callouts.map((c) => {
                  _projVec
                    .set(c.localAnchor[0], c.localAnchor[1], c.localAnchor[2])
                    .applyMatrix4(rig.blockGroup.matrixWorld)
                    .project(stageCamera);
                  const inFront = _projVec.z >= -1 && _projVec.z <= 1;
                  const ax = (_projVec.x * 0.5 + 0.5) * viewportW;
                  const ay = (-_projVec.y * 0.5 + 0.5) * viewportH;

                  // Dynamically place each speech bubble outward from the model center on its natural side!
                  const deltaX = ax - modelCenterSX;
                  const side: 'left' | 'right' =
                    Math.abs(deltaX) > 22
                      ? deltaX < 0
                        ? 'left'
                        : 'right'
                      : c.preferredSide;

                  const rawBX =
                    side === 'left'
                      ? Math.min(ax - 38, modelCenterSX - spreadX)
                      : Math.max(ax + 38, modelCenterSX + spreadX);
                  const bx =
                    side === 'left'
                      ? Math.max(leftSafe, rawBX)
                      : Math.min(rightSafe, rawBX);
                  const by = Math.max(topSafe, Math.min(viewportH - botSafe, ay));

                  return {
                    id: c.id,
                    anchorX: ax,
                    anchorY: ay,
                    bubbleX: bx,
                    bubbleY: by,
                    side,
                    visible: inFront && ax > -20 && ax < viewportW + 20 && ay > -20 && ay < viewportH + 20,
                    opacity: globalOp,
                  };
                });

                // Anti-overlap relaxation pass per side so stacked callouts NEVER collide
                for (const side of ['left', 'right'] as const) {
                  const group = projected
                    .filter((p) => p.visible && p.side === side)
                    .sort((a, b) => a.bubbleY - b.bubbleY);
                  for (let i = 1; i < group.length; i++) {
                    const prev = group[i - 1];
                    const cur = group[i];
                    if (cur.bubbleY - prev.bubbleY < minGapY) {
                      cur.bubbleY = Math.min(viewportH - botSafe, prev.bubbleY + minGapY);
                    }
                  }
                  for (let i = group.length - 2; i >= 0; i--) {
                    const cur = group[i];
                    const next = group[i + 1];
                    if (next.bubbleY - cur.bubbleY < minGapY) {
                      cur.bubbleY = Math.max(topSafe, next.bubbleY - minGapY);
                    }
                  }
                }

                overlay.update(projected, globalOp);
              }
            }

            if (isDoorAnimating(door)) {
              needsAnotherFrame = true;
            }
          }
        }
      }

      if (!(stageActiveId !== null && door.phase !== 'idle_2d')) {
        calloutOverlayRef.current.current?.hideAll();
        // ---- 2D SCROLL MODE: Card aperture is EMPTY of any board, frame, or hinges!
        //      ONLY the clean, unobstructed, rotatable 3D model sits inside the open window. ----
        studioFloor.visible = false;
        boardDropShadow.visible = false;
        dustMesh.visible = false;
        scene.fog = null;

        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, viewportW, viewportH);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);

        renderer.setScissorTest(true);

        for (const spec of SPECIMENS) {
          const el = apertureEls.get(spec.id);
          const rig = rigs.get(spec.id);
          const yaw = blockYaws.get(spec.id);
          if (!el || !rig) continue;

          const rect = el.getBoundingClientRect();
          if (
            rect.width < 8 ||
            rect.height < 8 ||
            rect.bottom < 0 ||
            rect.top > viewportH ||
            rect.right < 0 ||
            rect.left > viewportW
          ) {
            continue;
          }

          const vx = Math.floor(rect.left);
          const vy = Math.floor(viewportH - rect.bottom);
          const vw = Math.floor(rect.width);
          const vh = Math.floor(rect.height);

          renderer.setViewport(vx, vy, vw, vh);
          renderer.setScissor(vx, vy, vw, vh);

          for (const [id, r] of rigs.entries()) {
            r.blockGroup.visible = id === spec.id;
          }

          rig.blockGroup.scale.setScalar(1);
          rig.blockGroup.position.set(0, 0, 0);
          rig.blockGroup.rotation.set(0, yaw ? yaw.cur : spec.defaultYaw, 0);

          contactShadow.visible = true;
          contactShadow.position.set(0, 0.01, 0);
          contactShadow.scale.set(spec.blockWidth * 0.86, 1, spec.blockDepth * 1.15);
          contactMat.opacity = 0.34;

          // Clean centered studio camera inside the empty aperture window with generous headroom
          cardCamera.aspect = vw / vh;
          cardCamera.updateProjectionMatrix();
          const lookY = spec.blockHeight * 0.52;
          const dist = Math.max(5.4, spec.blockHeight * 2.85 + (vw < vh ? 0.5 : 0));
          cardCamera.position.set(0, lookY + 0.56, dist);
          cardCamera.lookAt(0, lookY, 0);

          renderer.clearDepth();
          renderer.render(scene, cardCamera);
        }

        renderer.setScissorTest(false);
        scene.fog = new THREE.Fog(studioBgHex, 20, 48);
      }

      return needsAnotherFrame;
    }

    requestRenderRef.current = requestRender;
    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;
        const keepGoing = renderFrame(dt);
        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepGoing)) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    // 10. Pointer orbiting inside expanded 3D stage
    const domEl = renderer.domElement;

    function onStagePointerDown(e: PointerEvent) {
      if (door.phase === 'idle_2d') return;
      isDraggingStage = true;
      userOrbiting = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      try {
        domEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    function onStagePointerMove(e: PointerEvent) {
      if (!isDraggingStage) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      camTarget.theta -= dx * 0.0075;
      camTarget.phi = Math.max(0.24, Math.min(1.48, camTarget.phi - dy * 0.0065));
      requestRender();
    }

    function onStagePointerUp(e: PointerEvent) {
      isDraggingStage = false;
      try {
        domEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    function onStageWheel(e: WheelEvent) {
      if (door.phase === 'idle_2d') return;
      e.preventDefault();
      userOrbiting = true;
      camTarget.radius = Math.max(
        5.0,
        Math.min(16.5, camTarget.radius + e.deltaY * 0.005),
      );
      requestRender();
    }

    domEl.addEventListener('pointerdown', onStagePointerDown);
    domEl.addEventListener('pointermove', onStagePointerMove);
    domEl.addEventListener('pointerup', onStagePointerUp);
    domEl.addEventListener('pointercancel', onStagePointerUp);
    domEl.addEventListener('wheel', onStageWheel, { passive: false });

    function onWindowScroll() {
      if (door.phase === 'idle_2d') requestRender();
    }

    function onWindowResize() {
      resize();
      requestRender();
    }

    function onContextLost(e: Event) {
      e.preventDefault();
    }

    window.addEventListener('scroll', onWindowScroll, { passive: true });
    window.addEventListener('resize', onWindowResize);
    domEl.addEventListener('webglcontextlost', onContextLost);

    // 11. Instant zero-cooldown controller API
    const controller: SpatialController = {
      rotateSpecimen(id, deltaYaw) {
        const yaw = blockYaws.get(id);
        if (!yaw) return;
        yaw.target += deltaYaw;
        requestRender();
      },
      resetSpecimenOrbit(id) {
        const spec = getSpecimenById(id);
        const yaw = blockYaws.get(id);
        if (!yaw) return;
        yaw.target = spec.defaultYaw;
        requestRender();
      },
      expandSpecimen(id) {
        const spec = getSpecimenById(id);
        const apertureEl = apertureEls.get(id) ?? null;

        // If the card's aperture is mostly scrolled out of view, jump directly so it's framed
        if (apertureEl) {
          const r = apertureEl.getBoundingClientRect();
          if (r.top < 40 || r.bottom > window.innerHeight + 60) {
            apertureEl.scrollIntoView({ behavior: 'instant', block: 'center' });
          }
        }

        // Snapshot the ENTIRE live 2D webpage right into a crisp CanvasTexture (< 5 ms!)
        const snap = captureViewportBoardCanvas(
          viewportW,
          viewportH,
          id,
          apertureEl,
          isSoftwareGl ? 1280 : 1600,
        );
        const layout = computeViewportBoardLayout(
          viewportW,
          viewportH,
          snap.apertureRect,
          spec,
        );

        disposeViewportDoor();

        const frontTex = new THREE.CanvasTexture(snap.canvas);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = maxAnisotropy;
        frontTex.needsUpdate = true;
        activeViewportTex = frontTex;

        const backTex = backTextures[SPECIMENS.findIndex((s) => s.id === id)] ?? backTextures[0];
        const doorRig = buildViewportDoorRig(layout, frontTex, backTex);
        scene.add(doorRig.boardPivot);
        scene.add(doorRig.hingeBaseGroup);
        activeViewportDoor = doorRig;
        activeLayout = layout;
        stageActiveId = id;
        userOrbiting = false;

        // Exact Frame-0 full-viewport front camera match (100% seamless handoff from HTML!)
        const frontSurfaceZ = layout.boardThickness / 2 + 0.002;
        const frontDist =
          frontSurfaceZ +
          layout.boardHeight / 2 / Math.tan(THREE.MathUtils.degToRad(STAGE_FOV_DEG / 2));

        // Compute tiny vertical centering lift so Frame 0 displays the full block cleanly
        // centered inside the hole, smoothly gliding down flush to floor y=0 as the page falls!
        const zDepth = frontDist - layout.blockCenterZ;
        const eyeY = layout.boardHeight / 2;
        const projScale = (frontDist - frontSurfaceZ) / Math.max(0.5, zDepth);
        const blockMidProjY = eyeY + (spec.blockHeight * layout.blockScale * 0.5 - eyeY) * projScale;
        const targetLift = (layout.holeCenterY - blockMidProjY) / projScale;
        blockStartLiftY = Math.max(0, Math.min(1.6, targetLift * 0.92));

        activeFrontPose = {
          theta: 0,
          phi: Math.PI / 2,
          radius: frontDist - frontSurfaceZ,
          targetX: 0,
          targetY: layout.boardHeight / 2,
          targetZ: frontSurfaceZ,
        };
        Object.assign(camCur, activeFrontPose);
        Object.assign(camTarget, computePresetPose('isometric', layout));

        // Zero-cooldown smooth weighted backward fall around the bottom hinge!
        door = triggerDoorFall(createInitialDoorState());
        spatialAudio.playDropRelease();
        reportStateIfChanged();
        requestRender();
      },
      dropAgain() {
        if (!stageActiveId || !activeLayout) return;
        userOrbiting = false;
        Object.assign(camTarget, computePresetPose('isometric', activeLayout));
        door = triggerDoorFall(createInitialDoorState());
        spatialAudio.playDropRelease();
        reportStateIfChanged();
        requestRender();
      },
      minimize() {
        if (!stageActiveId || door.phase === 'idle_2d') return;
        // Works from ANY angle — even mid-fall! Zero cooldown!
        userOrbiting = false;
        door = triggerDoorRise(door);
        spatialAudio.playRiseTo2D();
        reportStateIfChanged();
        requestRender();
      },
      setFinish(id, finishId) {
        applyFinishImmediate(id, finishId);
        requestRender();
      },
      setCameraPreset(preset) {
        if (!activeLayout) return;
        userOrbiting = true;
        Object.assign(camTarget, computePresetPose(preset, activeLayout));
        requestRender();
      },
      registerAperture(id, el) {
        apertureEls.set(id, el);
        requestRender();
      },
    };

    onControllerReadyRef.current(controller);
    if (typeof document !== 'undefined') {
      document.body.dataset.phase = 'idle_2d';
      document.body.dataset.specimen = '';
    }

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('resize', onWindowResize);
      domEl.removeEventListener('pointerdown', onStagePointerDown);
      domEl.removeEventListener('pointermove', onStagePointerMove);
      domEl.removeEventListener('pointerup', onStagePointerUp);
      domEl.removeEventListener('pointercancel', onStagePointerUp);
      domEl.removeEventListener('wheel', onStageWheel);
      domEl.removeEventListener('webglcontextlost', onContextLost);

      disposeViewportDoor();
      for (const rig of rigs.values()) {
        rig.geometries.forEach((g) => g.dispose());
        rig.materials.forEach((m) => m.dispose());
      }
      faceTextures.forEach((t) => t.dispose());
      backTextures.forEach((t) => t.dispose());
      stoneBump.dispose();
      brushedBump.dispose();
      floorTex.dispose();
      contactShadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      boardShadowGeo.dispose();
      boardShadowMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      envRT.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div
      ref={canvasWrapRef}
      className="fixed inset-0 z-20 pointer-events-none"
      aria-hidden={activeId === null}
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />
    </div>
  );
}
