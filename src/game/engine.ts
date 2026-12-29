import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BIOME_PALETTES,
  CHALLENGE_EVENTS,
  createSeededRng,
  DEATH_LABELS,
  getSkinById,
  getTodayUtcKey,
  hashString,
  LANE_POSITIONS,
  LANE_WIDTH,
  LEVELS,
  PLAYER_BASE_HEIGHT,
  PLAYER_SLIDE_HEIGHT,
} from './constants';
import { gameAudio } from './audio';
import { buildCharacterRig, type CharacterRig } from './character';
import {
  createCollectible,
  createObstacle,
  createSharedAssets,
  type CollectibleEntity,
  type ObstacleEntity,
  type ObstacleKind,
  type SharedAssets,
} from './obstacles';
import {
  createBoostPadTexture,
  createBoulderTexture,
  createCheckerTexture,
  createCoinFaceTexture,
  createContactShadowTexture,
  createHazardStripeTexture,
  createTrackDeckTexture,
} from './textures';
import type {
  BiomeId,
  DeathStyle,
  GameMode,
  LiveHudState,
  RunSummary,
  ScreenState,
  SkinId,
} from './types';

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SceneryProp {
  mesh: THREE.Group;
  baseY: number;
  bobSpeed: number;
  bobOffset: number;
  spinSpeed: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: LiveHudState) => void;
  onRunFinished: (summary: RunSummary, runStats: { jumps: number; slides: number }) => void;
  onContextLost: () => void;
  onContextRestored?: () => void;
}

const _vec3 = new THREE.Vector3();
const _targetColor = new THREE.Color();
const _dummy = new THREE.Object3D();

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  varying vec3 vWorldPos;
  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y * 0.85 + 0.15, 0.0, 1.0);
    vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.7));
    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunAmt, 24.0) * 0.55;
    col += vec3(1.0, 0.98, 0.92) * smoothstep(0.996, 0.9992, sunAmt) * 1.1;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class RunnerGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private pmremGenerator: THREE.PMREMGenerator;
  private maxAniso: number;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.Fog;
  private skyMat: THREE.ShaderMaterial;

  private trackTextures: Record<BiomeId, THREE.CanvasTexture>;
  private hazardTex: THREE.CanvasTexture;
  private boostTex: THREE.CanvasTexture;
  private checkerTex: THREE.CanvasTexture;
  private boulderTex: THREE.CanvasTexture;
  private shadowTex: THREE.CanvasTexture;
  private coinFaceTex: THREE.CanvasTexture;
  private rubyFaceTex: THREE.CanvasTexture;
  private megaFaceTex: THREE.CanvasTexture;
  private assets: SharedAssets;

  private trackSegments: THREE.Group[] = [];
  private sharedDeckMat: THREE.MeshStandardMaterial;
  private sharedRailMat: THREE.MeshStandardMaterial;
  private sharedArchGlowMat: THREE.MeshBasicMaterial;
  private sceneryProps: SceneryProp[] = [];
  private trackLength = 22;
  private trackSegmentCount = 9;

  // High-speed 3D wind streaks (InstancedMesh)
  private speedLines: THREE.InstancedMesh;
  private speedLineData: { x: number; y: number; z: number; len: number; spd: number }[] = [];
  private speedLineMat: THREE.MeshBasicMaterial;

  private characterRig: CharacterRig;
  private playerShadow: THREE.Mesh;
  private currentSkinId: SkinId = 'blaze';

  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];

  // Zero-GC instanced particle pool (90 particles in 1 draw call!) & shockwave rings
  private particlePool: PooledParticle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  private particleInst!: THREE.InstancedMesh;
  private particleDirty = false;
  private shockwaves: ShockwaveRing[] = [];
  private shockwaveGeo = new THREE.RingGeometry(0.65, 0.92, 24);
  private dustTimer = 0;
  private biomeBlendActive = false;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private clockTime = 0;
  private staticDisposables: { dispose: () => void }[] = [];
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private contextLost = false;
  private smoothDt = 1 / 60;
  private speedLinesDirty = true;

  // Game state
  private screen: ScreenState = 'menu';
  private mode: GameMode = 'endless';
  private levelId = 1;
  private targetDistance = 0;
  private finishSpawned = false;
  private currentBiome: BiomeId = 'skyway';
  private rng: () => number = Math.random;

  // Player physics & smooth kinematics
  private lane = 1;
  private playerX = 0;
  private playerY = 0;
  private playerVy = 0;
  private playerLean = 0;
  private playerYaw = 0;
  private isGrounded = true;
  private isSliding = false;
  private slideTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private runCycle = 0;
  private squashY = 1;
  private blinkTimer = 2.4;

  // Smooth damped camera state
  private camLookX = 0;
  private camLookY = 1.65;
  private camLookZ = -12;
  private camRoll = 0;
  private camLandingDip = 0;
  private introSwoopTimer = 0;

  // Death animation
  private isDying = false;
  private deathTimer = 0;
  private deathStyle: DeathStyle = 'ragdoll_spin';
  private deathReason = '';
  private deathVx = 0;
  private deathVy = 0;
  private deathVz = 0;
  private pendingSummary: RunSummary | null = null;

  // Run stats & progression
  private speed = 20;
  private baseSpeed = 20;
  private maxSpeed = 42;
  private boostTimer = 0;
  private distance = 0;
  private score = 0;
  private coins = 0;
  private gems = 0;
  private combo = 1;
  private maxCombo = 1;
  private comboTimer = 0;
  private nearMisses = 0;
  private jumps = 0;
  private slides = 0;
  private lives = 3;
  private maxLives = 3;
  private elapsed = 0;
  private timeLeft = 60;
  private shieldActive = false;
  private invulnTimer = 0;
  private startInvulnTimer = 0;
  private magnetTimer = 0;
  private coinStreak = 0;
  private coinStreakTimer = 0;
  private coinMultiplier = 1;

  // Challenge events (every 30s)
  private challengeIndex = 0;
  private challengesReached = 0;
  private challengeTitle = 'Skyway Dash';
  private challengeSubtitle = 'Dodge, jump, and slide!';
  private challengeColor = '#FF5A36';
  private warningFlashTimer = 0;

  // Spawner
  private nextSpawnZ = -26;
  private patternCount = 0;
  private lastSafeLane = 1;

  // Camera FX
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private floatingCallout = '';
  private floatingCalloutColor = '#FACC15';
  private floatingCalloutId = 0;
  private calloutTimer = 0;

  // Skin/Hero showcase mode
  private showcaseMode = false;
  private quality: 'high' | 'low' = 'high';

  constructor(container: HTMLElement, initialSkin: SkinId, quality: 'high' | 'low', callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.currentSkinId = initialSkin;
    this.quality = quality;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.getMaxPixelRatio(quality));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Scene + 3D Gradient Sky Dome + Fog
    this.scene = new THREE.Scene();
    const skyPalette = BIOME_PALETTES.skyway;
    this.scene.background = new THREE.Color(skyPalette.skyTop);
    this.renderer.setClearColor(skyPalette.skyTop, 1);
    this.fog = new THREE.Fog(skyPalette.fog, skyPalette.fogNear, skyPalette.fogFar);
    this.scene.fog = this.fog;

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(skyPalette.skyTop) },
        uHorizonColor: { value: new THREE.Color(skyPalette.fog) },
        uSunColor: { value: new THREE.Color(0xfff3c4) },
        uSunDir: { value: new THREE.Vector3(0.32, 0.36, -0.88).normalize() },
      },
    });
    const skyGeo = new THREE.SphereGeometry(210, 24, 14);
    this.staticDisposables.push(skyGeo);
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(skyDome);

    // Studio Environment reflections
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 260);
    this.camera.position.set(0, 4.9, 9.0);
    this.camera.lookAt(0, 1.65, -12);

    // Balanced 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(skyPalette.hemiSky, skyPalette.hemiGround, skyPalette.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(skyPalette.keyLight, skyPalette.keyIntensity);
    this.keyLight.position.set(14, 24, 16);
    if (!this.isSoftwareGl) {
      const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
      const shadowSize = isCoarse ? 512 : 1024;
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = shadowSize;
      this.keyLight.shadow.mapSize.height = shadowSize;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 70;
      const d = 22;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    this.rimLight.position.set(-10, 10, -24);
    this.scene.add(this.rimLight);

    // Procedural textures
    this.trackTextures = {
      skyway: createTrackDeckTexture('skyway', this.maxAniso),
      candy: createTrackDeckTexture('candy', this.maxAniso),
      magma: createTrackDeckTexture('magma', this.maxAniso),
      frost: createTrackDeckTexture('frost', this.maxAniso),
    };
    this.hazardTex = createHazardStripeTexture(this.maxAniso);
    this.boostTex = createBoostPadTexture(this.maxAniso);
    this.checkerTex = createCheckerTexture(this.maxAniso);
    this.boulderTex = createBoulderTexture(this.maxAniso);
    this.shadowTex = createContactShadowTexture();
    this.coinFaceTex = createCoinFaceTexture('gold', this.maxAniso);
    this.rubyFaceTex = createCoinFaceTexture('ruby', this.maxAniso);
    this.megaFaceTex = createCoinFaceTexture('mega', this.maxAniso);
    this.assets = createSharedAssets(
      this.hazardTex,
      this.boostTex,
      this.checkerTex,
      this.boulderTex,
      this.shadowTex,
      this.coinFaceTex,
      this.rubyFaceTex,
      this.megaFaceTex
    );

    // Shared track materials for faster draw batching
    this.sharedDeckMat = new THREE.MeshStandardMaterial({
      map: this.trackTextures.skyway,
      roughness: 0.36,
      metalness: 0.16,
    });
    this.sharedRailMat = new THREE.MeshStandardMaterial({
      color: skyPalette.rail,
      emissive: skyPalette.railEmissive,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.58,
    });
    this.sharedArchGlowMat = new THREE.MeshBasicMaterial({
      color: skyPalette.accentProp2,
    });

    // Build infinite scrolling 3D track + overhead arches + scenery + speed streaks
    this.buildTrack();
    this.buildScenery();
    const streaks = this.buildSpeedLines();
    this.speedLines = streaks.mesh;
    this.speedLineMat = streaks.mat;

    // Pre-allocate zero-GC particle pool & shockwave rings
    this.buildParticlePool();

    // Build upgraded 3D character & contact shadow
    this.characterRig = buildCharacterRig(getSkinById(initialSkin));
    this.scene.add(this.characterRig.root);

    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.65),
      this.assets.contactShadowMat
    );
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.y = 0.032;
    this.scene.add(this.playerShadow);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.populateInitialAttractTrack();

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.renderer.render(this.scene, this.camera);
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.lastTime = performance.now();
      this.smoothDt = 1 / 60;
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.callbacks.onContextLost();
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.lastTime = performance.now();
    this.smoothDt = 1 / 60;
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onContextRestored?.();
  };

  private handleResize = () => {
    if (this.disposed || this.contextLost) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private buildTrack(): void {
    const trackW = LANE_WIDTH * 3 + 0.5;
    const deckGeo = new THREE.BoxGeometry(trackW, 0.9, this.trackLength);
    const railGeo = new THREE.BoxGeometry(0.42, 0.72, this.trackLength);
    const railCapGeo = new THREE.BoxGeometry(0.48, 0.12, this.trackLength);
    const underGeo = new THREE.BoxGeometry(trackW + 0.8, 1.6, 2.2);
    const archLegGeo = new THREE.BoxGeometry(0.55, 7.6, 0.65);
    const archTopGeo = new THREE.BoxGeometry(trackW + 2.8, 0.55, 0.7);
    const archStripGeo = new THREE.BoxGeometry(trackW + 1.8, 0.18, 0.76);
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.15, 8);
    const beaconGeo = new THREE.SphereGeometry(0.17, 8, 6);
    this.staticDisposables.push(
      deckGeo, railGeo, railCapGeo, underGeo, archLegGeo, archTopGeo, archStripGeo, postGeo, beaconGeo
    );

    for (let i = 0; i < this.trackSegmentCount; i++) {
      const seg = new THREE.Group();

      const deck = new THREE.Mesh(deckGeo, this.sharedDeckMat);
      deck.position.y = -0.45;
      deck.receiveShadow = true;
      seg.add(deck);

      const leftRail = new THREE.Mesh(railGeo, this.sharedRailMat);
      leftRail.position.set(-trackW / 2 - 0.2, 0.18, 0);
      const rightRail = new THREE.Mesh(railGeo, this.sharedRailMat);
      rightRail.position.set(trackW / 2 + 0.2, 0.18, 0);
      seg.add(leftRail, rightRail);

      const leftCap = new THREE.Mesh(railCapGeo, this.assets.steelMat);
      leftCap.position.set(-trackW / 2 - 0.2, 0.56, 0);
      const rightCap = new THREE.Mesh(railCapGeo, this.assets.steelMat);
      rightCap.position.set(trackW / 2 + 0.2, 0.56, 0);
      seg.add(leftCap, rightCap);

      // Under-deck structural bridge beam
      const beam = new THREE.Mesh(underGeo, this.assets.darkSteelMat);
      beam.position.set(0, -1.6, 0);
      seg.add(beam);

      // Side glowing marker posts
      [-trackW / 2 - 0.2, trackW / 2 + 0.2].forEach((px) => {
        const post = new THREE.Mesh(postGeo, this.assets.steelMat);
        post.position.set(px, 1.0, -this.trackLength * 0.42);
        const beacon = new THREE.Mesh(beaconGeo, this.assets.coinMat);
        beacon.position.set(px, 1.66, -this.trackLength * 0.42);
        seg.add(post, beacon);
      });

      // Overhead 3D parallax gantry arch every 3rd segment!
      if (i % 3 === 0) {
        const archX = trackW / 2 + 1.1;
        const legL = new THREE.Mesh(archLegGeo, this.assets.darkSteelMat);
        legL.position.set(-archX, 3.4, 0);
        const legR = new THREE.Mesh(archLegGeo, this.assets.darkSteelMat);
        legR.position.set(archX, 3.4, 0);
        const top = new THREE.Mesh(archTopGeo, this.assets.darkSteelMat);
        top.position.set(0, 7.2, 0);
        const strip = new THREE.Mesh(archStripGeo, this.sharedArchGlowMat);
        strip.position.set(0, 6.9, 0);
        seg.add(legL, legR, top, strip);
      }

      seg.position.z = 12 - i * this.trackLength;
      this.scene.add(seg);
      this.trackSegments.push(seg);
    }
  }

  private buildSpeedLines(): { mesh: THREE.InstancedMesh; mat: THREE.MeshBasicMaterial } {
    const count = 42;
    const geo = new THREE.BoxGeometry(0.055, 0.055, 1.0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.6 + Math.random() * 6.5);
      const y = 0.8 + Math.random() * 6.2;
      const z = -Math.random() * 90;
      const len = 3.5 + Math.random() * 5.0;
      this.speedLineData.push({ x, y, z, len, spd: 1.4 + Math.random() * 0.9 });
      _dummy.position.set(x, y, z);
      _dummy.scale.set(1, 1, len);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    return { mesh: inst, mat };
  }

  private buildParticlePool(): void {
    const count = 90;
    this.particleInst = new THREE.InstancedMesh(this.particleGeo, this.particleMat, count);
    this.particleInst.frustumCulled = false;
    this.particleInst.visible = false;
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < count; i++) {
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      this.particleInst.setColorAt(i, _targetColor.setHex(0xffffff));
      this.particlePool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        rx: 0,
        ry: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        rotSpeed: 6,
      });
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    this.scene.add(this.particleInst);

    // 8 expanding 3D shockwave rings (boost pads, landing, shield, hits)
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.45,
        maxScale: 3.4,
      });
    }
  }

  private getMaxPixelRatio(quality: 'high' | 'low'): number {
    if (this.isSoftwareGl) return 1;
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    const cap = quality === 'high' ? (isCoarse ? 1.5 : 1.75) : 1.15;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private buildScenery(): void {
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.95, metalness: 0.0 });
    const islandMat = new THREE.MeshStandardMaterial({ color: '#34D399', roughness: 0.78, metalness: 0.05 });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.85, metalness: 0.1 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#FFD166',
      emissive: '#F59E0B',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.65,
    });
    const archMat = new THREE.MeshStandardMaterial({
      color: '#06B6D4',
      emissive: '#0891B2',
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.45,
    });

    const rockGeo = new THREE.ConeGeometry(3.2, 5.4, 7);
    const capGeo = new THREE.CylinderGeometry(3.4, 3.0, 1.0, 7);
    const spireGeo = new THREE.OctahedronGeometry(1.15, 0);
    const c1Geo = new THREE.SphereGeometry(2.2, 9, 7);
    const c2Geo = new THREE.SphereGeometry(1.65, 9, 7);
    const c3Geo = new THREE.SphereGeometry(1.55, 9, 7);
    const ringGeo = new THREE.TorusGeometry(2.3, 0.3, 7, 20);
    const coreGeo = new THREE.OctahedronGeometry(0.95, 0);
    const pillarGeo = new THREE.BoxGeometry(2.5, 15, 2.5);
    const bandGeo = new THREE.BoxGeometry(2.75, 0.85, 2.75);

    this.staticDisposables.push(
      cloudMat, islandMat, rockMat, crystalMat, archMat,
      rockGeo, capGeo, spireGeo, c1Geo, c2Geo, c3Geo, ringGeo, coreGeo, pillarGeo, bandGeo
    );

    for (let i = 0; i < 28; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const g = new THREE.Group();
      const tier = i % 3;
      const x = side * (11 + tier * 7.5 + Math.random() * 5);
      const y = -2 + Math.random() * 12;
      const z = 14 - i * 8.0;

      if (i % 4 === 0) {
        const rock = new THREE.Mesh(rockGeo, rockMat);
        rock.rotation.x = Math.PI;
        rock.position.y = -2.7;
        const cap = new THREE.Mesh(capGeo, islandMat);
        const spire = new THREE.Mesh(spireGeo, crystalMat);
        spire.position.set(0, 2.3, 0);
        g.add(rock, cap, spire);
      } else if (i % 4 === 1) {
        const c1 = new THREE.Mesh(c1Geo, cloudMat);
        const c2 = new THREE.Mesh(c2Geo, cloudMat);
        c2.position.set(1.85, -0.3, 0.3);
        const c3 = new THREE.Mesh(c3Geo, cloudMat);
        c3.position.set(-1.75, -0.4, -0.2);
        g.add(c1, c2, c3);
        g.position.y = y + 6;
      } else if (i % 4 === 2) {
        const ring = new THREE.Mesh(ringGeo, archMat);
        const core = new THREE.Mesh(coreGeo, crystalMat);
        g.add(ring, core);
      } else {
        const pillar = new THREE.Mesh(pillarGeo, rockMat);
        pillar.position.y = -4.5;
        const band = new THREE.Mesh(bandGeo, archMat);
        band.position.y = 2.0;
        g.add(pillar, band);
      }

      g.position.set(x, y, z);
      this.scene.add(g);
      this.sceneryProps.push({
        mesh: g,
        baseY: y,
        bobSpeed: 0.7 + Math.random() * 0.75,
        bobOffset: Math.random() * Math.PI * 2,
        spinSpeed: i % 4 === 2 ? 0.65 : 0.08,
      });
    }
  }

  public setSkin(skinId: SkinId): void {
    if (this.currentSkinId === skinId) return;
    this.currentSkinId = skinId;
    const ox = this.characterRig.root.position.x;
    const oy = this.characterRig.root.position.y;
    const oz = this.characterRig.root.position.z;
    const rx = this.characterRig.root.rotation.x;
    const ry = this.characterRig.root.rotation.y;
    const rz = this.characterRig.root.rotation.z;
    this.scene.remove(this.characterRig.root);
    this.characterRig.dispose();
    this.characterRig = buildCharacterRig(getSkinById(skinId));
    this.characterRig.root.position.set(ox, oy, oz);
    this.characterRig.root.rotation.set(rx, ry, rz);
    this.scene.add(this.characterRig.root);
    this.spawnShockwave(ox, 0.14, oz, 0xfacc15, 2.8);
  }

  public setShowcaseMode(enabled: boolean): void {
    this.showcaseMode = enabled;
  }

  public setQuality(quality: 'high' | 'low'): void {
    this.quality = quality;
    this.renderer.setPixelRatio(this.getMaxPixelRatio(quality));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality === 'high';
    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public applyBiome(biome: BiomeId, instant = false): void {
    const nextTex = this.trackTextures[biome];
    if (this.sharedDeckMat.map !== nextTex) {
      this.sharedDeckMat.map = nextTex;
      this.sharedDeckMat.needsUpdate = true;
    }
    this.currentBiome = biome;
    const palette = BIOME_PALETTES[biome];
    this.sharedRailMat.color.setHex(palette.rail);
    this.sharedRailMat.emissive.setHex(palette.railEmissive);
    this.sharedArchGlowMat.color.setHex(palette.accentProp2);
    if (instant) {
      this.biomeBlendActive = false;
      (this.scene.background as THREE.Color).setHex(palette.skyTop);
      this.skyMat.uniforms.uTopColor.value.setHex(palette.skyTop);
      this.skyMat.uniforms.uHorizonColor.value.setHex(palette.fog);
      this.fog.color.setHex(palette.fog);
      this.fog.near = palette.fogNear;
      this.fog.far = palette.fogFar;
      this.keyLight.color.setHex(palette.keyLight);
      this.keyLight.intensity = palette.keyIntensity;
      this.hemiLight.color.setHex(palette.hemiSky);
      this.hemiLight.groundColor.setHex(palette.hemiGround);
      this.hemiLight.intensity = palette.hemiIntensity;
    } else {
      this.biomeBlendActive = true;
    }
  }

  public startGame(mode: GameMode, levelId = 1): void {
    gameAudio.unlock();
    this.mode = mode;
    this.levelId = levelId;
    this.screen = 'playing';
    this.showcaseMode = false;

    this.clearWorldEntities();

    if (mode === 'daily') {
      this.rng = createSeededRng(hashString(`daily_${getTodayUtcKey()}`));
    } else if (mode === 'level') {
      this.rng = createSeededRng(hashString(`level_${levelId}_v1`));
    } else {
      this.rng = Math.random;
    }

    if (mode === 'level') {
      const cfg = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
      this.targetDistance = cfg.distance;
      this.baseSpeed = cfg.baseSpeed;
      this.maxSpeed = cfg.maxSpeed;
      this.applyBiome(cfg.biome, true);
      this.challengeTitle = `Stage ${cfg.id}: ${cfg.name}`;
      this.challengeSubtitle = `Reach ${cfg.distance}m to clear!`;
      this.challengeColor = '#0EA5E9';
    } else if (mode === 'time_attack') {
      this.targetDistance = 0;
      this.baseSpeed = 24;
      this.maxSpeed = 48;
      this.timeLeft = 60;
      this.applyBiome('candy', true);
      this.challengeTitle = 'Time Attack Sprint';
      this.challengeSubtitle = 'Survive 60 seconds at turbo speed!';
      this.challengeColor = '#F59E0B';
    } else if (mode === 'impossible') {
      this.targetDistance = 0;
      this.baseSpeed = 30;
      this.maxSpeed = 58;
      this.applyBiome('magma', true);
      this.challengeTitle = 'IMPOSSIBLE MODE';
      this.challengeSubtitle = 'Zero shields. Relentless traps.';
      this.challengeColor = '#E11D48';
    } else if (mode === 'daily') {
      this.targetDistance = 650;
      this.baseSpeed = 24;
      this.maxSpeed = 42;
      this.applyBiome('frost', true);
      this.challengeTitle = `Daily Course (${getTodayUtcKey()})`;
      this.challengeSubtitle = 'Reach 650m for 150 bonus coins!';
      this.challengeColor = '#8B5CF6';
    } else {
      this.targetDistance = 0;
      this.baseSpeed = 20;
      this.maxSpeed = 54;
      this.applyBiome('skyway', true);
      this.challengeTitle = 'Endless Survival';
      this.challengeSubtitle = 'New challenge every 30 seconds!';
      this.challengeColor = '#FF5A36';
    }

    this.speed = this.baseSpeed;
    this.boostTimer = 0;
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.gems = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.nearMisses = 0;
    this.jumps = 0;
    this.slides = 0;
    this.maxLives = 3;
    this.lives = this.maxLives;
    this.elapsed = 0;
    this.shieldActive = false;
    this.invulnTimer = 3.0;
    this.startInvulnTimer = 3.0;
    this.magnetTimer = 0;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.coinMultiplier = 1;
    this.finishSpawned = false;
    this.challengeIndex = 0;
    this.challengesReached = 1;
    this.warningFlashTimer = 0;
    this.patternCount = 0;
    this.lastSafeLane = 1;

    // Reset player physics & cinematic intro swoop
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.playerLean = 0;
    this.playerYaw = 0;
    this.isGrounded = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.squashY = 1;
    this.camLandingDip = 0;
    this.introSwoopTimer = 1.05;
    this.isDying = false;
    this.deathTimer = 0;
    this.pendingSummary = null;

    this.characterRig.root.position.set(0, 0, 0);
    this.characterRig.root.rotation.set(0, 0, 0);
    this.characterRig.root.scale.set(1, 1, 1);
    this.characterRig.root.visible = true;
    this.characterRig.bodyPivot.rotation.set(0, 0, 0);
    this.characterRig.bodyPivot.scale.set(1, 1, 1);
    this.characterRig.shieldMesh.visible = false;
    this.characterRig.magnetAura.visible = false;

    // Immediate welcoming embossed coin line capped with a Ruby Star Coin!
    this.spawnCoinLine(1, -9, 5, 2.35, 0.96, true);
    this.nextSpawnZ = -26;
    for (let i = 0; i < 8; i++) {
      this.spawnNextPattern();
    }

    const skinName = getSkinById(this.currentSkinId).name.toUpperCase();
    this.triggerCallout(`${skinName} · GO!`, '#FACC15');
    gameAudio.startMusic();
    this.emitHud();
  }

  public pause(): void {
    if (this.screen === 'playing' && !this.isDying) {
      this.screen = 'paused';
      gameAudio.stopMusic();
    }
  }

  public resume(): void {
    if (this.screen === 'paused') {
      this.screen = 'playing';
      this.lastTime = performance.now();
      gameAudio.startMusic();
    }
  }

  public returnToMenu(): void {
    this.screen = 'menu';
    this.isDying = false;
    this.pendingSummary = null;
    this.showcaseMode = false;
    gameAudio.stopMusic();
    this.clearWorldEntities();
    this.applyBiome('skyway', true);
    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.playerLean = 0;
    this.playerYaw = 0;
    this.isSliding = false;
    this.invulnTimer = 0;
    this.startInvulnTimer = 0;
    this.characterRig.root.position.set(0, 0, 0);
    this.characterRig.root.rotation.set(0, 0, 0);
    this.characterRig.root.scale.set(1, 1, 1);
    this.characterRig.root.visible = true;
    this.characterRig.bodyPivot.rotation.set(0, 0, 0);
    this.characterRig.bodyPivot.scale.set(1, 1, 1);
    this.characterRig.shieldMesh.visible = false;
    this.characterRig.magnetAura.visible = false;
    this.speed = 18;
    this.populateInitialAttractTrack();
  }

  public moveLeft(): void {
    if (this.screen !== 'playing' || this.isDying) return;
    if (this.lane > 0) {
      this.lane -= 1;
      gameAudio.playLaneShift();
    }
  }

  public moveRight(): void {
    if (this.screen !== 'playing' || this.isDying) return;
    if (this.lane < 2) {
      this.lane += 1;
      gameAudio.playLaneShift();
    }
  }

  public jump(): void {
    if (this.screen !== 'playing' || this.isDying) return;
    this.jumpBufferTimer = 0.14;
    if (this.isGrounded || this.coyoteTimer > 0) {
      this.performJump();
    }
  }

  private performJump(): void {
    this.playerVy = 15.9;
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.squashY = 1.28;
    this.jumps += 1;
    gameAudio.playJump();
    this.spawnBurst(this.playerX, 0.15, 0, 0xffffff, 6, 3.2);
    this.spawnShockwave(this.playerX, 0.08, 0, 0xffffff, 1.9);
  }

  public slide(): void {
    if (this.screen !== 'playing' || this.isDying) return;
    if (!this.isGrounded) {
      this.playerVy = Math.min(this.playerVy, -27);
    }
    if (!this.isSliding) {
      this.isSliding = true;
      this.slideTimer = 0.68;
      this.squashY = 0.65;
      this.slides += 1;
      gameAudio.playSlide();
      this.spawnBurst(this.playerX, 0.15, 0.3, 0x38bdf8, 6, 3.6);
    } else {
      this.slideTimer = 0.62;
    }
  }

  private populateInitialAttractTrack(): void {
    this.rng = Math.random;
    this.spawnCoinLine(1, -8, 6, 2.35, 0.96, true);
    this.nextSpawnZ = -26;
    for (let i = 0; i < 6; i++) {
      this.spawnNextPattern(true);
    }
  }

  private clearWorldEntities(): void {
    for (const o of this.obstacles) this.scene.remove(o.mesh);
    for (const c of this.collectibles) this.scene.remove(c.mesh);
    this.obstacles = [];
    this.collectibles = [];
  }

  private triggerCallout(text: string, color: string): void {
    this.floatingCallout = text;
    this.floatingCalloutColor = color;
    this.floatingCalloutId += 1;
    this.calloutTimer = 1.35;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, power = 6): void {
    let spawned = 0;
    const cap = this.quality === 'high' ? count : Math.max(2, Math.ceil(count * 0.55));
    _targetColor.setHex(colorHex);
    for (let i = 0; i < this.particlePool.length && spawned < cap; i++) {
      const p = this.particlePool[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.rx = 0;
      p.ry = 0;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * power;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.8 + Math.random() * power * 0.9;
      p.vz = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.32;
      p.rotSpeed = 6 + Math.random() * 8;
      this.particleInst.setColorAt(i, _targetColor);
      spawned += 1;
    }
    if (spawned > 0) {
      this.particleDirty = true;
      this.particleInst.visible = true;
      if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private spawnShockwave(x: number, y: number, z: number, colorHex: number, maxScale = 3.2): void {
    for (const s of this.shockwaves) {
      if (s.active) continue;
      s.active = true;
      s.life = 0;
      s.maxLife = 0.42;
      s.maxScale = maxScale;
      s.mat.color.setHex(colorHex);
      s.mat.opacity = 0.88;
      s.mesh.position.set(x, y, z);
      s.mesh.scale.setScalar(0.35);
      s.mesh.visible = true;
      return;
    }
  }

  private spawnCoinArc(
    lane: number,
    startZ: number,
    count: number,
    arcHeight = 1.15,
    spacing = 2.5,
    crownMega = false
  ): void {
    const midIdx = Math.floor(count / 2);
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const y = 0.96 + Math.sin(t * Math.PI) * arcHeight;
      const kind: CollectibleEntity['kind'] =
        i === midIdx && crownMega ? 'mega_coin' : i === midIdx ? 'ruby_coin' : 'coin';
      this.addCollectible(kind, lane, y, startZ - i * spacing);
    }
  }

  private spawnCoinLine(
    lane: number,
    startZ: number,
    count: number,
    spacing = 2.35,
    y = 0.96,
    capRuby = false
  ): void {
    for (let i = 0; i < count; i++) {
      const isCap = capRuby && i === count - 1;
      this.addCollectible(isCap ? 'ruby_coin' : 'coin', lane, y, startZ - i * spacing);
    }
  }

  private spawnCoinSlalom(startLane: number, startZ: number, dir: 1 | -1, spacing = 2.45): void {
    let lane = startLane;
    for (let i = 0; i < 5; i++) {
      const isCap = i === 4;
      this.addCollectible(isCap ? 'ruby_coin' : 'coin', lane, 0.96, startZ - i * spacing);
      if (i % 2 === 1) {
        const next = lane + dir;
        lane = next < 0 ? 1 : next > 2 ? 1 : next;
      }
    }
  }

  private addObstacle(kind: ObstacleKind, lane: number, z: number): ObstacleEntity {
    const o = createObstacle(kind, lane, z, this.assets, this.rng);
    this.scene.add(o.mesh);
    this.obstacles.push(o);
    return o;
  }

  private addCollectible(kind: CollectibleEntity['kind'], lane: number, y: number, z: number): void {
    const c = createCollectible(kind, lane, y, z, this.assets);
    this.scene.add(c.mesh);
    this.collectibles.push(c);
  }

  private spawnNextPattern(attractOnly = false): void {
    const r = this.rng;
    const z = this.nextSpawnZ;
    this.patternCount += 1;

    if (
      !attractOnly &&
      this.targetDistance > 0 &&
      !this.finishSpawned &&
      this.distance + Math.abs(z) >= this.targetDistance
    ) {
      const gateZ = -(this.targetDistance - this.distance);
      this.spawnCoinLine(this.lastSafeLane, z + 5, 6, 2.3, 0.95);
      this.addObstacle('finish_gate', 1, Math.min(-24, gateZ));
      this.finishSpawned = true;
      this.nextSpawnZ = gateZ - 40;
      return;
    }

    if (this.finishSpawned) return;

    const difficulty =
      this.mode === 'impossible'
        ? 1.0
        : this.mode === 'level'
          ? Math.min(1, 0.25 + (this.levelId / 8) * 0.75)
          : Math.min(1, 0.2 + this.elapsed / 120);

    const activeEventId =
      this.mode === 'endless' && this.challengesReached > 1
        ? CHALLENGE_EVENTS[(this.challengeIndex - 1 + CHALLENGE_EVENTS.length) % CHALLENGE_EVENTS.length].id
        : '';

    const roll = r();
    const safeLane = Math.floor(r() * 3);

    // Occasional connecting coin trail leading from previous safe lane into next
    const trailRoll = r();
    if (trailRoll < 0.14 && this.patternCount > 1) {
      this.spawnCoinSlalom(this.lastSafeLane, z + 10.5, r() < 0.5 ? 1 : -1, 2.3);
    } else if (trailRoll < 0.34) {
      this.spawnCoinLine(this.lastSafeLane, z + 10.5, 2, 2.3, 0.96, r() < 0.18);
    }

    const prevSpawnZ = this.nextSpawnZ;
    if (activeEventId === 'hammer_storm' || (roll < 0.14 && this.patternCount > 2)) {
      this.addObstacle('hammer', 1, z);
      this.spawnCoinLine(safeLane, z + 4.5, 2, 2.4, 0.96, r() < 0.22);
      if (r() < 0.25) this.addCollectible('gem', safeLane, 1.1, z - 5.5);
      this.nextSpawnZ -= 18 - difficulty * 4;
    } else if (activeEventId === 'laser_gauntlet' || roll < 0.30) {
      const count = r() < 0.55 ? 2 : 3;
      const lanes = [0, 1, 2];
      if (count === 2) {
        const omit = Math.floor(r() * 3);
        lanes.splice(omit, 1);
      }
      lanes.forEach((l) => this.addObstacle('laser_gate', l, z));
      // Low coin ribbon guiding players to SLIDE right through
      this.spawnCoinLine(lanes[0], z + 4.2, 3, 2.1, 0.54, r() < 0.2);
      this.nextSpawnZ -= 17 - difficulty * 3.5;
    } else if (activeEventId === 'meteor_roll' || (roll < 0.46 && this.patternCount > 1)) {
      const boulderLane = Math.floor(r() * 3);
      this.addObstacle('boulder', boulderLane, z - 12);
      if (difficulty > 0.45 && r() < 0.65) {
        const secondLane = (boulderLane + 1 + Math.floor(r() * 2)) % 3;
        this.addObstacle('boulder', secondLane, z - 16);
      }
      const dodgeLane = (boulderLane + 1) % 3;
      this.spawnCoinLine(dodgeLane, z + 4, 3, 2.3, 0.96, r() < 0.2);
      this.nextSpawnZ -= 19 - difficulty * 4;
    } else if (activeEventId === 'crusher_zone' || (roll < 0.58 && this.patternCount > 2)) {
      this.addObstacle('crusher', 1, z);
      this.spawnCoinLine(safeLane, z + 4.5, 2, 2.4, 0.96, r() < 0.2);
      this.nextSpawnZ -= 18 - difficulty * 3.5;
    } else if (activeEventId === 'quake_falls' || (roll < 0.70 && this.patternCount > 2)) {
      const gapLane = Math.floor(r() * 3);
      this.addObstacle('falling_gap', gapLane, z);
      if (r() < 0.55) {
        const secondGap = (gapLane + 1) % 3;
        this.addObstacle('falling_gap', secondGap, z);
      }
      // Jump coin arc over the falling gap
      this.spawnCoinArc(gapLane, z + 3.2, 3, 2.15, 2.0, r() < 0.25);
      this.nextSpawnZ -= 20 - difficulty * 3;
    } else if (activeEventId === 'gold_rush') {
      for (let l = 0; l < 3; l++) {
        if (l !== (safeLane + 2) % 3) {
          this.spawnCoinLine(l, z + 3, 3, 2.3, 0.96, l === safeLane && r() < 0.5);
        }
      }
      this.addCollectible('mega_coin', safeLane, 2.35, z - 4);
      this.addObstacle('hurdle', (safeLane + 1) % 3, z - 6);
      this.nextSpawnZ -= 16;
    } else if (roll < 0.84) {
      for (let l = 0; l < 3; l++) {
        if (l !== safeLane || r() < 0.55) {
          this.addObstacle('hurdle', l, z);
        }
      }
      this.spawnCoinArc(safeLane, z + 3.4, 3, 1.95, 2.0, r() < 0.2);
      this.nextSpawnZ -= 16 - difficulty * 3.5;
    } else {
      for (let l = 0; l < 3; l++) {
        if (l !== safeLane) {
          this.addObstacle('wall', l, z);
        } else if (difficulty > 0.3 && r() < 0.32 && !attractOnly) {
          this.addObstacle('popup_trap', l, z - 3);
        }
      }
      this.spawnCoinLine(safeLane, z + 4.5, 3, 2.25, 0.96, r() < 0.2);
      this.nextSpawnZ -= 17 - difficulty * 3.5;
    }

    // Keep reaction spacing fair as runner speed gradually climbs
    const baseGap = prevSpawnZ - this.nextSpawnZ;
    if (!attractOnly && baseGap > 0 && this.speed > 26) {
      const gapScale = Math.min(1.55, this.speed / 26);
      this.nextSpawnZ = prevSpawnZ - baseGap * gapScale;
    }

    // Rare glowing Boost Pads + small coin trail behind them
    if (!attractOnly) {
      const boostChance =
        this.mode === 'time_attack' ? 0.22 : activeEventId === 'speed_surge' ? 0.26 : 0.11;
      if (r() < boostChance) {
        const boostLane = safeLane;
        this.addObstacle('boost_pad', boostLane, z + 6.8);
        this.spawnCoinLine(boostLane, z + 3.2, 2, 2.2, 0.98, false);
      }

      if (this.mode !== 'impossible' && this.lives < 5 && r() < 0.015) {
        this.addCollectible('heart', safeLane, 1.25, z - 7);
      } else if (this.mode !== 'impossible' && r() < 0.095 && !this.shieldActive) {
        this.addCollectible('shield', safeLane, 1.15, z - 7);
      } else if (r() < 0.09 && this.magnetTimer <= 0) {
        this.addCollectible('magnet', (safeLane + 1) % 3, 1.15, z - 7);
      } else if (r() < 0.12) {
        this.addCollectible('gem', Math.floor(r() * 3), 1.35, z - 8);
      }
    }

    this.lastSafeLane = safeLane;
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const dt = this.isSoftwareGl ? rawDt : (this.smoothDt = this.smoothDt * 0.72 + rawDt * 0.28);
    this.clockTime += dt;

    if (!this.contextLost) {
      if (this.screen === 'playing' || this.screen === 'menu') {
        this.updateSimulation(dt);
      } else if (this.screen === 'victory' || this.screen === 'gameover') {
        this.updateParticles(dt);
        this.updateShockwaves(dt);
        this.updateScenery(dt * 0.35);
        if (this.screen === 'victory') {
          this.characterRig.bodyPivot.position.y = Math.abs(Math.sin(this.clockTime * 7)) * 0.65;
          this.characterRig.root.rotation.y += dt * 1.6;
        }
      }

      this.updateBiomeBlend(dt);
      this.updateSpeedLines(dt);
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.screen === 'playing' && this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  }

  private updateSpeedLines(dt: number): void {
    const isMoving = this.screen === 'playing' || (this.screen === 'menu' && !this.showcaseMode);
    const isBoosting = this.boostTimer > 0;
    this.speedLineMat.opacity = THREE.MathUtils.damp(
      this.speedLineMat.opacity,
      isBoosting ? 0.68 : isMoving ? 0.24 : 0.04,
      8,
      dt
    );
    this.speedLines.visible = this.speedLineMat.opacity > 0.025;
    this.speedLineMat.color.setHex(isBoosting ? 0x67e8f9 : 0xffffff);

    if (!isMoving && !this.speedLinesDirty) return;
    this.speedLinesDirty = isMoving;

    const boostMult = isBoosting ? 2.45 : 1.0;
    const speedFactor = (this.speed / 22) * boostMult;
    const sx = isBoosting ? 1.6 : 1;
    const sl = isBoosting ? 2.2 : 1;

    _dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < this.speedLineData.length; i++) {
      const s = this.speedLineData[i];
      if (isMoving) {
        s.z += dt * 42 * s.spd * speedFactor;
        if (s.z > 16) s.z = -85 - Math.random() * 20;
      }
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.set(sx, sx, s.len * sl);
      _dummy.updateMatrix();
      this.speedLines.setMatrixAt(i, _dummy.matrix);
    }
    this.speedLines.instanceMatrix.needsUpdate = true;
  }

  private updateSimulation(dt: number): void {
    const isMenuAttract = this.screen === 'menu';

    if (this.isDying) {
      this.updateDeathAnimation(dt);
      this.updateParticles(dt);
      this.updateShockwaves(dt);
      return;
    }

    if (this.introSwoopTimer > 0) {
      this.introSwoopTimer = Math.max(0, this.introSwoopTimer - dt);
    }

    if (!isMenuAttract) {
      this.elapsed += dt;
      if (this.mode === 'time_attack') {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) {
          this.triggerVictory();
          return;
        }
      }

      if (this.mode === 'endless') {
        const nextMilestone = this.challengesReached * 30;
        if (this.elapsed >= nextMilestone) {
          const ev = CHALLENGE_EVENTS[this.challengeIndex % CHALLENGE_EVENTS.length];
          this.challengeIndex += 1;
          this.challengesReached += 1;
          this.challengeTitle = ev.name;
          this.challengeSubtitle = ev.subtitle;
          this.challengeColor = ev.accentColor;
          this.applyBiome(ev.biome, false);
          this.warningFlashTimer = 0.85;
          this.triggerCallout(ev.name.toUpperCase(), ev.accentColor);
          gameAudio.playChallengeAlert();
        }
      }

      let rampTarget: number;
      if (this.mode === 'endless') {
        rampTarget = Math.min(this.maxSpeed, this.baseSpeed + this.elapsed * 0.34);
      } else if (this.mode === 'impossible') {
        rampTarget = Math.min(this.maxSpeed, this.baseSpeed + this.elapsed * 0.38);
      } else if (this.mode === 'time_attack') {
        const progress = Math.min(1, this.elapsed / 60);
        rampTarget = this.baseSpeed + progress * (this.maxSpeed - this.baseSpeed);
      } else if (this.targetDistance > 0) {
        const progress = Math.min(1, this.distance / this.targetDistance);
        rampTarget = this.baseSpeed + progress * (this.maxSpeed - this.baseSpeed);
      } else {
        rampTarget = Math.min(this.maxSpeed, this.baseSpeed + this.elapsed * 0.3);
      }

      const boostExtra = this.boostTimer > 0 ? 15 : 0;
      this.speed = THREE.MathUtils.damp(this.speed, rampTarget + boostExtra, 5.2, dt);
      gameAudio.setSpeedFactor(this.speed / 22);
    } else {
      this.speed = this.showcaseMode ? 0 : 18;
    }

    if (this.boostTimer > 0) {
      this.boostTimer = Math.max(0, this.boostTimer - dt);
      // Continuous vibrant cyan/gold booster exhaust trail!
      if (Math.random() < 0.72) {
        this.spawnBurst(
          this.playerX + (Math.random() > 0.5 ? -0.16 : 0.16),
          this.playerY + 0.55,
          0.42,
          Math.random() > 0.35 ? 0x22d3ee : 0xfacc15,
          1,
          3.4
        );
      }
    }
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.startInvulnTimer > 0) this.startInvulnTimer = Math.max(0, this.startInvulnTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer -= dt;
    if (this.warningFlashTimer > 0) this.warningFlashTimer -= dt;
    if (this.calloutTimer > 0) this.calloutTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }
    if (this.coinStreakTimer > 0) {
      this.coinStreakTimer -= dt;
      if (this.coinStreakTimer <= 0) {
        this.coinStreak = 0;
        this.coinMultiplier = 1;
      }
    }

    const dz = this.speed * dt;
    if (!isMenuAttract) {
      this.distance += dz;
      this.score += dz * (1.2 + this.combo * 0.35) * (this.mode === 'impossible' ? 1.8 : 1);
    }

    if (isMenuAttract) {
      if (this.showcaseMode) {
        this.lane = 1;
        this.isSliding = false;
      } else {
        for (const o of this.obstacles) {
          if (o.z > -10 && o.z < -2.2) {
            if (o.kind === 'hurdle' && o.lane === this.lane && this.isGrounded) {
              this.performJump();
            } else if (o.kind === 'laser_gate' && !this.isSliding) {
              this.isSliding = true;
              this.slideTimer = 0.55;
            } else if ((o.kind === 'wall' || o.kind === 'boulder' || o.kind === 'falling_gap') && o.lane === this.lane) {
              this.lane = (this.lane + 1) % 3;
            }
          }
        }
      }
    }

    // Scroll track segments seamlessly
    if (dz > 0) {
      for (const seg of this.trackSegments) {
        seg.position.z += dz;
        if (seg.position.z > this.trackLength * 1.15) {
          seg.position.z -= this.trackSegmentCount * this.trackLength;
        }
      }
    }
    this.updateScenery(dt);

    // Smooth lateral lane physics & damped banking lean
    const targetX = LANE_POSITIONS[this.lane] ?? 0;
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 17, dt);
    const vx = (this.playerX - prevX) / Math.max(0.001, dt);
    this.playerLean = THREE.MathUtils.damp(this.playerLean, THREE.MathUtils.clamp(-vx * 0.032, -0.34, 0.34), 14, dt);

    // Hero turns to face camera during showcase / hero intro!
    const targetYaw = this.showcaseMode ? Math.PI : 0;
    this.playerYaw = THREE.MathUtils.damp(this.playerYaw, targetYaw, 10, dt);

    // Coyote time & Jump buffer
    if (this.isGrounded) {
      this.coyoteTimer = 0.1;
      if (this.jumpBufferTimer > 0) this.performJump();
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    // Vertical gravity & landing dip juice
    if (!this.isGrounded) {
      this.playerVy -= 42 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isGrounded = true;
        this.squashY = 0.76;
        this.camLandingDip = 0.35;
        this.spawnBurst(this.playerX, 0.12, 0, 0xe2e8f0, 6, 2.8);
        this.spawnShockwave(this.playerX, 0.06, 0, 0xffffff, 1.75);
      }
    }

    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) this.isSliding = false;
    }

    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 14, dt);
    this.camLandingDip = THREE.MathUtils.damp(this.camLandingDip, 0, 11, dt);

    // Footstep dust puffs when sprinting on the deck
    if (this.screen === 'playing' && this.isGrounded && !this.isSliding) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = this.boostTimer > 0 ? 0.05 : 0.13;
        this.spawnBurst(this.playerX, 0.08, 0.25, 0xf1f5f9, 1, 1.6);
      }
    }

    // Smoothly articulated character rig animation
    this.runCycle += dt * (this.showcaseMode ? 2.4 : this.speed * 0.62);
    const rig = this.characterRig;
    rig.root.position.set(this.playerX, this.playerY, 0);
    rig.root.rotation.set(0, this.playerYaw, this.playerLean);

    if (this.showcaseMode) {
      // Friendly confident idle wave facing the camera!
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);
      rig.bodyPivot.position.y = Math.sin(this.clockTime * 3.0) * 0.04;
      rig.bodyPivot.scale.set(1, 1, 1);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.15, 10, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.18, 10, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35, 10, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(
        rig.rightArm.rotation.z,
        -2.25 + Math.sin(this.clockTime * 6.5) * 0.35,
        10,
        dt
      );
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
      rig.headPivot.rotation.z = Math.sin(this.clockTime * 2.0) * 0.06;
    } else if (this.isSliding) {
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 1.25, 16, dt);
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0.36, 16, dt);
      rig.bodyPivot.scale.set(1.08, 0.78, 1.08);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.65, 14, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.45, 14, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.16, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.16, 12, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.25, 14, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.15, 14, dt);
    } else if (!this.isGrounded) {
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -0.22, 10, dt);
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0, 14, dt);
      rig.bodyPivot.scale.set(1 / Math.sqrt(this.squashY), this.squashY, 1 / Math.sqrt(this.squashY));
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.85, 12, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0.5, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.2, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.2, 12, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.45, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.55, 12, dt);
    } else {
      const bob = Math.abs(Math.sin(this.runCycle)) * 0.12;
      const forwardLean = this.boostTimer > 0 ? -0.26 : -0.11;
      rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, forwardLean, 12, dt);
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, bob, 18, dt);
      rig.bodyPivot.scale.set(1 / Math.sqrt(this.squashY), this.squashY, 1 / Math.sqrt(this.squashY));

      const swing = Math.sin(this.runCycle) * 1.0;
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, swing, 20, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -swing, 20, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.08, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.08, 12, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -swing * 1.12, 20, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, swing * 1.12, 20, dt);
      rig.headPivot.rotation.z = THREE.MathUtils.damp(rig.headPivot.rotation.z, this.playerLean * 0.4, 10, dt);
    }

    // Flowing wind scarf animation
    const windPower = this.showcaseMode ? 0.45 : this.boostTimer > 0 ? 1.8 : 1.0;
    rig.scarfPivot.rotation.x = -0.25 + Math.sin(this.clockTime * 11 * windPower) * 0.22;
    rig.scarfPivot.rotation.y = Math.sin(this.clockTime * 7 * windPower) * 0.16 + this.playerLean * 0.8;
    rig.scarfTail.rotation.x = Math.cos(this.clockTime * 13 * windPower) * 0.28;

    // Thruster flames react dynamically to boost, jump, & run speed
    const flameTarget = this.showcaseMode
      ? 0.25
      : this.boostTimer > 0
        ? 2.25 + Math.sin(this.clockTime * 38) * 0.45
        : !this.isGrounded
          ? 1.25 + Math.sin(this.clockTime * 28) * 0.25
          : 0.48 + Math.sin(this.clockTime * 24) * 0.12;
    rig.leftFlame.scale.set(this.boostTimer > 0 ? 1.35 : 0.9, flameTarget, this.boostTimer > 0 ? 1.35 : 0.9);
    rig.rightFlame.scale.set(this.boostTimer > 0 ? 1.35 : 0.9, flameTarget, this.boostTimer > 0 ? 1.35 : 0.9);

    // Expressive eye blink cycle
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.6 + Math.random() * 2.2;
    }
    rig.eyesGroup.scale.y = this.blinkTimer < 0.11 ? 0.12 : 1;

    if (rig.wingsGroup) {
      rig.wingsGroup.rotation.y = Math.sin(this.clockTime * 8) * 0.22;
    }

    // Power-up visuals
    const showAuraShield = this.startInvulnTimer > 0 || this.boostTimer > 0;
    const shieldTimer = this.boostTimer > 0 ? this.boostTimer : this.startInvulnTimer;
    const shieldPulse =
      showAuraShield && shieldTimer < 0.7
        ? Math.floor(shieldTimer * 14) % 2 === 0
        : true;
    rig.shieldMesh.visible = this.shieldActive || (showAuraShield && shieldPulse);
    if (rig.shieldMesh.visible) {
      rig.shieldMesh.scale.setScalar(1 + Math.sin(this.clockTime * (showAuraShield ? 12 : 8)) * 0.045);
    }
    rig.magnetAura.visible = this.magnetTimer > 0;
    if (this.magnetTimer > 0) {
      rig.magnetAura.rotation.z += dt * 4.5;
    }

    // Grounded contact shadow scaled by jump altitude
    this.playerShadow.position.set(this.playerX, 0.035, 0);
    this.playerShadow.scale.setScalar(Math.max(0.45, 1 - this.playerY * 0.14));

    // Invulnerability blink (only after taking damage, not during opening/boost shields)
    rig.root.visible =
      this.invulnTimer > 0 && this.startInvulnTimer <= 0 && this.boostTimer <= 0
        ? Math.floor(this.invulnTimer * 18) % 2 === 0
        : true;

    // Move obstacles & test collisions
    if (!this.showcaseMode) {
      this.nextSpawnZ += dz;
      if (this.nextSpawnZ > -118) {
        this.spawnNextPattern(isMenuAttract);
      }
    }

    const pHeight = this.isSliding ? PLAYER_SLIDE_HEIGHT : PLAYER_BASE_HEIGHT;
    const pBottom = this.playerY;
    const pTop = this.playerY + pHeight;
    const pHalfW = 0.34;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z += dz;
      o.mesh.position.z = o.z;

      let activeX = LANE_POSITIONS[o.lane] ?? 0;

      if (o.kind === 'hammer' && o.animPart) {
        const angle = Math.sin(this.clockTime * o.speed + o.phase) * 0.92;
        o.animPart.rotation.z = angle;
        activeX = Math.sin(angle) * 3.8;
        const malletY = 4.9 - Math.cos(angle) * 3.8;
        o.bottomY = Math.max(0, malletY - 0.62);
        o.height = malletY + 0.62;
      } else if (o.kind === 'crusher' && o.animPart) {
        const slideX = Math.sin(this.clockTime * o.speed + o.phase) * LANE_WIDTH;
        o.animPart.position.x = slideX;
        activeX = slideX;
      } else if (o.kind === 'boulder' && o.animPart) {
        const extra = this.showcaseMode ? 0 : o.speed * dt;
        o.z += extra;
        o.mesh.position.z = o.z;
        o.rollAngle = (o.rollAngle ?? 0) + (dz + extra) * 0.95;
        o.animPart.rotation.x = o.rollAngle;
      } else if (o.kind === 'popup_trap' && o.animPart) {
        if (!o.triggered && o.z > -18) o.triggered = true;
        const targetSpikeY = o.triggered ? 0 : -0.78;
        o.animPart.position.y = THREE.MathUtils.damp(o.animPart.position.y, targetSpikeY, 16, dt);
        o.height = o.animPart.position.y > -0.25 ? 0.85 : 0;
      } else if (o.kind === 'falling_gap' && o.animPart) {
        if (o.z > -14) o.triggered = true;
        if (o.triggered) {
          o.mesh.position.y -= dt * 8.5;
          o.mesh.rotation.x += dt * 0.6;
        }
      } else if (o.kind === 'laser_gate' && o.animPart) {
        o.animPart.position.y = 0.06 + Math.sin(this.clockTime * 16 + o.phase) * 0.05;
      }

      if (!isMenuAttract) {
        const withinZ = Math.abs(o.z) < o.depth + 0.36;
        const withinX = Math.abs(this.playerX - activeX) < o.halfWidth + pHalfW;

        if (o.kind === 'finish_gate') {
          if (o.z >= 0 && !o.triggered) {
            o.triggered = true;
            this.triggerVictory();
            return;
          }
        } else if (o.kind === 'boost_pad') {
          if (withinZ && withinX && this.playerY < 0.55 && !o.triggered) {
            o.triggered = true;
            this.boostTimer = 2.6;
            this.invulnTimer = Math.max(this.invulnTimer, this.boostTimer);
            this.score += 240;
            this.combo = Math.min(15, this.combo + 1);
            this.comboTimer = 5.0;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            this.shakeTimer = 0.22;
            this.shakeIntensity = 0.26;
            this.triggerCallout('TURBO · INVINCIBLE!', '#22D3EE');
            gameAudio.playBoost();
            this.spawnBurst(this.playerX, 0.35, 0, 0x22d3ee, 16, 8.2);
            this.spawnShockwave(this.playerX, 0.12, 0, 0x22d3ee, 4.4);
          }
        } else if (o.kind === 'falling_gap') {
          if (
            withinZ &&
            withinX &&
            this.playerY < 0.12 &&
            o.triggered &&
            this.invulnTimer <= 0 &&
            this.boostTimer <= 0
          ) {
            if (this.shieldActive) {
              this.consumeShield();
              this.performJump();
            } else if (this.lives > 1) {
              this.consumeLife();
              this.performJump();
            } else {
              this.lives = 0;
              this.emitHud();
              this.triggerCrash('void_plunge', 'Dropped into the Void!');
              return;
            }
          }
        } else if (withinZ && withinX && this.invulnTimer <= 0 && this.boostTimer <= 0) {
          const hitY = pBottom < o.height - 0.12 && pTop > o.bottomY + 0.08;
          if (hitY) {
            if (this.shieldActive) {
              this.consumeShield();
              o.z = 12;
              o.mesh.position.z = 12;
            } else if (this.lives > 1) {
              this.consumeLife();
              o.z = 12;
              o.mesh.position.z = 12;
            } else {
              this.lives = 0;
              this.emitHud();
              const reasonMap: Record<string, string> = {
                hurdle: 'Clipped a Barrier!',
                laser_gate: 'Zapped by a Laser!',
                wall: 'Smacked a Solid Wall!',
                hammer: 'Bonked by a Giant Hammer!',
                boulder: 'Bowled Over by a Boulder!',
                crusher: 'Squished by a Crusher!',
                popup_trap: 'Surprise Spikes!',
              };
              const styleMap: Record<string, DeathStyle> = {
                hammer: 'sky_launch',
                boulder: 'ragdoll_spin',
                crusher: 'pancake',
                laser_gate: 'confetti_pop',
                wall: 'pancake',
                hurdle: 'ragdoll_spin',
                popup_trap: 'sky_launch',
              };
              this.triggerCrash(styleMap[o.kind] ?? 'ragdoll_spin', reasonMap[o.kind] ?? 'Wiped Out!');
              return;
            }
          }
        }

        if (!o.passed && o.z > 0.8 && o.kind !== 'boost_pad' && o.kind !== 'finish_gate') {
          o.passed = true;
          const closeX = Math.abs(this.playerX - activeX) < o.halfWidth + 1.15;
          const closeY =
            o.kind === 'hurdle'
              ? this.playerY > 0.7 && this.playerY < 2.2
              : o.kind === 'laser_gate'
                ? this.isSliding
                : true;
          if (closeX && closeY && !o.nearMissed) {
            o.nearMissed = true;
            this.nearMisses += 1;
            this.combo = Math.min(15, this.combo + 1);
            this.comboTimer = 4.5;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            const bonus = 35 * this.combo;
            this.score += bonus;
            if (this.nearMisses % 2 === 0 || this.combo >= 4) {
              this.triggerCallout(`NEAR MISS +${bonus}`, '#FACC15');
            }
            gameAudio.playNearMiss();
          }
        }
      }

      if (o.z > 16) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Collectibles update, lively wave spin & magnet pull
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];
      c.z += dz;
      const isCoinType = c.kind === 'coin' || c.kind === 'ruby_coin' || c.kind === 'mega_coin';
      c.mesh.rotation.y += dt * (c.kind === 'mega_coin' ? 4.4 : c.kind === 'ruby_coin' ? 4.0 : 3.4);
      if (isCoinType) {
        c.mesh.rotation.x = Math.sin(this.clockTime * 3.0 + c.id) * 0.14;
      }
      if (c.haloPart) {
        c.haloPart.rotation.z -= dt * 3.8;
        c.haloPart.rotation.x += dt * 2.2;
      }

      if (!isMenuAttract && !c.collected && this.magnetTimer > 0 && (isCoinType || c.kind === 'gem')) {
        const dx = this.playerX - c.x;
        const dy = this.playerY + 0.9 - c.y;
        const dzz = -c.z;
        const dist = Math.hypot(dx, dy, dzz);
        if (dist < 13.5) {
          c.x += (dx / Math.max(0.2, dist)) * dt * 32;
          c.y += (dy / Math.max(0.2, dist)) * dt * 32;
          c.z += (dzz / Math.max(0.2, dist)) * dt * 32;
        }
      }

      // Smooth Mexican wave ripple down coin trails!
      const waveY = Math.sin(this.clockTime * 5.0 + c.z * 0.42) * 0.14;
      c.mesh.position.set(c.x, c.y + waveY, c.z);

      if (!isMenuAttract && !c.collected) {
        const hit =
          Math.abs(c.z) < 1.24 &&
          Math.abs(c.x - this.playerX) < 1.18 &&
          Math.abs(c.y - (this.playerY + pHeight * 0.5)) < 1.44;
        if (hit) {
          c.collected = true;
          this.scene.remove(c.mesh);
          this.collectibles.splice(i, 1);
          if (isCoinType) {
            const baseVal = c.kind === 'mega_coin' ? 5 : c.kind === 'ruby_coin' ? 3 : 1;
            const prevMult = this.coinMultiplier;
            this.coinStreak += baseVal;
            this.coinStreakTimer = 2.6;
            this.coinMultiplier = this.coinStreak >= 18 ? 3 : this.coinStreak >= 8 ? 2 : 1;

            if (this.coinMultiplier > prevMult) {
              gameAudio.playCoinFever();
              this.score += 60 * this.coinMultiplier;
              this.triggerCallout(
                this.coinMultiplier === 3 ? '3X GOLD FRENZY!' : '2X COIN FEVER!',
                this.coinMultiplier === 3 ? '#67E8F9' : '#FACC15'
              );
              this.spawnShockwave(this.playerX, 0.14, 0, this.coinMultiplier === 3 ? 0x67e8f9 : 0xfacc15, 3.6);
            }

            const gain = baseVal * this.coinMultiplier;
            this.coins += gain;
            this.score += (c.kind === 'mega_coin' ? 140 : c.kind === 'ruby_coin' ? 75 : 22) * this.combo;
            this.comboTimer = Math.max(this.comboTimer, 3.2);
            this.squashY = Math.max(this.squashY, 1.07);

            if (c.kind === 'mega_coin') {
              this.combo = Math.min(15, this.combo + 1);
              this.maxCombo = Math.max(this.maxCombo, this.combo);
              this.triggerCallout(`MEGA COIN +${gain}!`, '#67E8F9');
              gameAudio.playCoin('mega');
              this.spawnBurst(c.x, c.y, c.z, 0x22d3ee, 10, 6.2);
              this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 8, 5.4);
              this.spawnShockwave(c.x, 0.14, c.z, 0x67e8f9, 3.0);
            } else if (c.kind === 'ruby_coin') {
              this.triggerCallout(`STAR COIN +${gain}!`, '#FB7185');
              gameAudio.playCoin('ruby');
              this.spawnBurst(c.x, c.y, c.z, 0xfb7185, 8, 5.2);
              this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 5, 4.4);
              this.spawnShockwave(c.x, 0.12, c.z, 0xfb7185, 2.2);
            } else {
              gameAudio.playCoin('gold');
              this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 6, 4.2);
              if (this.coinStreak % 5 === 0) {
                this.spawnShockwave(c.x, 0.12, c.z, 0xfde047, 1.9);
              }
            }
          } else if (c.kind === 'gem') {
            this.gems += 1;
            this.coins += 5 * this.coinMultiplier;
            this.score += 120 * this.combo;
            this.combo = Math.min(15, this.combo + 1);
            this.comboTimer = 4.5;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            this.triggerCallout(`GEM +${5 * this.coinMultiplier} COINS!`, '#E879F9');
            gameAudio.playGem();
            this.spawnBurst(c.x, c.y, c.z, 0xe879f9, 10, 5.5);
            this.spawnShockwave(c.x, 0.1, c.z, 0xe879f9, 2.4);
          } else if (c.kind === 'heart') {
            if (this.lives < 5) {
              this.lives += 1;
              this.maxLives = Math.max(this.maxLives, this.lives);
            }
            this.score += 180 * this.combo;
            this.triggerCallout('+1 HEART!', '#FB7185');
            gameAudio.playCoinFever();
            this.spawnBurst(c.x, c.y, c.z, 0xfb7185, 12, 6.2);
            this.spawnBurst(c.x, c.y, c.z, 0xfacc15, 6, 4.8);
            this.spawnShockwave(this.playerX, 0.14, 0, 0xfb7185, 3.2);
            this.emitHud();
          } else if (c.kind === 'shield') {
            this.shieldActive = true;
            this.triggerCallout('SHIELD READY!', '#22D3EE');
            gameAudio.playGem();
            this.spawnBurst(c.x, c.y, c.z, 0x22d3ee, 10, 5.5);
            this.spawnShockwave(this.playerX, 0.12, 0, 0x22d3ee, 2.8);
          } else {
            this.magnetTimer = 7.0;
            this.triggerCallout('COIN MAGNET!', '#F43F5E');
            gameAudio.playGem();
            this.spawnBurst(c.x, c.y, c.z, 0xf43f5e, 10, 5.5);
            this.spawnShockwave(this.playerX, 0.12, 0, 0xf43f5e, 2.8);
          }
          continue;
        }
      }

      if (c.z > 14) {
        this.scene.remove(c.mesh);
        this.collectibles.splice(i, 1);
      }
    }

    this.updateParticles(dt);
    this.updateShockwaves(dt);
  }

  private consumeShield(): void {
    this.shieldActive = false;
    this.invulnTimer = 1.4;
    this.shakeTimer = 0.25;
    this.shakeIntensity = 0.45;
    this.triggerCallout('SHIELD SAVED YOU!', '#22D3EE');
    gameAudio.playShieldBreak();
    this.spawnBurst(this.playerX, this.playerY + 1, 0, 0x22d3ee, 18, 8);
    this.spawnShockwave(this.playerX, 0.15, 0, 0x22d3ee, 3.8);
  }

  private consumeLife(): void {
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 1;
    this.comboTimer = 0;
    this.invulnTimer = 2.0;
    this.shakeTimer = 0.32;
    this.shakeIntensity = 0.58;
    const msg = this.lives === 1 ? 'LAST LIFE!' : `${this.lives} LIVES LEFT!`;
    this.triggerCallout(msg, '#FB7185');
    gameAudio.playShieldBreak();
    this.spawnBurst(this.playerX, this.playerY + 1, 0, 0xf43f5e, 16, 7.5);
    this.spawnShockwave(this.playerX, 0.15, 0, 0xf43f5e, 3.8);
    this.emitHud();
  }

  private triggerCrash(style: DeathStyle, reason: string): void {
    this.isDying = true;
    this.deathTimer = 0;
    this.deathStyle = style;
    this.deathReason = reason;
    this.invulnTimer = 0;
    this.startInvulnTimer = 0;
    this.characterRig.root.visible = true;
    this.shakeTimer = 0.42;
    this.shakeIntensity = 0.72;
    gameAudio.stopMusic();
    gameAudio.playFunnyCrash(Math.floor(Math.random() * 3));

    this.deathVx = (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 3);
    this.deathVy = style === 'sky_launch' ? 18 : style === 'void_plunge' ? -4 : 10;
    this.deathVz = style === 'sky_launch' ? -10 : 5;

    const palette =
      style === 'confetti_pop' ? [0xff5a36, 0xfacc15, 0x22d3ee, 0xf472b6] : [0xef4444, 0xfacc15, 0xffffff];
    palette.forEach((col) => {
      this.spawnBurst(this.playerX, this.playerY + 0.9, 0, col, style === 'confetti_pop' ? 10 : 6, 8.5);
    });

    if (style === 'confetti_pop') {
      this.characterRig.bodyPivot.scale.set(0.01, 0.01, 0.01);
    }

    this.pendingSummary = {
      mode: this.mode,
      levelId: this.mode === 'level' ? this.levelId : undefined,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      targetDistance: this.targetDistance || undefined,
      coins: this.coins,
      gems: this.gems,
      timeSeconds: Number(this.elapsed.toFixed(1)),
      maxCombo: this.maxCombo,
      nearMisses: this.nearMisses,
      challengesReached: this.challengesReached,
      isVictory: false,
      isNewBest: false,
      deathStyle: style,
      deathReason: `${reason} · ${DEATH_LABELS[style]}`,
      bonusCoinsEarned: 0,
    };
  }

  private updateDeathAnimation(dt: number): void {
    this.deathTimer += dt;
    const rig = this.characterRig;

    if (this.deathStyle === 'pancake') {
      rig.bodyPivot.scale.y = THREE.MathUtils.damp(rig.bodyPivot.scale.y, 0.09, 14, dt);
      rig.bodyPivot.scale.x = THREE.MathUtils.damp(rig.bodyPivot.scale.x, 1.85, 14, dt);
      rig.bodyPivot.scale.z = THREE.MathUtils.damp(rig.bodyPivot.scale.z, 1.65, 14, dt);
      rig.bodyPivot.position.y = 0.05;
    } else if (this.deathStyle === 'ragdoll_spin' || this.deathStyle === 'sky_launch') {
      this.deathVy -= 26 * dt;
      rig.root.position.x += this.deathVx * dt;
      rig.root.position.y = Math.max(-2, rig.root.position.y + this.deathVy * dt);
      rig.root.position.z += this.deathVz * dt;
      rig.bodyPivot.rotation.x += dt * 11;
      rig.bodyPivot.rotation.z += dt * 14;
    } else if (this.deathStyle === 'void_plunge') {
      this.deathVy -= 22 * dt;
      rig.root.position.y += this.deathVy * dt;
      rig.bodyPivot.rotation.x += dt * 3;
      rig.leftArm.rotation.z = Math.sin(this.deathTimer * 22) * 1.2 + 1.2;
      rig.rightArm.rotation.z = -Math.sin(this.deathTimer * 22) * 1.2 - 1.2;
      const shrink = Math.max(0.2, 1 - this.deathTimer * 0.7);
      rig.root.scale.setScalar(shrink);
    }

    if (this.deathTimer >= 1.15 && this.pendingSummary) {
      const summary = this.pendingSummary;
      this.pendingSummary = null;
      this.isDying = false;
      this.screen = 'gameover';
      this.callbacks.onRunFinished(summary, { jumps: this.jumps, slides: this.slides });
    }
  }

  private triggerVictory(): void {
    gameAudio.stopMusic();
    gameAudio.playVictory();
    this.screen = 'victory';
    this.isDying = false;
    this.invulnTimer = 0;
    this.startInvulnTimer = 0;
    this.characterRig.root.visible = true;
    this.score += 1000 + this.coins * 15;

    let bonusCoins = 0;
    let starsEarned: number | undefined;

    if (this.mode === 'level') {
      const cfg = LEVELS.find((l) => l.id === this.levelId) ?? LEVELS[0];
      bonusCoins = cfg.rewardCoins;
      starsEarned = 1;
      if (this.coins >= cfg.starCoins[1]) starsEarned = 2;
      if (this.coins >= cfg.starCoins[2]) starsEarned = 3;
    } else if (this.mode === 'daily') {
      bonusCoins = 150;
    } else if (this.mode === 'time_attack') {
      bonusCoins = 120;
    }

    [0xfacc15, 0x22d3ee, 0xf472b6, 0x34d399].forEach((c) => {
      this.spawnBurst(this.playerX, 2.2, 0, c, 12, 9.5);
    });
    this.spawnShockwave(this.playerX, 0.2, 0, 0xfacc15, 5.2);

    const summary: RunSummary = {
      mode: this.mode,
      levelId: this.mode === 'level' ? this.levelId : undefined,
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      targetDistance: this.targetDistance || undefined,
      coins: this.coins,
      gems: this.gems,
      timeSeconds: Number(this.elapsed.toFixed(1)),
      maxCombo: this.maxCombo,
      nearMisses: this.nearMisses,
      challengesReached: this.challengesReached,
      isVictory: true,
      isNewBest: false,
      starsEarned,
      bonusCoinsEarned: bonusCoins,
    };
    this.callbacks.onRunFinished(summary, { jumps: this.jumps, slides: this.slides });
  }

  private updateScenery(dt: number): void {
    const dz = this.screen === 'playing' || (this.screen === 'menu' && !this.showcaseMode) ? this.speed * dt * 0.65 : 0;
    for (const p of this.sceneryProps) {
      p.mesh.position.z += dz;
      p.mesh.position.y = p.baseY + Math.sin(this.clockTime * p.bobSpeed + p.bobOffset) * 0.72;
      p.mesh.rotation.y += p.spinSpeed * dt;
      if (p.mesh.position.z > 24) {
        p.mesh.position.z -= 224;
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyActive = false;
    let changed = this.particleDirty;
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      changed = true;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyActive = true;
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.rotSpeed * dt;
      p.ry += p.rotSpeed * 0.7 * dt;
      const sc = Math.max(0.01, 1 - p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
    }
    this.particleDirty = false;
    if (changed) {
      this.particleInst.instanceMatrix.needsUpdate = true;
    }
    this.particleInst.visible = anyActive;
  }

  private updateShockwaves(dt: number): void {
    for (const s of this.shockwaves) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.mesh.scale.setScalar(0.35 + eased * s.maxScale);
      s.mat.opacity = (1 - t) * 0.85;
    }
  }

  private updateBiomeBlend(dt: number): void {
    if (!this.biomeBlendActive) return;
    const pal = BIOME_PALETTES[this.currentBiome];
    const k = Math.min(1, dt * 1.8);
    const bg = this.scene.background as THREE.Color;
    bg.lerp(_targetColor.setHex(pal.skyTop), k);
    this.skyMat.uniforms.uTopColor.value.lerp(_targetColor.setHex(pal.skyTop), k);
    this.skyMat.uniforms.uHorizonColor.value.lerp(_targetColor.setHex(pal.fog), k);
    this.fog.color.lerp(_targetColor.setHex(pal.fog), k);
    this.keyLight.color.lerp(_targetColor.setHex(pal.keyLight), k);
    this.hemiLight.color.lerp(_targetColor.setHex(pal.hemiSky), k);
    this.hemiLight.groundColor.lerp(_targetColor.setHex(pal.hemiGround), k);

    const target = _targetColor.setHex(pal.skyTop);
    if (
      Math.abs(bg.r - target.r) < 0.002 &&
      Math.abs(bg.g - target.g) < 0.002 &&
      Math.abs(bg.b - target.b) < 0.002
    ) {
      this.biomeBlendActive = false;
    }
  }

  private updateCamera(dt: number): void {
    let targetX = this.playerX * 0.54;
    let targetY = 4.9 + this.playerY * 0.34 - this.camLandingDip;
    let targetZ = this.boostTimer > 0 ? 10.4 : 9.1;
    let lookX = this.playerX * 0.36;
    let lookY = 1.65 + this.playerY * 0.14;
    let lookZ = -13;
    let targetRoll = this.playerLean * 0.14;

    if (this.screen === 'playing' && this.introSwoopTimer > 0) {
      // Smooth 1.05s cinematic swoop from hero front 3/4 view straight into chase cam!
      const t = this.introSwoopTimer / 1.05;
      const e = t * t * (3 - 2 * t);
      targetX = THREE.MathUtils.lerp(targetX, 3.6, e);
      targetY = THREE.MathUtils.lerp(targetY, 2.3, e);
      targetZ = THREE.MathUtils.lerp(targetZ, -4.8, e);
      lookY = THREE.MathUtils.lerp(lookY, 1.15, e);
      lookZ = THREE.MathUtils.lerp(lookZ, 0, e);
    } else if (this.screen === 'menu' && this.showcaseMode) {
      // Hero close-up gently orbiting in front of the waving character!
      const angle = Math.sin(this.clockTime * 0.55) * 0.55;
      targetX = Math.sin(angle) * 3.8 - 0.55;
      targetY = 1.85;
      targetZ = Math.cos(angle) * 4.1;
      lookX = 0.65;
      lookY = 1.05;
      lookZ = 0;
      targetRoll = 0;
    } else if (this.screen === 'menu') {
      targetX = Math.sin(this.clockTime * 0.36) * 2.1;
      targetY = 4.45 + Math.sin(this.clockTime * 0.55) * 0.25;
      targetZ = 8.4;
      lookX = 0;
      lookY = 1.5;
      lookZ = -16;
      targetRoll = -Math.cos(this.clockTime * 0.36) * 0.025;
    } else if (this.screen === 'victory') {
      targetX = this.playerX + Math.sin(this.clockTime * 1.2) * 4.0;
      targetY = 2.75;
      targetZ = 5.6;
      lookX = this.playerX;
      lookY = 1.28;
      lookZ = 0;
      targetRoll = 0;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const amt = this.shakeIntensity * (this.shakeTimer / 0.42);
      targetX += (Math.random() - 0.5) * amt;
      targetY += (Math.random() - 0.5) * amt;
    }

    // Silky exponential damping on position, look target, and roll!
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 8.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 8.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 7.5, dt);

    this.camLookX = THREE.MathUtils.damp(this.camLookX, lookX, 10, dt);
    this.camLookY = THREE.MathUtils.damp(this.camLookY, lookY, 10, dt);
    this.camLookZ = THREE.MathUtils.damp(this.camLookZ, lookZ, 10, dt);
    this.camRoll = THREE.MathUtils.damp(this.camRoll, targetRoll, 9, dt);

    _vec3.set(this.camLookX, this.camLookY, this.camLookZ);
    this.camera.lookAt(_vec3);
    this.camera.rotation.z += this.camRoll;

    // Dramatic FOV kick with speed & turbo booster!
    const targetFov =
      this.screen === 'playing'
        ? 60 + Math.min(16, (this.speed - 18) * 0.5) + (this.boostTimer > 0 ? 11 : 0)
        : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const countdown = this.mode === 'endless' ? Math.ceil(30 - (this.elapsed % 30)) : 0;
    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      targetDistance: this.targetDistance,
      timeLeft: Math.ceil(this.timeLeft),
      elapsed: this.elapsed,
      coins: this.coins,
      gems: this.gems,
      combo: this.combo,
      speedKmh: Math.round(this.speed * 3.1),
      lives: this.lives,
      maxLives: this.maxLives,
      shieldActive: this.shieldActive,
      startInvulnTimeLeft: Number(this.startInvulnTimer.toFixed(1)),
      boostTimeLeft: Number(this.boostTimer.toFixed(1)),
      magnetTimeLeft: Math.max(0, Math.ceil(this.magnetTimer)),
      coinStreak: this.coinStreak,
      coinMultiplier: this.coinMultiplier,
      challengeTitle: this.challengeTitle,
      challengeSubtitle: this.challengeSubtitle,
      challengeColor: this.challengeColor,
      challengeCountdown: countdown,
      floatingCallout: this.calloutTimer > 0 ? this.floatingCallout : '',
      floatingCalloutColor: this.floatingCalloutColor,
      floatingCalloutId: this.floatingCalloutId,
      biome: this.currentBiome,
      isWarningFlash: this.warningFlashTimer > 0,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    gameAudio.stopMusic();

    this.clearWorldEntities();
    this.characterRig.dispose();
    this.assets.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.shockwaveGeo.dispose();
    this.shockwaves.forEach((s) => s.mat.dispose());
    this.speedLines.geometry.dispose();
    this.speedLineMat.dispose();
    this.playerShadow.geometry.dispose();
    this.skyMat.dispose();
    Object.values(this.trackTextures).forEach((t) => t.dispose());
    this.hazardTex.dispose();
    this.boostTex.dispose();
    this.checkerTex.dispose();
    this.boulderTex.dispose();
    this.shadowTex.dispose();
    this.coinFaceTex.dispose();
    this.rubyFaceTex.dispose();
    this.megaFaceTex.dispose();
    this.sharedDeckMat.dispose();
    this.sharedRailMat.dispose();
    this.sharedArchGlowMat.dispose();
    this.staticDisposables.forEach((d) => d.dispose());
    this.envRenderTarget?.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
