// The screenshot scenes behind ?shot=overview|flight|discovery|end. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot — fly to the nearest uncharted site,
// hold inside its scan ring until the scan lands, top up at the depot when
// the tank runs low — so every frame is what a short game really looks like
// and the same seed always gives the same frame.
import { EVENT_DISCOVERY, EVENT_OVER, scanRange } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { FUEL, STEP } from './config.js';

/** How long each scene flies before its frame is taken, in seconds. */
const DISCOVERY_SECONDS = 120;
const END_LIMIT_SECONDS = 900;

/**
 * Where the autopilot wants to be next: the depot when the tank is low, else
 * the preferred site when one is set and still uncharted, else the nearest
 * uncharted site (the comet included). Returns a world point.
 */
function pickDestination(world, preferId) {
  const state = world.state;
  if (state.fuel < FUEL.low + 8 && state.charted < 6) {
    const depot = world.depot();
    return { x: depot.x, y: depot.y + 40 };
  }
  if (preferId) {
    const preferred = state.sites.find((entry) => entry.id === preferId && !entry.charted);
    if (preferred) {
      const pos = world.sitePosition(preferred);
      return { x: pos.x, y: pos.y, site: preferred };
    }
  }
  const site = world.nearestUnchartedSite();
  if (!site) return null;
  const pos = world.sitePosition(site);
  return { x: pos.x, y: pos.y, site };
}

/**
 * One autopilot decision for this step: a nav point in world pixels, or null
 * when the ship should hold still, plus whether to ask for a scan.
 */
function autopilot(world, preferId) {
  const state = world.state;
  const ship = state.ship;

  // Hold still inside a scan ring while a scan runs.
  if (state.scan) {
    const site = state.sites.find((entry) => entry.id === state.scan.siteId);
    const pos = world.sitePosition(site);
    const dist = Math.hypot(ship.x - pos.x, ship.y - pos.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dist > scanRange(site) - 30 || speed > 60) {
      // Ease back toward the site's centre, gently.
      return { nav: { x: pos.x, y: pos.y }, wantScan: false };
    }
    return { nav: null, wantScan: false };
  }

  const destination = pickDestination(world, preferId);
  if (!destination) return { nav: null, wantScan: false };

  // Close enough to a site to scan it: stop, then scan.
  if (destination.site) {
    const pos = world.sitePosition(destination.site);
    const dist = Math.hypot(ship.x - pos.x, ship.y - pos.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (dist <= scanRange(destination.site) - 40) {
      if (speed > 55) return { nav: { x: pos.x, y: pos.y }, wantScan: false };
      return { nav: null, wantScan: true };
    }
  }
  return { nav: { x: destination.x, y: destination.y }, wantScan: false };
}

/** Step the world forward with the autopilot, for up to `seconds`. */
function flyFor(world, seconds, stopOnDiscovery, preferId) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const decision = autopilot(world, preferId);
    const events = world.step(
      STEP,
      { thrust: { x: 0, y: 0, active: false }, nav: decision.nav, wantScan: decision.wantScan },
      'play',
    );
    if (events & EVENT_OVER) return { over: true, discovered: Boolean(events & EVENT_DISCOVERY) };
    if (stopOnDiscovery && events & EVENT_DISCOVERY) return { over: false, discovered: true };
  }
  return { over: false, discovered: false };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any other name stages the title overview.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'flight') {
    // A few seconds of title drift, then launch and fly to the ringed giant
    // Tessellate, freezing the frame mid-scan: beam, progress ring and the
    // banded planet in view.
    for (let index = 0; index < 4 / STEP; index += 1) {
      world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'title');
    }
    const cap = Math.floor(90 / STEP);
    for (let index = 0; index < cap; index += 1) {
      const decision = autopilot(world, 'tessellate');
      world.step(
        STEP,
        { thrust: { x: 0, y: 0, active: false }, nav: decision.nav, wantScan: decision.wantScan },
        'play',
      );
      const scan = world.state.scan;
      if (scan && scan.progress >= 0.45) break;
      if (world.state.over) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    for (let index = 0; index < 4 / STEP; index += 1) {
      world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'title');
    }
    // Fly to the volcanic world Emberfall until a scan lands, then freeze
    // the frame on the discovery flash over the lava-lit planet.
    const result = flyFor(world, DISCOVERY_SECONDS, true, 'emberfall');
    if (!result.discovered) {
      // The pilot never reached a site in time: fall back to the flight scene.
      return { screen: SCREEN_PLAY, best: 0 };
    }
    // Let the burst and the banner breathe for a moment, without moving on.
    for (let index = 0; index < 0.45 / STEP; index += 1) {
      world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'play');
    }
    return { screen: SCREEN_PLAY, best: world.state.credits };
  }
  if (name === 'end') {
    for (let index = 0; index < 4 / STEP; index += 1) {
      world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'title');
    }
    flyFor(world, END_LIMIT_SECONDS, false);
    return { screen: SCREEN_OVER, best: world.state.credits };
  }
  // Overview: the title screen over the whole Reach, map and HUD in view.
  for (let index = 0; index < 5 / STEP; index += 1) {
    world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'title');
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
