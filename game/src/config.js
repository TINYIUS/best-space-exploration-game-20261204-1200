// Farlight Survey: every tuning number, colour and place name in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The survey map itself is
// a larger world the camera pans across, with a minimap in the HUD.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The survey map the ship flies across, in world pixels. */
export const WORLD = { width: 3400, height: 2400 };

/** How long one survey run lasts, in seconds, before the window closes. */
export const MISSION_SECONDS = 480;

/** How many charted sites complete the survey. */
export const QUOTA = 6;

/** How many drifting signal anomalies appear in a run, each worth bonus credits. */
export const ANOMALY_COUNT = 3;
/** Credits resolving one stray signal pays. */
export const ANOMALY_CREDITS = 40;

/** Seconds a scan takes while the ship holds inside a site's scan ring. */
export const SCAN_SECONDS = 2.5;

export const SHIP = {
  /** Thrust acceleration, world pixels per second squared. */
  accel: 340,
  /** Fastest the ship is allowed to drift. */
  maxSpeed: 430,
  /** How quickly drift bleeds off on its own, per second. */
  drag: 0.22,
  /** How far the nose sits from the ship's centre, for drawing. */
  nose: 20,
};

/** Boost (hold Shift): harder burn, faster top speed, much thirstier. */
export const BOOST = {
  /** Thrust multiplier while boosting. */
  accelMult: 1.6,
  /** Top-speed multiplier while boosting. */
  maxMult: 1.55,
  /** Fuel-burn multiplier while boosting. */
  fuelMult: 2.5,
};

export const FUEL = {
  start: 100,
  max: 100,
  /** Fuel burned per second of thrust. */
  thrustPerSecond: 3.5,
  /** Fuel a scan costs. */
  scanCost: 2,
  /** Fuel a docked ship takes on per second at Port Meridian. */
  dockPerSecond: 25,
  /** Fuel an ice shard pickup gives. */
  shard: 12,
  /** Below this the HUD warns the pilot to refuel. */
  low: 30,
};

/** The scan button's rectangle in logical screen pixels, shared by input and render. */
export const SCAN_BUTTON = { x: 1076, y: 646, width: 168, height: 46 };

/** The minimap's rectangle in logical screen pixels. */
export const MINIMAP = { x: 1024, y: 58, width: 220, height: 156 };

/** The survey log panel's rectangle in logical screen pixels. */
export const LOG_PANEL = { x: 1024, y: 226, width: 220, height: 240 };

/** Distant galaxies pinned to the map, drawn as soft spiral smudges. */
export const GALAXIES = [
  { x: 700, y: 380, r: 210, tilt: -0.5, hue: '150, 170, 255' },
  { x: 2900, y: 1900, r: 260, tilt: 0.4, hue: '255, 200, 150' },
  { x: 1500, y: 2150, r: 180, tilt: 0.9, hue: '170, 230, 200' },
];

/**
 * Every place worth reaching in the Vireo Reach. The depot is home base and
 * does not count toward the quota; every other site can be charted once.
 * x/y are world pixels, radius is the body's drawn size, credits is what a
 * finished scan pays, fuelBonus is the fuel a scan finds there.
 */
export const SITES = [
  { id: 'meridian', name: 'Port Meridian', kind: 'depot', x: 420, y: 1980, radius: 66, credits: 0, fuelBonus: 0, blurb: 'Home berth. Dock here to refuel.' },
  { id: 'emberfall', name: 'Emberfall', kind: 'volcanic', x: 850, y: 650, radius: 62, credits: 180, fuelBonus: 0, blurb: 'a volcanic world, its lava flows rich in rare metals' },
  { id: 'tessellate', name: 'Tessellate', kind: 'ringed', x: 1750, y: 420, radius: 86, credits: 150, fuelBonus: 0, blurb: 'a banded giant wearing a bright ring of ice', moon: { orbit: 175, size: 9, phase: 1.2, color: '#cfd6e4' } },
  { id: 'veilmoth', name: "Kethra's Veil", kind: 'nebula', x: 2650, y: 640, radius: 120, credits: 200, fuelBonus: 0, bonus: 60, bonusText: 'a charged-dust sample', blurb: 'a violet nebula humming with charged dust' },
  { id: 'bluehour', name: 'Bluehour', kind: 'ocean', x: 2950, y: 1350, radius: 70, credits: 140, fuelBonus: 0, blurb: 'an ocean world under a thin blue sky', moon: { orbit: 128, size: 7, phase: 3.9, color: '#d8e6ef' } },
  { id: 'shardfield', name: 'Shardfield', kind: 'asteroids', x: 2400, y: 1960, radius: 110, credits: 120, fuelBonus: 25, blurb: 'a drifting field of ice-rich rock' },
  { id: 'hollowchoir', name: 'The Hollow Choir', kind: 'derelict', x: 1350, y: 1450, radius: 58, credits: 220, fuelBonus: 0, bonus: 80, bonusText: 'a black-box recorder', blurb: 'a silent derelict station, its logs intact' },
  { id: 'gallowglass', name: 'Gallowglass', kind: 'comet', x: 620, y: 1180, radius: 34, credits: 160, fuelBonus: 0, blurb: 'a slow comet trailing frozen volatiles' },
  { id: 'aurorashelf', name: 'Aurora Shelf', kind: 'ice', x: 3120, y: 420, radius: 64, credits: 170, fuelBonus: 0, blurb: 'an ice shelf under a restless aurora' },
  { id: 'stormheart', name: 'Stormheart', kind: 'storm', x: 1980, y: 2130, radius: 92, credits: 190, fuelBonus: 0, blurb: 'a storm giant with a heart of lightning' },
];

/** Floating ice shards that top up fuel when the ship flies through them. */
export const SHARD_COUNT = 10;

export const PALETTE = {
  spaceTop: '#04081a',
  spaceBottom: '#0b1233',
  nebulaViolet: '#5a3d99',
  nebulaTeal: '#1f6f7a',
  nebulaRose: '#8a3d6e',
  star: '#e8eeff',
  starDim: '#8fa0c8',
  hull: '#dfe8f2',
  hullShade: '#9fb2c8',
  accent: '#59d8c9',
  engine: '#ffb347',
  fuel: '#59d8c9',
  fuelLow: '#ff7a5c',
  credits: '#ffd76a',
  clock: '#eef1f5',
  panel: 'rgba(8, 14, 34, 0.78)',
  panelEdge: 'rgba(120, 150, 210, 0.35)',
  text: '#eef1f5',
  muted: '#9aa7c2',
  scanRing: '#7fe7ff',
  anomaly: '#ffd76a',
  aurora: '#7dffb0',
  stormSpot: '#ff8a5c',
  danger: '#ff7a5c',
  siteUncharted: '#ffd76a',
  siteCharted: '#59d8c9',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Mono", Consolas, monospace';

/** Where the best survey total is kept between visits (this browser only). */
export const BEST_KEY = 'farlight-survey.best';
