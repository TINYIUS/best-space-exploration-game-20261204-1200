// Everything the eye sees: the star map, the planets and sites, the ship with
// its thrust and drift, the scan, and the interface that fits the fiction —
// fuel, credits, the mission clock, the survey log and the minimap. The
// canvas is a fixed 1280x720 logical area scaled to the window; the camera
// follows the ship across the map, and zooms out to the whole Reach on the
// title screen.
import { FIELD, FONT, FONT_MONO, GALAXIES, LOG_PANEL, MINIMAP, MISSION_SECONDS, PALETTE, QUOTA, SCAN_BUTTON, WORLD } from './config.js';
import { scanRange } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const OVERVIEW_ZOOM = 0.3;
const PLAY_ZOOM = 1;
const PARALLAX = [0.22, 0.45, 0.7];
const NEBULA_COLORS = ['#5a3d99', '#1f6f7a', '#8a3d6e'];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: WORLD.width / 2, y: WORLD.height / 2, zoom: OVERVIEW_ZOOM };
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  let dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    scale = Math.min(width / FIELD.width, height / FIELD.height);
    offsetX = (width - FIELD.width * scale) / 2;
    offsetY = (height - FIELD.height * scale) / 2;
  }

  /** All drawing happens in the fixed 1280x720 logical area. */
  function applyTransform() {
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
  }

  function worldToScreen(x, y) {
    return {
      x: (x - camera.x) * camera.zoom + FIELD.width / 2,
      y: (y - camera.y) * camera.zoom + FIELD.height / 2,
    };
  }

  function screenToWorld(x, y) {
    return {
      x: camera.x + (x - FIELD.width / 2) / camera.zoom,
      y: camera.y + (y - FIELD.height / 2) / camera.zoom,
    };
  }

  function viewWorldRect() {
    const halfW = FIELD.width / 2 / camera.zoom;
    const halfH = FIELD.height / 2 / camera.zoom;
    return {
      x: camera.x - halfW, y: camera.y - halfH,
      width: halfW * 2, height: halfH * 2,
    };
  }

  function updateCamera(state, screen) {
    if (screen === SCREEN_TITLE) {
      camera.x = WORLD.width / 2;
      camera.y = WORLD.height / 2;
      camera.zoom = OVERVIEW_ZOOM;
    } else {
      camera.zoom = PLAY_ZOOM;
      const halfW = FIELD.width / 2 / camera.zoom;
      const halfH = FIELD.height / 2 / camera.zoom;
      camera.x = clamp(state.ship.x, halfW, WORLD.width - halfW);
      camera.y = clamp(state.ship.y, halfH, WORLD.height - halfH);
    }
  }

  // ---- the map ----

  function drawSpace(state) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);

    const view = viewWorldRect();
    // Distant galaxies: soft spiral smudges pinned to the map.
    for (const galaxy of GALAXIES) {
      const pos = worldToScreen(galaxy.x, galaxy.y);
      const r = galaxy.r * camera.zoom;
      if (pos.x + r < 0 || pos.x - r > FIELD.width || pos.y + r < 0 || pos.y - r > FIELD.height) continue;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(galaxy.tilt);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      glow.addColorStop(0, `rgba(${galaxy.hue}, 0.20)`);
      glow.addColorStop(0.55, `rgba(${galaxy.hue}, 0.08)`);
      glow.addColorStop(1, `rgba(${galaxy.hue}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(${galaxy.hue}, 0.35)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.34, r * 0.13, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (const nebula of state.nebulae) {
      const pos = worldToScreen(nebula.x, nebula.y);
      const r = nebula.r * camera.zoom;
      if (pos.x + r < 0 || pos.x - r > FIELD.width || pos.y + r < 0 || pos.y - r > FIELD.height) continue;
      const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, r);
      glow.addColorStop(0, NEBULA_COLORS[nebula.color] + '55');
      glow.addColorStop(1, NEBULA_COLORS[nebula.color] + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
    }

    for (const star of state.stars) {
      const parallax = PARALLAX[star.layer];
      const wrap = (value, size) => ((value % size) + size) % size;
      const screenX = wrap((star.x - camera.x * parallax) * camera.zoom + FIELD.width / 2, FIELD.width);
      const screenY = wrap((star.y - camera.y * parallax) * camera.zoom + FIELD.height / 2, FIELD.height);
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * 1.7 + star.phase);
      ctx.globalAlpha = twinkle * (star.layer === 0 ? 0.5 : star.layer === 1 ? 0.75 : 1);
      ctx.fillStyle = star.tint === 1 ? '#bcd6ff' : star.tint === 2 ? '#ffd9a0' : star.layer === 2 ? PALETTE.star : PALETTE.starDim;
      const size = star.size * (camera.zoom >= 1 ? 1 : 0.8);
      ctx.fillRect(screenX, screenY, size, size);
      // The brightest stars throw a little cross of light.
      if (star.layer === 2 && star.size >= 1.9) {
        ctx.globalAlpha = twinkle * 0.5;
        ctx.strokeStyle = star.tint === 1 ? '#bcd6ff' : star.tint === 2 ? '#ffd9a0' : PALETTE.star;
        ctx.lineWidth = 1;
        const arm = size * 3.2;
        ctx.beginPath();
        ctx.moveTo(screenX - arm, screenY);
        ctx.lineTo(screenX + arm, screenY);
        ctx.moveTo(screenX, screenY - arm);
        ctx.lineTo(screenX, screenY + arm);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // A shooting star every few seconds, placed by the clock so a staged
    // scene always draws the same streak in the same frame.
    const cycle = Math.floor(state.time / 9);
    const cycleT = state.time % 9;
    if (cycleT < 0.7) {
      const seedX = ((cycle * 733) % 1100 + 1100) % 1100 + 40;
      const seedY = ((cycle * 911) % 420 + 420) % 420 + 40;
      const progress = cycleT / 0.7;
      const headX = seedX + progress * 130;
      const headY = seedY + progress * 70;
      const streak = ctx.createLinearGradient(headX, headY, headX - 130, headY - 70);
      streak.addColorStop(0, `rgba(230, 240, 255, ${0.85 * (1 - progress)})`);
      streak.addColorStop(1, 'rgba(230, 240, 255, 0)');
      ctx.strokeStyle = streak;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headX, headY);
      ctx.lineTo(headX - 130, headY - 70);
      ctx.stroke();
    }
  }

  function drawSite(state, site, position) {
    const pos = worldToScreen(position.x, position.y);
    const r = site.radius * camera.zoom;
    if (pos.x + r * 2 < 0 || pos.x - r * 2 > FIELD.width || pos.y + r * 2 < 0 || pos.y - r * 2 > FIELD.height) return;
    const t = state.time;

    if (site.kind === 'nebula') {
      for (const blob of site.deco.blobs) {
        const bx = pos.x + blob.dx * camera.zoom;
        const by = pos.y + blob.dy * camera.zoom;
        const br = blob.r * camera.zoom;
        const glow = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        glow.addColorStop(0, 'rgba(150, 110, 255, 0.5)');
        glow.addColorStop(1, 'rgba(150, 110, 255, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(bx - br, by - br, br * 2, br * 2);
      }
      ctx.fillStyle = '#efe6ff';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(2, 5 * camera.zoom), 0, TAU);
      ctx.fill();
    } else if (site.kind === 'asteroids') {
      ctx.strokeStyle = 'rgba(160, 175, 205, 0.25)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const rock of site.deco.rocks) {
        const rx = pos.x + Math.cos(rock.a) * rock.d * camera.zoom;
        const ry = pos.y + Math.sin(rock.a) * rock.d * camera.zoom;
        const rr = rock.r * camera.zoom;
        ctx.fillStyle = '#7d8aa3';
        ctx.beginPath();
        for (let k = 0; k < 6; k += 1) {
          const a = rock.rot + (k / 6) * TAU;
          const rad = rr * (0.7 + ((k * 7 + 3) % 3) * 0.18);
          const px = rx + Math.cos(a) * rad;
          const py = ry + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(40, 48, 66, 0.8)';
        ctx.beginPath();
        ctx.arc(rx - rr * 0.2, ry - rr * 0.2, rr * 0.25, 0, TAU);
        ctx.fill();
      }
    } else if (site.kind === 'derelict') {
      const blink = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 + site.deco.blink));
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#3a4152';
      ctx.fillRect(-r * 1.15, -r * 0.22, r * 2.3, r * 0.44);
      ctx.fillStyle = '#2b3242';
      ctx.fillRect(-r * 0.4, -r * 0.55, r * 0.8, r * 1.1);
      ctx.fillStyle = '#202635';
      ctx.fillRect(-r * 1.5, -r * 0.12, r * 0.5, r * 0.24);
      ctx.fillRect(r * 1.0, -r * 0.12, r * 0.5, r * 0.24);
      // Lit windows: a few crew decks still have power.
      ctx.fillStyle = '#ffd76a';
      for (let k = 0; k < 5; k += 1) {
        const wx = -r * 0.9 + k * r * 0.42;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 1.3 + k * 2.1);
        ctx.fillRect(wx, -r * 0.08, Math.max(2, r * 0.09), Math.max(2, r * 0.09));
      }
      ctx.globalAlpha = 1;
      // Hull panel seams.
      ctx.strokeStyle = 'rgba(160, 170, 195, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.22);
      ctx.lineTo(-r * 0.6, r * 0.22);
      ctx.moveTo(r * 0.1, -r * 0.22);
      ctx.lineTo(r * 0.1, r * 0.22);
      ctx.moveTo(r * 0.7, -r * 0.22);
      ctx.lineTo(r * 0.7, r * 0.22);
      ctx.stroke();
      ctx.strokeStyle = '#8b93a3';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 0.55);
      ctx.lineTo(r * 0.9, -r * 1.1);
      ctx.stroke();
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(r * 0.9, -r * 1.1, 3.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    } else if (site.kind === 'depot') {
      ctx.strokeStyle = '#c8d4e8';
      ctx.lineWidth = 5 * camera.zoom;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200, 212, 232, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 0.62, 0, TAU);
      ctx.stroke();
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * TAU + t * 0.05;
        ctx.strokeStyle = '#8b93a3';
        ctx.beginPath();
        ctx.moveTo(pos.x + Math.cos(a) * r * 0.62, pos.y + Math.sin(a) * r * 0.62);
        ctx.lineTo(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r);
        ctx.stroke();
        ctx.fillStyle = k % 2 === 0 ? '#59d8c9' : '#ffd76a';
        ctx.beginPath();
        ctx.arc(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r, 3, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#39415a';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 0.3, 0, TAU);
      ctx.fill();
    } else {
      // Planets: an atmosphere halo, then a shaded sphere with its own surface story.
      const haloColor =
        site.kind === 'volcanic' ? '255, 110, 60'
        : site.kind === 'ocean' ? '90, 160, 255'
        : site.kind === 'ice' ? '140, 220, 255'
        : site.kind === 'storm' ? '255, 170, 110'
        : '255, 220, 150';
      const halo = ctx.createRadialGradient(pos.x, pos.y, r * 0.85, pos.x, pos.y, r * 1.45);
      halo.addColorStop(0, `rgba(${haloColor}, 0)`);
      halo.addColorStop(0.72, `rgba(${haloColor}, 0.16)`);
      halo.addColorStop(1, `rgba(${haloColor}, 0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(pos.x - r * 1.5, pos.y - r * 1.5, r * 3, r * 3);

      const glow = ctx.createRadialGradient(pos.x - r * 0.3, pos.y - r * 0.3, r * 0.1, pos.x, pos.y, r * 1.25);
      if (site.kind === 'volcanic') glow.addColorStop(0, 'rgba(255, 110, 60, 0.3)');
      else if (site.kind === 'ocean') glow.addColorStop(0, 'rgba(90, 160, 255, 0.26)');
      else if (site.kind === 'ice') glow.addColorStop(0, 'rgba(140, 220, 255, 0.26)');
      else if (site.kind === 'storm') glow.addColorStop(0, 'rgba(255, 170, 110, 0.24)');
      else glow.addColorStop(0, 'rgba(255, 220, 150, 0.2)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(pos.x - r * 1.3, pos.y - r * 1.3, r * 2.6, r * 2.6);

      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, TAU);
      ctx.clip();
      if (site.kind === 'volcanic') {
        ctx.fillStyle = '#4a2c22';
        ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
        ctx.fillStyle = '#2e1a14';
        ctx.beginPath();
        ctx.arc(pos.x - r * 0.25, pos.y - r * 0.2, r * 0.55, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x + r * 0.4, pos.y + r * 0.35, r * 0.4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#ff9a3d';
        ctx.lineWidth = Math.max(2, 3 * camera.zoom);
        ctx.shadowColor = '#ff6a1e';
        ctx.shadowBlur = 12 * camera.zoom;
        for (const crack of site.deco.cracks) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * crack.len, crack.a, crack.a + 0.9);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffb347';
        for (const ember of site.deco.embers) {
          const ex = pos.x + Math.cos(ember.a) * r * ember.r;
          const ey = pos.y + Math.sin(ember.a) * r * ember.r;
          ctx.beginPath();
          ctx.arc(ex, ey, ember.size * camera.zoom, 0, TAU);
          ctx.fill();
        }
      } else if (site.kind === 'ringed') {
        const bands = ['#d8b98a', '#c9a06a', '#e8d3a8', '#b98d5e', '#e2c491', '#cfa878'];
        for (let i = 0; i < 6; i += 1) {
          ctx.fillStyle = bands[i];
          const y0 = pos.y - r + (i * 2 * r) / 6;
          ctx.fillRect(pos.x - r, y0, r * 2, (2 * r) / 6 + 1);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.beginPath();
        ctx.ellipse(pos.x - r * 0.2, pos.y - r * 0.45, r * 0.75, r * 0.3, -0.4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120, 85, 40, 0.5)';
        ctx.lineWidth = Math.max(1, 2 * camera.zoom);
        ctx.beginPath();
        ctx.ellipse(pos.x + r * 0.25, pos.y + r * 0.3, r * 0.4, r * 0.18, -0.3, 0, TAU);
        ctx.stroke();
      } else if (site.kind === 'ocean') {
        ctx.fillStyle = '#1d5fae';
        ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
        ctx.fillStyle = '#2f7fd0';
        ctx.beginPath();
        ctx.ellipse(pos.x - r * 0.3, pos.y + r * 0.1, r * 0.55, r * 0.3, 0.4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(140, 200, 255, 0.75)';
        ctx.lineWidth = Math.max(1.5, 3 * camera.zoom);
        for (const swirl of site.deco.swirls) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * swirl.r, swirl.a, swirl.a + 1.8);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(240, 248, 255, 0.55)';
        ctx.lineWidth = Math.max(1.5, 4 * camera.zoom);
        for (const cloud of site.deco.clouds) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * cloud.r, cloud.a, cloud.a + cloud.len);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(240, 248, 255, 0.9)';
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y - r * 0.88, r * 0.55, r * 0.2, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + r * 0.88, r * 0.55, r * 0.2, 0, 0, TAU);
        ctx.fill();
        // Sun glint on the water.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.ellipse(pos.x - r * 0.35, pos.y - r * 0.4, r * 0.22, r * 0.1, -0.5, 0, TAU);
        ctx.fill();
      } else if (site.kind === 'ice') {
        ctx.fillStyle = '#a8cfe0';
        ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
        ctx.fillStyle = '#d7ecf5';
        ctx.beginPath();
        ctx.ellipse(pos.x - r * 0.2, pos.y - r * 0.3, r * 0.6, r * 0.35, 0.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#7fb2cc';
        ctx.beginPath();
        ctx.ellipse(pos.x + r * 0.35, pos.y + r * 0.35, r * 0.5, r * 0.28, -0.4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90, 160, 200, 0.8)';
        ctx.lineWidth = Math.max(1.5, 3 * camera.zoom);
        for (const swirl of site.deco.swirls) {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * swirl.r, swirl.a, swirl.a + 1.6);
          ctx.stroke();
        }
        // The aurora: green arcs shimmering just off the limb.
        for (const arc of site.deco.arcs) {
          const shimmer = 0.35 + 0.25 * Math.sin(t * 1.8 + arc.a * 3);
          ctx.strokeStyle = `rgba(125, 255, 176, ${shimmer})`;
          ctx.lineWidth = Math.max(2, 4 * camera.zoom);
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, r * arc.r, arc.a, arc.a + 1.4);
          ctx.stroke();
        }
      } else if (site.kind === 'storm') {
        const bands = ['#c98d5f', '#e0b183', '#a06a45', '#e8c491', '#b57e52', '#d9a06a', '#96603c'];
        for (let i = 0; i < 7; i += 1) {
          ctx.fillStyle = bands[i];
          const y0 = pos.y - r + (i * 2 * r) / 7;
          ctx.fillRect(pos.x - r, y0, r * 2, (2 * r) / 7 + 1);
        }
        // The heart: a great oval storm, rust-red, slowly turning.
        ctx.save();
        ctx.translate(pos.x + r * 0.15, pos.y + r * 0.28);
        ctx.rotate(0.15 + Math.sin(t * 0.2) * 0.05);
        ctx.fillStyle = '#c95f3d';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.34, r * 0.2, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 200, 160, 0.7)';
        ctx.lineWidth = Math.max(1.5, 3 * camera.zoom);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.26, r * 0.14, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      // Night side shading on every sphere.
      const shade = ctx.createLinearGradient(pos.x - r, pos.y - r, pos.x + r, pos.y + r);
      shade.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      shade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      shade.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
      ctx.fillStyle = shade;
      ctx.fillRect(pos.x - r, pos.y - r, r * 2, r * 2);
      ctx.restore();

      if (site.kind === 'ringed') {
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(-0.32);
        ctx.strokeStyle = 'rgba(232, 211, 168, 0.9)';
        ctx.lineWidth = Math.max(2, 7 * camera.zoom);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.55, r * 0.34, 0, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(232, 211, 168, 0.4)';
        ctx.lineWidth = Math.max(1, 3 * camera.zoom);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.78, r * 0.42, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // A moon on its own slow orbit, for the worlds that have one.
    if (site.moon) {
      const angle = t * 0.22 + site.moon.phase;
      const orbitR = site.moon.orbit * camera.zoom;
      ctx.strokeStyle = 'rgba(200, 214, 232, 0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, orbitR, 0, TAU);
      ctx.stroke();
      const mx = pos.x + Math.cos(angle) * orbitR;
      const my = pos.y + Math.sin(angle) * orbitR;
      ctx.fillStyle = site.moon.color;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(2, site.moon.size * camera.zoom), 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(mx - site.moon.size * camera.zoom * 0.25, my - site.moon.size * camera.zoom * 0.25, Math.max(1.5, site.moon.size * camera.zoom * 0.55), 0, TAU);
      ctx.fill();
    }

    // Comet: bright head, tail streaming behind its motion.
    if (site.kind === 'comet') {
      const velAngle = Math.atan2(Math.cos(state.cometAngle) * 420, -Math.sin(state.cometAngle) * 760);
      const tail = ctx.createLinearGradient(pos.x, pos.y, pos.x - Math.cos(velAngle) * r * 4, pos.y - Math.sin(velAngle) * r * 4);
      tail.addColorStop(0, 'rgba(190, 225, 255, 0.55)');
      tail.addColorStop(1, 'rgba(190, 225, 255, 0)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(pos.x + Math.cos(velAngle + 2.6) * r * 0.5, pos.y + Math.sin(velAngle + 2.6) * r * 0.5);
      ctx.lineTo(pos.x - Math.cos(velAngle) * r * 4, pos.y - Math.sin(velAngle) * r * 4);
      ctx.lineTo(pos.x + Math.cos(velAngle - 2.6) * r * 0.5, pos.y + Math.sin(velAngle - 2.6) * r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#eaf4ff';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(3, r * 0.45), 0, TAU);
      ctx.fill();
    }

    // Scan ring: dashed while uncharted, solid accent once charted.
    if (site.kind !== 'depot') {
      ctx.strokeStyle = site.charted ? 'rgba(89, 216, 201, 0.5)' : 'rgba(127, 231, 255, 0.35)';
      ctx.setLineDash(site.charted ? [] : [6, 8]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, scanRange(site) * camera.zoom, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawSiteLabel(state, site, position, overview) {
    const pos = worldToScreen(position.x, position.y);
    const r = site.radius * camera.zoom;
    const ship = state.ship;
    const near = Math.hypot(ship.x - position.x, ship.y - position.y) < 900;
    if (!overview && !near && site.kind !== 'depot') return;
    ctx.font = `600 ${overview ? 15 : 13}px ${FONT}`;
    const label = site.charted ? `${site.name} · charted` : site.name;
    const width = ctx.measureText(label).width + 12;
    const y = pos.y - r - 8;
    const box = { x: pos.x - width / 2, y: y - 18, w: width, h: 20 };
    const overlaps = (rect) => box.x < rect.x + rect.w && box.x + box.w > rect.x && box.y < rect.y + rect.h && box.y + box.h > rect.y;
    // Never let a label sit under the HUD bar, the star map, the log or the
    // scan button — v2's overview had labels hiding behind those panels.
    if (overlaps({ x: 0, y: 0, w: FIELD.width, h: 46 })) return;
    if (overlaps({ x: MINIMAP.x, y: MINIMAP.y, w: MINIMAP.width, h: MINIMAP.height })) return;
    if (overlaps({ x: LOG_PANEL.x, y: LOG_PANEL.y, w: LOG_PANEL.width, h: LOG_PANEL.height })) return;
    if (overlaps({ x: SCAN_BUTTON.x, y: SCAN_BUTTON.y, w: SCAN_BUTTON.width, h: SCAN_BUTTON.height })) return;
    // On the title screen the big title block covers the top centre of the
    // map (Tessellate sits right behind it): hide labels there.
    if (overview && overlaps({ x: 280, y: 36, w: 720, h: 112 })) return;
    // On the title screen the briefing strip covers the bottom of the map.
    if (overview && box.y + box.h > 560) return;
    // In play a label at the very bottom would sit on the hints line.
    if (!overview && pos.y - r - 8 > FIELD.height - 32) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(4, 8, 26, 0.6)';
    roundRect(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.fill();
    ctx.fillStyle = site.charted ? PALETTE.accent : PALETTE.text;
    ctx.fillText(label, pos.x, y + 1);
  }

  function drawShards(state) {
    for (const shard of state.shards) {
      if (shard.taken) continue;
      const pos = worldToScreen(shard.x, shard.y);
      if (pos.x < -20 || pos.x > FIELD.width + 20 || pos.y < -20 || pos.y > FIELD.height + 20) continue;
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 3 + shard.phase);
      const size = 7 * camera.zoom * pulse;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7fe7ff';
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawAnomalies(state) {
    for (const anomaly of state.anomalies) {
      if (anomaly.taken) continue;
      const pos = worldToScreen(anomaly.x, anomaly.y);
      if (pos.x < -30 || pos.x > FIELD.width + 30 || pos.y < -30 || pos.y > FIELD.height + 30) continue;
      const pulse = 0.6 + 0.4 * Math.sin(state.time * 2.6 + anomaly.phase);
      const ringR = (14 + 6 * Math.sin(state.time * 2.6 + anomaly.phase)) * camera.zoom;
      ctx.strokeStyle = `rgba(255, 215, 106, ${0.35 + 0.35 * pulse})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ringR, 0, TAU);
      ctx.stroke();
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.PI / 4 + state.time * 0.4);
      ctx.fillStyle = PALETTE.anomaly;
      const size = 9 * camera.zoom;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();
      ctx.font = `700 ${Math.max(11, 12 * camera.zoom)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = PALETTE.anomaly;
      ctx.fillText('SIGNAL', pos.x, pos.y + 16 * camera.zoom);
      ctx.textAlign = 'left';
    }
  }

  function drawShockwaves(state) {
    for (const wave of state.shockwaves) {
      const pos = worldToScreen(wave.x, wave.y);
      const progress = wave.t / 1.2;
      const radius = wave.maxR * camera.zoom * progress;
      ctx.strokeStyle = `rgba(255, 215, 106, ${0.7 * (1 - progress)})`;
      ctx.lineWidth = 3.5 * (1 - progress) + 0.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(127, 231, 255, ${0.4 * (1 - progress)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius * 0.82, 0, TAU);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const pos = worldToScreen(p.x, p.y);
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, p.size * camera.zoom, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(state) {
    const ship = state.ship;
    const pos = worldToScreen(ship.x, ship.y);
    const s = camera.zoom;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate(ship.heading);
    if (ship.thrusting) {
      const flicker = 0.75 + 0.25 * Math.sin(state.time * 31);
      const glow = ctx.createRadialGradient(-16 * s, 0, 0, -16 * s, 0, 26 * s);
      glow.addColorStop(0, `rgba(255, 179, 71, ${0.85 * flicker})`);
      glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-16 * s, 0, 26 * s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.engine;
      ctx.beginPath();
      ctx.moveTo(-14 * s, -5 * s);
      ctx.lineTo((-26 - 8 * flicker) * s, 0);
      ctx.lineTo(-14 * s, 5 * s);
      ctx.closePath();
      ctx.fill();
    }
    // The survey skiff: a dart hull, swept wings, a sensor dish on her back.
    ctx.fillStyle = PALETTE.hull;
    ctx.beginPath();
    ctx.moveTo(20 * s, 0);
    ctx.lineTo(-6 * s, -7 * s);
    ctx.lineTo(-14 * s, -13 * s);
    ctx.lineTo(-10 * s, -4 * s);
    ctx.lineTo(-14 * s, 0);
    ctx.lineTo(-10 * s, 4 * s);
    ctx.lineTo(-14 * s, 13 * s);
    ctx.lineTo(-6 * s, 7 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hullShade;
    ctx.beginPath();
    ctx.moveTo(-6 * s, -7 * s);
    ctx.lineTo(-14 * s, -13 * s);
    ctx.lineTo(-10 * s, -4 * s);
    ctx.lineTo(-14 * s, 0);
    ctx.lineTo(-6 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b6f6a';
    ctx.beginPath();
    ctx.ellipse(6 * s, 0, 6 * s, 3.5 * s, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.arc(-2 * s, -6 * s, 4 * s, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // A soft marker so the ship reads at a glance, even shrunk.
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 24 * s, 0, TAU);
    ctx.stroke();
  }

  function drawScan(state) {
    const scan = state.scan;
    const ship = state.ship;
    if (!scan) return;
    const site = state.sites.find((entry) => entry.id === scan.siteId);
    if (!site) return;
    const sitePos = worldToScreen(site.x, site.y);
    const shipPos = worldToScreen(ship.x, ship.y);
    const r = site.radius * camera.zoom;
    // Beam from ship to site, and the progress ring around the site.
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.55)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(shipPos.x, shipPos.y);
    ctx.lineTo(sitePos.x, sitePos.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const sweep = scan.progress * TAU;
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sitePos.x, sitePos.y, r + 10, -Math.PI / 2, -Math.PI / 2 + sweep);
    ctx.stroke();
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 6);
    ctx.strokeStyle = `rgba(127, 231, 255, ${0.25 + 0.35 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sitePos.x, sitePos.y, r + 10 + (1 - scan.progress) * 26, 0, TAU);
    ctx.stroke();
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = PALETTE.scanRing;
    ctx.fillText(`SCANNING ${site.name.toUpperCase()} — ${Math.floor(scan.progress * 100)}%`, sitePos.x, sitePos.y - r - 26);
  }

  function drawNavTarget(navWorld) {
    if (!navWorld) return;
    const pos = worldToScreen(navWorld.x, navWorld.y);
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 12, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pos.x - 18, pos.y);
    ctx.lineTo(pos.x - 6, pos.y);
    ctx.moveTo(pos.x + 6, pos.y);
    ctx.lineTo(pos.x + 18, pos.y);
    ctx.moveTo(pos.x, pos.y - 18);
    ctx.lineTo(pos.x, pos.y - 6);
    ctx.moveTo(pos.x, pos.y + 6);
    ctx.lineTo(pos.x, pos.y + 18);
    ctx.stroke();
  }

  // ---- the interface ----

  function drawPanel(x, y, width, height) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, width, height, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHud(state, screen) {
    drawPanel(0, 0, FIELD.width, 46);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const lowFuel = state.fuel <= 30;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FUEL', 18, 24);
    const barX = 62;
    const barWidth = 170;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    roundRect(ctx, barX, 15, barWidth, 16, 4);
    ctx.fill();
    ctx.fillStyle = lowFuel ? PALETTE.fuelLow : PALETTE.fuel;
    const fuelWidth = Math.max(0, (state.fuel / 100) * barWidth);
    if (fuelWidth > 0) {
      roundRect(ctx, barX, 15, fuelWidth, 16, 4);
      ctx.fill();
    }
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = lowFuel ? PALETTE.fuelLow : PALETTE.text;
    ctx.fillText(`${Math.ceil(state.fuel)}`, barX + barWidth + 10, 24);
    if (state.ship.boosting && screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.engine;
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('BOOST', barX + barWidth + 52, 24);
    } else if (lowFuel && screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.fuelLow;
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('LOW — DOCK AT PORT MERIDIAN', barX + barWidth + 48, 24);
    }

    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('CREDITS', 560, 24);
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.credits;
    ctx.fillText(`${state.credits}`, 632, 24);

    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('CLOCK', 730, 24);
    const clockLow = state.clock <= 60 && screen === SCREEN_PLAY;
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = clockLow ? PALETTE.danger : PALETTE.clock;
    ctx.fillText(formatClock(state.clock), 784, 24);

    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SITES', 876, 24);
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = state.charted >= QUOTA ? PALETTE.accent : PALETTE.text;
    ctx.fillText(`${state.charted}/${QUOTA}`, 922, 24);

    const signalsDone = state.anomalies.filter((entry) => entry.taken).length;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SIGNALS', 984, 24);
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = signalsDone > 0 ? PALETTE.anomaly : PALETTE.text;
    ctx.fillText(`${signalsDone}/${state.anomalies.length}`, 1050, 24);

    ctx.font = `600 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText('SS LUMEN · VIREO REACH', FIELD.width - 18, 24);
    ctx.textAlign = 'left';
  }

  function drawMinimap(state) {
    drawPanel(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height);
    ctx.font = `700 11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('STAR MAP', MINIMAP.x + 10, MINIMAP.y + 14);
    const scaleX = (MINIMAP.width - 16) / WORLD.width;
    const scaleY = (MINIMAP.height - 28) / WORLD.height;
    const ox = MINIMAP.x + 8;
    const oy = MINIMAP.y + 22;
    const view = viewWorldRect();
    const viewX = Math.max(ox, ox + view.x * scaleX);
    const viewY = Math.max(oy, oy + view.y * scaleY);
    const viewRight = Math.min(ox + (MINIMAP.width - 16), ox + (view.x + view.width) * scaleX);
    const viewBottom = Math.min(oy + (MINIMAP.height - 28), oy + (view.y + view.height) * scaleY);
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(viewX, viewY, Math.max(0, viewRight - viewX), Math.max(0, viewBottom - viewY));
    for (const site of state.sites) {
      const pos = site.kind === 'comet'
        ? { x: 1400 + Math.cos(state.cometAngle) * 760, y: 1200 + Math.sin(state.cometAngle) * 420 }
        : site;
      ctx.fillStyle = site.kind === 'depot' ? '#eef1f5' : site.charted ? PALETTE.accent : PALETTE.siteUncharted;
      ctx.beginPath();
      ctx.arc(ox + pos.x * scaleX, oy + pos.y * scaleY, site.kind === 'depot' ? 4 : 3.5, 0, TAU);
      ctx.fill();
    }
    const shipX = ox + state.ship.x * scaleX;
    const shipY = oy + state.ship.y * scaleY;
    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.rotate(state.ship.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLog(state) {
    drawPanel(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.width, LOG_PANEL.height);
    ctx.font = `700 11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SURVEY LOG', LOG_PANEL.x + 10, LOG_PANEL.y + 14);
    ctx.font = `11px ${FONT_MONO}`;
    // The time column is 7 characters wide; give the text the rest, and let
    // a long entry run to four lines instead of cutting off mid-word (v2).
    // Three entries fit with four lines each in the taller panel.
    const entries = state.log.slice(-3);
    let y = LOG_PANEL.y + 36;
    for (const entry of entries) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(entry.t, LOG_PANEL.x + 10, y);
      ctx.fillStyle = PALETTE.text;
      const lines = wrapText(ctx, entry.text, LOG_PANEL.width - 70);
      const first = lines.slice(0, 4);
      for (let i = 0; i < first.length; i += 1) {
        ctx.fillText(first[i], LOG_PANEL.x + 62, y + i * 13);
      }
      y += first.length * 13 + 8;
      if (y > LOG_PANEL.y + LOG_PANEL.height - 8) break;
    }
  }

  function drawHints() {
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = 'rgba(238, 241, 245, 0.75)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('WASD / arrows — thrust    ·    Shift — boost    ·    Click — set course    ·    E — scan    ·    P — pause', 18, FIELD.height - 14);
  }

  // Where to fly next: a chip under the HUD and, when the target is off
  // screen, a gold arrow on the frame's edge pointing the way.
  function drawNextTarget(state, screen) {
    if (screen !== SCREEN_PLAY || state.over) return;
    let target = null;
    let bestDistance = Infinity;
    for (const site of state.sites) {
      if (site.charted || site.kind === 'depot') continue;
      const pos = site.kind === 'comet'
        ? { x: 1400 + Math.cos(state.cometAngle) * 760, y: 1200 + Math.sin(state.cometAngle) * 420 }
        : site;
      const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y);
      if (d < bestDistance) {
        bestDistance = d;
        target = { site, pos };
      }
    }
    if (!target) return;
    const label = `NEXT ▸ ${target.site.name} — ${Math.round(bestDistance)}`;
    ctx.font = `700 13px ${FONT}`;
    const width = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(8, 14, 34, 0.78)';
    roundRect(ctx, 18, 58, width, 26, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.anomaly;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 28, 71);
    const screenPos = worldToScreen(target.pos.x, target.pos.y);
    const margin = 46;
    if (screenPos.x < margin || screenPos.x > FIELD.width - margin || screenPos.y < margin || screenPos.y > FIELD.height - margin) {
      const clamped = {
        x: clamp(screenPos.x, margin, FIELD.width - margin),
        y: clamp(screenPos.y, margin, FIELD.height - margin),
      };
      const angle = Math.atan2(screenPos.y - clamped.y, screenPos.x - clamped.x);
      ctx.save();
      ctx.translate(clamped.x, clamped.y);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.anomaly;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function scanTarget(state) {
    const ship = state.ship;
    for (const site of state.sites) {
      if (site.charted || site.kind === 'depot') continue;
      const pos = site.kind === 'comet'
        ? { x: 1400 + Math.cos(state.cometAngle) * 760, y: 1200 + Math.sin(state.cometAngle) * 420 }
        : site;
      if (Math.hypot(ship.x - pos.x, ship.y - pos.y) <= scanRange(site)) return site;
    }
    return null;
  }

  function drawScanButton(state, screen) {
    const target = screen === SCREEN_PLAY ? scanTarget(state) : null;
    const scanning = state.scan !== null;
    const enabled = screen === SCREEN_PLAY && (target !== null || scanning);
    ctx.fillStyle = enabled ? 'rgba(89, 216, 201, 0.22)' : 'rgba(8, 14, 34, 0.78)';
    roundRect(ctx, SCAN_BUTTON.x, SCAN_BUTTON.y, SCAN_BUTTON.width, SCAN_BUTTON.height, 8);
    ctx.fill();
    ctx.strokeStyle = enabled ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (scanning) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(`SCANNING ${Math.floor(state.scan.progress * 100)}%`, SCAN_BUTTON.x + SCAN_BUTTON.width / 2, SCAN_BUTTON.y + 14);
      const barW = SCAN_BUTTON.width - 24;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.fillRect(SCAN_BUTTON.x + 12, SCAN_BUTTON.y + 30, barW, 5);
      ctx.fillStyle = PALETTE.accent;
      ctx.fillRect(SCAN_BUTTON.x + 12, SCAN_BUTTON.y + 30, barW * state.scan.progress, 5);
    } else {
      ctx.fillStyle = enabled ? PALETTE.accent : PALETTE.muted;
      ctx.fillText(target ? `SCAN ${target.name.toUpperCase()}  [E]` : 'SCAN  [E]', SCAN_BUTTON.x + SCAN_BUTTON.width / 2, SCAN_BUTTON.y + SCAN_BUTTON.height / 2);
    }
    ctx.textAlign = 'left';
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (!banner) return;
    const alpha = banner.t < 2.4 ? 1 : Math.max(0, 1 - (banner.t - 2.4) / 1.1);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = PALETTE.credits;
    ctx.fillText(banner.title, FIELD.width / 2, 66);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(banner.sub, FIELD.width / 2, 104);
    // What was actually found there, under the reward line.
    if (banner.blurb) {
      ctx.font = `italic 600 15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`— ${banner.blurb} —`, FIELD.width / 2, 132);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawFlash(state) {
    if (state.flash <= 0) return;
    const gradient = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 0, FIELD.width / 2, FIELD.height / 2, FIELD.width * 0.7);
    gradient.addColorStop(0, `rgba(255, 240, 200, ${0.28 * state.flash})`);
    gradient.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, best) {
    // A light veil only: the whole Reach stays visible behind the title,
    // with the survey's natural route drawn across it in dashed gold.
    ctx.fillStyle = 'rgba(4, 8, 26, 0.22)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // A dark band behind the title lines, so they read cleanly even where
    // Tessellate sits right behind them (v2's subtitle crossed the planet).
    const veil = ctx.createLinearGradient(0, 0, 0, 180);
    veil.addColorStop(0, 'rgba(4, 8, 26, 0.62)');
    veil.addColorStop(1, 'rgba(4, 8, 26, 0)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, FIELD.width, 180);
    const routeIds = ['meridian', 'hollowchoir', 'emberfall', 'tessellate', 'veilmoth', 'bluehour'];
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.4)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    routeIds.forEach((id, i) => {
      const site = state.sites.find((entry) => entry.id === id);
      if (!site) return;
      const pos = worldToScreen(site.x, site.y);
      if (i === 0) ctx.moveTo(pos.x, pos.y);
      else ctx.lineTo(pos.x, pos.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    routeIds.forEach((id, i) => {
      if (i === 0) return;
      const site = state.sites.find((entry) => entry.id === id);
      if (!site) return;
      const pos = worldToScreen(site.x, site.y);
      ctx.fillStyle = 'rgba(255, 215, 106, 0.85)';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 4, 0, TAU);
      ctx.fill();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `800 54px ${FONT}`;
    ctx.fillStyle = 'rgba(4, 8, 26, 0.65)';
    ctx.fillText('FARLIGHT SURVEY', FIELD.width / 2 + 2, 50);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FARLIGHT SURVEY', FIELD.width / 2, 48);
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('Chart the Vireo Reach aboard the survey ship SS Lumen', FIELD.width / 2, 114);
    if (best > 0) {
      ctx.font = `600 14px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best survey so far: ${best} credits`, FIELD.width / 2, 142);
    }

    // The briefing strip along the bottom; the map stays in view above it.
    drawPanel(90, 548, 1100, 140);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Six sites wait out there — a volcanic world, a ringed giant, a silent derelict, a violet nebula and more.', FIELD.width / 2, 568);
    ctx.fillText('Fuel is precious and the survey window is eight minutes. Scan what you find, mind your tank, bring the Reach home in the log.', FIELD.width / 2, 592);
    ctx.font = `600 13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD / arrows — thrust      Click — set course      E — scan      Shift — boost      P — pause      Dock at Port Meridian to refuel · Ice shards top up the tank · Chase stray signals', FIELD.width / 2, 624);
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.font = `800 19px ${FONT}`;
    ctx.fillStyle = PALETTE.credits;
    ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', FIELD.width / 2, 650);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 8, 26, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 40px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to resume the survey', FIELD.width / 2, FIELD.height / 2 + 24);
    ctx.textAlign = 'left';
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(4, 8, 26, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const panelX = FIELD.width / 2 - 300;
    const panelY = 150;
    drawPanel(panelX, panelY, 600, 400);
    const won = state.over === 'win';
    const title = won ? 'SURVEY COMPLETE' : state.over === 'stranded' ? 'ADRIFT — OUT OF FUEL' : 'WINDOW CLOSED';
    const line = won
      ? 'Six sites charted. The Vireo Reach is on the map — and in the log.'
      : state.over === 'stranded'
        ? 'The tank ran dry far from Port Meridian. The Reach keeps its secrets.'
        : 'The eight minutes ran out before the quota was met.';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `800 38px ${FONT}`;
    ctx.fillStyle = won ? PALETTE.accent : PALETTE.danger;
    ctx.fillText(title, FIELD.width / 2, panelY + 32);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const wrapped = wrapText(ctx, line, 520);
    wrapped.forEach((text, i) => ctx.fillText(text, FIELD.width / 2, panelY + 92 + i * 22));
    const signalsDone = state.anomalies.filter((entry) => entry.taken).length;
    const rows = [
      ['Credits earned', `${state.credits}`],
      ['Sites charted', `${state.charted} / ${QUOTA}`],
      ['Signals resolved', `${signalsDone} / ${state.anomalies.length}`],
      ['Survey grade', won ? (state.grade ?? '—') : '—'],
      ['Time left', formatClock(state.clock)],
      ['Fuel left', `${Math.ceil(state.fuel)}`],
      ['Best survey', `${Math.max(best, state.credits)} credits`],
    ];
    ctx.textAlign = 'left';
    let y = panelY + 138;
    rows.forEach(([label, value]) => {
      ctx.font = `600 15px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(label, panelX + 70, y);
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = 'right';
      ctx.fillText(value, panelX + 530, y);
      ctx.textAlign = 'left';
      y += 28;
    });
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
    ctx.globalAlpha = pulse;
    ctx.font = `800 19px ${FONT}`;
    ctx.fillStyle = PALETTE.credits;
    ctx.textAlign = 'center';
    ctx.fillText('PRESS SPACE TO FLY AGAIN', FIELD.width / 2, panelY + 348);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  // ---- the one call main.js makes ----

  return {
    resize,
    screenToWorld,
    worldToScreen,

    draw(state, screen, best, navWorld) {
      applyTransform();
      updateCamera(state, screen);
      drawSpace(state);
      const overview = screen === SCREEN_TITLE;
      const view = viewWorldRect();
      for (const site of state.sites) {
        const pos = site.kind === 'comet'
          ? { x: 1400 + Math.cos(state.cometAngle) * 760, y: 1200 + Math.sin(state.cometAngle) * 420 }
          : site;
        if (pos.x < view.x - 200 || pos.x > view.x + view.width + 200 || pos.y < view.y - 200 || pos.y > view.y + view.height + 200) continue;
        drawSite(state, site, pos);
      }
      for (const site of state.sites) {
        const pos = site.kind === 'comet'
          ? { x: 1400 + Math.cos(state.cometAngle) * 760, y: 1200 + Math.sin(state.cometAngle) * 420 }
          : site;
        drawSiteLabel(state, site, pos, overview);
      }
      drawShards(state);
      drawAnomalies(state);
      drawParticles(state);
      drawShockwaves(state);
      drawShip(state);
      drawScan(state);
      if (screen === SCREEN_PLAY) drawNavTarget(navWorld);
      drawHud(state, screen);
      drawNextTarget(state, screen);
      drawMinimap(state);
      drawLog(state);
      drawHints();
      drawScanButton(state, screen);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, best);
      drawBanner(state);
      drawFlash(state);
    },
  };
}
