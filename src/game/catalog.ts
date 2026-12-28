export type CatalogCategory = 'maps' | 'students' | 'cycles' | 'teachers' | 'bikes';
export type PriceTier = 'free' | 'coins' | 'iap';

export interface BaseCatalogItem {
  id: string;
  name: string;
  subtitle: string;
  tier: PriceTier;
  coinPrice?: number;
  iapPriceInr?: number;
  swatchA: string;
  swatchB: string;
}

export interface MapThemeDef extends BaseCatalogItem {
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fog: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  exposure: number;
  bloomStrength: number;
  roadTint: number;
  roadRoughness: number;
  grassColor: number;
  hillColor: number;
  rain: boolean;
  nightGlow: number;
}

export interface StudentSkinDef extends BaseCatalogItem {
  shirt: number;
  shorts: number;
  tie: number;
  backpack: number;
  pocket: number;
  shoe: number;
}

export interface CycleSkinDef extends BaseCatalogItem {
  frame: number;
  accent: number;
  rim: number;
  ledGlow: number;
}

export interface TeacherSkinDef extends BaseCatalogItem {
  vest: number;
  shirt: number;
  tie: number;
  pants: number;
  glassTint: number;
  glowGlasses: boolean;
}

export interface BikeSkinDef extends BaseCatalogItem {
  body: number;
  stripe: number;
  seat: number;
  headlight: number;
}

export const MAP_THEMES: readonly MapThemeDef[] = [
  {
    id: 'sunny_school',
    name: 'Sunny School Road',
    subtitle: 'Golden-hour neighborhood',
    tier: 'free',
    swatchA: '#1e60a8',
    swatchB: '#f4a261',
    skyTop: 0x1e60a8,
    skyMid: 0xf4a261,
    skyHorizon: 0xffe5b4,
    fog: 0xf2cfa1,
    fogDensity: 0.0082,
    sunColor: 0xfff1cc,
    sunIntensity: 1.68,
    hemiSky: 0xaad4ff,
    hemiGround: 0x8a6242,
    hemiIntensity: 0.92,
    exposure: 0.98,
    bloomStrength: 0.24,
    roadTint: 0xffffff,
    roadRoughness: 0.88,
    grassColor: 0x528844,
    hillColor: 0xcbbca0,
    rain: false,
    nightGlow: 0.72,
  },
  {
    id: 'neon_bazaar',
    name: 'Neon Night Bazaar',
    subtitle: 'Glowing twilight market',
    tier: 'coins',
    coinPrice: 250,
    swatchA: '#0f172a',
    swatchB: '#38bdf8',
    skyTop: 0x091326,
    skyMid: 0x1b2d52,
    skyHorizon: 0x3b4973,
    fog: 0x1f2d4f,
    fogDensity: 0.0095,
    sunColor: 0xa5d8ff,
    sunIntensity: 1.15,
    hemiSky: 0x60a5fa,
    hemiGround: 0x26263a,
    hemiIntensity: 0.72,
    exposure: 1.05,
    bloomStrength: 0.44,
    roadTint: 0x8ca0ba,
    roadRoughness: 0.56,
    grassColor: 0x1e3a34,
    hillColor: 0x2b3654,
    rain: false,
    nightGlow: 1.85,
  },
  {
    id: 'monsoon_express',
    name: 'Monsoon Express',
    subtitle: 'Rain streaks & wet asphalt',
    tier: 'iap',
    iapPriceInr: 49,
    swatchA: '#1f404d',
    swatchB: '#67b0c2',
    skyTop: 0x234452,
    skyMid: 0x4b7482,
    skyHorizon: 0x9fc0c7,
    fog: 0x8cb0b8,
    fogDensity: 0.0112,
    sunColor: 0xdff5ff,
    sunIntensity: 1.25,
    hemiSky: 0x9ec7d4,
    hemiGround: 0x3b4d47,
    hemiIntensity: 0.95,
    exposure: 0.98,
    bloomStrength: 0.28,
    roadTint: 0x768b99,
    roadRoughness: 0.22,
    grassColor: 0x2e6e43,
    hillColor: 0x6c8c94,
    rain: true,
    nightGlow: 1.1,
  },
  {
    id: 'royal_sunset',
    name: 'Royal Sunset Highway',
    subtitle: 'Crimson-gold dusk skyline',
    tier: 'iap',
    iapPriceInr: 79,
    swatchA: '#7c2d12',
    swatchB: '#fb7185',
    skyTop: 0x431c47,
    skyMid: 0xc2414c,
    skyHorizon: 0xffba6b,
    fog: 0xde8d63,
    fogDensity: 0.0086,
    sunColor: 0xffc68a,
    sunIntensity: 1.82,
    hemiSky: 0xff9e7d,
    hemiGround: 0x5c3424,
    hemiIntensity: 0.85,
    exposure: 0.96,
    bloomStrength: 0.34,
    roadTint: 0xdcb8a2,
    roadRoughness: 0.68,
    grassColor: 0x6e5d32,
    hillColor: 0x9e594c,
    rain: false,
    nightGlow: 1.35,
  },
];

export const STUDENT_SKINS: readonly StudentSkinDef[] = [
  {
    id: 'classic_uniform',
    name: 'Classic Uniform',
    subtitle: 'Backbencher original',
    tier: 'free',
    swatchA: '#f5f7fa',
    swatchB: '#274060',
    shirt: 0xe6eaf0,
    shorts: 0x274060,
    tie: 0xd93829,
    backpack: 0xf39c12,
    pocket: 0xd97706,
    shoe: 0x1f2937,
  },
  {
    id: 'cricket_captain',
    name: 'Cricket Captain',
    subtitle: 'Match-day sky jersey',
    tier: 'coins',
    coinPrice: 120,
    swatchA: '#0284c7',
    swatchB: '#f97316',
    shirt: 0x0284c7,
    shorts: 0x0c4a6e,
    tie: 0xf97316,
    backpack: 0xea580c,
    pocket: 0x0369a1,
    shoe: 0xe2e8f0,
  },
  {
    id: 'street_rebel',
    name: 'Street Rebel',
    subtitle: 'Skate hoodie & lime pack',
    tier: 'iap',
    iapPriceInr: 29,
    swatchA: '#1e293b',
    swatchB: '#84cc16',
    shirt: 0x1e293b,
    shorts: 0x334155,
    tie: 0xe11d48,
    backpack: 0x84cc16,
    pocket: 0x4d7c0f,
    shoe: 0x06b6d4,
  },
  {
    id: 'golden_topper',
    name: 'Golden Topper',
    subtitle: 'Royal blazer edition',
    tier: 'iap',
    iapPriceInr: 49,
    swatchA: '#f5d08a',
    swatchB: '#1e3a5f',
    shirt: 0xf5d08a,
    shorts: 0x1e3a5f,
    tie: 0xd97706,
    backpack: 0x7c2d12,
    pocket: 0xf59e0b,
    shoe: 0x451a03,
  },
];

export const CYCLE_SKINS: readonly CycleSkinDef[] = [
  {
    id: 'red_spark',
    name: 'Red Spark',
    subtitle: 'Sporty school racer',
    tier: 'free',
    swatchA: '#e63946',
    swatchB: '#ffbe0b',
    frame: 0xe63946,
    accent: 0xffbe0b,
    rim: 0xe2e8f0,
    ledGlow: 0xff2e2e,
  },
  {
    id: 'mint_cruiser',
    name: 'Mint Cruiser',
    subtitle: 'Fresh coastal turquoise',
    tier: 'coins',
    coinPrice: 150,
    swatchA: '#14b8a6',
    swatchB: '#f5e6c8',
    frame: 0x14b8a6,
    accent: 0xf5e6c8,
    rim: 0xd6d3d1,
    ledGlow: 0x2dd4bf,
  },
  {
    id: 'thunder_volt',
    name: 'Thunder Volt',
    subtitle: 'Stealth black + neon cyan',
    tier: 'iap',
    iapPriceInr: 39,
    swatchA: '#0f172a',
    swatchB: '#22d3ee',
    frame: 0x111827,
    accent: 0x06b6d4,
    rim: 0x22d3ee,
    ledGlow: 0x22d3ee,
  },
  {
    id: 'maharaja_gold',
    name: 'Maharaja Gold',
    subtitle: 'Metallic gold & maroon',
    tier: 'iap',
    iapPriceInr: 59,
    swatchA: '#f59e0b',
    swatchB: '#881337',
    frame: 0xd97706,
    accent: 0x881337,
    rim: 0xfde047,
    ledGlow: 0xfbbf24,
  },
];

export const TEACHER_SKINS: readonly TeacherSkinDef[] = [
  {
    id: 'master_ji',
    name: 'Master Ji',
    subtitle: 'Classic olive vest',
    tier: 'free',
    swatchA: '#4b5d44',
    swatchB: '#881337',
    vest: 0x4b5d44,
    shirt: 0xcfe0f5,
    tie: 0x881337,
    pants: 0x2c303a,
    glassTint: 0x1e3852,
    glowGlasses: false,
  },
  {
    id: 'pt_coach',
    name: 'PT Coach',
    subtitle: 'Sports day tracksuit',
    tier: 'coins',
    coinPrice: 180,
    swatchA: '#dc2626',
    swatchB: '#1e3a8a',
    vest: 0xb91c1c,
    shirt: 0xe2e8f0,
    tie: 0xfacc15,
    pants: 0x1e3a8a,
    glassTint: 0x0f172a,
    glowGlasses: false,
  },
  {
    id: 'principal_boss',
    name: 'Principal Boss',
    subtitle: 'Charcoal executive suit',
    tier: 'iap',
    iapPriceInr: 49,
    swatchA: '#1e293b',
    swatchB: '#fbbf24',
    vest: 0x1e293b,
    shirt: 0xe5e7eb,
    tie: 0x9f1239,
    pants: 0x0f172a,
    glassTint: 0x334155,
    glowGlasses: false,
  },
  {
    id: 'cyber_prof',
    name: 'Cyber Professor',
    subtitle: 'Lab coat & neon shades',
    tier: 'iap',
    iapPriceInr: 69,
    swatchA: '#312e81',
    swatchB: '#38bdf8',
    vest: 0x3730a3,
    shirt: 0xcbd5e1,
    tie: 0x06b6d4,
    pants: 0x1e1b4b,
    glassTint: 0x38bdf8,
    glowGlasses: true,
  },
];

export const BIKE_SKINS: readonly BikeSkinDef[] = [
  {
    id: 'teal_classic',
    name: 'Teal Classic',
    subtitle: 'Commuter cruiser',
    tier: 'free',
    swatchA: '#145369',
    swatchB: '#fbbf24',
    body: 0x145369,
    stripe: 0xfbbf24,
    seat: 0x2d1d14,
    headlight: 0xfff3b8,
  },
  {
    id: 'blaze_bullet',
    name: 'Blaze Bullet',
    subtitle: 'Crimson highway roar',
    tier: 'coins',
    coinPrice: 200,
    swatchA: '#b91c1c',
    swatchB: '#e2e8f0',
    body: 0xb91c1c,
    stripe: 0xe2e8f0,
    seat: 0x3b2416,
    headlight: 0xfff3b8,
  },
  {
    id: 'stealth_night',
    name: 'Stealth Night',
    subtitle: 'Obsidian + amber glow',
    tier: 'iap',
    iapPriceInr: 49,
    swatchA: '#111827',
    swatchB: '#f59e0b',
    body: 0x111827,
    stripe: 0xf59e0b,
    seat: 0x1f2937,
    headlight: 0xfde047,
  },
  {
    id: 'royal_chrome',
    name: 'Royal Chrome',
    subtitle: 'Sapphire & gold stripe',
    tier: 'iap',
    iapPriceInr: 79,
    swatchA: '#1d4ed8',
    swatchB: '#fde047',
    body: 0x1d4ed8,
    stripe: 0xfde047,
    seat: 0x2e1f18,
    headlight: 0xe0f2fe,
  },
];

export interface Loadout {
  mapId: string;
  studentId: string;
  cycleId: string;
  teacherId: string;
  bikeId: string;
}

export interface PlayerProfile {
  walletCoins: number;
  ownedIds: string[];
  loadout: Loadout;
}

const PROFILE_KEY = 'chalk_and_chase_profile_v1';

const DEFAULT_OWNED = [
  'sunny_school',
  'classic_uniform',
  'red_spark',
  'master_ji',
  'teal_classic',
];

export function loadProfile(): PlayerProfile {
  const fallback: PlayerProfile = {
    walletCoins: 0,
    ownedIds: [...DEFAULT_OWNED],
    loadout: {
      mapId: 'sunny_school',
      studentId: 'classic_uniform',
      cycleId: 'red_spark',
      teacherId: 'master_ji',
      bikeId: 'teal_classic',
    },
  };
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const owned = new Set([...DEFAULT_OWNED, ...(parsed.ownedIds ?? [])]);
    return {
      walletCoins: Math.max(0, Math.floor(Number(parsed.walletCoins) || 0)),
      ownedIds: Array.from(owned),
      loadout: {
        mapId: owned.has(parsed.loadout?.mapId ?? '') ? parsed.loadout!.mapId : 'sunny_school',
        studentId: owned.has(parsed.loadout?.studentId ?? '') ? parsed.loadout!.studentId : 'classic_uniform',
        cycleId: owned.has(parsed.loadout?.cycleId ?? '') ? parsed.loadout!.cycleId : 'red_spark',
        teacherId: owned.has(parsed.loadout?.teacherId ?? '') ? parsed.loadout!.teacherId : 'master_ji',
        bikeId: owned.has(parsed.loadout?.bikeId ?? '') ? parsed.loadout!.bikeId : 'teal_classic',
      },
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage limits
  }
}

export function getMapTheme(id: string): MapThemeDef {
  return MAP_THEMES.find((m) => m.id === id) ?? MAP_THEMES[0];
}
export function getStudentSkin(id: string): StudentSkinDef {
  return STUDENT_SKINS.find((s) => s.id === id) ?? STUDENT_SKINS[0];
}
export function getCycleSkin(id: string): CycleSkinDef {
  return CYCLE_SKINS.find((s) => s.id === id) ?? CYCLE_SKINS[0];
}
export function getTeacherSkin(id: string): TeacherSkinDef {
  return TEACHER_SKINS.find((s) => s.id === id) ?? TEACHER_SKINS[0];
}
export function getBikeSkin(id: string): BikeSkinDef {
  return BIKE_SKINS.find((s) => s.id === id) ?? BIKE_SKINS[0];
}
