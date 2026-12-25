import * as THREE from 'three';
import type { MaterialFinish, SpecimenSpec } from './specimens';

export interface SpecimenRig {
  /** Composite 3D block group pivoted at its bottom-center (sits flush at y = 0, z = spec.blockCenterZ) */
  blockGroup: THREE.Group;
  primaryMaterial: THREE.MeshPhysicalMaterial;
  secondaryMaterial: THREE.MeshStandardMaterial;
  accentMaterial: THREE.MeshPhysicalMaterial;
  /**
   * Bottom-hinged pivot group anchored right on the studio floor edge (0, boardThickness/2, 0).
   * Setting `boardPivot.rotation.x = -theta` swings the entire perforated 2D door cleanly backward
   * from upright vertical (theta = 0) down flat onto the floor (theta = Math.PI / 2)!
   */
  boardPivot: THREE.Group;
  /** Static anodized floor hinge knuckles bolted along z = 0 */
  hingeBaseGroup: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

function makeRoundedRectPath(
  w: number,
  h: number,
  r: number,
  centerY = 0,
  asHole = false,
): THREE.Shape | THREE.Path {
  const path = asHole ? new THREE.Path() : new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const y0 = centerY - hh;
  const y1 = centerY + hh;

  if (asHole) {
    // Clockwise winding for real cutout hole inside CCW Shape
    path.moveTo(-hw + cr, y0);
    path.quadraticCurveTo(-hw, y0, -hw, y0 + cr);
    path.lineTo(-hw, y1 - cr);
    path.quadraticCurveTo(-hw, y1, -hw + cr, y1);
    path.lineTo(hw - cr, y1);
    path.quadraticCurveTo(hw, y1, hw, y1 - cr);
    path.lineTo(hw, y0 + cr);
    path.quadraticCurveTo(hw, y0, hw - cr, y0);
    path.lineTo(-hw + cr, y0);
  } else {
    path.moveTo(-hw + cr, y0);
    path.lineTo(hw - cr, y0);
    path.quadraticCurveTo(hw, y0, hw, y0 + cr);
    path.lineTo(hw, y1 - cr);
    path.quadraticCurveTo(hw, y1, hw - cr, y1);
    path.lineTo(-hw + cr, y1);
    path.quadraticCurveTo(-hw, y1, -hw, y1 - cr);
    path.lineTo(-hw, y0 + cr);
    path.quadraticCurveTo(-hw, y0, -hw + cr, y0);
  }
  return path;
}

function createBeveledPrism(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  bevelSize: number,
): THREE.ExtrudeGeometry {
  const safeBevel = Math.min(bevelSize, height * 0.25, width * 0.12, depth * 0.12);
  const shape = makeRoundedRectPath(
    Math.max(0.05, width - safeBevel * 2),
    Math.max(0.05, depth - safeBevel * 2),
    Math.max(0.01, cornerRadius),
    0,
    false,
  ) as THREE.Shape;

  const coreDepth = Math.max(0.02, height - safeBevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, safeBevel, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Normalizes ShapeGeometry UVs where local Y goes from 0 (bottom hinge) to boardHeight (top edge).
 */
function normalizeHingedBoardUVs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number,
  flipX = false,
) {
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const rawU = (vx + width / 2) / width;
    uvs[i * 2] = flipX ? 1 - rawU : rawU;
    uvs[i * 2 + 1] = vy / height;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export function buildSpecimenRig(
  spec: SpecimenSpec,
  finish: MaterialFinish,
  stoneBump: THREE.CanvasTexture,
  brushedBump: THREE.CanvasTexture,
  boardFaceTex: THREE.CanvasTexture,
  boardBackTex: THREE.CanvasTexture,
): SpecimenRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const primaryMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: finish.primaryColor,
      roughness: finish.primaryRoughness,
      metalness: finish.primaryMetalness,
      bumpMap: stoneBump,
      bumpScale: 0.01,
      clearcoat: finish.id === 'cobalt' ? 0.55 : 0.08,
      clearcoatRoughness: 0.22,
    }),
  );

  const secondaryMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: finish.secondaryColor,
      roughness: 0.42,
      metalness: 0.68,
      bumpMap: brushedBump,
      bumpScale: 0.008,
    }),
  );

  const accentMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: finish.accentColor,
      roughness: finish.accentRoughness,
      metalness: finish.accentMetalness,
      bumpMap: brushedBump,
      bumpScale: 0.006,
      clearcoat: 0.4,
      clearcoatRoughness: 0.2,
    }),
  );

  // ---- 1. Composite 3D Block Group (pivoted at bottom-center) ----
  const blockGroup = new THREE.Group();
  blockGroup.name = `specimen-block-${spec.id}`;
  blockGroup.position.set(0, 0, spec.blockCenterZ);

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const W = spec.blockWidth;
  const D = spec.blockDepth;

  if (spec.id === 'monolit') {
    // ---- 01: ROKET ORBITAL (3-stage launch vehicle on machined launch pad) ----
    // Machined hex-beveled launch plinth
    addMesh(blockGroup, trackGeo(createBeveledPrism(W * 0.92, 0.14, D * 0.92, 0.08, 0.02)), secondaryMaterial);
    // Exhaust flame deflector ring under nozzle
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.32, 0.4, 0.08, 24)), secondaryMaterial, 0, 0.18, 0);

    // Flared bell rocket nozzle
    const nozzlePts = [
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.21, 0.1),
      new THREE.Vector2(0.15, 0.22),
      new THREE.Vector2(0.13, 0.3),
      new THREE.Vector2(0.07, 0.3),
    ];
    addMesh(blockGroup, trackGeo(new THREE.LatheGeometry(nozzlePts, 24)), secondaryMaterial, 0, 0.16, 0);
    // Regenerative cooling ring around nozzle throat
    addMesh(blockGroup, trackGeo(new THREE.TorusGeometry(0.17, 0.022, 10, 24)), accentMaterial, 0, 0.33, 0).rotation.x = Math.PI / 2;

    // 4 hold-down clamp struts connecting launch plinth to engine skirt
    const strutGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.26, 0.07));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = addMesh(blockGroup, strutGeo, secondaryMaterial, Math.cos(a) * 0.32, 0.27, Math.sin(a) * 0.32);
      strut.rotation.y = -a + Math.PI / 2;
      strut.rotation.x = 0.22;
    }

    // Stage 1 main booster tank
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.26, 0.27, 0.68, 28)), primaryMaterial, 0, 0.78, 0);
    // Lower skirt band & upper flange
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.282, 0.282, 0.08, 28)), secondaryMaterial, 0, 0.48, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.276, 0.276, 0.05, 28)), accentMaterial, 0, 0.88, 0);

    // Dual vertical propellant raceway cable tunnels on opposite sides
    const raceGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.64, 0.06));
    addMesh(blockGroup, raceGeo, secondaryMaterial, 0, 0.78, 0.265);
    addMesh(blockGroup, raceGeo, secondaryMaterial, 0, 0.78, -0.265);

    // 4 sculpted swept delta stabilizing fins around the booster base
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.26, -0.06);
    finShape.lineTo(0.26, 0.14);
    finShape.lineTo(0.02, 0.46);
    finShape.lineTo(0, 0.46);
    finShape.closePath();
    const finGeo = trackGeo(
      new THREE.ExtrudeGeometry(finShape, {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 1,
      }),
    );
    finGeo.translate(0, 0, -0.018);
    const finTipGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.22, 0.055));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const finWrap = new THREE.Group();
      finWrap.rotation.y = a;
      const fin = addMesh(finWrap, finGeo, primaryMaterial, 0.24, 0.4, 0);
      fin.castShadow = true;
      addMesh(finWrap, finTipGeo, accentMaterial, 0.5, 0.44, 0);
      blockGroup.add(finWrap);
    }

    // Interstage separation truss ring (contrasting dark machined band + cobalt ribs)
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.275, 0.275, 0.16, 28)), secondaryMaterial, 0, 1.2, 0);
    const ribGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.14, 0.04));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = addMesh(blockGroup, ribGeo, accentMaterial, Math.cos(a) * 0.276, 1.2, Math.sin(a) * 0.276);
      r.rotation.y = -a + Math.PI / 2;
    }

    // Stage 2 cryogenic upper tank
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.23, 0.25, 0.4, 28)), primaryMaterial, 0, 1.48, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.244, 0.244, 0.055, 28)), accentMaterial, 0, 1.56, 0);
    // Capsule adapter ring
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.21, 0.235, 0.07, 28)), secondaryMaterial, 0, 1.71, 0);

    // Payload fairing & ogive nose cone via LatheGeometry
    const nosePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const y = t * 0.36;
      const r = 0.215 * Math.pow(1 - t * t, 0.72);
      nosePts.push(new THREE.Vector2(Math.max(0.012, r), y));
    }
    addMesh(blockGroup, trackGeo(new THREE.LatheGeometry(nosePts, 28)), primaryMaterial, 0, 1.74, 0);
    // Dark anodized nose cap & telemetry probe spire
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.02, 0.075, 0.08, 20)), secondaryMaterial, 0, 2.08, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.008, 0.016, 0.14, 10)), accentMaterial, 0, 2.14, 0);
  } else if (spec.id === 'gerbang') {
    // ---- 02: MERCUSUAR PESISIR (coastal lighthouse with glowing Fresnel lens) ----
    // Wide stepped rocky seawall foundation plinth
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 0.16, 8)), secondaryMaterial, 0, 0.08, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.46, 0.5, 0.12, 8)), primaryMaterial, 0, 0.22, 0);

    // Tapered lighthouse masonry shaft
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.22, 0.35, 1.18, 24)), primaryMaterial, 0, 0.87, 0);
    // Iconic horizontal coastal warning bands (high-contrast maritime stripes!)
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.326, 0.344, 0.16, 24)), accentMaterial, 0, 0.54, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.284, 0.302, 0.16, 24)), secondaryMaterial, 0, 0.92, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.244, 0.262, 0.15, 24)), accentMaterial, 0, 1.28, 0);

    // Entrance doorway frame & arched step on +Z face
    addMesh(blockGroup, trackGeo(new THREE.BoxGeometry(0.22, 0.3, 0.1)), secondaryMaterial, 0, 0.42, 0.31);
    addMesh(blockGroup, trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.12)), accentMaterial, 0, 0.4, 0.32);

    // Recessed stairwell slit windows spiralling up the tower
    const winGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.13, 0.05));
    addMesh(blockGroup, winGeo, secondaryMaterial, 0.0, 0.78, 0.31);
    addMesh(blockGroup, winGeo, secondaryMaterial, 0.26, 1.08, 0.0).rotation.y = Math.PI / 2;
    addMesh(blockGroup, winGeo, secondaryMaterial, -0.25, 0.78, 0.0).rotation.y = Math.PI / 2;

    // Cantilevered observation gallery deck & corbel brackets
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.38, 0.29, 0.09, 24)), secondaryMaterial, 0, 1.47, 0);
    const bracketGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.12, 0.14));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = addMesh(blockGroup, bracketGeo, secondaryMaterial, Math.cos(a) * 0.27, 1.4, Math.sin(a) * 0.27);
      b.rotation.y = -a + Math.PI / 2;
    }

    // Balcony circular railing posts & top handrail
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      addMesh(blockGroup, postGeo, accentMaterial, Math.cos(a) * 0.35, 1.58, Math.sin(a) * 0.35);
    }
    const railRing = addMesh(blockGroup, trackGeo(new THREE.TorusGeometry(0.35, 0.016, 8, 28)), accentMaterial, 0, 1.65, 0);
    railRing.rotation.x = Math.PI / 2;

    // Inner glowing Fresnel lantern core (warm sunlit amber beacon!)
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.0,
        roughness: 0.16,
        metalness: 0.04,
      }),
    );
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 16)), beaconMat, 0, 1.72, 0);
    // Concentric Fresnel prism rings around the beacon core
    const fresnelRingGeo = trackGeo(new THREE.TorusGeometry(0.135, 0.012, 8, 24));
    for (const fy of [1.66, 1.72, 1.78]) {
      addMesh(blockGroup, fresnelRingGeo, secondaryMaterial, 0, fy, 0).rotation.x = Math.PI / 2;
    }

    // Translucent glass lantern enclosure cylinder + vertical muntin bars
    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        metalness: 0.05,
        transparent: true,
        opacity: 0.38,
        clearcoat: 1.0,
      }),
    );
    const glassMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.32, 24)), glassMat);
    glassMesh.position.set(0, 1.72, 0);
    blockGroup.add(glassMesh);

    const muntinGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.33, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(blockGroup, muntinGeo, secondaryMaterial, Math.cos(a) * 0.212, 1.72, Math.sin(a) * 0.212);
    }

    // Domed cupola roof, cornice ring & lightning spire finial
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.24, 0.23, 0.05, 24)), secondaryMaterial, 0, 1.89, 0);
    const domeGeo = trackGeo(new THREE.SphereGeometry(0.215, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2));
    addMesh(blockGroup, domeGeo, accentMaterial, 0, 1.9, 0);
    addMesh(blockGroup, trackGeo(new THREE.SphereGeometry(0.045, 14, 12)), secondaryMaterial, 0, 2.11, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.008, 0.016, 0.14, 8)), accentMaterial, 0, 2.14, 0);
  } else {
    // ---- 03: MESIN SILINDER (cutaway single-cylinder engine with piston, cooling fins & flywheel) ----
    // Heavy machined cast bedplate with 4 corner mounting bolts
    addMesh(blockGroup, trackGeo(createBeveledPrism(W * 0.88, 0.15, D * 0.86, 0.05, 0.02)), secondaryMaterial);
    const boltGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 6));
    for (const bx of [-0.48, 0.48]) {
      for (const bz of [-0.28, 0.28]) {
        addMesh(blockGroup, boltGeo, accentMaterial, bx, 0.165, bz);
      }
    }

    // Crankcase sump & cylindrical bearing housing (running along X axis)
    addMesh(blockGroup, trackGeo(createBeveledPrism(0.76, 0.44, 0.56, 0.08, 0.02)), secondaryMaterial, -0.06, 0.15, 0);
    const crankCylGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.82, 24));
    crankCylGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, crankCylGeo, secondaryMaterial, -0.02, 0.44, 0);

    // Main crankshaft protruding rightward into spoked flywheel
    const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 1.06, 18));
    shaftGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, shaftGeo, accentMaterial, 0.04, 0.44, 0);

    // Iconic spoked FLYWHEEL mounted cleanly on +X side!
    const fwGroup = new THREE.Group();
    fwGroup.position.set(0.46, 0.44, 0);
    fwGroup.rotation.y = Math.PI / 2;
    addMesh(fwGroup, trackGeo(new THREE.TorusGeometry(0.32, 0.055, 14, 32)), accentMaterial, 0, 0, 0);
    addMesh(fwGroup, trackGeo(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 18)), secondaryMaterial, 0, 0, 0).rotation.x = Math.PI / 2;
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.58, 0.045));
    for (let i = 0; i < 3; i++) {
      const s = addMesh(fwGroup, spokeGeo, secondaryMaterial, 0, 0, 0);
      s.rotation.z = (i / 3) * Math.PI;
    }
    blockGroup.add(fwGroup);

    // Side counterweighted pulley hub on -X side
    const pulleyGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 20));
    pulleyGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, pulleyGeo, accentMaterial, -0.49, 0.44, 0);

    // Finned Cylinder Block (partially cutaway facing +Z so the gleaming piston & rod show!)
    const finCount = 6;
    const cFinGeo = trackGeo(new THREE.CylinderGeometry(0.33, 0.33, 0.045, 28, 1, false, Math.PI * 0.25, Math.PI * 1.5));
    for (let i = 0; i < finCount; i++) {
      const fy = 0.68 + i * 0.115;
      addMesh(blockGroup, cFinGeo, primaryMaterial, -0.06, fy, 0);
    }
    // Inner dark bore wall (open toward +Z camera side so piston gleams inside!)
    const boreGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 24, 1, false, Math.PI * 0.26, Math.PI * 1.48));
    addMesh(blockGroup, boreGeo, secondaryMaterial, -0.06, 0.96, 0);

    // Bright machined reciprocating PISTON HEAD + compression rings inside cutaway!
    const pistonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.22,
        metalness: 0.92,
      }),
    );
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 24)), pistonMat, -0.06, 1.06, 0);
    for (const ry of [1.11, 1.155]) {
      addMesh(blockGroup, trackGeo(new THREE.TorusGeometry(0.195, 0.014, 8, 24)), accentMaterial, -0.06, ry, 0).rotation.x = Math.PI / 2;
    }
    // Connecting rod linking piston pin down into crankshaft
    addMesh(blockGroup, trackGeo(new THREE.BoxGeometry(0.065, 0.44, 0.05)), accentMaterial, -0.06, 0.74, 0.02);
    // Piston wrist pin visible across front cutaway
    const wristGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.26, 14));
    wristGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, wristGeo, secondaryMaterial, -0.06, 0.98, 0.02);

    // Twin vertical tie bolts flanking the cutaway cylinder
    const tieGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.82, 8));
    addMesh(blockGroup, tieGeo, accentMaterial, -0.34, 1.0, 0.18);
    addMesh(blockGroup, tieGeo, accentMaterial, 0.22, 1.0, 0.18);

    // Overhead Cylinder Head Plate & Ribbed Valve Cover
    addMesh(blockGroup, trackGeo(createBeveledPrism(0.68, 0.14, 0.56, 0.05, 0.018)), secondaryMaterial, -0.06, 1.36, 0);
    addMesh(blockGroup, trackGeo(createBeveledPrism(0.56, 0.22, 0.46, 0.06, 0.02)), primaryMaterial, -0.06, 1.5, 0);
    // Valve cover cooling ribs
    const vRibGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.03, 0.035));
    for (const rz of [-0.12, 0, 0.12]) {
      addMesh(blockGroup, vRibGeo, secondaryMaterial, -0.06, 1.73, rz);
    }

    // Intake / exhaust side manifold pipes jutting left (-X)
    const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 16));
    pipeGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, pipeGeo, secondaryMaterial, -0.46, 1.48, 0.1);
    addMesh(blockGroup, pipeGeo, accentMaterial, -0.46, 1.48, -0.1);
    const flangeGeo = trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 16));
    flangeGeo.rotateZ(Math.PI / 2);
    addMesh(blockGroup, flangeGeo, secondaryMaterial, -0.58, 1.48, 0.1);
    addMesh(blockGroup, flangeGeo, secondaryMaterial, -0.58, 1.48, -0.1);

    // Ceramic Spark Plug & Anodized Cap centered on top
    const ceramicMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.7,
      }),
    );
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.07, 6)), secondaryMaterial, -0.06, 1.755, 0);
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.14, 16)), ceramicMat, -0.06, 1.86, 0);
    addMesh(blockGroup, trackGeo(new THREE.TorusGeometry(0.048, 0.012, 8, 16)), accentMaterial, -0.06, 1.84, 0).rotation.x = Math.PI / 2;
    addMesh(blockGroup, trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.09, 14)), accentMaterial, -0.06, 1.97, 0);
  }

  // ---- 2. Bottom-Hinged Perforated 2D Board ("pintu terbalik, engsel di bawah") ----
  const boardPivot = new THREE.Group();
  boardPivot.name = `hinged-door-pivot-${spec.id}`;
  // Pivot lies directly on the floor hinge axis (z = 0, y = boardThickness / 2)
  boardPivot.position.set(0, spec.boardThickness / 2, 0);

  // Outer shape spans x in [-W/2, +W/2], y in [0, boardHeight] (hinged cleanly at y = 0!)
  const boardShape = makeRoundedRectPath(
    spec.boardWidth,
    spec.boardHeight,
    0.16,
    spec.boardHeight / 2,
    false,
  ) as THREE.Shape;

  // Real cutout hole centered at `holeCenterFromHinge` above the bottom hinge
  const holePath = makeRoundedRectPath(
    spec.holeWidth,
    spec.holeDepth,
    0.08,
    spec.holeCenterFromHinge,
    true,
  ) as THREE.Path;
  boardShape.holes.push(holePath);

  const bevel = 0.02;
  const extrudeCoreDepth = Math.max(0.04, spec.boardThickness - bevel * 2);
  const boardCoreGeo = trackGeo(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: extrudeCoreDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    }),
  );
  boardCoreGeo.translate(0, 0, -extrudeCoreDepth / 2);
  boardCoreGeo.computeVertexNormals();

  const boardEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.44,
      metalness: 0.36,
    }),
  );
  const boardCapBaseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe5e7eb,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.25,
    }),
  );

  const boardCoreMesh = new THREE.Mesh(boardCoreGeo, [boardCapBaseMat, boardEdgeMat]);
  boardCoreMesh.castShadow = true;
  boardCoreMesh.receiveShadow = true;
  boardPivot.add(boardCoreMesh);

  // Front crisp matte 2D UI plate
  const frontPlateGeo = trackGeo(new THREE.ShapeGeometry(boardShape, 10));
  normalizeHingedBoardUVs(frontPlateGeo, spec.boardWidth, spec.boardHeight, false);
  const frontPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8dce3,
      map: boardFaceTex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const frontPlateMesh = new THREE.Mesh(frontPlateGeo, frontPlateMat);
  frontPlateMesh.position.z = spec.boardThickness / 2 + 0.004;
  frontPlateMesh.receiveShadow = true;
  boardPivot.add(frontPlateMesh);

  // Reverse structural plate facing -Z
  const backPlateGeo = trackGeo(new THREE.ShapeGeometry(boardShape, 10));
  normalizeHingedBoardUVs(backPlateGeo, spec.boardWidth, spec.boardHeight, true);
  backPlateGeo.rotateY(Math.PI);
  const backPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: boardBackTex,
      roughness: 0.64,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const backPlateMesh = new THREE.Mesh(backPlateGeo, backPlateMat);
  backPlateMesh.position.z = -(spec.boardThickness / 2 + 0.004);
  backPlateMesh.receiveShadow = true;
  boardPivot.add(backPlateMesh);

  // Precision anodized cobalt inner collar framing the real cutout hole ("bolongan")
  const collarOuter = makeRoundedRectPath(
    spec.holeWidth + 0.1,
    spec.holeDepth + 0.1,
    0.1,
    spec.holeCenterFromHinge,
    false,
  ) as THREE.Shape;
  const collarInner = makeRoundedRectPath(
    spec.holeWidth,
    spec.holeDepth,
    0.08,
    spec.holeCenterFromHinge,
    true,
  ) as THREE.Path;
  collarOuter.holes.push(collarInner);
  const collarGeo = trackGeo(
    new THREE.ExtrudeGeometry(collarOuter, {
      depth: spec.boardThickness + 0.024,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
      curveSegments: 8,
    }),
  );
  collarGeo.translate(0, 0, -(spec.boardThickness + 0.024) / 2);
  collarGeo.computeVertexNormals();
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.34,
      metalness: 0.68,
    }),
  );
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;
  boardPivot.add(collarMesh);

  // ---- 3. Machined Floor Hinges visibly anchoring the bottom edge of the inverted door ----
  const hingeBaseGroup = new THREE.Group();
  hingeBaseGroup.name = `floor-hinges-${spec.id}`;
  const hingeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.32,
      metalness: 0.85,
    }),
  );
  const hingePinGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.56, 16));
  hingePinGeo.rotateZ(Math.PI / 2);
  const hingePlateGeo = trackGeo(new THREE.BoxGeometry(0.64, 0.04, 0.36));

  const hingeOffsets = [-spec.boardWidth * 0.32, spec.boardWidth * 0.32];
  for (const hx of hingeOffsets) {
    // Barrel pin right along the hinge axis (0, boardThickness/2, 0)
    addMesh(hingeBaseGroup, hingePinGeo, hingeMat, hx, spec.boardThickness / 2, 0);
    // Floor anchor plate bolted under the hinge
    addMesh(hingeBaseGroup, hingePlateGeo, hingeMat, hx, 0.02, 0.06);
  }

  // Slender floor threshold rail connecting both hinges visually
  const railGeo = trackGeo(new THREE.BoxGeometry(spec.boardWidth * 0.92, 0.024, 0.14));
  addMesh(hingeBaseGroup, railGeo, secondaryMaterial, 0, 0.012, 0);

  return {
    blockGroup,
    primaryMaterial,
    secondaryMaterial,
    accentMaterial,
    boardPivot,
    hingeBaseGroup,
    geometries,
    materials,
  };
}

export interface ViewportDoorRig {
  boardPivot: THREE.Group;
  hingeBaseGroup: THREE.Group;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

function makeOffsetRoundedRectPath(
  w: number,
  h: number,
  r: number,
  centerX: number,
  centerY: number,
  asHole = false,
): THREE.Shape | THREE.Path {
  const path = asHole ? new THREE.Path() : new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  const x0 = centerX - hw;
  const x1 = centerX + hw;
  const y0 = centerY - hh;
  const y1 = centerY + hh;

  if (asHole) {
    // Clockwise winding for real cutout hole inside CCW Shape
    path.moveTo(x0 + cr, y0);
    path.quadraticCurveTo(x0, y0, x0, y0 + cr);
    path.lineTo(x0, y1 - cr);
    path.quadraticCurveTo(x0, y1, x0 + cr, y1);
    path.lineTo(x1 - cr, y1);
    path.quadraticCurveTo(x1, y1, x1, y1 - cr);
    path.lineTo(x1, y0 + cr);
    path.quadraticCurveTo(x1, y0, x1 - cr, y0);
    path.lineTo(x0 + cr, y0);
  } else {
    path.moveTo(x0 + cr, y0);
    path.lineTo(x1 - cr, y0);
    path.quadraticCurveTo(x1, y0, x1, y0 + cr);
    path.lineTo(x1, y1 - cr);
    path.quadraticCurveTo(x1, y1, x1 - cr, y1);
    path.lineTo(x0 + cr, y1);
    path.quadraticCurveTo(x0, y1, x0, y1 - cr);
    path.lineTo(x0, y0 + cr);
    path.quadraticCurveTo(x0, y0, x0 + cr, y0);
  }
  return path;
}

/**
 * Builds the ENTIRE 2D webpage as a crisp bottom-hinged architectural slab
 * with a real cutout hole aligned pixel-for-pixel to the active specimen aperture.
 * Anchored at bottom hinge (0, thickness/2, 0). Setting `boardPivot.rotation.x = -theta`
 * swings the whole website smoothly backward flat onto the studio floor!
 */
export function buildViewportDoorRig(
  layout: {
    boardWidth: number;
    boardHeight: number;
    boardThickness: number;
    holeCenterX: number;
    holeCenterY: number;
    holeWidth: number;
    holeHeight: number;
  },
  frontTex: THREE.CanvasTexture,
  backTex: THREE.CanvasTexture,
): ViewportDoorRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const boardPivot = new THREE.Group();
  boardPivot.name = 'viewport-hinged-door-pivot';
  // Bottom edge rests cleanly on y = 0 when upright; center of thickness is y = T/2
  boardPivot.position.set(0, layout.boardThickness / 2, 0);

  // Outer slab rectangle matching the FULL 2D viewport pixel-for-pixel
  const outerShape = makeOffsetRoundedRectPath(
    layout.boardWidth,
    layout.boardHeight,
    0.04,
    0,
    layout.boardHeight / 2,
    false,
  ) as THREE.Shape;

  // Real physical cutout hole aligned to the card's aperture window
  const holePath = makeOffsetRoundedRectPath(
    layout.holeWidth,
    layout.holeHeight,
    0.055,
    layout.holeCenterX,
    layout.holeCenterY,
    true,
  ) as THREE.Path;
  outerShape.holes.push(holePath);

  const bevel = 0.012;
  const extrudeCoreDepth = Math.max(0.04, layout.boardThickness - bevel * 2);
  const coreGeo = trackGeo(
    new THREE.ExtrudeGeometry(outerShape, {
      depth: extrudeCoreDepth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 6,
    }),
  );
  coreGeo.translate(0, 0, -extrudeCoreDepth / 2);
  coreGeo.computeVertexNormals();

  const edgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.42,
      metalness: 0.42,
    }),
  );
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f2f4,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.15,
    }),
  );

  const coreMesh = new THREE.Mesh(coreGeo, [capMat, edgeMat]);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  boardPivot.add(coreMesh);

  // Front crisp live-captured 2D webpage face (unlit-leaning matte so colors match HTML 1:1!)
  const frontGeo = trackGeo(new THREE.ShapeGeometry(outerShape, 8));
  normalizeHingedBoardUVs(frontGeo, layout.boardWidth, layout.boardHeight, false);
  const frontMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: frontTex,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  // Front surface sits squarely at world z = 0 when upright (offset slightly from core bevel)
  frontMesh.position.z = layout.boardThickness / 2 + 0.002;
  boardPivot.add(frontMesh);

  // Subtle translucent shadow-receiving overlay on the front face so the 3D block casts real
  // grounded shadow onto the fallen 2D webpage without washing out the HTML colors!
  const shadowCatchGeo = trackGeo(new THREE.ShapeGeometry(outerShape, 8));
  const shadowCatchMat = trackMat(
    new THREE.ShadowMaterial({
      color: 0x0f172a,
      opacity: 0.24,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const shadowCatchMesh = new THREE.Mesh(shadowCatchGeo, shadowCatchMat);
  shadowCatchMesh.position.z = layout.boardThickness / 2 + 0.004;
  shadowCatchMesh.receiveShadow = true;
  boardPivot.add(shadowCatchMesh);

  // Reverse structural plate facing -Z (visible when orbiting behind or under the fallen page)
  const backGeo = trackGeo(new THREE.ShapeGeometry(outerShape, 8));
  normalizeHingedBoardUVs(backGeo, layout.boardWidth, layout.boardHeight, true);
  backGeo.rotateY(Math.PI);
  const backMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backTex,
      roughness: 0.68,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.z = -(layout.boardThickness / 2 + 0.002);
  backMesh.receiveShadow = true;
  boardPivot.add(backMesh);

  // Crisp anodized cobalt inner hole rim highlighting the cutout thickness as the page falls
  const collarOuter = makeOffsetRoundedRectPath(
    layout.holeWidth + 0.06,
    layout.holeHeight + 0.06,
    0.075,
    layout.holeCenterX,
    layout.holeCenterY,
    false,
  ) as THREE.Shape;
  const collarInner = makeOffsetRoundedRectPath(
    layout.holeWidth,
    layout.holeHeight,
    0.055,
    layout.holeCenterX,
    layout.holeCenterY,
    true,
  ) as THREE.Path;
  collarOuter.holes.push(collarInner);
  const collarGeo = trackGeo(
    new THREE.ExtrudeGeometry(collarOuter, {
      depth: layout.boardThickness + 0.016,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
      curveSegments: 6,
    }),
  );
  collarGeo.translate(0, 0, -(layout.boardThickness + 0.016) / 2);
  collarGeo.computeVertexNormals();
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.34,
      metalness: 0.65,
    }),
  );
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.castShadow = true;
  collarMesh.receiveShadow = true;
  boardPivot.add(collarMesh);

  // Machined steel floor hinges along the bottom edge of the 2D viewport
  const hingeBaseGroup = new THREE.Group();
  hingeBaseGroup.name = 'viewport-floor-hinges';
  const hingeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.34,
      metalness: 0.85,
    }),
  );
  const pinLen = Math.min(0.65, layout.boardWidth * 0.14);
  const hingePinGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.058, pinLen, 14));
  hingePinGeo.rotateZ(Math.PI / 2);
  const hingePlateGeo = trackGeo(new THREE.BoxGeometry(pinLen + 0.1, 0.036, 0.28));

  const hxSpread = layout.boardWidth * 0.34;
  for (const hx of [-hxSpread, 0, hxSpread]) {
    if (hx === 0 && layout.boardWidth < 4.5) continue;
    const pin = new THREE.Mesh(hingePinGeo, hingeMat);
    pin.position.set(hx, layout.boardThickness / 2, 0);
    pin.castShadow = true;
    hingeBaseGroup.add(pin);

    const plate = new THREE.Mesh(hingePlateGeo, hingeMat);
    plate.position.set(hx, 0.018, 0.04);
    plate.receiveShadow = true;
    hingeBaseGroup.add(plate);
  }

  // Slender floor threshold rail tying the bottom hinge line together
  const railGeo = trackGeo(new THREE.BoxGeometry(layout.boardWidth * 0.96, 0.02, 0.12));
  const railMesh = new THREE.Mesh(railGeo, hingeMat);
  railMesh.position.set(0, 0.01, 0);
  railMesh.receiveShadow = true;
  hingeBaseGroup.add(railMesh);

  return {
    boardPivot,
    hingeBaseGroup,
    geometries,
    materials,
  };
}
