import * as THREE from 'three';
import type { CharacterSkin } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  eyesGroup: THREE.Group;
  scarfPivot: THREE.Group;
  scarfTail: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  magnetAura: THREE.Mesh;
  wingsGroup: THREE.Group | null;
  dispose: () => void;
}

export function buildCharacterRig(skin: CharacterSkin): CharacterRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const disposables: { dispose: () => void }[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skin.primary,
      roughness: skin.roughness,
      metalness: skin.metalness,
      emissive: skin.emissive ? new THREE.Color(skin.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: skin.emissive ? 0.25 : 0,
    })
  );

  const secondaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skin.secondary,
      roughness: Math.min(0.9, skin.roughness + 0.26),
      metalness: Math.max(0.05, skin.metalness - 0.18),
    })
  );

  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skin.accent,
      roughness: 0.22,
      metalness: 0.55,
      emissive:
        skin.id === 'prism' || skin.id === 'magma'
          ? new THREE.Color(skin.accent)
          : new THREE.Color(0x000000),
      emissiveIntensity: skin.id === 'prism' || skin.id === 'magma' ? 0.45 : 0,
    })
  );

  const visorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: skin.visor,
      roughness: 0.06,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );

  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.72,
      metalness: 0.14,
    })
  );

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: skin.id === 'magma' ? '#FB923C' : '#38BDF8',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );

  // 1. Torso + belt trim + chest core badge
  const torso = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.32, 0.36, 10, 18)), primaryMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const belt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.315, 0.045, 8, 22)), bootMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.65;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.1)), accentMat);
  buckle.position.set(0, 0.65, -0.31);
  bodyPivot.add(buckle);

  const badge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.18)), accentMat);
  badge.position.set(0, 0.96, -0.25);
  bodyPivot.add(badge);

  // 2. Shoulder pads for crisp heroic 3D silhouette
  const padGeo = trackGeo(new THREE.SphereGeometry(0.16, 12, 10));
  const padL = new THREE.Mesh(padGeo, accentMat);
  padL.scale.set(1.1, 0.72, 1.0);
  padL.position.set(-0.39, 1.12, 0);
  const padR = padL.clone();
  padR.position.x = 0.39;
  bodyPivot.add(padL, padR);

  // 3. Jetpack + twin animated thruster flames
  const pack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.46, 0.25)), secondaryMat);
  pack.position.set(0, 0.92, 0.28);
  pack.castShadow = true;
  bodyPivot.add(pack);

  const packCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12)), accentMat);
  packCore.rotation.x = Math.PI / 2;
  packCore.position.set(0, 0.95, 0.42);
  bodyPivot.add(packCore);

  const nozzleGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.1, 0.2, 12));
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.48, 10));
  flameGeo.rotateX(Math.PI);

  const leftNozzle = new THREE.Mesh(nozzleGeo, bootMat);
  leftNozzle.position.set(-0.12, 0.65, 0.3);
  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.12, 0.36, 0.3);

  const rightNozzle = new THREE.Mesh(nozzleGeo, bootMat);
  rightNozzle.position.set(0.12, 0.65, 0.3);
  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.12, 0.36, 0.3);
  bodyPivot.add(leftNozzle, rightNozzle, leftFlame, rightFlame);

  // 4. Flowing hero wind scarf (two-segment articulated ribbon)
  const scarfPivot = new THREE.Group();
  scarfPivot.position.set(0, 1.18, 0.22);
  const scarfCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.24, 0.065, 8, 20)), accentMat);
  scarfCollar.rotation.x = Math.PI / 2;
  scarfCollar.position.set(0, 0, -0.22);
  bodyPivot.add(scarfCollar);

  const scarfSeg1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.05, 0.46)), accentMat);
  scarfSeg1.position.set(0, 0, 0.2);
  scarfPivot.add(scarfSeg1);

  const scarfTail = new THREE.Group();
  scarfTail.position.set(0, 0, 0.42);
  const scarfSeg2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.44)), accentMat);
  scarfSeg2.position.set(0, 0, 0.2);
  scarfTail.add(scarfSeg2);
  scarfPivot.add(scarfTail);
  bodyPivot.add(scarfPivot);

  // 5. Head + Glossy Visor + Blinking Eyes
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.4, 0);
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.31, 24, 20)), secondaryMat);
  head.scale.set(1.06, 0.96, 1.0);
  head.castShadow = true;
  headPivot.add(head);

  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.21, 0.2)), visorMat);
  visor.position.set(0, 0.02, -0.22);
  headPivot.add(visor);

  const eyesGroup = new THREE.Group();
  eyesGroup.position.set(0, 0.03, -0.325);
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({ color: skin.id === 'magma' ? '#FACC15' : '#FFFFFF' })
  );
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.04, 10, 10));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.scale.set(0.9, 1.15, 0.55);
  leftEye.position.x = -0.105;
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.scale.set(0.9, 1.15, 0.55);
  rightEye.position.x = 0.105;
  eyesGroup.add(leftEye, rightEye);
  headPivot.add(eyesGroup);

  const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.305, 0.038, 10, 26)), primaryMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.08;
  headPivot.add(band);

  // Skin-specific signature accessory
  let wingsGroup: THREE.Group | null = null;
  if (skin.accessory === 'fin') {
    const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.28, 0.38)), accentMat);
    fin.position.set(0, 0.31, 0.06);
    fin.rotation.x = -0.32;
    headPivot.add(fin);
  } else if (skin.accessory === 'bolt') {
    const bolt = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.085, 0.38, 6)), accentMat);
    bolt.position.set(0, 0.39, 0);
    bolt.rotation.z = -0.25;
    headPivot.add(bolt);
  } else if (skin.accessory === 'bunny_ears') {
    const earGeo = trackGeo(new THREE.CapsuleGeometry(0.07, 0.3, 6, 12));
    const earL = new THREE.Mesh(earGeo, primaryMat);
    earL.position.set(-0.15, 0.37, 0);
    earL.rotation.z = 0.16;
    const earR = new THREE.Mesh(earGeo, primaryMat);
    earR.position.set(0.15, 0.37, 0);
    earR.rotation.z = -0.16;
    headPivot.add(earL, earR);
  } else if (skin.accessory === 'crown') {
    const crownBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.21, 0.17, 0.13, 8)), accentMat);
    crownBase.position.set(0, 0.33, 0);
    headPivot.add(crownBase);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.055, 0.15, 6)), primaryMat);
      tip.position.set(Math.cos(a) * 0.16, 0.43, Math.sin(a) * 0.16);
      headPivot.add(tip);
    }
  } else if (skin.accessory === 'horns') {
    const hornGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.34, 8));
    const hL = new THREE.Mesh(hornGeo, accentMat);
    hL.position.set(-0.22, 0.27, -0.02);
    hL.rotation.z = 0.65;
    const hR = new THREE.Mesh(hornGeo, accentMat);
    hR.position.set(0.22, 0.27, -0.02);
    hR.rotation.z = -0.65;
    headPivot.add(hL, hR);
  } else if (skin.accessory === 'crystal') {
    const gem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.15, 0)), accentMat);
    gem.position.set(0, 0.43, 0);
    headPivot.add(gem);
  } else if (skin.accessory === 'wings') {
    wingsGroup = new THREE.Group();
    wingsGroup.position.set(0, 1.0, 0.34);
    const wingGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.22, 0.06));
    const wingL = new THREE.Mesh(wingGeo, accentMat);
    wingL.position.set(-0.48, 0.08, 0.05);
    wingL.rotation.z = 0.28;
    const wingR = new THREE.Mesh(wingGeo, accentMat);
    wingR.position.set(0.48, 0.08, 0.05);
    wingR.rotation.z = -0.28;
    const wingL2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.05)), secondaryMat);
    wingL2.position.set(-0.4, -0.1, 0.07);
    wingL2.rotation.z = 0.12;
    const wingR2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.05)), secondaryMat);
    wingR2.position.set(0.4, -0.1, 0.07);
    wingR2.rotation.z = -0.12;
    wingsGroup.add(wingL, wingR, wingL2, wingR2);
    bodyPivot.add(wingsGroup);
  }

  // 6. Articulated Arms with wrist cuffs & gloves
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.43, 1.08, 0);
    const arm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.092, 0.28, 6, 12)), primaryMat);
    arm.position.y = -0.18;
    arm.castShadow = true;
    const cuff = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.1, 0.025, 6, 14)), accentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.28;
    const glove = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 12, 12)), secondaryMat);
    glove.position.y = -0.37;
    pivot.add(arm, cuff, glove);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // 7. Articulated Legs with chunky sneakers & glowing soles
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.17, 0.56, 0);
    const leg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.105, 0.26, 6, 12)), secondaryMat);
    leg.position.y = -0.2;
    leg.castShadow = true;
    const knee = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 10, 8)), primaryMat);
    knee.position.set(0, -0.22, -0.06);
    const shoe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.23, 0.145, 0.36)), bootMat);
    shoe.position.set(0, -0.44, -0.05);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.048, 0.38)), accentMat);
    sole.position.set(0, -0.5, -0.05);
    pivot.add(leg, knee, shoe, sole);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // 8. Shield Bubble (hidden unless active)
  const shieldMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1.18, 24, 18)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    )
  );
  shieldMesh.position.y = 0.92;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // 9. Magnet Aura Ring
  const magnetAura = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.96, 0.06, 8, 28)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#F43F5E',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    )
  );
  magnetAura.rotation.x = Math.PI / 2;
  magnetAura.position.y = 0.8;
  magnetAura.visible = false;
  root.add(magnetAura);

  return {
    root,
    bodyPivot,
    headPivot,
    eyesGroup,
    scarfPivot,
    scarfTail,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftFlame,
    rightFlame,
    shieldMesh,
    magnetAura,
    wingsGroup,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
