export const LANE_WIDTH = 3.1;
export const LANE_X: readonly [number, number, number] = [-LANE_WIDTH, 0, LANE_WIDTH];
export const ROAD_WIDTH = 11.4;
export const SIDEWALK_WIDTH = 3.4;

export const PLAYER_Z = 0;
export const TEACHER_FAR_Z = 5.4;
export const TEACHER_CLOSE_Z = 2.6;
export const TEACHER_CAUGHT_Z = 1.45;

export const BASE_SPEED = 18.0; // m/s gentle Subway Surfers opening speed
export const MAX_SPEED = 39.0; // m/s balanced playable cap
export const SPEED_RAMP_PER_SEC = 0.24; // gradual auto progression
export const BOOST_SPEED_BONUS = 10.5;
export const BOOST_DURATION = 2.6;

// Balanced fixed speeds for Easy / Medium / Hard (Hard is exciting yet always playable!)
export const FIXED_SPEEDS = {
  easy: 19.5,
  medium: 26.5,
  hard: 33.5,
} as const;

export const GRAVITY = 44.0;
export const JUMP_VELOCITY = 16.2;
export const FAST_DROP_VELOCITY = -24.0;
export const SLIDE_DURATION = 0.72;
export const LANE_SWITCH_LERP = 14.5;
export const INPUT_BUFFER_TIME = 0.17;
export const COYOTE_TIME = 0.12;

export const PLAYER_STANDING_HEIGHT = 2.05;
export const PLAYER_SLIDING_HEIGHT = 0.95;
export const PLAYER_HALF_WIDTH = 0.42;
export const PLAYER_HALF_LENGTH = 0.85;

export const RAMP_TRUCK_HEIGHT = 2.25;
export const RAMP_LENGTH = 5.4;
export const RAMP_TRUCK_DECK_LENGTH = 13.5;

export const SEGMENT_LENGTH = 36;
export const NUM_ROAD_SEGMENTS = 7;

export const BEST_SCORE_KEY = 'chalk_and_chase_best_score_v1';

export type GamePhase = 'title' | 'cutscene' | 'playing' | 'paused' | 'caught';
export type GameMode = 'solo' | 'play_together' | 'guide' | 'play_part';
export type SpeedDifficulty = 'easy' | 'medium' | 'hard' | 'auto';
export type GuideDifficulty = 'easy' | 'medium' | 'hard';
export type PlayPartSub = 'one_tap' | 'play_assign';
export type ControlAction = 'left' | 'right' | 'jump' | 'slide';
export type GuideRole = 'controller' | 'guide';

export type HudPopupKind = 'coin' | 'bell' | 'boost' | 'warn';

export interface HudPopupEvent {
  id: number;
  text: string;
  kind: HudPopupKind;
}

export interface PartnersMatchConfig {
  mode: Exclude<GameMode, 'solo'>;
  speedDifficulty: SpeedDifficulty;
  guideDifficulty: GuideDifficulty;
  playPartSub: PlayPartSub;
  hostControls: ControlAction[];
  guestControls: ControlAction[];
  hostGuideRole: GuideRole;
  mapId: string;
  seed: number;
  isHost: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  score: number;
  bestScore: number;
  coins: number;
  distance: number;
  speedKmh: number;
  teacherDanger: number; // 0 (far/safe) .. 1 (right behind!)
  isBoosting: boolean;
  isStumbling: boolean;
  muted: boolean;
  subtitle: string;
  cutsceneProgress: number;
  catchReason: 'crash' | 'caught' | 'none';
  toastText: string;
  toastKind: 'bonus' | 'boost' | 'warn' | 'none';
  popups: HudPopupEvent[];
  // Multiplayer / Co-op live status
  partnerAlive: boolean;
  selfAlive: boolean;
  partnerName: string;
  partnerScore: number;
  guideRole: GuideRole;
  guideHidden: boolean;
  guideHiddenCountdown: number;
  playPartSub: PlayPartSub;
  turnCount: number;
  isMyTurn: boolean;
  myAssignedControls: ControlAction[];
  currentMapId: string;
  countdownText: string;
  syncLagging: boolean;
}

export const PALETTE = {
  skyTop: 0x1e60a8,
  skyMid: 0xf4a261,
  skyHorizon: 0xffe5b4,
  fog: 0xf2cfa1,
  sun: 0xfff1cc,
  asphalt: 0x353b45,
  curbYellow: 0xf4b63d,
  curbDark: 0x262930,
  sidewalk: 0xc9beaa,
  grass: 0x5c9b4d,
  chalkboard: 0x1e4d3a,
  wood: 0x8b5a34,
  woodDark: 0x5d3b21,
  schoolCream: 0xf6e6c8,
  schoolTerracotta: 0xc95d3e,
  studentShirt: 0xe6eaf0,
  studentShorts: 0x274060,
  studentTie: 0xd93829,
  backpack: 0xf39c12,
  cycleRed: 0xe63946,
  cycleAccent: 0xffbe0b,
  teacherVest: 0x4b5d44,
  teacherShirt: 0xcfe0f5,
  teacherPants: 0x2c303a,
  bikeTeal: 0x145369,
  bikeChrome: 0xdce4ea,
  coinGold: 0xffcf2e,
  boostGreen: 0x10b981,
  barrierOrange: 0xf97316,
  truckMarigold: 0xf59e0b,
  truckTeal: 0x0d9488,
  truckCrimson: 0xbe123c,
  rampYellow: 0xfacc15,
} as const;
