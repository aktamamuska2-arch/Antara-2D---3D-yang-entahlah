import type { SpecimenSpec } from './specimens';

/**
 * Phases of the bottom-hinged inverted door ("pintu terbalik, engsel di bawah"):
 * - idle_2d: Upright vertical 2D board (theta = 0) hinged along the floor at z = 0.
 *            The 3D block stands behind it at z = -holeCenterFromHinge, visible right through the real cutout hole!
 * - falling: Swinging backward around the bottom hinge under real pendulum gravity (theta: 0 -> PI/2),
 *            passing cleanly over the 3D block so the block punches straight out through the hole,
 *            and slamming flat onto the floor with elastic bounce & recoil.
 * - settled_3d: Lying flat on the floor (theta = PI/2) with the 3D block rising through the hole.
 * - rising: Smooth instant damped hinge lift back upright (theta: current -> 0) clearing the block.
 */
export type BoardPhase = 'idle_2d' | 'falling' | 'settled_3d' | 'rising';

export interface DoorPhysicsState {
  phase: BoardPhase;
  /**
   * Hinge angle around the bottom X axis (radians).
   * 0 = upright vertical 2D board facing +Z.
   * Math.PI / 2 = flat horizontal board lying face-up on the floor extending toward -Z.
   */
  theta: number;
  /** Angular velocity (rad/s). Positive = tipping backward toward the floor. */
  omega: number;
  /** Elapsed time inside current phase (seconds) */
  phaseTime: number;
  /** Whether the hole rim has crossed over the block top */
  hasPierced: boolean;
  /** Whether the 3D block is currently intersecting the plane of the hole */
  isPiercingNow: boolean;
  /** Floor bounce count during the current fall */
  bounceCount: number;
  /** Monotonic floor impact counter (triggers dust puffs + slap audio) */
  impactEvents: number;
  /** Normalized strength of most recent slam (0..1) */
  lastImpactStrength: number;
  /** Seamless camera transition blend (0 = straight-on 2D front view, 1 = expanded 3D orbit view) */
  stageBlend: number;
}

export interface DoorPhysicsConstants {
  /** Gravity acceleration (m/s^2) */
  gravity: number;
  /** Initial smooth kick velocity (rad/s) on Perbesar (zero delay, weighted start) */
  initialKickOmega: number;
  /** Floor slam restitution (bounce ratio) */
  restitution: number;
  /** Air resistance angular damping */
  airDamping: number;
  /** Spring stiffness when rising back to upright 2D */
  riseStiffness: number;
  /** Spring damping when rising back to upright 2D */
  riseDamping: number;
}

export const DOOR_PHYSICS: DoorPhysicsConstants = {
  gravity: 20.5,
  initialKickOmega: 1.38,
  restitution: 0.22,
  airDamping: 0.24,
  riseStiffness: 48.0,
  riseDamping: 11.8,
};

/** Physical height of the full-viewport falling 2D webpage board in world meters */
export const VIEWPORT_BOARD_H = 6.0;

export interface ViewportApertureRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportBoardLayout {
  boardWidth: number;
  boardHeight: number;
  boardThickness: number;
  holeCenterX: number;
  holeCenterY: number;
  holeWidth: number;
  holeHeight: number;
  blockCenterX: number;
  blockCenterZ: number;
  blockScale: number;
  topCornerMargin: number;
  nearRimMargin: number;
}

/**
 * Pure deterministic layout mapping the ENTIRE 2D viewport onto a bottom-hinged 3D slab
 * with a real cutout hole aligned pixel-for-pixel to the active card's aperture rect.
 * Guarantees the 3D block stands dead-center in the fallen hole and strictly clears the arc!
 */
export function computeViewportBoardLayout(
  viewportW: number,
  viewportH: number,
  apertureRect: ViewportApertureRect,
  spec: SpecimenSpec,
): ViewportBoardLayout {
  const safeW = Math.max(320, viewportW);
  const safeH = Math.max(320, viewportH);
  const boardHeight = VIEWPORT_BOARD_H;
  const boardWidth = boardHeight * (safeW / safeH);
  const boardThickness = 0.14;

  // Map screen pixel rect -> board local coords (X centered at 0, Y in [0=bottom hinge, boardHeight=top])
  const rawHoleW = (apertureRect.width / safeW) * boardWidth;
  const rawHoleH = (apertureRect.height / safeH) * boardHeight;
  const rawCenterX = ((apertureRect.left + apertureRect.width / 2) / safeW - 0.5) * boardWidth;
  const rawCenterY = ((safeH - (apertureRect.top + apertureRect.height / 2)) / safeH) * boardHeight;

  // Keep a guaranteed physical outer frame around the hole so the board never splits at viewport edges
  const margin = 0.16;
  const holeWidth = Math.max(0.95, Math.min(boardWidth - margin * 2, rawHoleW));
  const holeHeight = Math.max(1.35, Math.min(boardHeight - margin * 2, rawHoleH));
  const holeCenterX = Math.max(
    -boardWidth / 2 + margin + holeWidth / 2,
    Math.min(boardWidth / 2 - margin - holeWidth / 2, rawCenterX),
  );
  const holeCenterY = Math.max(
    margin + holeHeight / 2,
    Math.min(boardHeight - margin - holeHeight / 2, rawCenterY),
  );

  // Place 3D block behind the upright webpage at exact landing position of the cutout hole center
  const blockCenterX = holeCenterX;
  const blockCenterZ = -holeCenterY;

  const rNear = holeCenterY - holeHeight / 2;
  const rFar = holeCenterY + holeHeight / 2;

  // Solve safe maximum scale for width, depth, near rim, and Pythagorean hinged-arc clearance
  const maxScaleW = Math.max(0.35, (holeWidth - 0.24) / spec.blockWidth);
  const maxScaleD = Math.max(0.35, (holeHeight - 0.24) / spec.blockDepth);

  // Binary search the largest scale that keeps top-far corner strictly below the sweeping hole rim
  let lo = 0.35;
  let hi = Math.min(1.28, maxScaleW, maxScaleD);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    const bFarZ = holeCenterY + (spec.blockDepth * mid) / 2;
    const bNearZ = holeCenterY - (spec.blockDepth * mid) / 2;
    const rimY = rFar > bFarZ ? Math.sqrt(rFar * rFar - bFarZ * bFarZ) : 0;
    const clearsTop = rimY > spec.blockHeight * mid + 0.1;
    const clearsNear = bNearZ > rNear + 0.08;
    if (clearsTop && clearsNear) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const blockScale = Math.max(0.35, Math.min(lo, 1.28));

  const finalFarZ = holeCenterY + (spec.blockDepth * blockScale) / 2;
  const finalNearZ = holeCenterY - (spec.blockDepth * blockScale) / 2;
  const finalRimY = rFar > finalFarZ ? Math.sqrt(rFar * rFar - finalFarZ * finalFarZ) : 0;

  return {
    boardWidth,
    boardHeight,
    boardThickness,
    holeCenterX,
    holeCenterY,
    holeWidth,
    holeHeight,
    blockCenterX,
    blockCenterZ,
    blockScale,
    topCornerMargin: finalRimY - spec.blockHeight * blockScale,
    nearRimMargin: finalNearZ - rNear,
  };
}

export function createInitialDoorState(): DoorPhysicsState {
  return {
    phase: 'idle_2d',
    theta: 0,
    omega: 0,
    phaseTime: 0,
    hasPierced: false,
    isPiercingNow: false,
    bounceCount: 0,
    impactEvents: 0,
    lastImpactStrength: 0,
    stageBlend: 0,
  };
}

/**
 * Triggers an immediate, zero-cooldown backward fall around the bottom hinge!
 * Works from idle_2d, settled_3d, OR mid-rise seamlessly.
 */
export function triggerDoorFall(state: DoorPhysicsState): DoorPhysicsState {
  const startFromTop = state.phase === 'idle_2d' || state.phase === 'settled_3d';
  return {
    ...state,
    phase: 'falling',
    theta: startFromTop ? 0 : state.theta,
    omega: startFromTop
      ? DOOR_PHYSICS.initialKickOmega
      : Math.max(state.omega, DOOR_PHYSICS.initialKickOmega),
    phaseTime: 0,
    hasPierced: startFromTop ? false : state.hasPierced,
    bounceCount: 0,
    lastImpactStrength: 0,
  };
}

/**
 * Triggers an immediate, zero-cooldown lift back to upright 2D from ANY angle (even mid-fall!).
 */
export function triggerDoorRise(state: DoorPhysicsState): DoorPhysicsState {
  if (state.phase === 'idle_2d') return state;
  return {
    ...state,
    phase: 'rising',
    phaseTime: 0,
    omega: Math.min(state.omega, 0),
  };
}

/**
 * Checks whether the bottom-hinged board's real cutout hole:
 * 1) Fits the block cleanly in X (width)
 * 2) Sweeps strictly OVER the far-top corner of the block without clipping
 * 3) Keeps its near inner edge strictly in front of the near face of the block
 */
export function checkHingedDoorClearance(spec: SpecimenSpec): {
  clearanceX: number;
  clearanceZ: number;
  topFarRimY: number;
  topCornerMargin: number;
  nearRimMargin: number;
  fitsCleanly: boolean;
} {
  const clearanceX = (spec.holeWidth - spec.blockWidth) / 2;
  const clearanceZ = (spec.holeDepth - spec.blockDepth) / 2;

  const rNear = spec.holeCenterFromHinge - spec.holeDepth / 2;
  const rFar = spec.holeCenterFromHinge + spec.holeDepth / 2;
  const blockNearZ = Math.abs(spec.blockCenterZ) - spec.blockDepth / 2;
  const blockFarZ = Math.abs(spec.blockCenterZ) + spec.blockDepth / 2;

  // Height of the upper hole edge right as it passes over the far-top edge of the 3D block
  const topFarRimY =
    rFar > blockFarZ ? Math.sqrt(rFar * rFar - blockFarZ * blockFarZ) : 0;
  const topCornerMargin = topFarRimY - spec.blockHeight;
  const nearRimMargin = blockNearZ - rNear;

  return {
    clearanceX,
    clearanceZ,
    topFarRimY,
    topCornerMargin,
    nearRimMargin,
    fitsCleanly:
      clearanceX > 0.1 &&
      clearanceZ > 0.1 &&
      topCornerMargin > 0.04 &&
      nearRimMargin > 0.1,
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Computes whether the falling door's cutout plane is currently sweeping across the block Z span.
 */
function isAngleCrossingBlock(theta: number, spec: SpecimenSpec): boolean {
  if (theta < 0.35) return false;
  const sinT = Math.sin(theta);
  const rFar = spec.holeCenterFromHinge + spec.holeDepth / 2;
  const blockNearZ = Math.abs(spec.blockCenterZ) - spec.blockDepth / 2;
  return rFar * sinT >= blockNearZ;
}

/**
 * Pure deterministic pendulum physics step for the bottom-hinged inverted 2D door.
 * Moment of inertia for a uniform flat plate pivoted at its bottom edge: I = (1/3) * m * H^2
 * Torque from gravity: tau = m * g * (H / 2) * sin(theta)
 * => alpha = (3 * g / (2 * H)) * sin(theta)
 */
export function stepDoorPhysics(
  prev: DoorPhysicsState,
  spec: SpecimenSpec,
  rawDt: number,
  constants: DoorPhysicsConstants = DOOR_PHYSICS,
): { next: DoorPhysicsState; floorHit: boolean } {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt === 0) return { next: prev, floorHit: false };

  const next: DoorPhysicsState = { ...prev };
  const floorTheta = Math.PI / 2;
  let floorHit = false;

  if (next.phase === 'idle_2d') {
    next.theta = 0;
    next.omega = 0;
    next.stageBlend = 0;
    next.isPiercingNow = false;
    return { next, floorHit };
  }

  next.phaseTime += dt;

  if (next.phase === 'falling') {
    // Smooth continuous camera sweep directly synchronized with the falling webpage angle
    const angleProgress = clamp01(next.theta / floorTheta);
    const blendedTarget = Math.min(1, Math.pow(angleProgress, 0.72) * 1.06);
    next.stageBlend = damp(next.stageBlend, blendedTarget, 8.5, dt);

    // Rigid-body inverted pendulum acceleration (zero delay, authentic weighted tip!)
    const alpha =
      ((3 * constants.gravity) / (2 * Math.max(1, spec.boardHeight))) *
      Math.sin(Math.max(0.08, next.theta));
    next.omega += alpha * dt;
    next.omega *= Math.exp(-constants.airDamping * dt);
    next.theta += next.omega * dt;

    // Prevent swinging past upright backward
    if (next.theta < 0) {
      next.theta = 0;
      next.omega = Math.abs(next.omega) * 0.2;
    }

    if (isAngleCrossingBlock(next.theta, spec)) {
      next.hasPierced = true;
      next.isPiercingNow = true;
    }

    // Floor slam at theta = PI/2
    if (next.theta >= floorTheta) {
      const impactOmega = Math.abs(next.omega);
      next.theta = floorTheta;

      if (impactOmega > 0.38) {
        floorHit = true;
        next.bounceCount += 1;
        next.impactEvents += 1;
        next.lastImpactStrength = clamp01(impactOmega / 5.5);
        next.omega = -impactOmega * constants.restitution;
      } else {
        next.omega = 0;
        next.theta = floorTheta;
        next.phase = 'settled_3d';
        next.phaseTime = 0;
        next.isPiercingNow = true;
      }
    }
  } else if (next.phase === 'settled_3d') {
    next.theta = floorTheta;
    next.omega = 0;
    next.stageBlend = damp(next.stageBlend, 1, 9.5, dt);
    next.isPiercingNow = true;
  } else if (next.phase === 'rising') {
    // Smooth critically damped hinge return back to upright 2D (theta -> 0)
    const force = -constants.riseStiffness * next.theta - constants.riseDamping * next.omega;
    next.omega += force * dt;
    next.theta += next.omega * dt;
    next.isPiercingNow = isAngleCrossingBlock(next.theta, spec);

    // Camera glides smoothly right back to straight-on 2D matching the rising webpage!
    const angleRatio = clamp01(next.theta / floorTheta);
    next.stageBlend = damp(next.stageBlend, angleRatio, 10.0, dt);

    if (next.theta <= 0.008 && Math.abs(next.omega) < 0.14) {
      next.theta = 0;
      next.omega = 0;
      next.stageBlend = 0;
      next.phase = 'idle_2d';
      next.phaseTime = 0;
      next.hasPierced = false;
      next.isPiercingNow = false;
      next.bounceCount = 0;
    }
  }

  return { next, floorHit };
}

export function isDoorAnimating(state: DoorPhysicsState): boolean {
  return (
    state.phase === 'falling' ||
    state.phase === 'rising' ||
    Math.abs(state.stageBlend - (state.phase === 'idle_2d' ? 0 : 1)) > 0.002
  );
}
