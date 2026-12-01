// Keyboard and pointer input, plus hit-testing of the canvas UI. Held keys do
// nothing here; one-shot presses are queued as action strings and taken once by
// the loop, so a press between two frames is never lost or counted twice.
import { BEDS, CROPS, PANELS, PLOTS_PER_BED, WELL, plotRect } from './config.js';

const SEED_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);

export function createInput(canvas, toLogical) {
  const mouse = { x: 0, y: 0, inside: false };
  const clicks = [];
  const keys = [];

  function logicalFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return toLogical(event.clientX, event.clientY);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (SEED_KEYS.has(event.code)) keys.push(`seed${Number(event.code.slice(5)) - 1}`);
    else if (event.code === 'KeyQ') keys.push('tool-water');
    else if (event.code === 'KeyE') keys.push('tool-harvest');
    else if (event.code === 'KeyC') keys.push('tool-compost');
    else if (event.code === 'KeyR') keys.push('refill');
    else if (event.code === 'Space' || event.code === 'Enter') keys.push('confirm');
    else if (event.code === 'KeyP' || event.code === 'Escape') keys.push('pause');
    else if (event.code === 'KeyM') keys.push('mute');
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = logicalFromEvent(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = logicalFromEvent(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.inside = true;
    clicks.push(point);
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });
  window.addEventListener('blur', () => {
    mouse.inside = false;
  });

  return {
    mouse,
    /** Clicks since the last call, in logical playfield coordinates. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** Key actions since the last call. */
    takeKeys() {
      return keys.splice(0, keys.length);
    },
  };
}

/**
 * What a logical point hits in the sidebar, garden or top bar: a plot, the
 * well, a tool button, a seed row (or its BUY button), the sell-all button,
 * the compost line, the tank gauge, or the End Day button. Null when it hits
 * nothing clickable. Geometry mirrors the renderer's panels exactly.
 */
export function hitTest(x, y) {
  for (let bed = 0; bed < BEDS; bed += 1) {
    for (let plot = 0; plot < PLOTS_PER_BED; plot += 1) {
      const rect = plotRect(bed, plot);
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
        return { kind: 'plot', bed, plot };
      }
    }
  }
  const wellDx = x - WELL.x;
  const wellDy = y - WELL.y;
  if (wellDx * wellDx + wellDy * wellDy <= (WELL.r + 8) * (WELL.r + 8)) return { kind: 'well' };

  const tools = PANELS.tools;
  const toolNames = ['plant', 'water', 'harvest', 'compost'];
  const bw = (tools.width - 24 - 3 * 8) / 4;
  for (let i = 0; i < toolNames.length; i += 1) {
    const bx = tools.x + 12 + i * (bw + 8);
    const by = tools.y + 26;
    if (x >= bx && x <= bx + bw && y >= by && y <= by + 30) return { kind: 'tool', tool: toolNames[i] };
  }

  const hand = PANELS.hand;
  if (x >= hand.x + 96 && x <= hand.x + 286 && y >= hand.y + 34 && y <= hand.y + 50) {
    return { kind: 'refill' };
  }

  const seeds = PANELS.seeds;
  for (let i = 0; i < CROPS.length; i += 1) {
    const ry = seeds.y + 28 + i * 28;
    if (y >= ry - 2 && y <= ry + 24) {
      if (x >= seeds.x + seeds.width - 56 && x <= seeds.x + seeds.width - 10) {
        return { kind: 'buySeed', index: i };
      }
      if (x >= seeds.x + 6 && x <= seeds.x + seeds.width - 56) return { kind: 'seed', index: i };
    }
  }

  const harvest = PANELS.harvest;
  if (x >= harvest.x + harvest.width - 158 && x <= harvest.x + harvest.width - 12
    && y >= harvest.y + 118 && y <= harvest.y + 144) {
    return { kind: 'sellAll' };
  }
  if (x >= harvest.x + 12 && x <= harvest.x + harvest.width - 170
    && y >= harvest.y + 118 && y <= harvest.y + 146) {
    return { kind: 'buyCompost' };
  }

  const endDay = PANELS.endDay;
  if (x >= endDay.x && x <= endDay.x + endDay.width && y >= endDay.y && y <= endDay.y + endDay.height) {
    return { kind: 'endDay' };
  }
  return null;
}

/** Which plot, if any, a logical point hovers over. */
export function hoverPlot(x, y) {
  for (let bed = 0; bed < BEDS; bed += 1) {
    for (let plot = 0; plot < PLOTS_PER_BED; plot += 1) {
      const rect = plotRect(bed, plot);
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
        return { bed, plot };
      }
    }
  }
  return null;
}
