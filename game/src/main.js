// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the survey map. ?shot=overview|flight|discovery|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DISCOVERY, EVENT_NAV_DONE, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
renderer.resize();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best total then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    input.clearNavTarget();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey started. Chart 6 sites before the window closes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.credits > best) {
      best = world.state.credits;
      saveBest(best);
    }
    announce(world.state.over === 'win'
      ? `Survey complete. ${world.state.credits} credits. Best ${best}.`
      : `Survey over. ${world.state.credits} credits. Best ${best}.`);
  }

  // Actions are taken once per frame and shared: confirm/pause here, scan in step().
  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Survey resumed.');
    }
  }

  function step(scanQueued) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { thrust: { x: 0, y: 0, active: false }, nav: null, wantScan: false }, 'title');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const navTarget = input.navTarget;
    let navWorld = null;
    if (navTarget) {
      if (navTarget.screen) {
        navWorld = renderer.screenToWorld(navTarget.x, navTarget.y);
      } else {
        navWorld = { x: navTarget.x, y: navTarget.y };
      }
    }
    const events = world.step(
      STEP,
      {
        thrust: input.thrustDirection(),
        nav: input.steeringByHand ? null : navWorld,
        wantScan: scanQueued,
        boost: input.boosting(),
      },
      'play',
    );
    if (events & EVENT_NAV_DONE) input.clearNavTarget();
    if (events & EVENT_DISCOVERY) {
      const entry = world.state.log[world.state.log.length - 1];
      if (entry) announce(entry.text);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    let scanQueued = Boolean(actions & ACTION_SCAN);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(scanQueued);
        scanQueued = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const navTarget = input.navTarget;
    let navWorld = null;
    if (screen === SCREEN_PLAY && navTarget) {
      navWorld = navTarget.screen
        ? renderer.screenToWorld(navTarget.x, navTarget.y)
        : { x: navTarget.x, y: navTarget.y };
    }
    renderer.draw(world.state, screen, best, navWorld);
  }

  // Leaving the tab pauses a running survey rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  window.addEventListener('resize', () => renderer.resize());
  // A click anywhere on the title or end screen launches the survey.
  canvas.addEventListener('click', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  announce('Farlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
