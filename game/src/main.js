// Boot and the one loop: input is read every frame, the animation advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, season summary and year-end.
//
// ?seed=N fixes the weather and weed pattern. ?shot=start|play|harvest|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, plotRect } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BUY, EVENT_CLEAR, EVENT_COMPOST, EVENT_ERROR, EVENT_HARVEST, EVENT_PLANT,
  EVENT_REFILL, EVENT_SEASON, EVENT_SELL, EVENT_WATER, EVENT_YEAR,
  createWorld,
} from './world.js';
import { createAudio } from './audio.js';
import { createInput, hitTest, hoverPlot } from './input.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SEASON, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best score lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = {
    mouse: scene.mouse ?? { x: 0, y: 0, inside: false },
    hover: null,
    particles: [],
    floats: [],
    time: 1.2,
    muted: true,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
  // A handle for the headless play-test: the live world and the staged screen.
  window.__game = { world, screen: scene.screen };
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  const ui = {
    mouse: input.mouse, hover: null, particles: [], floats: [], time: 0, muted: false,
  };
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.5 + Math.random() * 0.7);
      ui.particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 30,
        life: 0.7, maxLife: 0.7, color, size: 3 + Math.random() * 3,
      });
    }
  }

  function floatText(x, y, textValue, color) {
    ui.floats.push({ x, y, text: textValue, life: 1.2, maxLife: 1.2, color });
  }

  function playSound(events) {
    if (events & EVENT_ERROR) audio.play('error');
    else if (events & EVENT_HARVEST) audio.play('harvest');
    else if (events & EVENT_SELL) audio.play('coin');
    else if (events & EVENT_BUY) audio.play('buy');
    else if (events & EVENT_PLANT) audio.play('plant');
    else if (events & EVENT_WATER) audio.play('water');
    else if (events & EVENT_COMPOST) audio.play('plant');
    else if (events & EVENT_CLEAR) audio.play('clear');
    else if (events & EVENT_REFILL) audio.play('water');
    else if (events & EVENT_SEASON) audio.play('season');
    else if (events & EVENT_YEAR) audio.play('season');
  }

  function startGame() {
    world.reset();
    ui.particles.length = 0;
    ui.floats.length = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant seeds, water them, and harvest before the year ends.');
  }

  function endYear() {
    screen = SCREEN_OVER;
    if (world.state.earned > best) {
      best = world.state.earned;
      saveBest(best);
    }
    announce(`The year is over. Coins earned ${world.state.earned}. Best ${best}.`);
  }

  /** End the day and move to the screen the new day calls for. */
  function endDay() {
    const events = world.endDay();
    audio.play('day');
    playSound(events);
    if (events & EVENT_YEAR) endYear();
    else if (events & EVENT_SEASON) {
      screen = SCREEN_SEASON;
      announce(world.state.message);
    } else {
      announce(world.state.message);
    }
  }

  function clickPlot(hit) {
    const events = world.applyTool(hit.bed, hit.plot);
    playSound(events);
    const rect = plotRect(hit.bed, hit.plot);
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    if (events & EVENT_WATER) burst(cx, cy, '#4aa8dd', 10, 90);
    else if (events & EVENT_HARVEST) burst(cx, cy, '#ffd23e', 12, 110);
    else if (events & EVENT_PLANT) burst(cx, cy + 20, '#7dc383', 8, 60);
    announce(world.state.message);
  }

  function handleClick(point) {
    if (screen === SCREEN_TITLE) { startGame(); return; }
    if (screen === SCREEN_OVER) { startGame(); return; }
    if (screen === SCREEN_SEASON) { screen = SCREEN_PLAY; return; }
    if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; return; }
    const hit = hitTest(point.x, point.y);
    if (hit === null) return;
    if (hit.kind === 'plot') { clickPlot(hit); return; }
    if (hit.kind === 'well' || hit.kind === 'refill') {
      playSound(world.refill());
      announce(world.state.message);
      return;
    }
    if (hit.kind === 'tool') {
      world.state.tool = hit.tool;
      audio.play('click');
      announce(`Tool: ${hit.tool}.`);
      return;
    }
    if (hit.kind === 'seed') {
      world.state.tool = 'plant';
      world.state.selectedSeed = hit.index;
      audio.play('click');
      return;
    }
    if (hit.kind === 'buySeed') {
      playSound(world.buySeed(hit.index));
      announce(world.state.message);
      return;
    }
    if (hit.kind === 'buyCompost') {
      playSound(world.buyCompost());
      announce(world.state.message);
      return;
    }
    if (hit.kind === 'sellAll') {
      const before = world.state.coins;
      const events = world.sellAll();
      playSound(events);
      if (events & EVENT_SELL) {
        floatText(1080, 470, `+${world.state.coins - before}c`, '#2b7a2e');
        burst(1080, 470, '#ffd23e', 10, 90);
      }
      announce(world.state.message);
      return;
    }
    if (hit.kind === 'endDay') endDay();
  }

  function handleKeys() {
    for (const key of input.takeKeys()) {
      if (key === 'mute') {
        ui.muted = audio.toggleMute();
        announce(ui.muted ? 'Sound off.' : 'Sound on.');
        continue;
      }
      if (key === 'pause') {
        if (screen === SCREEN_PLAY) {
          screen = SCREEN_PAUSED;
          announce('Paused.');
        } else if (screen === SCREEN_PAUSED) {
          screen = SCREEN_PLAY;
          announce('Playing.');
        }
        continue;
      }
      if (key === 'confirm') {
        if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
        else if (screen === SCREEN_SEASON) screen = SCREEN_PLAY;
        else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
        else if (screen === SCREEN_PLAY) endDay();
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      if (key.startsWith('seed')) {
        world.state.tool = 'plant';
        world.state.selectedSeed = Number(key.slice(4));
      } else if (key === 'tool-water') world.state.tool = 'water';
      else if (key === 'tool-harvest') world.state.tool = 'harvest';
      else if (key === 'tool-compost') world.state.tool = 'compost';
      else if (key === 'refill') {
        playSound(world.refill());
        announce(world.state.message);
      }
    }
  }

  function step(dt) {
    ui.time += dt;
    for (let i = ui.particles.length - 1; i >= 0; i -= 1) {
      const p = ui.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      if (p.life <= 0) ui.particles.splice(i, 1);
    }
    for (let i = ui.floats.length - 1; i >= 0; i -= 1) {
      const f = ui.floats[i];
      f.life -= dt;
      f.y -= 28 * dt;
      if (f.life <= 0) ui.floats.splice(i, 1);
    }
    if (ui.mouse.inside) ui.hover = hoverPlot(ui.mouse.x, ui.mouse.y);
    else ui.hover = null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleKeys();
    for (const click of input.takeClicks()) handleClick(click);
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
    }
    renderer.draw(world.state, screen, best, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunpetal Garden. Press Space or click to start.');
  // A handle for the headless play-test: the live world and current screen.
  window.__game = { world, get screen() { return screen; } };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
