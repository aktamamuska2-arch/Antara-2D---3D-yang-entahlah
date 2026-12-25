import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIMENS } from './specimens';
import {
  checkHingedDoorClearance,
  computeViewportBoardLayout,
  createInitialDoorState,
  isDoorAnimating,
  stepDoorPhysics,
  triggerDoorFall,
  triggerDoorRise,
} from './physics';

test('every specimen block clears the bottom-hinged door arc with zero clipping', () => {
  for (const spec of SPECIMENS) {
    const c = checkHingedDoorClearance(spec);
    assert.equal(
      c.fitsCleanly,
      true,
      `${spec.id} clearance failed: topMargin=${c.topCornerMargin.toFixed(3)}, nearMargin=${c.nearRimMargin.toFixed(3)}, clrX=${c.clearanceX.toFixed(3)}`,
    );
    assert.ok(c.topCornerMargin > 0.05, `${spec.id} top rim must clear far top corner`);
    assert.ok(c.nearRimMargin > 0.5, `${spec.id} near rim must stay in front of block`);
  }
});

test('full-viewport hinged door aligns hole dead-center and clears block on desktop and mobile', () => {
  const desktopCases = [
    { w: 1440, h: 900, rect: { left: 660, top: 150, width: 620, height: 640 } },
    { w: 390, h: 844, rect: { left: 28, top: 220, width: 334, height: 390 } },
  ];

  for (const c of desktopCases) {
    for (const spec of SPECIMENS) {
      const layout = computeViewportBoardLayout(c.w, c.h, c.rect, spec);
      assert.ok(layout.blockScale >= 0.35 && layout.blockScale <= 1.28);
      assert.equal(
        layout.blockCenterZ,
        -layout.holeCenterY,
        'Hole must land dead-center around the 3D block when flat on the floor',
      );
      assert.ok(
        layout.topCornerMargin > 0.05,
        `${spec.id} on ${c.w}x${c.h} must clear top corner (margin=${layout.topCornerMargin.toFixed(3)})`,
      );
      assert.ok(
        layout.nearRimMargin > 0.05,
        `${spec.id} on ${c.w}x${c.h} must clear near rim (margin=${layout.nearRimMargin.toFixed(3)})`,
      );
    }
  }
});

test('initial state is upright 2D door at theta = 0 with zero velocity', () => {
  const state = createInitialDoorState();
  assert.equal(state.phase, 'idle_2d');
  assert.equal(state.theta, 0);
  assert.equal(state.omega, 0);
  assert.equal(state.stageBlend, 0);
  assert.equal(isDoorAnimating(state), false);
});

test('inverted door accelerates under pendulum gravity, pierces block, bounces, and settles flat', () => {
  const spec = SPECIMENS[0];
  let state = triggerDoorFall(createInitialDoorState());
  assert.equal(state.phase, 'falling');
  assert.ok(state.omega > 0, 'Must immediately start tipping backward with zero delay');

  let hits = 0;
  let sawPierce = false;
  for (let i = 0; i < 240; i++) {
    const res = stepDoorPhysics(state, spec, 1 / 60);
    state = res.next;
    if (res.floorHit) hits += 1;
    if (state.isPiercingNow) sawPierce = true;
    if (state.phase === 'settled_3d') break;
  }

  assert.equal(sawPierce, true, 'Hole must sweep right over the 3D block');
  assert.equal(state.hasPierced, true);
  assert.ok(hits >= 1, 'Door must slam & bounce at least once on floor');
  assert.equal(state.phase, 'settled_3d');
  assert.ok(Math.abs(state.theta - Math.PI / 2) < 0.001);
});

test('zero-cooldown reversal lifts door cleanly back to upright 2D even mid-fall', () => {
  const spec = SPECIMENS[1];
  let state = triggerDoorFall(createInitialDoorState());
  // Advance partway through the fall
  for (let i = 0; i < 24; i++) {
    state = stepDoorPhysics(state, spec, 1 / 60).next;
  }
  assert.ok(state.theta > 0.25 && state.theta < Math.PI / 2);

  // Instantly reverse mid-fall without waiting!
  state = triggerDoorRise(state);
  assert.equal(state.phase, 'rising');

  for (let i = 0; i < 160; i++) {
    state = stepDoorPhysics(state, spec, 1 / 60).next;
    if (state.phase === 'idle_2d') break;
  }
  assert.equal(state.phase, 'idle_2d');
  assert.equal(state.theta, 0);
  assert.equal(state.stageBlend, 0);
});

test('huge dt spikes clamp safely without tunneling past floor or upright plane', () => {
  const spec = SPECIMENS[2];
  let state = triggerDoorFall(createInitialDoorState());
  for (let i = 0; i < 50; i++) {
    state = stepDoorPhysics(state, spec, 5.0).next;
    assert.ok(state.theta >= 0 && state.theta <= Math.PI / 2);
  }
});
