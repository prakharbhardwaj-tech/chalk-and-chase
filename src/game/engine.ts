import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SoundEngine } from './audio.ts';
import {
  getBikeSkin,
  getCycleSkin,
  getMapTheme,
  getStudentSkin,
  getTeacherSkin,
  type Loadout,
  type MapThemeDef,
} from './catalog.ts';
import {
  BASE_SPEED,
  BEST_SCORE_KEY,
  BOOST_DURATION,
  BOOST_SPEED_BONUS,
  COYOTE_TIME,
  FAST_DROP_VELOCITY,
  FIXED_SPEEDS,
  GRAVITY,
  INPUT_BUFFER_TIME,
  JUMP_VELOCITY,
  LANE_SWITCH_LERP,
  LANE_X,
  MAX_SPEED,
  PALETTE,
  PLAYER_HALF_LENGTH,
  PLAYER_HALF_WIDTH,
  PLAYER_SLIDING_HEIGHT,
  PLAYER_STANDING_HEIGHT,
  PLAYER_Z,
  RAMP_LENGTH,
  RAMP_TRUCK_DECK_LENGTH,
  SLIDE_DURATION,
  SPEED_RAMP_PER_SEC,
  TEACHER_CAUGHT_Z,
  TEACHER_CLOSE_Z,
  TEACHER_FAR_Z,
  type ControlAction,
  type GameMode,
  type GamePhase,
  type GuideDifficulty,
  type GuideRole,
  type HudPopupEvent,
  type HudPopupKind,
  type HudSnapshot,
  type PartnersMatchConfig,
  type PlayPartSub,
  type SpeedDifficulty,
} from './constants.ts';
import { ClassroomCutscene } from './cutscene.ts';
import {
  applyBikeSkin,
  applyCycleSkin,
  applyStudentSkin,
  applyTeacherSkin,
  createGuideCrystalsRig,
  createStudentOnCycle,
  createTeacherOnBike,
  type StudentCycleRig,
  type TeacherBikeRig,
} from './models.ts';
import type { NetMessage, PartnersNet } from './net.ts';
import { RoadSpawner } from './spawner.ts';
import { createGameTextures } from './textures.ts';
import { ParticlePool, SkyAndRoadWorld, SpeedLinesRig } from './world.ts';

type BufferedAction = ControlAction | null;

export class GameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onCoinsEarned: (coins: number) => void;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private envRT: THREE.WebGLRenderTarget;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private sound = new SoundEngine();
  private world: SkyAndRoadWorld;
  private spawner: RoadSpawner;
  private particles: ParticlePool;
  private speedLines: SpeedLinesRig;
  private cutscene: ClassroomCutscene;
  private studentCycle: StudentCycleRig;
  private partnerCycle: StudentCycleRig;
  private teacherBike: TeacherBikeRig;
  private guideCrystals: THREE.Group;
  private blindPatch: THREE.Mesh;

  private activeTheme: MapThemeDef = getMapTheme('sunny_school');
  private activeLoadout: Loadout = {
    mapId: 'sunny_school',
    studentId: 'classic_uniform',
    cycleId: 'red_spark',
    teacherId: 'master_ji',
    bikeId: 'teal_classic',
  };

  private phase: GamePhase = 'title';
  private mode: GameMode = 'solo';
  private speedDifficulty: SpeedDifficulty = 'auto';
  private guideDifficulty: GuideDifficulty = 'easy';
  private playPartSub: PlayPartSub = 'one_tap';
  private hostControls: ControlAction[] = ['left', 'right'];
  private guestControls: ControlAction[] = ['jump', 'slide'];
  private guideRole: GuideRole = 'controller';
  private isHost = true;
  private matchSeed = 1337;
  private net: PartnersNet | null = null;
  private partnerName = 'Partner';
  private netSyncAcc = 0;

  // Co-op live states
  private selfAlive = true;
  private partnerAlive = true;
  private partnerX = 0;
  private partnerY = 0;
  private partnerSliding = false;
  private partnerScore = 0;
  private partnerTargetX = 0;
  private partnerTargetY = 0;
  private turnCount = 0;
  private oddOwner: 'host' | 'guest' | null = null;
  private guideHidden = false;
  private guideHiddenCountdown = 0;
  private matchId = 0;
  private stateSeq = 0;
  private lastPartnerSeq = -1;
  private partnerDist = 0;
  private partnerTargetDist = 0;
  private partnerSpeed = BASE_SPEED;
  private sharedTargetX = 0;
  private sharedTargetY = 0;
  private sharedTargetDist = 0;
  private lastSharedStateRxAt = 0;
  private waitPartnerReady = false;
  private waitPartnerTimer = 0;
  private countdownTimer = 0;
  private goFlashTimer = 0;
  private countdownText = '';

  private rafId = 0;
  private lastTime = 0;
  private hudEmitAcc = 0;

  // Player state
  private lane: 0 | 1 | 2 = 1;
  private playerX = 0;
  private playerY = 0;
  private vy = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private slideTimer = 0;
  private boostTimer = 0;
  private stumbleTimer = 0;
  private teacherDanger = 0;
  private teacherZ = TEACHER_FAR_Z;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private pedalAngle = 0;
  private wasOnRampTruck = false;
  private squashX = 1;
  private squashY = 1;
  private cameraRoll = 0;
  private dustAcc = 0;

  // Input buffer
  private bufferedAction: BufferedAction = null;
  private bufferTimer = 0;

  // Run stats
  private runTime = 0;
  private currentSpeed = BASE_SPEED;
  private distance = 0;
  private score = 0;
  private bestScore = 0;
  private coins = 0;
  private coinsCredited = false;
  private bonusPoints = 0;
  private subtitle = '';
  private cutsceneProgress = 0;
  private catchReason: 'crash' | 'caught' | 'none' = 'none';
  private toastText = '';
  private toastKind: 'bonus' | 'boost' | 'warn' | 'none' = 'none';
  private toastTimer = 0;
  private nextPopupId = 1;
  private pendingPopups: HudPopupEvent[] = [];

  // Touch swipe tracking
  private touchStartX = 0;
  private touchStartY = 0;
  private touchActive = false;

  private resizeHandler: () => void;
  private keyHandler: (e: KeyboardEvent) => void;
  private touchStartHandler: (e: TouchEvent) => void;
  private touchEndHandler: (e: TouchEvent) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onCoinsEarned: (coins: number) => void = () => {},
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onCoinsEarned = onCoinsEarned;

    try {
      this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) || '0') || 0;
    } catch {
      this.bestScore = 0;
    }

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(PALETTE.fog, 0.0082);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0x000000);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 380);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    container.appendChild(this.renderer.domElement);

    // Golden-hour PMREM reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 16, 12);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0); vec3 col = mix(vec3(0.42,0.32,0.24), vec3(0.85,0.72,0.52), smoothstep(0.35,0.55,h)); col = mix(col, vec3(0.28,0.52,0.78), smoothstep(0.55,0.95,h)); gl_FragColor = vec4(col,1.0); }`,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();

    // High-threshold selective half-res bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.24,
      0.34,
      1.38,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.hemiLight = new THREE.HemisphereLight(0xaad4ff, 0x8a6242, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(PALETTE.sun, 1.68);
    this.sunLight.position.set(20, 30, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 115;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -28;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const textures = createGameTextures();
    this.world = new SkyAndRoadWorld(textures);
    this.spawner = new RoadSpawner(textures);
    this.particles = new ParticlePool(95, 95, textures);
    this.speedLines = new SpeedLinesRig(18);
    this.cutscene = new ClassroomCutscene(textures);

    this.studentCycle = createStudentOnCycle();
    this.partnerCycle = createStudentOnCycle();
    this.partnerCycle.root.visible = false;
    this.teacherBike = createTeacherOnBike();
    this.guideCrystals = createGuideCrystalsRig();

    // Small ground lane patch shown ONLY to Player 1 in Guide Easy mode
    this.blindPatch = new THREE.Mesh(
      new THREE.PlaneGeometry(11.4, 5.2),
      new THREE.MeshStandardMaterial({
        map: textures.road,
        roughness: 0.9,
        color: 0x6b7280,
      }),
    );
    this.blindPatch.rotation.x = -Math.PI / 2;
    this.blindPatch.position.set(0, 0.02, -0.4);
    this.blindPatch.visible = false;

    this.scene.add(
      this.world.group,
      this.spawner.group,
      this.particles.group,
      this.speedLines.group,
      this.cutscene.roomGroup,
      this.cutscene.gateGroup,
      this.studentCycle.root,
      this.partnerCycle.root,
      this.teacherBike.root,
      this.guideCrystals,
      this.blindPatch,
    );

    this.setupTitleShowcase();

    this.resizeHandler = () => this.handleResize();
    this.keyHandler = (e) => this.handleKeyDown(e);
    this.touchStartHandler = (e) => this.handleTouchStart(e);
    this.touchEndHandler = (e) => this.handleTouchEnd(e);

    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('keydown', this.keyHandler, { capture: true });
    container.addEventListener('touchstart', this.touchStartHandler, { passive: true });
    container.addEventListener('touchend', this.touchEndHandler, { passive: true });

    this.emitHud();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  applyLoadout(loadout: Loadout): void {
    this.activeLoadout = { ...loadout };
    this.applyMapThemeById(loadout.mapId);
    applyStudentSkin(this.studentCycle.student, getStudentSkin(loadout.studentId));
    applyCycleSkin(this.studentCycle, getCycleSkin(loadout.cycleId));
    applyTeacherSkin(this.teacherBike.teacher, getTeacherSkin(loadout.teacherId));
    applyBikeSkin(this.teacherBike, getBikeSkin(loadout.bikeId));
    this.emitHud();
  }

  previewItem(category: 'maps' | 'students' | 'cycles' | 'teachers' | 'bikes', id: string): void {
    if (category === 'maps') this.applyMapThemeById(id);
    else if (category === 'students') applyStudentSkin(this.studentCycle.student, getStudentSkin(id));
    else if (category === 'cycles') applyCycleSkin(this.studentCycle, getCycleSkin(id));
    else if (category === 'teachers') applyTeacherSkin(this.teacherBike.teacher, getTeacherSkin(id));
    else if (category === 'bikes') applyBikeSkin(this.teacherBike, getBikeSkin(id));
  }

  private applyMapThemeById(mapId: string): void {
    const theme = getMapTheme(mapId);
    this.activeTheme = theme;
    this.world.applyMapTheme(theme);
    this.fog.color.setHex(theme.fog);
    this.fog.density = theme.fogDensity;
    this.sunLight.color.setHex(theme.sunColor);
    this.sunLight.intensity = theme.sunIntensity;
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.renderer.toneMappingExposure = theme.exposure;
    this.bloomPass.strength = theme.bloomStrength;
  }

  attachNet(net: PartnersNet | null): void {
    this.net = net;
  }

  setPartnerAppearance(name: string, studentId: string, cycleId: string): void {
    this.partnerName = name || 'Partner';
    applyStudentSkin(this.partnerCycle.student, getStudentSkin(studentId));
    applyCycleSkin(this.partnerCycle, getCycleSkin(cycleId));
  }

  handleNetMessage(msg: NetMessage): void {
    if (msg.type === 'match_ready') {
      if (this.isHost && this.waitPartnerReady && msg.matchId === this.matchId) {
        this.launchSyncedCountdown(true);
      }
      return;
    }
    if (msg.type === 'match_go') {
      if (!this.isHost && msg.matchId === this.matchId && (this.waitPartnerReady || this.countdownTimer > 0)) {
        this.waitPartnerReady = false;
        const oneWayMs = this.net?.getEstimatedOneWayMs() ?? 95;
        const remainMs = Math.max(500, msg.countdownMs - oneWayMs);
        this.countdownTimer = remainMs / 1000;
        this.countdownText = String(Math.min(3, Math.max(1, Math.ceil(this.countdownTimer / 0.6))));
        this.sound.playCycleBell();
        this.lastTime = performance.now();
      }
      return;
    }
    if (msg.type === 'player_state' && this.mode === 'play_together') {
      if (msg.matchId !== this.matchId || msg.seq <= this.lastPartnerSeq) return;
      this.lastPartnerSeq = msg.seq;
      this.partnerTargetX = msg.x;
      this.partnerTargetY = msg.y;
      this.partnerSpeed = msg.speed;
      const oneWaySec = this.net?.getEstimatedOneWaySec() ?? 0;
      this.partnerTargetDist = msg.distance + (msg.alive ? msg.speed * oneWaySec : 0);
      if (Math.abs(this.partnerTargetDist - this.partnerDist) > 12 || (this.partnerDist === 0 && msg.distance < 3)) {
        this.partnerDist = this.partnerTargetDist;
      }
      this.partnerSliding = msg.sliding;
      this.partnerScore = msg.score;
      const wasAlive = this.partnerAlive;
      this.partnerAlive = msg.alive;
      if (wasAlive && !msg.alive) {
        this.showToast(`${this.partnerName} out! अब तुम संभालो!`, 'warn', 2.1);
      }
      if (!this.selfAlive && !this.partnerAlive && this.phase === 'playing') {
        this.triggerCaught('caught');
      }
    } else if (msg.type === 'input_action') {
      if (this.isHost && (this.mode === 'guide' || this.mode === 'play_part')) {
        if (this.waitPartnerReady || this.countdownTimer > 0) return;
        this.applyAuthoritativeAction(msg.action, 'guest');
      }
    } else if (msg.type === 'shared_state' && !this.isHost) {
      if (msg.matchId !== this.matchId || msg.seq <= this.lastPartnerSeq) return;
      this.lastPartnerSeq = msg.seq;
      this.lastSharedStateRxAt = performance.now();
      // Safety unblock if match_go packet was dropped
      if (this.waitPartnerReady || this.countdownTimer > 0) {
        this.waitPartnerReady = false;
        this.countdownTimer = 0;
        this.countdownText = '';
      }
      this.runTime = msg.runTime;
      this.currentSpeed = msg.speed;
      const oneWaySec = this.net?.getEstimatedOneWaySec() ?? 0;
      this.sharedTargetDist = msg.distance + (msg.alive ? msg.speed * oneWaySec : 0);
      if (Math.abs(this.sharedTargetDist - this.distance) > 6 || (this.distance === 0 && msg.distance < 3)) {
        this.distance = this.sharedTargetDist;
      }
      this.score = msg.score;
      this.coins = msg.coins;
      this.sharedTargetX = msg.x;
      this.sharedTargetY = msg.y;
      this.vy = msg.vy;
      this.lane = msg.lane;
      this.slideTimer = msg.sliding ? 0.35 : 0;
      this.boostTimer = msg.boostTimer;
      this.stumbleTimer = msg.stumbleTimer;
      this.teacherDanger = msg.danger;
      this.turnCount = msg.turnCount;
      this.oddOwner = msg.oddOwner;
      this.guideHidden = msg.guideHidden;
      this.guideHiddenCountdown = msg.guideHiddenCountdown;
      if (!msg.alive && this.phase === 'playing') {
        this.distance = msg.distance;
        this.world.syncToDistance(this.distance, 0, 0);
        this.spawner.syncToDistance(this.distance, 0);
        this.triggerCaught(msg.catchReason === 'crash' ? 'crash' : 'caught', true);
      }
    }
  }

  private launchSyncedCountdown(sendToGuest: boolean): void {
    this.waitPartnerReady = false;
    this.countdownTimer = 1.8;
    this.countdownText = '3';
    this.goFlashTimer = 0;
    this.sound.playCycleBell();
    this.lastTime = performance.now();
    if (sendToGuest) {
      this.net?.send({ type: 'match_go', matchId: this.matchId, countdownMs: 1800 });
    }
  }

  private restoreWorldVisibility(): void {
    this.world.group.visible = true;
    this.spawner.group.visible = true;
    this.teacherBike.root.visible = true;
    this.studentCycle.root.visible = true;
    this.particles.group.visible = true;
    this.speedLines.group.visible = true;
    this.guideCrystals.visible = false;
    this.blindPatch.visible = false;
    this.scene.fog = this.fog;
    this.applyMapThemeById(this.activeTheme.id);
  }

  private setupTitleShowcase(): void {
    this.phase = 'title';
    this.mode = 'solo';
    this.cutscene.stop();
    this.spawner.reset();
    this.world.reset();
    this.particles.clear();
    this.restoreWorldVisibility();
    this.partnerCycle.root.visible = false;
    this.studentCycle.root.position.set(0, 0, 0);
    this.studentCycle.leanGroup.rotation.set(0, 0, 0);
    this.teacherBike.root.position.set(0, 0, TEACHER_FAR_Z - 1.2);
    this.subtitle = '';
    this.cutsceneProgress = 0;
    this.sound.updateEngine(false, 0, 0);
  }

  startGame(withIntro = true): void {
    this.sound.unlock();
    this.mode = 'solo';
    this.speedDifficulty = 'auto';
    this.isHost = true;
    this.matchSeed = (Date.now() & 0x7fffffff) || 42;
    this.resetRunState();
    this.applyLoadout(this.activeLoadout);

    if (withIntro) {
      this.phase = 'cutscene';
      this.cutscene.start();
      this.subtitle = '';
      this.cutsceneProgress = 0;
    } else {
      this.beginRoadRun();
    }
    this.emitHud();
  }

  startPartnersMatch(config: PartnersMatchConfig, waitForSync = false): void {
    this.sound.unlock();
    this.mode = config.mode;
    this.speedDifficulty = config.speedDifficulty;
    this.guideDifficulty = config.guideDifficulty;
    this.playPartSub = config.playPartSub;
    this.hostControls = [...config.hostControls];
    this.guestControls = [...config.guestControls];
    this.isHost = config.isHost;
    this.matchSeed = config.seed;
    this.matchId = config.seed;
    this.guideRole = config.isHost
      ? config.hostGuideRole
      : config.hostGuideRole === 'controller'
        ? 'guide'
        : 'controller';

    this.resetRunState();
    this.applyMapThemeById(config.mapId);
    applyStudentSkin(this.studentCycle.student, getStudentSkin(this.activeLoadout.studentId));
    applyCycleSkin(this.studentCycle, getCycleSkin(this.activeLoadout.cycleId));
    applyTeacherSkin(this.teacherBike.teacher, getTeacherSkin(this.activeLoadout.teacherId));
    applyBikeSkin(this.teacherBike, getBikeSkin(this.activeLoadout.bikeId));

    if (this.mode === 'play_together') {
      this.partnerCycle.root.visible = true;
      this.partnerAlive = true;
      this.partnerX = this.isHost ? LANE_X[2] : LANE_X[0];
      this.partnerTargetX = this.partnerX;
      this.partnerCycle.root.position.set(this.partnerX, 0, PLAYER_Z);
      this.lane = this.isHost ? 0 : 2;
      this.playerX = LANE_X[this.lane];
      this.studentCycle.root.position.set(this.playerX, 0, PLAYER_Z);
    } else {
      this.partnerCycle.root.visible = false;
      this.lane = 1;
      this.playerX = 0;
      this.studentCycle.root.position.set(0, 0, PLAYER_Z);
    }

    this.beginRoadRun();
    this.world.syncToDistance(0, 0, 0);
    this.spawner.syncToDistance(0, 0);
    this.updateGuideVisibilityRules();
    // Pre-compile WebGL shaders before the race clock starts so mobile phones don't hitch mid-launch
    this.composer.render();
    this.lastTime = performance.now();

    if (waitForSync && this.net?.partnerConnected) {
      this.waitPartnerReady = true;
      this.waitPartnerTimer = this.isHost ? 2.6 : 5.0;
      this.countdownTimer = 0;
      this.countdownText = 'SYNCING...';
      if (!this.isHost) {
        this.net.send({ type: 'match_ready', matchId: this.matchId });
      }
    }
    this.emitHud();
  }

  skipCutscene(): void {
    if (this.phase !== 'cutscene') return;
    this.sound.unlock();
    this.cutscene.stop();
    this.sound.playCycleBell();
    this.beginRoadRun();
    this.emitHud();
  }

  togglePause(): void {
    if (this.mode !== 'solo') return; // Keep co-op live runs unpaused for fairness
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.sound.updateEngine(false, 0, 0);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  returnToTitle(): void {
    this.setupTitleShowcase();
    this.emitHud();
  }

  toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud();
  }

  private getMyAssignedControls(): ControlAction[] {
    if (this.mode !== 'play_part' || this.playPartSub !== 'play_assign') {
      return ['left', 'right', 'jump', 'slide'];
    }
    return this.isHost ? this.hostControls : this.guestControls;
  }

  private isMyOneTapTurn(): boolean {
    if (this.mode !== 'play_part' || this.playPartSub !== 'one_tap') return true;
    if (this.oddOwner === null) return true; // Anyone can claim Turn 1!
    const nextIsOdd = this.turnCount % 2 === 0; // after 0 turns -> next is #1 (odd); after 1 -> #2 (even)
    const selfId = this.isHost ? 'host' : 'guest';
    return nextIsOdd ? this.oddOwner === selfId : this.oddOwner !== selfId;
  }

  triggerAction(action: ControlAction): void {
    if (this.phase === 'cutscene' && action === 'jump') {
      this.skipCutscene();
      return;
    }
    if (this.phase !== 'playing') return;
    if (this.waitPartnerReady || this.countdownTimer > 0) return;
    if (!this.selfAlive) return;
    this.sound.unlock();

    // Guide Your Partner: Player 2 (Guide) has NO controls!
    if (this.mode === 'guide' && this.guideRole === 'guide') {
      this.pushPopup('GUIDE ONLY', 'warn');
      return;
    }

    // Play The Part validation
    if (this.mode === 'play_part') {
      if (this.playPartSub === 'one_tap' && !this.isMyOneTapTurn()) {
        this.pushPopup('WAIT TURN!', 'warn');
        return;
      }
      if (this.playPartSub === 'play_assign' && !this.getMyAssignedControls().includes(action)) {
        this.pushPopup('PARTNER KEY!', 'warn');
        return;
      }
    }

    // Guest sends actions to Host in shared-character modes (Guide & Play The Part)
    if (!this.isHost && (this.mode === 'guide' || this.mode === 'play_part')) {
      this.net?.send({ type: 'input_action', action });
      this.sound.playLaneSwitch();
      return;
    }

    this.applyAuthoritativeAction(action, this.isHost ? 'host' : 'guest');
  }

  private applyAuthoritativeAction(action: ControlAction, actor: 'host' | 'guest'): void {
    if (this.phase !== 'playing') return;

    if (this.mode === 'play_part') {
      if (this.playPartSub === 'one_tap') {
        if (this.oddOwner === null) {
          this.oddOwner = actor;
        } else {
          const nextIsOdd = this.turnCount % 2 === 0;
          const allowed = nextIsOdd ? this.oddOwner === actor : this.oddOwner !== actor;
          if (!allowed) return;
        }
        this.turnCount += 1;
      } else {
        const assigned = actor === 'host' ? this.hostControls : this.guestControls;
        if (!assigned.includes(action)) return;
      }
    }

    this.bufferedAction = action;
    this.bufferTimer = INPUT_BUFFER_TIME;
    this.tryConsumeBufferedAction();
    if (this.isHost && (this.mode === 'guide' || this.mode === 'play_part') && this.net?.partnerConnected) {
      this.broadcastSharedState(true, 'none');
      this.netSyncAcc = 0;
    }
  }

  private resetRunState(): void {
    this.spawner.reset(this.matchSeed);
    this.world.reset();
    this.particles.clear();
    this.cutscene.stop();
    this.restoreWorldVisibility();

    this.lane = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.sharedTargetX = 0;
    this.sharedTargetY = 0;
    this.sharedTargetDist = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.slideTimer = 0;
    this.boostTimer = 0;
    this.stumbleTimer = 0;
    this.teacherDanger = 0;
    this.teacherZ = TEACHER_FAR_Z;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.hitstopTimer = 0;
    this.wasOnRampTruck = false;
    this.squashX = 1;
    this.squashY = 1;
    this.cameraRoll = 0;
    this.dustAcc = 0;
    this.pendingPopups = [];
    this.bufferedAction = null;
    this.bufferTimer = 0;

    this.selfAlive = true;
    this.partnerAlive = this.mode === 'play_together';
    this.partnerScore = 0;
    this.partnerY = 0;
    this.partnerTargetY = 0;
    this.partnerSliding = false;
    this.partnerDist = 0;
    this.partnerTargetDist = 0;
    this.partnerSpeed = this.computeTargetBaseSpeed(0);
    this.stateSeq = 0;
    this.lastPartnerSeq = -1;
    this.lastSharedStateRxAt = 0;
    this.waitPartnerReady = false;
    this.waitPartnerTimer = 0;
    this.countdownTimer = 0;
    this.goFlashTimer = 0;
    this.countdownText = '';
    this.turnCount = 0;
    this.oddOwner = null;
    this.guideHidden = false;
    this.guideHiddenCountdown = 0;
    this.netSyncAcc = 0;

    this.runTime = 0;
    this.currentSpeed = this.computeTargetBaseSpeed(0);
    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.coinsCredited = false;
    this.bonusPoints = 0;
    this.catchReason = 'none';
    this.toastText = '';
    this.toastKind = 'none';
    this.toastTimer = 0;

    this.studentCycle.root.position.set(0, 0, PLAYER_Z);
    this.studentCycle.leanGroup.rotation.set(0, 0, 0);
    this.studentCycle.leanGroup.scale.set(1, 1, 1);
    this.teacherBike.root.position.set(0, 0, TEACHER_FAR_Z);
  }

  private beginRoadRun(): void {
    this.phase = 'playing';
    this.restoreWorldVisibility();
    if (this.mode === 'play_together') {
      this.partnerCycle.root.visible = true;
    }
    this.subtitle = '';
    this.cutsceneProgress = 1;
    if (this.mode === 'guide') {
      this.showToast(
        this.guideRole === 'controller' ? 'आवाज़ सुनो — दोस्त गाइड करेगा!' : 'दोस्त को बोलकर रास्ता बताओ!',
        'bonus',
        2.1,
      );
    } else if (this.mode === 'play_part') {
      this.showToast(
        this.playPartSub === 'one_tap' ? 'One Tap: बारी-बारी टैप करो!' : 'Play Assign: अपने 2 कीज़ संभालो!',
        'bonus',
        2.1,
      );
    } else {
      this.showToast('भागो! टीचर पीछे है!', 'warn', 1.7);
    }
  }

  private computeTargetBaseSpeed(runTime: number): number {
    if (this.mode === 'guide') {
      return this.guideDifficulty === 'hard'
        ? 22.5
        : this.guideDifficulty === 'medium'
          ? 20.5
          : 18.0;
    }
    if (this.speedDifficulty === 'auto' || this.mode === 'solo') {
      return Math.min(MAX_SPEED, BASE_SPEED + runTime * SPEED_RAMP_PER_SEC);
    }
    return FIXED_SPEEDS[this.speedDifficulty];
  }

  private showToast(text: string, kind: 'bonus' | 'boost' | 'warn', duration = 1.2): void {
    this.toastText = text;
    this.toastKind = kind;
    this.toastTimer = duration;
  }

  private pushPopup(text: string, kind: HudPopupKind): void {
    this.pendingPopups.push({ id: this.nextPopupId++, text, kind });
    if (this.pendingPopups.length > 8) this.pendingPopups.shift();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      return;
    }
    const key = (e.key || '').toLowerCase();
    const code = e.code || '';
    if (
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code) ||
      ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)
    ) {
      e.preventDefault();
    }
    if (code === 'Escape' || code === 'KeyP' || key === 'escape' || key === 'p') {
      if (!e.repeat) this.togglePause();
      return;
    }
    if (code === 'KeyM' || key === 'm') {
      if (!e.repeat) this.toggleMute();
      return;
    }
    if (this.phase === 'cutscene' && (code === 'Space' || code === 'Enter' || key === ' ' || key === 'enter')) {
      this.skipCutscene();
      return;
    }
    if (this.phase === 'caught' && this.mode === 'solo' && (code === 'Space' || code === 'Enter' || key === ' ' || key === 'enter')) {
      this.startGame(false);
      return;
    }

    if (code === 'ArrowLeft' || code === 'KeyA' || key === 'arrowleft' || key === 'a') {
      this.triggerAction('left');
    } else if (code === 'ArrowRight' || code === 'KeyD' || key === 'arrowright' || key === 'd') {
      this.triggerAction('right');
    } else if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space' || key === 'arrowup' || key === 'w' || key === ' ') {
      this.triggerAction('jump');
    } else if (code === 'ArrowDown' || code === 'KeyS' || key === 'arrowdown' || key === 's') {
      this.triggerAction('slide');
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (e.touches.length === 0) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.touchActive = true;
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (!this.touchActive || e.changedTouches.length === 0) return;
    this.touchActive = false;
    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 26) return;

    if (absX > absY) this.triggerAction(dx > 0 ? 'right' : 'left');
    else this.triggerAction(dy < 0 ? 'jump' : 'slide');
  }

  private tryConsumeBufferedAction(): void {
    if (!this.bufferedAction) return;
    const action = this.bufferedAction;

    if (action === 'left') {
      if (this.lane > 0) {
        this.lane = (this.lane - 1) as 0 | 1 | 2;
        this.sound.playLaneSwitch();
      }
      this.bufferedAction = null;
      return;
    }
    if (action === 'right') {
      if (this.lane < 2) {
        this.lane = (this.lane + 1) as 0 | 1 | 2;
        this.sound.playLaneSwitch();
      }
      this.bufferedAction = null;
      return;
    }
    if (action === 'jump') {
      if (this.isGrounded || this.coyoteTimer > 0) {
        this.vy = JUMP_VELOCITY;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.slideTimer = 0;
        this.squashX = 0.84;
        this.squashY = 1.22;
        this.sound.playJump();
        this.particles.emitDust(
          new THREE.Vector3(this.playerX, this.playerY + 0.14, PLAYER_Z + 0.45),
          6,
          0xece1cc,
          2.1,
          0.42,
          0.72,
          0.9,
        );
        this.bufferedAction = null;
      }
      return;
    }
    if (action === 'slide') {
      if (!this.isGrounded) {
        this.vy = Math.min(this.vy, FAST_DROP_VELOCITY);
      }
      this.slideTimer = SLIDE_DURATION;
      this.squashX = 1.18;
      this.squashY = 0.72;
      this.sound.playSlide();
      this.particles.emitDust(
        new THREE.Vector3(this.playerX, this.playerY + 0.12, PLAYER_Z + 0.5),
        5,
        0xdfd3bc,
        1.8,
        0.35,
        0.65,
        0.6,
      );
      this.bufferedAction = null;
    }
  }

  private triggerStumble(reason: string, splashColor = 0xfbbf24): void {
    if (this.stumbleTimer > 0) return;
    this.stumbleTimer = 0.8;
    this.shakeTimer = 0.28;
    this.shakeIntensity = 0.34;
    this.hitstopTimer = 0.038;
    this.squashX = 1.24;
    this.squashY = 0.78;

    if (reason === 'mud') {
      this.sound.playSplash();
      this.showToast('कीचड़! टीचर पास आ गए!', 'warn', 1.25);
      this.pushPopup('SLIP!', 'warn');
    } else {
      this.sound.playStumble();
      this.showToast('बच गए! ध्यान से!', 'warn', 1.15);
      this.pushPopup('GRAZE!', 'warn');
    }

    this.particles.emitSpark(
      new THREE.Vector3(this.playerX, this.playerY + 0.65, PLAYER_Z - 0.3),
      14,
      splashColor,
      4.5,
      0.52,
      10,
      0.62,
      2.6,
    );

    if (this.teacherDanger >= 0.55 && this.boostTimer <= 0) {
      this.handleLocalCatch('caught');
    } else {
      this.teacherDanger = Math.min(1, this.teacherDanger + 0.62);
    }
  }

  private handleLocalCatch(reason: 'crash' | 'caught'): void {
    if (this.mode === 'play_together' && this.partnerAlive) {
      this.selfAlive = false;
      this.sound.playStumble();
      this.showToast(`तुम आउट! अब ${this.partnerName} स्कोर आगे बढ़ा रहा है!`, 'warn', 2.4);
      this.net?.send({
        type: 'player_state',
        matchId: this.matchId,
        seq: ++this.stateSeq,
        distance: Math.round(this.distance * 100) / 100,
        speed: Math.round(this.currentSpeed * 100) / 100,
        x: Math.round(this.playerX * 100) / 100,
        y: Math.round(this.playerY * 100) / 100,
        lane: this.lane,
        sliding: false,
        alive: false,
        score: Math.floor(this.score),
        coins: this.coins,
        danger: 1,
      });
      return;
    }
    this.triggerCaught(reason);
  }

  private triggerCaught(reason: 'crash' | 'caught', fromNet = false): void {
    this.selfAlive = false;
    this.phase = 'caught';
    this.catchReason = reason;
    this.restoreWorldVisibility();
    this.shakeTimer = 0.48;
    this.shakeIntensity = 0.56;
    this.hitstopTimer = 0.055;
    this.sound.playCrashCaught();
    this.sound.updateEngine(false, 0, 0);

    this.particles.emitSpark(
      new THREE.Vector3(this.playerX, this.playerY + 1.0, PLAYER_Z - 0.4),
      26,
      0xfef08a,
      6.2,
      0.72,
      11,
      0.78,
      3.5,
    );

    if (!this.coinsCredited && this.coins > 0) {
      this.coinsCredited = true;
      this.onCoinsEarned(this.coins);
    }

    const totalScore = this.mode === 'play_together' ? Math.floor(this.score + this.partnerScore) : Math.floor(this.score);
    if (totalScore > this.bestScore) {
      this.bestScore = totalScore;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }

    if (!fromNet && this.isHost && (this.mode === 'guide' || this.mode === 'play_part')) {
      this.broadcastSharedState(false, reason);
    }
    this.emitHud();
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.composer.render();
      return;
    }

    if (this.phase === 'title') {
      this.bloomPass.strength = this.activeTheme.bloomStrength;
      this.updateTitle(dt, now * 0.001);
      this.speedLines.update(14, 0, dt);
    } else if (this.phase === 'cutscene') {
      this.bloomPass.strength = this.cutsceneProgress < 0.69 ? 0.0 : this.activeTheme.bloomStrength;
      this.updateCutscene(dt);
      this.speedLines.update(14, 0, dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else if (this.phase === 'caught') {
      this.bloomPass.strength = this.activeTheme.bloomStrength;
      this.updateCaught(dt);
      this.speedLines.update(10, 0, dt);
    }

    this.particles.update(this.phase === 'paused' ? 0 : dt);
    this.composer.render();

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.05) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  };

  private updateTitle(dt: number, elapsed: number): void {
    this.world.update(13.5, dt);
    this.animateStudentCycle(13.5, dt, 0, false, true);
    this.animateTeacherBike(13.5, dt, 0.25);

    this.studentCycle.root.position.set(0.35, 0, -1.6);
    this.teacherBike.root.position.set(-0.35, 0, 3.8);
    const sway = Math.sin(elapsed * 0.38) * 1.4;
    this.camera.position.set(4.6 + sway, 4.15, 11.8);
    this.camera.lookAt(0, 1.35, -0.5);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, dt * 3);
    this.camera.updateProjectionMatrix();
  }

  private updateCutscene(dt: number): void {
    const res = this.cutscene.update(
      dt,
      this.camera,
      this.studentCycle.root,
      this.teacherBike.root,
      this.particles,
      this.sound,
    );
    this.subtitle = res.subtitle;
    this.cutsceneProgress = res.progress;

    if (res.spinBikeSpeed > 0) {
      this.world.update(res.spinBikeSpeed, dt);
      this.animateStudentCycle(res.spinBikeSpeed, dt, 0, false, true);
      this.animateTeacherBike(res.spinBikeSpeed, dt, 0.45);
    }

    if (res.done) {
      this.cutscene.stop();
      this.beginRoadRun();
      this.emitHud();
    }
  }

  private updateGuideVisibilityRules(): void {
    if (this.mode !== 'guide') return;

    if (this.isHost) {
      if (this.guideDifficulty === 'easy') {
        this.guideHidden = false;
        this.guideHiddenCountdown = 0;
      } else if (this.guideDifficulty === 'medium') {
        // Repeating cycle: visible 6s -> hidden 5s
        const cyclePos = this.runTime % 11;
        this.guideHidden = cyclePos >= 6;
        this.guideHiddenCountdown = this.guideHidden ? Math.ceil(11 - cyclePos) : 0;
      } else {
        // Hard: visible ONLY first 5 seconds, then permanently hidden!
        this.guideHidden = this.runTime >= 5;
        this.guideHiddenCountdown = this.guideHidden ? 0 : Math.ceil(5 - this.runTime);
      }
    }

    if (this.guideRole === 'controller') {
      // PLAYER 1 (BLIND CONTROLLER)
      this.world.group.visible = false;
      this.spawner.group.visible = false;
      this.teacherBike.root.visible = false;
      this.particles.group.visible = false;
      this.speedLines.group.visible = false;
      this.scene.fog = null;

      if (this.guideDifficulty === 'easy') {
        this.blindPatch.visible = true;
        this.guideCrystals.visible = true;
        this.studentCycle.root.visible = true;
        this.bloomPass.strength = 0.28;
      } else if (this.guideDifficulty === 'medium') {
        // Pure black screen + ONLY 3 glowing lane crystals!
        this.blindPatch.visible = false;
        this.guideCrystals.visible = true;
        this.studentCycle.root.visible = false;
        this.bloomPass.strength = 0.45;
      } else {
        // Hard: pure black screen, NO crystals either!
        this.blindPatch.visible = false;
        this.guideCrystals.visible = false;
        this.studentCycle.root.visible = false;
        this.bloomPass.strength = 0.0;
      }
    } else {
      // PLAYER 2 (GUIDE / SPOTTER): sees full road & obstacles; P1 hides per difficulty!
      this.world.group.visible = true;
      this.spawner.group.visible = true;
      this.teacherBike.root.visible = true;
      this.particles.group.visible = true;
      this.speedLines.group.visible = true;
      this.blindPatch.visible = false;
      this.guideCrystals.visible = false;
      this.scene.fog = this.fog;
      this.bloomPass.strength = this.activeTheme.bloomStrength;
      this.studentCycle.root.visible = !this.guideHidden;
    }
  }

  private updateGameplay(dt: number): void {
    const isGuestShared = !this.isHost && (this.mode === 'guide' || this.mode === 'play_part');

    // Synchronized start gate (wait for partner shader pre-warm, then 3-2-1-GO!)
    if (this.waitPartnerReady || this.countdownTimer > 0) {
      if (this.waitPartnerReady && this.isHost) {
        this.waitPartnerTimer -= dt;
        if (this.waitPartnerTimer <= 0) {
          this.launchSyncedCountdown(true);
        }
      } else if (this.countdownTimer > 0) {
        this.countdownTimer -= dt;
        if (this.countdownTimer <= 0) {
          this.countdownTimer = 0;
          this.countdownText = 'GO!';
          this.goFlashTimer = 0.55;
          this.sound.playCycleBell();
        } else {
          this.countdownText = String(Math.min(3, Math.max(1, Math.ceil(this.countdownTimer / 0.6))));
        }
      }
      this.world.syncToDistance(0, 0, dt);
      this.spawner.syncToDistance(0, dt);
      this.updateGuideVisibilityRules();
      this.studentCycle.root.position.set(this.playerX, 0, PLAYER_Z);
      if (this.mode === 'play_together') {
        this.partnerCycle.root.visible = true;
        this.partnerCycle.root.position.set(this.partnerX, 0, PLAYER_Z);
      }
      this.teacherBike.root.position.set(this.playerX * 0.5, 0, TEACHER_FAR_Z);
      const camX = this.mode === 'guide' && this.guideRole === 'controller' ? 0 : this.playerX * 0.58;
      this.camera.position.set(camX, 5.65, 11.4);
      this.camera.lookAt(camX * 0.6, 1.45, -13);
      return;
    }

    if (this.goFlashTimer > 0) {
      this.goFlashTimer = Math.max(0, this.goFlashTimer - dt);
      if (this.goFlashTimer <= 0) this.countdownText = '';
    }

    if (!isGuestShared) {
      this.runTime += dt;
      const baseSpd = this.computeTargetBaseSpeed(this.runTime);
      const boostAdd = this.boostTimer > 0 ? BOOST_SPEED_BONUS : 0;
      const stumbleSlow = this.stumbleTimer > 0 ? -5.5 : 0;
      this.currentSpeed = Math.max(12, baseSpd + boostAdd + stumbleSlow);

      if (this.boostTimer > 0) {
        this.boostTimer = Math.max(0, this.boostTimer - dt);
        this.teacherDanger = Math.max(0, this.teacherDanger - dt * 0.25);
        if (Math.random() < 0.72) {
          this.particles.emitSpark(
            new THREE.Vector3(this.playerX, this.playerY + 0.55, PLAYER_Z + 0.9),
            1,
            0x34d399,
            2.2,
            0.34,
            1.5,
            0.62,
            0.4,
          );
        }
      }
      if (this.stumbleTimer > 0) {
        this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      } else {
        this.teacherDanger = Math.max(0, this.teacherDanger - dt * 0.085);
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = '';
        this.toastKind = 'none';
      }
    }
    if (!isGuestShared && this.bufferTimer > 0) {
      this.bufferTimer -= dt;
      if (this.bufferTimer <= 0) this.bufferedAction = null;
      else this.tryConsumeBufferedAction();
    }

    // Advance Play Together partner extrapolation before updating relative Z
    if (this.mode === 'play_together') {
      if (this.partnerAlive) {
        this.partnerTargetDist += this.partnerSpeed * dt;
      }
      const pDistErr = this.partnerTargetDist - this.partnerDist;
      if (Math.abs(pDistErr) > 12) this.partnerDist = this.partnerTargetDist;
      else this.partnerDist += pDistErr * Math.min(1, dt * 10);
    }

    // 1. Advance authoritative/interpolated world distance FIRST so scenery, obstacles, & physics share 1 exact coordinate
    let lateralVel = 0;
    if (!isGuestShared && this.selfAlive) {
      this.distance += this.currentSpeed * dt;
      this.score = Math.floor(this.distance * 1.4) + this.coins * 10 + this.bonusPoints;
    } else if (!isGuestShared && this.mode === 'play_together' && !this.selfAlive && this.partnerAlive) {
      // Spectating living partner: smoothly ride along their distance so camera follows them cleanly
      const specErr = this.partnerDist - this.distance;
      if (Math.abs(specErr) > 15) this.distance = this.partnerDist;
      else this.distance += specErr * Math.min(1, dt * 10);
    } else if (isGuestShared) {
      this.sharedTargetDist += this.currentSpeed * dt;
      this.distance += this.currentSpeed * dt;
      const distErr = this.sharedTargetDist - this.distance;
      if (Math.abs(distErr) > 6) this.distance = this.sharedTargetDist;
      else this.distance += distErr * Math.min(1, dt * 10);
    }

    // 2. Lock road segments, obstacles, & collectibles strictly to `this.distance` (ZERO FPS drift!)
    this.world.syncToDistance(this.distance, this.currentSpeed, dt);
    this.spawner.syncToDistance(this.distance, dt);

    // 3. Player physics / Guest smooth interpolation
    if (!isGuestShared && this.selfAlive) {
      const targetX = LANE_X[this.lane];
      const prevX = this.playerX;
      this.playerX = THREE.MathUtils.lerp(this.playerX, targetX, Math.min(1, LANE_SWITCH_LERP * dt));
      lateralVel = (this.playerX - prevX) / dt;

      const { groundY, onRampTruck } = this.spawner.getGroundHeightAt(this.playerX, PLAYER_Z, this.playerY);
      if (onRampTruck && !this.wasOnRampTruck && this.playerY <= groundY + 0.35) {
        this.sound.playRampLand();
        this.squashX = 1.15;
        this.squashY = 0.86;
      }
      this.wasOnRampTruck = onRampTruck;

      if (this.isGrounded) {
        if (this.playerY > groundY + 0.28) {
          this.isGrounded = false;
          this.coyoteTimer = COYOTE_TIME;
        } else {
          this.playerY = groundY;
          this.vy = 0;
        }
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
        this.vy -= GRAVITY * dt;
        this.playerY += this.vy * dt;
        if (this.playerY <= groundY) {
          const impact = Math.min(1, Math.abs(this.vy) / 22);
          this.playerY = groundY;
          this.vy = 0;
          this.isGrounded = true;
          this.squashX = 1 + impact * 0.24;
          this.squashY = 1 - impact * 0.22;
          this.particles.emitDust(
            new THREE.Vector3(this.playerX, this.playerY + 0.12, PLAYER_Z + 0.25),
            6,
            0xe5d8c0,
            2.2 + impact * 1.4,
            0.42,
            0.7 + impact * 0.35,
            0.8,
          );
        }
      }

      if (this.slideTimer > 0) {
        this.slideTimer = Math.max(0, this.slideTimer - dt);
      }
      this.checkCollisions();
    } else if (isGuestShared) {
      const prevX = this.playerX;
      this.playerX = THREE.MathUtils.lerp(this.playerX, this.sharedTargetX, Math.min(1, dt * 16));
      this.playerY = THREE.MathUtils.lerp(this.playerY, this.sharedTargetY, Math.min(1, dt * 16));
      lateralVel = (this.playerX - prevX) / dt;
      this.isGrounded = this.playerY <= 0.12;
      if (this.slideTimer > 0) {
        this.slideTimer = Math.max(0, this.slideTimer - dt);
      }
      this.spawner.hideCollectiblesNear(this.playerX, this.playerY, PLAYER_Z);
    }

    // Running dust & partner bicycle interpolation
    this.dustAcc += dt;
    if (this.isGrounded && this.dustAcc >= 0.11 && this.selfAlive) {
      this.dustAcc = 0;
      this.particles.emitDust(
        new THREE.Vector3(this.playerX, this.playerY + 0.1, PLAYER_Z + 0.78),
        1,
        this.boostTimer > 0 ? 0xa7f3d0 : 0xdfd3be,
        0.9,
        0.38,
        0.48,
        0.45,
      );
    }

    this.studentCycle.root.position.set(this.playerX, this.playerY, PLAYER_Z);
    this.animateStudentCycle(this.currentSpeed, dt, lateralVel, this.slideTimer > 0, this.isGrounded);

    if (this.mode === 'play_together') {
      this.partnerX = THREE.MathUtils.lerp(this.partnerX, this.partnerTargetX, Math.min(1, dt * 14));
      this.partnerY = THREE.MathUtils.lerp(this.partnerY, this.partnerTargetY, Math.min(1, dt * 14));
      const partnerRelZ = PLAYER_Z - (this.partnerDist - this.distance);
      this.partnerCycle.root.position.set(this.partnerX, this.partnerY, partnerRelZ);
      this.partnerCycle.root.visible = this.partnerAlive && partnerRelZ > -140 && partnerRelZ < 11.5;
      this.partnerCycle.frontWheel.rotation.x -= dt * this.partnerSpeed * 2.5;
      this.partnerCycle.rearWheel.rotation.x -= dt * this.partnerSpeed * 2.5;
      this.partnerCycle.leanGroup.scale.y = this.partnerSliding ? 0.56 : 1;
    }

    const spectatingPartner = this.mode === 'play_together' && !this.selfAlive && this.partnerAlive;
    const focusX = spectatingPartner ? this.partnerX : this.playerX;
    const focusY = spectatingPartner ? this.partnerY : this.playerY;
    const desiredTeacherZ = THREE.MathUtils.lerp(TEACHER_FAR_Z, TEACHER_CLOSE_Z, this.teacherDanger);
    this.teacherZ = THREE.MathUtils.lerp(this.teacherZ, desiredTeacherZ, Math.min(1, dt * 4.5));
    const teacherX = THREE.MathUtils.lerp(this.teacherBike.root.position.x, focusX, Math.min(1, dt * 5.2));
    this.teacherBike.root.position.set(teacherX, Math.min(focusY * 0.25, 0.4), this.teacherZ);
    this.animateTeacherBike(this.currentSpeed, dt, this.teacherDanger);

    // Subtle Guide crystals rotation pulse
    if (this.guideCrystals.visible) {
      const nowS = performance.now() * 0.0028;
      this.guideCrystals.children.forEach((child, idx) => {
        if (child.name.startsWith('guide_crystal_')) {
          child.rotation.y = nowS + idx * 0.9;
          child.position.y = 1.35 + Math.sin(nowS * 1.6 + idx) * 0.16;
        }
      });
    }

    // Apply Guide Your Partner visibility rules
    this.updateGuideVisibilityRules();

    // Broadcast sync (20Hz on verified direct P2P, ~13.3Hz on zero-config WSS relay)
    if (this.net && this.net.partnerConnected) {
      this.netSyncAcc += dt;
      if (this.netSyncAcc >= this.net.getSyncIntervalSec()) {
        this.netSyncAcc = 0;
        if (this.mode === 'play_together') {
          this.net.send({
            type: 'player_state',
            matchId: this.matchId,
            seq: ++this.stateSeq,
            distance: Math.round(this.distance * 100) / 100,
            speed: Math.round(this.currentSpeed * 100) / 100,
            x: Math.round(this.playerX * 100) / 100,
            y: Math.round(this.playerY * 100) / 100,
            lane: this.lane,
            sliding: this.slideTimer > 0,
            alive: this.selfAlive,
            score: Math.floor(this.score),
            coins: this.coins,
            danger: Math.round(this.teacherDanger * 100) / 100,
          });
        } else if (this.isHost && (this.mode === 'guide' || this.mode === 'play_part')) {
          this.broadcastSharedState(true, 'none');
        }
      }
    }

    // Speed lines & camera
    const speedRatio = THREE.MathUtils.clamp((this.currentSpeed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), 0, 1);
    const speedLineIntensity = this.boostTimer > 0 ? 1.0 : Math.max(0, (speedRatio - 0.32) / 0.68);
    this.speedLines.update(this.currentSpeed, speedLineIntensity, dt);

    const targetFov = 58 + speedRatio * 12 + (this.boostTimer > 0 ? 6.5 : 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 4.5);
    this.camera.updateProjectionMatrix();

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const amp = this.shakeIntensity * (this.shakeTimer / 0.4);
      shakeX = (Math.random() - 0.5) * amp;
      shakeY = (Math.random() - 0.5) * amp;
    }

    const camTargetX = this.mode === 'guide' && this.guideRole === 'controller' ? 0 : focusX;
    const camX = THREE.MathUtils.lerp(this.camera.position.x, camTargetX * 0.58, dt * 7);
    const camY = THREE.MathUtils.lerp(this.camera.position.y, 5.65 + focusY * 0.52, dt * 6.5);
    this.camera.position.set(camX + shakeX, camY + shakeY, 11.4);
    this.camera.lookAt(camTargetX * 0.36, 1.45 + focusY * 0.45, -13);

    const targetCamRoll = THREE.MathUtils.clamp(-lateralVel * 0.0042, -0.048, 0.048);
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetCamRoll, dt * 8);
    this.camera.rotation.z += this.cameraRoll;

    this.sunLight.position.set(focusX + 20, 30, 18);
    this.sunLight.target.position.set(focusX, 0, -10);

    this.sound.updateEngine(this.mode !== 'guide' || this.guideRole !== 'controller', speedRatio, this.teacherDanger);
  }

  private broadcastSharedState(alive: boolean, catchReason: 'crash' | 'caught' | 'none'): void {
    const r2 = (n: number): number => Math.round(n * 100) / 100;
    this.net?.send({
      type: 'shared_state',
      matchId: this.matchId,
      seq: ++this.stateSeq,
      runTime: r2(this.runTime),
      speed: r2(this.currentSpeed),
      distance: r2(this.distance),
      score: Math.floor(this.score),
      coins: this.coins,
      x: r2(this.playerX),
      y: r2(this.playerY),
      vy: r2(this.vy),
      lane: this.lane,
      sliding: this.slideTimer > 0,
      boostTimer: r2(this.boostTimer),
      stumbleTimer: r2(this.stumbleTimer),
      danger: r2(this.teacherDanger),
      alive,
      catchReason,
      turnCount: this.turnCount,
      oddOwner: this.oddOwner,
      guideHidden: this.guideHidden,
      guideHiddenCountdown: Math.max(0, Math.ceil(this.guideHiddenCountdown)),
    });
  }

  private updateCaught(dt: number): void {
    this.teacherZ = THREE.MathUtils.lerp(this.teacherZ, TEACHER_CAUGHT_Z, dt * 5);
    this.teacherBike.root.position.set(
      THREE.MathUtils.lerp(this.teacherBike.root.position.x, this.playerX + 0.85, dt * 4),
      0,
      this.teacherZ,
    );
    this.teacherBike.teacher.rightArm.rotation.x = 1.9 + Math.sin(performance.now() * 0.015) * 0.35;
    this.studentCycle.leanGroup.rotation.z = THREE.MathUtils.lerp(
      this.studentCycle.leanGroup.rotation.z,
      0.58,
      dt * 4,
    );
    this.camera.position.lerp(new THREE.Vector3(this.playerX + 2.8, 3.3, 6.2), dt * 2.5);
    this.camera.lookAt(this.playerX + 0.2, 1.25, 0.2);
  }

  private animateStudentCycle(
    speed: number,
    dt: number,
    lateralVel: number,
    sliding: boolean,
    grounded: boolean,
  ): void {
    this.pedalAngle += dt * speed * (sliding ? 0.2 : 0.72);
    this.studentCycle.frontWheel.rotation.x -= dt * speed * 2.6;
    this.studentCycle.rearWheel.rotation.x -= dt * speed * 2.6;
    this.studentCycle.crank.rotation.x = this.pedalAngle;

    const st = this.studentCycle.student;
    if (grounded && !sliding) {
      st.leftLeg.rotation.x = Math.sin(this.pedalAngle) * 0.65;
      st.rightLeg.rotation.x = -Math.sin(this.pedalAngle) * 0.65;
    } else if (!grounded) {
      st.leftLeg.rotation.x = 0.45;
      st.rightLeg.rotation.x = -0.35;
    }

    st.tie.rotation.x = 0.45 + Math.sin(performance.now() * 0.018) * 0.22;

    const targetLean = THREE.MathUtils.clamp(-lateralVel * 0.04, -0.38, 0.38);
    this.studentCycle.leanGroup.rotation.z = THREE.MathUtils.lerp(this.studentCycle.leanGroup.rotation.z, targetLean, dt * 12);
    const targetSteer = THREE.MathUtils.clamp(-lateralVel * 0.028, -0.26, 0.26);
    this.studentCycle.steerGroup.rotation.y = THREE.MathUtils.lerp(this.studentCycle.steerGroup.rotation.y, targetSteer, dt * 14);
    const targetPitch = grounded ? 0 : THREE.MathUtils.clamp(this.vy * 0.02, -0.24, 0.28);
    this.studentCycle.leanGroup.rotation.x = THREE.MathUtils.lerp(this.studentCycle.leanGroup.rotation.x, targetPitch, dt * 10);

    this.squashX = THREE.MathUtils.lerp(this.squashX, 1, Math.min(1, dt * 11));
    this.squashY = THREE.MathUtils.lerp(this.squashY, 1, Math.min(1, dt * 11));
    const targetScaleY = (sliding ? 0.56 : 1) * this.squashY;
    const targetScaleXZ = sliding ? 1.08 : this.squashX;
    this.studentCycle.leanGroup.scale.y = THREE.MathUtils.lerp(this.studentCycle.leanGroup.scale.y, targetScaleY, dt * 18);
    this.studentCycle.leanGroup.scale.x = THREE.MathUtils.lerp(this.studentCycle.leanGroup.scale.x, targetScaleXZ, dt * 16);
    this.studentCycle.leanGroup.scale.z = THREE.MathUtils.lerp(this.studentCycle.leanGroup.scale.z, targetScaleXZ, dt * 16);
    st.body.rotation.x = THREE.MathUtils.lerp(st.body.rotation.x, sliding ? -1.08 : -0.34, dt * 16);
  }

  private animateTeacherBike(speed: number, dt: number, danger: number): void {
    this.teacherBike.frontWheel.rotation.x -= dt * speed * 2.2;
    this.teacherBike.rearWheel.rotation.x -= dt * speed * 2.2;
    const t = this.teacherBike.teacher;
    t.root.position.y = 0.36 + Math.sin(performance.now() * 0.022) * 0.018;
    t.rightArm.rotation.x = danger > 0.45 ? 1.85 + Math.sin(performance.now() * 0.018) * 0.25 : 0.92;
  }

  private checkCollisions(): void {
    const pHeight = this.slideTimer > 0 ? PLAYER_SLIDING_HEIGHT : PLAYER_STANDING_HEIGHT;
    const pTop = this.playerY + pHeight;
    const pBot = this.playerY;

    for (const c of this.spawner.collectibles) {
      if (c.collected) continue;
      const dx = Math.abs(c.mesh.position.x - this.playerX);
      const dz = Math.abs(c.mesh.position.z - PLAYER_Z);
      const dy = Math.abs(c.mesh.position.y - (this.playerY + pHeight * 0.52));

      const radius = c.kind === 'bell' ? 1.55 : 1.05;
      if (dx < radius && dz < 1.3 && dy < (c.kind === 'bell' ? 1.45 : 1.15)) {
        c.collected = true;
        c.mesh.visible = false;
        if (c.kind === 'coin') {
          this.coins += 1;
          this.sound.playCoin();
          this.pushPopup('+10', 'coin');
          this.particles.emitSpark(c.mesh.position, 8, 0xfde047, 3.6, 0.42, 3.5, 0.56, 1.5);
        } else {
          this.bonusPoints += 50;
          this.teacherDanger = Math.max(0, this.teacherDanger - 0.35);
          this.sound.playBonusBell();
          this.showToast('+50 स्कूल बेल बोनस!', 'bonus', 1.35);
          this.pushPopup('+50 ★', 'bell');
          this.particles.emitSpark(c.mesh.position, 16, 0x38bdf8, 5.0, 0.62, 4.5, 0.72, 2.2);
        }
      }
    }

    for (const o of this.spawner.obstacles) {
      const dx = Math.abs(o.mesh.position.x - this.playerX);
      const dz = Math.abs(o.mesh.position.z - PLAYER_Z);

      if (o.kind === 'boostPad') {
        if (!o.triggered && dx < o.halfWidth && dz < o.halfLength && this.playerY < 0.5) {
          o.triggered = true;
          this.boostTimer = BOOST_DURATION;
          this.bonusPoints += 25;
          this.squashX = 0.86;
          this.squashY = 1.16;
          this.sound.playBoost();
          this.showToast('स्पीड बूस्ट! +25', 'boost', 1.4);
          this.pushPopup('BOOST +25', 'boost');
          this.particles.emitSpark(
            new THREE.Vector3(this.playerX, 0.3, PLAYER_Z),
            16,
            0x34d399,
            5.2,
            0.55,
            2,
            0.78,
            1.8,
          );
        }
        continue;
      }

      if (o.kind === 'puddle') {
        if (!o.triggered && dx < o.halfWidth - 0.1 && dz < o.halfLength - 0.1 && this.playerY < 0.25) {
          o.triggered = true;
          this.triggerStumble('mud', 0x8b6240);
        }
        continue;
      }

      if (o.kind === 'rampTruck') {
        const deckHalf = RAMP_TRUCK_DECK_LENGTH / 2;
        const localZ = PLAYER_Z - o.mesh.position.z;
        const inSolidBodyZ = localZ >= -deckHalf - 0.3 && localZ < deckHalf + 0.1;
        const inFrontRamp = localZ >= deckHalf && localZ <= deckHalf + RAMP_LENGTH;
        if (inFrontRamp) continue;
        if (inSolidBodyZ && dx < o.halfWidth + PLAYER_HALF_WIDTH - 0.15 && pBot < o.height - 0.55) {
          if (!o.triggered) {
            o.triggered = true;
            this.triggerStumble('graze', 0xf97316);
          }
        }
        continue;
      }

      const hitX = dx < o.halfWidth + PLAYER_HALF_WIDTH - 0.12;
      const hitZ = dz < o.halfLength + PLAYER_HALF_LENGTH - 0.22;
      if (!hitX || !hitZ) continue;

      if (o.kind === 'highBarrier') {
        if (pTop <= o.clearanceBottom + 0.08) continue;
        if (pBot >= o.height - 0.2) continue;
        this.handleLocalCatch('crash');
        return;
      }

      if (o.kind === 'lowBarrier') {
        if (pBot >= o.height - 0.24) continue;
        this.handleLocalCatch('crash');
        return;
      }

      const isSideGraze = dx > o.halfWidth - 0.22;
      if (isSideGraze) {
        if (!o.triggered) {
          o.triggered = true;
          this.triggerStumble('graze', 0xfde047);
          const pushDir = this.playerX >= o.mesh.position.x ? 1 : -1;
          this.lane = THREE.MathUtils.clamp(this.lane + pushDir, 0, 2) as 0 | 1 | 2;
        }
      } else if (pBot < o.height - 0.2) {
        this.handleLocalCatch('crash');
        return;
      }
    }
  }

  private emitHud(): void {
    const popups = this.pendingPopups.length > 0 ? this.pendingPopups.splice(0, this.pendingPopups.length) : [];
    const displayScore =
      this.mode === 'play_together' ? Math.floor(this.score + this.partnerScore) : Math.floor(this.score);
    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      score: displayScore,
      bestScore: Math.max(this.bestScore, displayScore),
      coins: this.coins,
      distance: Math.floor(this.distance),
      speedKmh: Math.round(this.currentSpeed * 2.15),
      teacherDanger: this.teacherDanger,
      isBoosting: this.boostTimer > 0,
      isStumbling: this.stumbleTimer > 0,
      muted: this.sound.isMuted(),
      subtitle: this.subtitle,
      cutsceneProgress: this.cutsceneProgress,
      catchReason: this.catchReason,
      toastText: this.toastText,
      toastKind: this.toastKind,
      popups,
      partnerAlive: this.partnerAlive,
      selfAlive: this.selfAlive,
      partnerName: this.partnerName,
      partnerScore: Math.floor(this.partnerScore),
      guideRole: this.guideRole,
      guideHidden: this.guideHidden,
      guideHiddenCountdown: this.guideHiddenCountdown,
      playPartSub: this.playPartSub,
      turnCount: this.turnCount,
      isMyTurn: this.isMyOneTapTurn(),
      myAssignedControls: this.getMyAssignedControls(),
      currentMapId: this.activeTheme.id,
      countdownText: this.phase === 'playing' ? this.countdownText : '',
      syncLagging:
        this.phase === 'playing' &&
        !this.isHost &&
        (this.mode === 'guide' || this.mode === 'play_part') &&
        !this.waitPartnerReady &&
        this.countdownTimer <= 0 &&
        this.lastSharedStateRxAt > 0 &&
        performance.now() - this.lastSharedStateRxAt > 1500,
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('keydown', this.keyHandler, { capture: true });
    this.container.removeEventListener('touchstart', this.touchStartHandler);
    this.container.removeEventListener('touchend', this.touchEndHandler);
    this.sound.dispose();
    this.envRT.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
