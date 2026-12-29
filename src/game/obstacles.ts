import * as THREE from 'three';
import { LANE_POSITIONS, LANE_WIDTH } from './constants';

export type ObstacleKind =
  | 'hurdle'
  | 'laser_gate'
  | 'wall'
  | 'hammer'
  | 'boulder'
  | 'crusher'
  | 'popup_trap'
  | 'boost_pad'
  | 'falling_gap'
  | 'finish_gate';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  mesh: THREE.Group;
  lane: number; // 0, 1, 2 (or 1 for full-width)
  z: number;
  halfWidth: number;
  depth: number;
  height: number;
  bottomY: number;
  phase: number;
  speed: number;
  passed: boolean;
  nearMissed: boolean;
  triggered: boolean;
  animPart?: THREE.Object3D;
  secondaryPart?: THREE.Object3D;
  rollAngle?: number;
  crusherDir?: number;
}

export interface CollectibleEntity {
  id: number;
  kind: 'coin' | 'ruby_coin' | 'mega_coin' | 'gem' | 'shield' | 'magnet' | 'heart';
  mesh: THREE.Object3D;
  haloPart?: THREE.Object3D;
  lane: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

export interface SharedAssets {
  hazardMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  laserMat: THREE.MeshBasicMaterial;
  laserWarnMat: THREE.MeshStandardMaterial;
  boostMat: THREE.MeshBasicMaterial;
  boulderMat: THREE.MeshStandardMaterial;
  coinMat: THREE.MeshStandardMaterial;
  coinFaceMat: THREE.MeshStandardMaterial;
  rubyCoinFaceMat: THREE.MeshStandardMaterial;
  rubyRimMat: THREE.MeshStandardMaterial;
  megaCoinFaceMat: THREE.MeshStandardMaterial;
  megaHaloMat: THREE.MeshBasicMaterial;
  gemMat: THREE.MeshStandardMaterial;
  heartMat: THREE.MeshStandardMaterial;
  shieldMat: THREE.MeshStandardMaterial;
  magnetRedMat: THREE.MeshStandardMaterial;
  magnetSilverMat: THREE.MeshStandardMaterial;
  checkerMat: THREE.MeshStandardMaterial;
  spikeMat: THREE.MeshStandardMaterial;
  gapWarnMat: THREE.MeshStandardMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  geos: {
    hurdleBeam: THREE.BoxGeometry;
    hurdlePost: THREE.CylinderGeometry;
    hurdleCap: THREE.SphereGeometry;
    laserPylon: THREE.BoxGeometry;
    laserTopBar: THREE.BoxGeometry;
    laserBeam1: THREE.CylinderGeometry;
    laserBeam2: THREE.CylinderGeometry;
    laserPanel: THREE.BoxGeometry;
    wallBody: THREE.BoxGeometry;
    wallBase: THREE.BoxGeometry;
    wallStripe: THREE.BoxGeometry;
    wallCrown: THREE.BoxGeometry;
    hammerPillar: THREE.BoxGeometry;
    hammerGantry: THREE.BoxGeometry;
    hammerHub: THREE.CylinderGeometry;
    hammerArm: THREE.BoxGeometry;
    hammerHead: THREE.CylinderGeometry;
    hammerBand: THREE.CylinderGeometry;
    boulderBall: THREE.SphereGeometry;
    boulderShadow: THREE.PlaneGeometry;
    crusherRail: THREE.BoxGeometry;
    crusherBlock: THREE.BoxGeometry;
    crusherBumper: THREE.BoxGeometry;
    crusherCap: THREE.BoxGeometry;
    popupPlate: THREE.BoxGeometry;
    popupTrim: THREE.BoxGeometry;
    popupSpike: THREE.ConeGeometry;
    gapSlab: THREE.BoxGeometry;
    gapEdge: THREE.BoxGeometry;
    boostPad: THREE.PlaneGeometry;
    boostRim: THREE.BoxGeometry;
    finishPillar: THREE.BoxGeometry;
    finishBanner: THREE.BoxGeometry;
    finishStar: THREE.OctahedronGeometry;
    finishStrip: THREE.PlaneGeometry;
  };
  dispose: () => void;
}

export function createSharedAssets(
  hazardTex: THREE.Texture,
  boostTex: THREE.Texture,
  checkerTex: THREE.Texture,
  boulderTex: THREE.Texture,
  shadowTex: THREE.Texture,
  coinFaceTex: THREE.Texture,
  rubyFaceTex: THREE.Texture,
  megaFaceTex: THREE.Texture
): SharedAssets {
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.42,
    metalness: 0.18,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.25,
    metalness: 0.82,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.48,
    metalness: 0.65,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    roughness: 0.34,
    metalness: 0.18,
  });
  const laserMat = new THREE.MeshBasicMaterial({
    color: '#FF2A6D',
  });
  const laserWarnMat = new THREE.MeshStandardMaterial({
    color: '#FF2A6D',
    emissive: '#FF2A6D',
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.3,
  });
  const boostMat = new THREE.MeshBasicMaterial({
    map: boostTex,
  });
  const boulderMat = new THREE.MeshStandardMaterial({
    map: boulderTex,
    roughness: 0.38,
    metalness: 0.35,
  });
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#FDE047',
    emissive: '#D97706',
    emissiveIntensity: 0.34,
    roughness: 0.16,
    metalness: 0.9,
  });
  const coinFaceMat = new THREE.MeshStandardMaterial({
    map: coinFaceTex,
    emissive: '#B45309',
    emissiveIntensity: 0.24,
    roughness: 0.18,
    metalness: 0.72,
  });
  const rubyRimMat = new THREE.MeshStandardMaterial({
    color: '#FACC15',
    emissive: '#E11D48',
    emissiveIntensity: 0.42,
    roughness: 0.15,
    metalness: 0.88,
  });
  const rubyCoinFaceMat = new THREE.MeshStandardMaterial({
    map: rubyFaceTex,
    emissive: '#BE123C',
    emissiveIntensity: 0.34,
    roughness: 0.16,
    metalness: 0.65,
  });
  const megaCoinFaceMat = new THREE.MeshStandardMaterial({
    map: megaFaceTex,
    emissive: '#06B6D4',
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.6,
  });
  const megaHaloMat = new THREE.MeshBasicMaterial({
    color: '#67E8F9',
    transparent: true,
    opacity: 0.88,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: '#E879F9',
    emissive: '#C026D3',
    emissiveIntensity: 0.48,
    roughness: 0.12,
    metalness: 0.55,
  });
  const heartMat = new THREE.MeshStandardMaterial({
    color: '#FB7185',
    emissive: '#E11D48',
    emissiveIntensity: 0.52,
    roughness: 0.14,
    metalness: 0.62,
  });
  const shieldMat = new THREE.MeshStandardMaterial({
    color: '#22D3EE',
    emissive: '#06B6D4',
    emissiveIntensity: 0.55,
    roughness: 0.12,
    metalness: 0.4,
    transparent: true,
    opacity: 0.85,
  });
  const magnetRedMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    emissive: '#991B1B',
    emissiveIntensity: 0.28,
    roughness: 0.3,
    metalness: 0.4,
  });
  const magnetSilverMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.2,
    metalness: 0.85,
  });
  const checkerMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    roughness: 0.35,
    metalness: 0.1,
  });
  const spikeMat = new THREE.MeshStandardMaterial({
    color: '#F97316',
    emissive: '#9A3412',
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.6,
  });
  const gapWarnMat = new THREE.MeshStandardMaterial({
    color: '#F43F5E',
    emissive: '#BE123C',
    emissiveIntensity: 0.45,
    roughness: 0.5,
    metalness: 0.15,
  });
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });

  const all = [
    hazardMat,
    steelMat,
    darkSteelMat,
    wallMat,
    laserMat,
    laserWarnMat,
    boostMat,
    boulderMat,
    coinMat,
    coinFaceMat,
    rubyCoinFaceMat,
    rubyRimMat,
    megaCoinFaceMat,
    megaHaloMat,
    gemMat,
    heartMat,
    shieldMat,
    magnetRedMat,
    magnetSilverMat,
    checkerMat,
    spikeMat,
    gapWarnMat,
    contactShadowMat,
  ];

  const archSpan = LANE_WIDTH * 3.3;
  const archW = LANE_WIDTH * 3.15;
  const geos: SharedAssets['geos'] = {
    hurdleBeam: new THREE.BoxGeometry(LANE_WIDTH * 0.84, 0.58, 0.36),
    hurdlePost: new THREE.CylinderGeometry(0.09, 0.11, 0.96, 8),
    hurdleCap: new THREE.SphereGeometry(0.11, 8, 6),
    laserPylon: new THREE.BoxGeometry(0.26, 2.8, 0.34),
    laserTopBar: new THREE.BoxGeometry(LANE_WIDTH * 0.92, 0.28, 0.38),
    laserBeam1: new THREE.CylinderGeometry(0.08, 0.08, LANE_WIDTH * 0.84, 8),
    laserBeam2: new THREE.CylinderGeometry(0.06, 0.06, LANE_WIDTH * 0.84, 8),
    laserPanel: new THREE.BoxGeometry(LANE_WIDTH * 0.82, 0.56, 0.14),
    wallBody: new THREE.BoxGeometry(LANE_WIDTH * 0.88, 2.5, 1.3),
    wallBase: new THREE.BoxGeometry(LANE_WIDTH * 0.92, 0.32, 1.36),
    wallStripe: new THREE.BoxGeometry(LANE_WIDTH * 0.82, 0.45, 1.34),
    wallCrown: new THREE.BoxGeometry(LANE_WIDTH * 0.94, 0.2, 1.4),
    hammerPillar: new THREE.BoxGeometry(0.45, 5.2, 0.55),
    hammerGantry: new THREE.BoxGeometry(archSpan + 0.5, 0.52, 0.6),
    hammerHub: new THREE.CylinderGeometry(0.32, 0.32, 0.72, 12),
    hammerArm: new THREE.BoxGeometry(0.24, 3.85, 0.24),
    hammerHead: new THREE.CylinderGeometry(0.62, 0.62, 1.55, 14),
    hammerBand: new THREE.CylinderGeometry(0.66, 0.66, 0.22, 14),
    boulderBall: new THREE.SphereGeometry(0.95, 18, 14),
    boulderShadow: new THREE.PlaneGeometry(2.2, 2.2),
    crusherRail: new THREE.BoxGeometry(LANE_WIDTH * 3.1, 0.16, 0.28),
    crusherBlock: new THREE.BoxGeometry(LANE_WIDTH * 0.84, 2.15, 0.92),
    crusherBumper: new THREE.BoxGeometry(LANE_WIDTH * 0.9, 0.34, 1.0),
    crusherCap: new THREE.BoxGeometry(LANE_WIDTH * 0.9, 0.24, 0.98),
    popupPlate: new THREE.BoxGeometry(LANE_WIDTH * 0.86, 0.1, 1.4),
    popupTrim: new THREE.BoxGeometry(LANE_WIDTH * 0.9, 0.08, 1.46),
    popupSpike: new THREE.ConeGeometry(0.18, 0.92, 6),
    gapSlab: new THREE.BoxGeometry(LANE_WIDTH * 0.94, 0.42, 4.4),
    gapEdge: new THREE.BoxGeometry(LANE_WIDTH * 0.96, 0.14, 4.44),
    boostPad: new THREE.PlaneGeometry(LANE_WIDTH * 0.78, 3.8),
    boostRim: new THREE.BoxGeometry(LANE_WIDTH * 0.86, 0.06, 3.9),
    finishPillar: new THREE.BoxGeometry(0.65, 5.4, 0.65),
    finishBanner: new THREE.BoxGeometry(archW + 0.8, 1.45, 0.55),
    finishStar: new THREE.OctahedronGeometry(0.42, 0),
    finishStrip: new THREE.PlaneGeometry(archW - 0.5, 1.8),
  };

  return {
    hazardMat,
    steelMat,
    darkSteelMat,
    wallMat,
    laserMat,
    laserWarnMat,
    boostMat,
    boulderMat,
    coinMat,
    coinFaceMat,
    rubyCoinFaceMat,
    rubyRimMat,
    megaCoinFaceMat,
    megaHaloMat,
    gemMat,
    heartMat,
    shieldMat,
    magnetRedMat,
    magnetSilverMat,
    checkerMat,
    spikeMat,
    gapWarnMat,
    contactShadowMat,
    geos,
    dispose: () => {
      all.forEach((m) => m.dispose());
      Object.values(geos).forEach((g) => g.dispose());
    },
  };
}

let nextObsId = 1;

export function createObstacle(
  kind: ObstacleKind,
  lane: number,
  z: number,
  assets: SharedAssets,
  rng: () => number
): ObstacleEntity {
  const group = new THREE.Group();
  const x = LANE_POSITIONS[lane] ?? 0;

  const { geos } = assets;

  if (kind === 'hurdle') {
    // Low barrier to JUMP over
    const beam = new THREE.Mesh(geos.hurdleBeam, assets.hazardMat);
    beam.position.y = 0.62;
    beam.castShadow = true;
    const postL = new THREE.Mesh(geos.hurdlePost, assets.darkSteelMat);
    postL.position.set(-LANE_WIDTH * 0.41, 0.48, 0);
    const postR = new THREE.Mesh(geos.hurdlePost, assets.darkSteelMat);
    postR.position.set(LANE_WIDTH * 0.41, 0.48, 0);
    const capL = new THREE.Mesh(geos.hurdleCap, assets.spikeMat);
    capL.position.set(-LANE_WIDTH * 0.41, 0.98, 0);
    const capR = new THREE.Mesh(geos.hurdleCap, assets.spikeMat);
    capR.position.set(LANE_WIDTH * 0.41, 0.98, 0);
    group.add(beam, postL, postR, capL, capR);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.42,
      depth: 0.42,
      height: 0.96,
      bottomY: 0,
      phase: rng() * Math.PI * 2,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
    };
  }

  if (kind === 'laser_gate') {
    // Overhead laser barrier to SLIDE under (clearance under y = 0.92)
    const pL = new THREE.Mesh(geos.laserPylon, assets.darkSteelMat);
    pL.position.set(-LANE_WIDTH * 0.44, 1.4, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(geos.laserPylon, assets.darkSteelMat);
    pR.position.set(LANE_WIDTH * 0.44, 1.4, 0);
    pR.castShadow = true;

    const topBar = new THREE.Mesh(geos.laserTopBar, assets.hazardMat);
    topBar.position.y = 2.68;

    const beamGroup = new THREE.Group();
    const beam1 = new THREE.Mesh(geos.laserBeam1, assets.laserMat);
    beam1.rotation.z = Math.PI / 2;
    beam1.position.y = 1.18;
    const beam2 = new THREE.Mesh(geos.laserBeam2, assets.laserWarnMat);
    beam2.rotation.z = Math.PI / 2;
    beam2.position.y = 1.68;
    const panel = new THREE.Mesh(geos.laserPanel, assets.laserWarnMat);
    panel.position.y = 1.45;
    beamGroup.add(beam1, beam2, panel);

    group.add(pL, pR, topBar, beamGroup);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.42,
      depth: 0.36,
      height: 2.6,
      bottomY: 0.98, // player sliding (height 0.68) zips cleanly underneath!
      phase: rng() * Math.PI * 2,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: beamGroup,
    };
  }

  if (kind === 'wall') {
    // Tall arcade block to DODGE lane around
    const body = new THREE.Mesh(geos.wallBody, assets.wallMat);
    body.position.y = 1.25;
    body.castShadow = true;
    const base = new THREE.Mesh(geos.wallBase, assets.darkSteelMat);
    base.position.y = 0.16;
    const stripe = new THREE.Mesh(geos.wallStripe, assets.hazardMat);
    stripe.position.y = 2.05;
    const crown = new THREE.Mesh(geos.wallCrown, assets.darkSteelMat);
    crown.position.y = 2.55;
    group.add(base, body, stripe, crown);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.44,
      depth: 0.72,
      height: 2.65,
      bottomY: 0,
      phase: 0,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
    };
  }

  if (kind === 'hammer') {
    // Huge overhead gantry swinging hammer pendulum across all 3 lanes!
    const archSpan = LANE_WIDTH * 3.3;
    const leftP = new THREE.Mesh(geos.hammerPillar, assets.darkSteelMat);
    leftP.position.set(-archSpan / 2, 2.6, 0);
    const rightP = new THREE.Mesh(geos.hammerPillar, assets.darkSteelMat);
    rightP.position.set(archSpan / 2, 2.6, 0);
    const topGantry = new THREE.Mesh(geos.hammerGantry, assets.hazardMat);
    topGantry.position.set(0, 5.05, 0);

    const pivot = new THREE.Group();
    pivot.position.set(0, 4.9, 0);

    const hub = new THREE.Mesh(geos.hammerHub, assets.steelMat);
    hub.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(geos.hammerArm, assets.steelMat);
    arm.position.y = -1.92;
    const head = new THREE.Mesh(geos.hammerHead, assets.wallMat);
    head.rotation.z = Math.PI / 2;
    head.position.y = -3.8;
    head.castShadow = true;
    const bandL = new THREE.Mesh(geos.hammerBand, assets.hazardMat);
    bandL.rotation.z = Math.PI / 2;
    bandL.position.set(-0.62, -3.8, 0);
    const bandR = new THREE.Mesh(geos.hammerBand, assets.hazardMat);
    bandR.rotation.z = Math.PI / 2;
    bandR.position.set(0.62, -3.8, 0);
    pivot.add(hub, arm, head, bandL, bandR);

    group.add(leftP, rightP, topGantry, pivot);
    group.position.set(0, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane: 1,
      z,
      halfWidth: 0.78,
      depth: 0.65,
      height: 1.75,
      bottomY: 0,
      phase: rng() * Math.PI * 2,
      speed: 2.3 + rng() * 0.85,
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: pivot,
      secondaryPart: head,
    };
  }

  if (kind === 'boulder') {
    // Giant rolling ball rushing down a lane toward the player!
    const ball = new THREE.Mesh(geos.boulderBall, assets.boulderMat);
    ball.position.y = 0.95;
    ball.castShadow = true;
    const shadow = new THREE.Mesh(geos.boulderShadow, assets.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    group.add(ball, shadow);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: 0.86,
      depth: 0.88,
      height: 1.9,
      bottomY: 0,
      phase: 0,
      speed: 9.5 + rng() * 4.5, // rolls toward player (+Z)
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: ball,
      rollAngle: 0,
    };
  }

  if (kind === 'crusher') {
    // Sliding block that glides smoothly across the full track width on a steel rail
    const rail = new THREE.Mesh(geos.crusherRail, assets.darkSteelMat);
    rail.position.y = 0.08;
    const slider = new THREE.Group();
    const block = new THREE.Mesh(geos.crusherBlock, assets.hazardMat);
    block.position.y = 1.15;
    block.castShadow = true;
    const bumper = new THREE.Mesh(geos.crusherBumper, assets.wallMat);
    bumper.position.y = 0.32;
    const cap = new THREE.Mesh(geos.crusherCap, assets.darkSteelMat);
    cap.position.y = 2.22;
    slider.add(block, bumper, cap);
    group.add(rail, slider);
    group.position.set(0, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane: 1,
      z,
      halfWidth: LANE_WIDTH * 0.41,
      depth: 0.56,
      height: 2.3,
      bottomY: 0,
      phase: rng() * Math.PI * 2,
      speed: 1.85 + rng() * 0.85,
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: slider,
      crusherDir: 1,
    };
  }

  if (kind === 'popup_trap') {
    // Floor warning plate that pops sharp cartoon spikes when player nears!
    const plate = new THREE.Mesh(geos.popupPlate, assets.darkSteelMat);
    plate.position.y = 0.05;
    const warnTrim = new THREE.Mesh(geos.popupTrim, assets.spikeMat);
    warnTrim.position.y = 0.03;

    const spikes = new THREE.Group();
    for (let sx = -0.7; sx <= 0.71; sx += 0.7) {
      for (let sz = -0.35; sz <= 0.36; sz += 0.7) {
        const sp = new THREE.Mesh(geos.popupSpike, assets.spikeMat);
        sp.position.set(sx, 0.46, sz);
        spikes.add(sp);
      }
    }
    spikes.position.y = -0.78; // starts recessed!
    group.add(warnTrim, plate, spikes);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.4,
      depth: 0.65,
      height: 0.88,
      bottomY: 0,
      phase: 0,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: spikes,
    };
  }

  if (kind === 'falling_gap') {
    // Cracked warning platform slab that tilts & plunges away!
    const slab = new THREE.Mesh(geos.gapSlab, assets.gapWarnMat);
    slab.position.y = -0.18;
    const edge = new THREE.Mesh(geos.gapEdge, assets.hazardMat);
    edge.position.y = -0.02;
    group.add(slab, edge);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.44,
      depth: 1.95,
      height: 0.2,
      bottomY: -10,
      phase: 0,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
      animPart: slab,
    };
  }

  if (kind === 'boost_pad') {
    const pad = new THREE.Mesh(geos.boostPad, assets.boostMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.04;
    const rim = new THREE.Mesh(geos.boostRim, assets.steelMat);
    rim.position.y = 0.015;
    group.add(rim, pad);
    group.position.set(x, 0, z);
    return {
      id: nextObsId++,
      kind,
      mesh: group,
      lane,
      z,
      halfWidth: LANE_WIDTH * 0.42,
      depth: 1.85,
      height: 0.2,
      bottomY: 0,
      phase: 0,
      speed: 0,
      passed: false,
      nearMissed: false,
      triggered: false,
    };
  }

  // finish_gate
  const archW = LANE_WIDTH * 3.15;
  const pL = new THREE.Mesh(geos.finishPillar, assets.checkerMat);
  pL.position.set(-archW / 2, 2.7, 0);
  const pR = new THREE.Mesh(geos.finishPillar, assets.checkerMat);
  pR.position.set(archW / 2, 2.7, 0);
  const banner = new THREE.Mesh(geos.finishBanner, assets.checkerMat);
  banner.position.set(0, 4.9, 0);
  const sL = new THREE.Mesh(geos.finishStar, assets.coinMat);
  sL.position.set(-archW / 2, 5.8, 0);
  const sR = new THREE.Mesh(geos.finishStar, assets.coinMat);
  sR.position.set(archW / 2, 5.8, 0);
  const strip = new THREE.Mesh(geos.finishStrip, assets.checkerMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.04;
  group.add(pL, pR, banner, sL, sR, strip);
  group.position.set(0, 0, z);
  return {
    id: nextObsId++,
    kind: 'finish_gate',
    mesh: group,
    lane: 1,
    z,
    halfWidth: archW / 2,
    depth: 1.0,
    height: 6.0,
    bottomY: 0,
    phase: 0,
    speed: 0,
    passed: false,
    nearMissed: false,
    triggered: false,
  };
}

let nextColId = 1;
const coinBodyGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.12, 22);
coinBodyGeo.rotateX(Math.PI / 2);
const coinRimGeo = new THREE.TorusGeometry(0.41, 0.068, 10, 24);
const coinHaloGeo = new THREE.TorusGeometry(0.62, 0.032, 6, 28);
const gemGeo = new THREE.OctahedronGeometry(0.46, 0);
const gemHaloGeo = new THREE.TorusGeometry(0.64, 0.028, 6, 24);
const heartShape = new THREE.Shape();
heartShape.moveTo(0, -0.34);
heartShape.bezierCurveTo(0.46, -0.04, 0.5, 0.34, 0.24, 0.42);
heartShape.bezierCurveTo(0.1, 0.46, 0.02, 0.36, 0, 0.26);
heartShape.bezierCurveTo(-0.02, 0.36, -0.1, 0.46, -0.24, 0.42);
heartShape.bezierCurveTo(-0.5, 0.34, -0.46, -0.04, 0, -0.34);
const heartCoinGeo = new THREE.ExtrudeGeometry(heartShape, {
  depth: 0.16,
  bevelEnabled: true,
  bevelSegments: 3,
  steps: 1,
  bevelSize: 0.045,
  bevelThickness: 0.045,
  curveSegments: 16,
});
heartCoinGeo.center();
const shieldOrbGeo = new THREE.SphereGeometry(0.48, 16, 14);
const shieldRingGeo = new THREE.TorusGeometry(0.62, 0.06, 8, 22);
const magnetArcGeo = new THREE.TorusGeometry(0.32, 0.11, 8, 16, Math.PI);
const magnetTipGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10);

export function createCollectible(
  kind: CollectibleEntity['kind'],
  lane: number,
  y: number,
  z: number,
  assets: SharedAssets
): CollectibleEntity {
  const x = LANE_POSITIONS[lane] ?? 0;
  let mesh: THREE.Object3D;
  let haloPart: THREE.Object3D | undefined;

  if (kind === 'coin') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(coinBodyGeo, [assets.coinMat, assets.coinFaceMat, assets.coinFaceMat]);
    const rim = new THREE.Mesh(coinRimGeo, assets.coinMat);
    g.add(core, rim);
    mesh = g;
  } else if (kind === 'ruby_coin') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(coinBodyGeo, [assets.rubyRimMat, assets.rubyCoinFaceMat, assets.rubyCoinFaceMat]);
    const rim = new THREE.Mesh(coinRimGeo, assets.rubyRimMat);
    g.add(core, rim);
    g.scale.setScalar(1.22);
    mesh = g;
  } else if (kind === 'mega_coin') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(coinBodyGeo, [assets.coinMat, assets.megaCoinFaceMat, assets.megaCoinFaceMat]);
    const rim = new THREE.Mesh(coinRimGeo, assets.coinMat);
    const halo = new THREE.Mesh(coinHaloGeo, assets.megaHaloMat);
    halo.rotation.x = Math.PI / 3;
    g.add(core, rim, halo);
    g.scale.setScalar(1.42);
    haloPart = halo;
    mesh = g;
  } else if (kind === 'gem') {
    const g = new THREE.Group();
    const crystal = new THREE.Mesh(gemGeo, assets.gemMat);
    const halo = new THREE.Mesh(gemHaloGeo, assets.coinMat);
    halo.rotation.x = Math.PI / 2.6;
    g.add(crystal, halo);
    haloPart = halo;
    mesh = g;
  } else if (kind === 'heart') {
    const g = new THREE.Group();
    const heart = new THREE.Mesh(heartCoinGeo, assets.heartMat);
    const halo = new THREE.Mesh(gemHaloGeo, assets.coinMat);
    halo.rotation.x = Math.PI / 2.6;
    g.add(heart, halo);
    g.scale.setScalar(1.08);
    haloPart = halo;
    mesh = g;
  } else if (kind === 'shield') {
    const g = new THREE.Group();
    const orb = new THREE.Mesh(shieldOrbGeo, assets.shieldMat);
    const ring = new THREE.Mesh(shieldRingGeo, assets.magnetSilverMat);
    ring.rotation.x = Math.PI / 2.4;
    g.add(orb, ring);
    haloPart = ring;
    mesh = g;
  } else {
    const g = new THREE.Group();
    const arc = new THREE.Mesh(magnetArcGeo, assets.magnetRedMat);
    const tipL = new THREE.Mesh(magnetTipGeo, assets.magnetSilverMat);
    tipL.position.set(-0.32, -0.1, 0);
    const tipR = new THREE.Mesh(magnetTipGeo, assets.magnetSilverMat);
    tipR.position.set(0.32, -0.1, 0);
    g.add(arc, tipL, tipR);
    mesh = g;
  }

  mesh.position.set(x, y, z);
  return {
    id: nextColId++,
    kind,
    mesh,
    haloPart,
    lane,
    x,
    y,
    z,
    collected: false,
  };
}
