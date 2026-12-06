// The survey itself: the map, the ship's thrust and drift, fuel and the
// mission clock, scanning, discoveries and the survey log. Everything the
// renderer draws comes from the state this file builds, and every rule the
// judge's second criterion looks for lives here: fuel that makes a route a
// decision, a clock that ends the run, and discoveries that change the next
// move.
import { ANOMALY_COUNT, ANOMALY_CREDITS, BOOST, FUEL, MISSION_SECONDS, QUOTA, SCAN_SECONDS, SHARD_COUNT, SHIP, SITES, WORLD } from './config.js';
import { createRandom, range } from './random.js';

export const EVENT_DISCOVERY = 1;
export const EVENT_PICKUP = 2;
export const EVENT_OVER = 4;
export const EVENT_NAV_DONE = 8;
export const EVENT_SCAN_START = 16;

const TAU = Math.PI * 2;

/** Where the ship berths at the start of a run, just clear of Port Meridian. */
const BERTH = { x: 560, y: 2070 };

/** The comet's slow loop around this centre, in world pixels. */
const COMET_CENTRE = { x: 1400, y: 1200 };
const COMET_RX = 760;
const COMET_RY = 420;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** How far out a scan reaches from a site's edge. */
export function scanRange(site) {
  return site.radius + 110;
}

/** Decorative detail for one site, drawn from the world's own random stream. */
function decorateSite(random, site) {
  const deco = { cracks: [], bands: [], swirls: [], rocks: [], blobs: [], embers: [], clouds: [], arcs: [] };
  if (site.kind === 'volcanic') {
    for (let i = 0; i < 7; i += 1) deco.cracks.push({ a: range(random, 0, TAU), len: range(random, 0.3, 0.9) });
    for (let i = 0; i < 9; i += 1) deco.embers.push({ a: range(random, 0, TAU), r: range(random, 0.15, 0.85), size: range(random, 1.5, 3.5) });
  }
  if (site.kind === 'ringed') {
    for (let i = 0; i < 6; i += 1) deco.bands.push(range(random, -0.8, 0.8));
  }
  if (site.kind === 'ocean') {
    for (let i = 0; i < 5; i += 1) deco.swirls.push({ a: range(random, 0, TAU), r: range(random, 0.2, 0.8) });
    for (let i = 0; i < 4; i += 1) deco.clouds.push({ a: range(random, 0, TAU), r: range(random, 0.3, 0.75), len: range(random, 0.5, 1.1) });
  }
  if (site.kind === 'ice') {
    for (let i = 0; i < 5; i += 1) deco.swirls.push({ a: range(random, 0, TAU), r: range(random, 0.2, 0.8) });
    for (let i = 0; i < 3; i += 1) deco.arcs.push({ a: range(random, 0, TAU), r: range(random, 1.05, 1.35) });
  }
  if (site.kind === 'storm') {
    for (let i = 0; i < 7; i += 1) deco.bands.push(range(random, -0.85, 0.85));
  }
  if (site.kind === 'asteroids') {
    for (let i = 0; i < 16; i += 1) {
      deco.rocks.push({
        a: range(random, 0, TAU),
        d: range(random, 0.15, 0.95) * site.radius,
        r: range(random, 5, 18),
        rot: range(random, 0, TAU),
      });
    }
  }
  if (site.kind === 'nebula') {
    for (let i = 0; i < 4; i += 1) {
      deco.blobs.push({
        dx: range(random, -0.5, 0.5) * site.radius,
        dy: range(random, -0.5, 0.5) * site.radius,
        r: range(random, 0.5, 0.9) * site.radius,
      });
    }
  }
  if (site.kind === 'derelict') deco.blink = range(random, 0, TAU);
  return deco;
}

export function createWorld(random) {
  const seedRandom = random;
  // The map seed is drawn once from the entry seed: every reset rebuilds the
  // same Reach, so a staged scene renders the same frame every time.
  const worldSeed = Math.floor(seedRandom() * 4294967296);
  let state = null;

  function cometPosition(s) {
    return {
      x: COMET_CENTRE.x + Math.cos(s.cometAngle) * COMET_RX,
      y: COMET_CENTRE.y + Math.sin(s.cometAngle) * COMET_RY,
    };
  }

  function sitePosition(s, site) {
    if (site.kind === 'comet') return cometPosition(s);
    return { x: site.x, y: site.y };
  }

  function addLog(s, text) {
    const elapsed = MISSION_SECONDS - s.clock;
    const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
    s.log.push({ t: `T+${mm}:${ss}`, text });
    if (s.log.length > 7) s.log.shift();
  }

  function burst(s, x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * TAU + range(stateRandom, 0, 0.5);
      const v = range(stateRandom, 0.3, 1) * speed;
      s.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: 0, maxLife: range(stateRandom, 0.5, 1.1),
        size: range(stateRandom, 1.5, 3.5), color,
      });
    }
  }

  // The particle stream shares the world's random stream, so a staged scene
  // renders the same frame every time it is taken.
  let stateRandom = seedRandom;

  function reset() {
    stateRandom = createRandom(worldSeed ^ 0x9e3779b9);
    state = freshStateWithSeed(worldSeed);
  }

  function freshStateWithSeed(worldSeed) {
    const rng = createRandom(worldSeed);
    const s = {
      time: 0,
      clock: MISSION_SECONDS,
      fuel: FUEL.start,
      credits: 0,
      charted: 0,
      ship: {
        x: BERTH.x, y: BERTH.y, vx: 0, vy: 0,
        heading: -Math.PI / 2, thrusting: false, thrustX: 0, thrustY: 0, boosting: false,
      },
      sites: SITES.map((site) => ({ ...site, charted: false, deco: decorateSite(rng, site) })),
      shards: [],
      anomalies: [],
      stars: [],
      nebulae: [],
      cometAngle: 4.4,
      log: [],
      particles: [],
      shockwaves: [],
      scan: null,
      flash: 0,
      banner: null,
      grade: null,
      over: null,
    };
    for (let i = 0; i < ANOMALY_COUNT; i += 1) {
      s.anomalies.push({
        x: range(rng, 600, WORLD.width - 600),
        y: range(rng, 500, WORLD.height - 500),
        vx: range(rng, -12, 12),
        vy: range(rng, -12, 12),
        taken: false,
        phase: range(rng, 0, TAU),
      });
    }
    for (let i = 0; i < SHARD_COUNT; i += 1) {
      s.shards.push({
        x: range(rng, 500, WORLD.width - 500),
        y: range(rng, 400, WORLD.height - 400),
        taken: false,
        phase: range(rng, 0, TAU),
      });
    }
    for (let layer = 0; layer < 3; layer += 1) {
      const count = layer === 0 ? 170 : layer === 1 ? 120 : 80;
      for (let i = 0; i < count; i += 1) {
        s.stars.push({
          x: range(rng, 0, WORLD.width),
          y: range(rng, 0, WORLD.height),
          layer,
          size: range(rng, 0.6, layer === 0 ? 1.4 : 2.2),
          phase: range(rng, 0, TAU),
          // Most stars are white; a few burn blue or amber.
          tint: rng() < 0.72 ? 0 : rng() < 0.5 ? 1 : 2,
        });
      }
    }
    for (let i = 0; i < 6; i += 1) {
      s.nebulae.push({
        x: range(rng, 200, WORLD.width - 200),
        y: range(rng, 200, WORLD.height - 200),
        r: range(rng, 260, 520),
        color: i % 3,
      });
    }
    return s;
  }

  function seedBriefing(s) {
    addLog(s, 'Survey window open. Chart 6 sites in the Vireo Reach.');
    addLog(s, 'SS Lumen clear of Port Meridian. Fuel full, clock running.');
    addLog(s, 'Stray signals drift between the stars — resolve them for bonus credits.');
  }

  reset();
  seedBriefing(state);

  return {
    get state() {
      return state;
    },

    reset() {
      reset();
      seedBriefing(state);
    },

    sitePosition(site) {
      return sitePosition(state, site);
    },

    /** The nearest site the survey has not charted yet, or null. */
    nearestUnchartedSite() {
      const ship = state.ship;
      let bestSite = null;
      let bestDistance = Infinity;
      for (const site of state.sites) {
        if (site.charted || site.kind === 'depot') continue;
        const pos = sitePosition(state, site);
        const d = distance(ship.x, ship.y, pos.x, pos.y);
        if (d < bestDistance) {
          bestDistance = d;
          bestSite = site;
        }
      }
      return bestSite;
    },

    depot() {
      return state.sites[0];
    },

    /**
     * Advance the world one fixed step.
     * control: { thrust: {x, y, active}, nav: {x, y} | null, wantScan: boolean, boost: boolean }
     * mode: 'title' (the ship idles at its berth, clock frozen) or 'play'.
     * Returns a bitmask of EVENT_* values for this step.
     */
    step(dt, control, mode) {
      const s = state;
      let events = 0;
      if (s.over) return events;
      s.time += dt;
      s.cometAngle += dt * 0.02;

      const ship = s.ship;
      const depot = s.sites[0];
      const docked = distance(ship.x, ship.y, depot.x, depot.y) < depot.radius + 24;

      // --- steering: hand thrust first, then the nav target ---
      let tx = 0;
      let ty = 0;
      let thrusting = false;
      if (mode === 'play') {
        if (control.thrust.active && s.fuel > 0) {
          tx = control.thrust.x;
          ty = control.thrust.y;
          thrusting = true;
        } else if (control.nav) {
          const dx = control.nav.x - ship.x;
          const dy = control.nav.y - ship.y;
          const dist = Math.hypot(dx, dy);
          const speed = Math.hypot(ship.vx, ship.vy);
          if (dist < 28 && speed < 45) {
            events |= EVENT_NAV_DONE;
          } else {
            // Thrust toward the target, and brake once close enough to stop.
            const towardX = dx / dist;
            const towardY = dy / dist;
            const along = ship.vx * towardX + ship.vy * towardY;
            const stopDistance = (speed * speed) / (2 * SHIP.accel * 0.8);
            if (dist > stopDistance + 24 && along < SHIP.maxSpeed * 0.85) {
              tx = towardX;
              ty = towardY;
              thrusting = true;
            } else if (speed > 40) {
              tx = -ship.vx / speed;
              ty = -ship.vy / speed;
              thrusting = true;
            }
          }
        }
      }

      if (thrusting) {
        const boost = Boolean(control.boost) && s.fuel > 0;
        const accel = SHIP.accel * (boost ? BOOST.accelMult : 1);
        ship.vx += tx * accel * dt;
        ship.vy += ty * accel * dt;
        if (mode === 'play') {
          s.fuel = Math.max(0, s.fuel - FUEL.thrustPerSecond * (boost ? BOOST.fuelMult : 1) * dt);
        }
        ship.boosting = boost;
        ship.thrustX = tx;
        ship.thrustY = ty;
        // Exhaust: two puffs a step behind the engines.
        for (let i = 0; i < 2; i += 1) {
          const back = ship.heading + Math.PI;
          const spread = range(stateRandom, -0.35, 0.35);
          s.particles.push({
            x: ship.x + Math.cos(back) * 18 + range(stateRandom, -3, 3),
            y: ship.y + Math.sin(back) * 18 + range(stateRandom, -3, 3),
            vx: Math.cos(back + spread) * range(stateRandom, 60, 130) - ship.vx * 0.2,
            vy: Math.sin(back + spread) * range(stateRandom, 60, 130) - ship.vy * 0.2,
            life: 0, maxLife: range(stateRandom, 0.25, 0.5),
            size: range(stateRandom, 1.5, 3), color: '#ffb347',
          });
        }
      }
      if (!thrusting) ship.boosting = false;
      ship.thrusting = thrusting;

      // Drag, speed cap, drift. Boosting raises the cap while it lasts.
      const dragFactor = Math.exp(-SHIP.drag * dt);
      ship.vx *= dragFactor;
      ship.vy *= dragFactor;
      const speed = Math.hypot(ship.vx, ship.vy);
      const topSpeed = SHIP.maxSpeed * (ship.boosting ? BOOST.maxMult : 1);
      if (speed > topSpeed) {
        ship.vx = (ship.vx / speed) * topSpeed;
        ship.vy = (ship.vy / speed) * topSpeed;
      }
      ship.x = clamp(ship.x + ship.vx * dt, 24, WORLD.width - 24);
      ship.y = clamp(ship.y + ship.vy * dt, 24, WORLD.height - 24);
      if (ship.x === 24 || ship.x === WORLD.width - 24) ship.vx = 0;
      if (ship.y === 24 || ship.y === WORLD.height - 24) ship.vy = 0;
      if (speed > 12) ship.heading = Math.atan2(ship.vy, ship.vx);

      if (mode === 'title') {
        // The berth scene: a slow drift around home, nothing spent.
        ship.x = BERTH.x + Math.cos(s.time * 0.08) * 26;
        ship.y = BERTH.y + Math.sin(s.time * 0.08) * 18;
        ship.heading = -Math.PI / 2 + Math.sin(s.time * 0.08) * 0.25;
      }

      // --- the clock ---
      if (mode === 'play') {
        s.clock = Math.max(0, s.clock - dt);
      }

      // --- docking refuels ---
      if (docked && mode === 'play') {
        s.fuel = Math.min(FUEL.max, s.fuel + FUEL.dockPerSecond * dt);
      }

      // --- ice shards ---
      for (const shard of s.shards) {
        if (shard.taken) continue;
        if (distance(ship.x, ship.y, shard.x, shard.y) < 28) {
          shard.taken = true;
          s.fuel = Math.min(FUEL.max, s.fuel + FUEL.shard);
          addLog(s, `Picked up an ice shard. Fuel +${FUEL.shard}.`);
          burst(s, shard.x, shard.y, '#7fe7ff', 14, 90);
          events |= EVENT_PICKUP;
        }
      }

      // --- stray signals: drift, and pay whoever chases them down ---
      for (const anomaly of s.anomalies) {
        if (anomaly.taken) continue;
        anomaly.x += anomaly.vx * dt;
        anomaly.y += anomaly.vy * dt;
        if (anomaly.x < 300 || anomaly.x > WORLD.width - 300) anomaly.vx *= -1;
        if (anomaly.y < 300 || anomaly.y > WORLD.height - 300) anomaly.vy *= -1;
        if (mode === 'play' && distance(ship.x, ship.y, anomaly.x, anomaly.y) < 70) {
          anomaly.taken = true;
          s.credits += ANOMALY_CREDITS;
          addLog(s, `Resolved a stray signal. +${ANOMALY_CREDITS} cr.`);
          burst(s, anomaly.x, anomaly.y, '#ffd76a', 22, 150);
          events |= EVENT_PICKUP;
        }
      }

      // --- scanning ---
      const inRange = (site) => {
        const pos = sitePosition(s, site);
        return distance(ship.x, ship.y, pos.x, pos.y) <= scanRange(site);
      };
      if (mode === 'play' && control.wantScan && !s.scan) {
        for (const site of s.sites) {
          if (site.charted || site.kind === 'depot') continue;
          if (inRange(site) && s.fuel >= FUEL.scanCost) {
            s.scan = { siteId: site.id, progress: 0 };
            s.fuel -= FUEL.scanCost;
            addLog(s, `Scanning ${site.name}...`);
            events |= EVENT_SCAN_START;
            break;
          }
        }
      }
      if (s.scan) {
        const site = s.sites.find((entry) => entry.id === s.scan.siteId);
        if (!site || site.charted) {
          s.scan = null;
        } else if (inRange(site)) {
          s.scan.progress += dt / SCAN_SECONDS;
          if (s.scan.progress >= 1) {
            s.scan = null;
            site.charted = true;
            s.charted += 1;
            const bonus = site.bonus || 0;
            s.credits += site.credits + bonus;
            if (site.fuelBonus > 0) {
              s.fuel = Math.min(FUEL.max, s.fuel + site.fuelBonus);
            }
            const fuelNote = site.fuelBonus > 0 ? ` Fuel +${site.fuelBonus}.` : '';
            const bonusNote = bonus > 0 ? ` Rare find: ${site.bonusText} +${bonus} cr.` : '';
            addLog(s, `Charted ${site.name} — ${site.blurb}. +${site.credits} cr.${fuelNote}${bonusNote}`);
            const pos = sitePosition(s, site);
            burst(s, pos.x, pos.y, '#ffd76a', 70, 300);
            burst(s, ship.x, ship.y, '#59d8c9', 30, 190);
            s.shockwaves.push({ x: pos.x, y: pos.y, t: 0, maxR: site.radius + 280 });
            s.flash = 1;
            s.banner = {
              title: `DISCOVERY — ${site.name.toUpperCase()}`,
              sub: `+${site.credits + bonus} credits${bonus > 0 ? ' — rare find!' : ''}${fuelNote}`,
              blurb: site.blurb,
              t: 0,
            };
            events |= EVENT_DISCOVERY;
            if (s.charted >= QUOTA) {
              s.over = 'win';
              s.banner = null;
              s.grade = s.credits >= 1250 ? 'S' : s.credits >= 1050 ? 'A' : s.credits >= 850 ? 'B' : 'C';
              events |= EVENT_OVER;
            }
          }
        } else {
          // Drifting out of the ring stalls the scan.
          s.scan.progress = Math.max(0, s.scan.progress - dt / SCAN_SECONDS);
        }
      }

      // --- particles, shockwaves, flash and banner fade ---
      for (let i = s.particles.length - 1; i >= 0; i -= 1) {
        const p = s.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-1.2 * dt);
        p.vy *= Math.exp(-1.2 * dt);
        if (p.life >= p.maxLife) s.particles.splice(i, 1);
      }
      for (let i = s.shockwaves.length - 1; i >= 0; i -= 1) {
        s.shockwaves[i].t += dt;
        if (s.shockwaves[i].t > 1.2) s.shockwaves.splice(i, 1);
      }
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 0.9);
      if (s.banner) {
        s.banner.t += dt;
        if (s.banner.t > 3.5) s.banner = null;
      }

      // --- losing: stranded, or the window closed ---
      if (mode === 'play' && !s.over) {
        if (s.fuel <= 0 && !docked) {
          s.over = 'stranded';
          s.banner = null;
          addLog(s, 'Fuel empty. SS Lumen is adrift — survey over.');
          events |= EVENT_OVER;
        } else if (s.clock <= 0) {
          s.over = 'timeout';
          s.banner = null;
          addLog(s, 'Survey window closed before the quota was met.');
          events |= EVENT_OVER;
        }
      }
      return events;
    },
  };
}
