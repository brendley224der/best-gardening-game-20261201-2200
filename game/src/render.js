// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Flat shapes and canvas text; no images, no network.
import {
  BEDS, CROPS, DAYS_PER_SEASON, FIELD, FONT, GARDEN, GARDEN_BEDS, GARDEN_STRIP,
  MAX_FERTILITY, PALETTE, PANELS, PLOTS_PER_BED, SEASONS, STAGE_NAMES,
  TOP_BAR, TOTAL_DAYS, WELL, WATER_TANK_MAX, plotRect,
} from './config.js';
import { dayInSeason, isInSeason, isMature, seasonOf, sellPriceOf, stageOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SEASON = 'season';
export const SCREEN_OVER = 'over';

const SEASON_SKY = [PALETTE.skySpring, PALETTE.skySummer, PALETTE.skyAutumn, PALETTE.skyWinter];
const SEASON_TAG = ['SPR', 'SUM', 'AUT', 'WIN'];
const TOOL_KEYS = { plant: '1-5', water: 'Q', harvest: 'E', compost: 'C' };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Window (CSS pixel) coordinates to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * (canvas.width / rect.width) - view.x) / view.scale,
      y: ((clientY - rect.top) * (canvas.height / rect.height) - view.y) / view.scale,
    };
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    ctx.font = fonts.get(size);
    ctx.fillStyle = color;
    ctx.textAlign = align ?? 'left';
    ctx.textBaseline = baseline ?? 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align, baseline) {
    if (!fonts.has(-size)) fonts.set(-size, `${size}px ${FONT}`);
    ctx.font = fonts.get(-size);
    ctx.fillStyle = color;
    ctx.textAlign = align ?? 'left';
    ctx.textBaseline = baseline ?? 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function button(x, y, w, h, label, enabled, sub) {
    ctx.fillStyle = enabled ? PALETTE.button : '#9aa08f';
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    if (enabled) {
      ctx.strokeStyle = PALETTE.buttonDark;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    text(label, x + w / 2, y + h / 2 + (sub ? -4 : 7), sub ? 20 : 22, '#ffffff', 'center', 'middle');
    if (sub) plainText(sub, x + w / 2, y + h / 2 + 14, 12, '#e8f3df', 'center', 'middle');
  }

  // ---- Weather glyphs (drawn shapes, never emoji: headless fonts vary) -----

  function drawWeatherGlyph(kind, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'sunny') {
      ctx.fillStyle = '#f2b705';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2b705';
      ctx.lineWidth = size * 0.09;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.55);
        ctx.lineTo(Math.cos(a) * size * 0.75, Math.sin(a) * size * 0.75);
        ctx.stroke();
      }
    } else if (kind === 'cloudy' || kind === 'rainy') {
      ctx.fillStyle = '#8b98a8';
      ctx.beginPath();
      ctx.arc(-size * 0.28, size * 0.08, size * 0.3, 0, Math.PI * 2);
      ctx.arc(size * 0.05, -size * 0.1, size * 0.36, 0, Math.PI * 2);
      ctx.arc(size * 0.32, size * 0.1, size * 0.26, 0, Math.PI * 2);
      ctx.fill();
      if (kind === 'rainy') {
        ctx.strokeStyle = PALETTE.water;
        ctx.lineWidth = size * 0.09;
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(i * size * 0.3, size * 0.42);
          ctx.lineTo(i * size * 0.3 - size * 0.06, size * 0.68);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawFlower(x, y, size, petal, center) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = petal;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * size * 0.55, Math.sin(a) * size * 0.55, size * 0.32, size * 0.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Plants ---------------------------------------------------------------

  function drawLeaves(cx, baseY, size, color, sway, count) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, size * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + sway, baseY - size * 0.7, cx + sway * 1.6, baseY - size);
    ctx.stroke();
    ctx.fillStyle = color;
    for (let i = 0; i < count; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const ly = baseY - size * (0.35 + 0.28 * Math.floor(i / 2));
      ctx.beginPath();
      ctx.ellipse(cx + side * size * 0.22 + sway * 0.5, ly, size * 0.24, size * 0.11, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlant(plot, rect, time) {
    const cx = rect.x + rect.width / 2;
    const baseY = rect.y + rect.height - 26;
    const sway = Math.sin(time * 1.8 + cx * 0.05) * 2.5;
    if (plot.weed) {
      ctx.strokeStyle = PALETTE.weed;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 12, baseY);
        ctx.quadraticCurveTo(cx + i * 16 + sway, baseY - 26, cx + i * 22 + sway * 2, baseY - 44 - Math.abs(i) * -6);
        ctx.stroke();
      }
      plainText('Weed!', cx, rect.y + 16, 12, PALETTE.weed, 'center');
      return;
    }
    if (plot.withered) {
      ctx.strokeStyle = '#8a6b45';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.quadraticCurveTo(cx + 8, baseY - 22, cx - 4, baseY - 38);
      ctx.stroke();
      ctx.fillStyle = '#a8875e';
      ctx.beginPath();
      ctx.ellipse(cx - 12, baseY - 30, 10, 5, -0.7, 0, Math.PI * 2);
      ctx.ellipse(cx + 8, baseY - 22, 9, 4, 0.6, 0, Math.PI * 2);
      ctx.fill();
      plainText('Withered', cx, rect.y + 16, 12, '#8a6b45', 'center');
      return;
    }
    if (plot.crop < 0) return;
    const crop = CROPS[plot.crop];
    const stage = stageOf(plot);
    const s = 34 + stage * 12; // plant size grows with its stage
    if (stage === 0) {
      ctx.fillStyle = '#d9c08a';
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(cx + i * 14, baseY - 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage === 1) {
      drawLeaves(cx, baseY, s * 0.55, crop.leaf, sway, 2);
    } else if (stage === 2) {
      drawLeaves(cx, baseY, s * 0.8, crop.leaf, sway, 4);
    } else if (stage === 3) {
      drawLeaves(cx, baseY, s, crop.leaf, sway, 4);
      ctx.fillStyle = crop.fruit;
      ctx.globalAlpha = 0.75;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(cx + i * 14 + sway * 0.4, baseY - s * 0.85, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      drawLeaves(cx, baseY, s * 1.05, crop.leaf, sway, 5);
      ctx.fillStyle = crop.fruit;
      if (crop.id === 'sunpetal') {
        drawFlower(cx + sway, baseY - s * 1.15, 26, crop.fruit, '#7a4a21');
        drawFlower(cx - 26, baseY - s * 0.8, 16, crop.fruit, '#7a4a21');
      } else if (crop.id === 'dewmelon') {
        ctx.beginPath();
        ctx.ellipse(cx + 18 + sway, baseY - 14, 26, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5da85f';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx - 24, baseY - 10, 14, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (crop.id === 'moonpea') {
        for (let i = -1; i <= 1; i += 1) {
          ctx.save();
          ctx.translate(cx + i * 18 + sway * 0.5, baseY - s * (0.55 + Math.abs(i) * 0.12));
          ctx.rotate(i * 0.5);
          roundRect(ctx, -5, -13, 10, 26, 5);
          ctx.fill();
          ctx.restore();
        }
      } else if (crop.id === 'tomato') {
        const spots = [[-16, -s * 0.7], [10, -s * 0.85], [0, -s * 0.5], [20, -s * 0.55]];
        for (const [dx, dy] of spots) {
          ctx.beginPath();
          ctx.arc(cx + dx + sway * 0.4, baseY + dy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ff8a70';
          ctx.beginPath();
          ctx.arc(cx + dx - 2 + sway * 0.4, baseY + dy - 2, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = crop.fruit;
        }
      } else {
        const spots = [[-18, -s * 0.7], [12, -s * 0.9], [2, -s * 0.55], [24, -s * 0.6], [-6, -s * 0.95]];
        for (const [dx, dy] of spots) {
          ctx.beginPath();
          ctx.arc(cx + dx + sway * 0.4, baseY + dy, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    plainText(STAGE_NAMES[stage], cx, rect.y + 16, 12, PALETTE.ink, 'center');
  }

  function drawWateringCan(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#3f7fb8';
    roundRect(ctx, -16, -12, 34, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#2b5f8a';
    ctx.beginPath();
    ctx.moveTo(18, -6);
    ctx.lineTo(38, -22);
    ctx.lineTo(42, -16);
    ctx.lineTo(22, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2b5f8a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-20, 0, 10, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = '#7cc0e8';
    ctx.beginPath();
    ctx.arc(42, -20, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Panels ----------------------------------------------------------------

  function drawTopBar(state, best) {
    ctx.fillStyle = '#2e4a2a';
    ctx.fillRect(TOP_BAR.x, TOP_BAR.y, TOP_BAR.width, TOP_BAR.height);
    drawFlower(36, 30, 15, '#ffd23e', '#7a4a21');
    text('Sunpetal Garden', 58, 35, 26, '#f7f3e6', 'left', 'middle');
    const season = seasonOf(state.day);
    const middle = state.day >= TOTAL_DAYS
      ? 'Year complete'
      : `${SEASONS[season]}  ·  Day ${dayInSeason(state.day)} of ${DAYS_PER_SEASON}`;
    text(middle, FIELD.width / 2 - 40, 35, 20, '#f7f3e6', 'center', 'middle');
    drawWeatherGlyph(state.weather, FIELD.width / 2 + 118, 28, 26);
    plainText(state.weather === 'sunny' ? 'Sunny' : state.weather === 'cloudy' ? 'Cloudy' : 'Rainy', FIELD.width / 2 + 140, 35, 16, '#f7f3e6', 'left', 'middle');
    ctx.fillStyle = PALETTE.coin;
    ctx.beginPath();
    ctx.arc(FIELD.width - 268, 28, 11, 0, Math.PI * 2);
    ctx.fill();
    text('c', FIELD.width - 268, 29, 14, '#7a4a21', 'center', 'middle');
    text(`${state.coins}`, FIELD.width - 250, 35, 22, '#ffd23e', 'left', 'middle');
    plainText(`Score ${state.earned}   Best ${best}`, FIELD.width - 170, 35, 16, '#f7f3e6', 'left', 'middle');
  }

  function drawGarden(state, ui) {
    ctx.fillStyle = PALETTE.grass;
    roundRect(ctx, GARDEN.x - 6, GARDEN.y - 6, GARDEN.width + 12, GARDEN.height + 12, 14);
    ctx.fill();
    // Garden beds and their plots.
    for (let bed = 0; bed < BEDS; bed += 1) {
      const first = plotRect(bed, 0);
      ctx.fillStyle = PALETTE.bedEdge;
      roundRect(ctx, GARDEN.x, first.bedY, GARDEN.width, first.bedHeight, 10);
      ctx.fill();
      for (let plot = 0; plot < PLOTS_PER_BED; plot += 1) {
        const rect = plotRect(bed, plot);
        const p = state.plots[bed * PLOTS_PER_BED + plot];
        const wet = p.moisture / 100;
        ctx.fillStyle = wet > 0.5 ? '#5d3d24' : wet > 0 ? PALETTE.soil : '#7a5638';
        roundRect(ctx, rect.x, rect.y, rect.width, rect.height, 8);
        ctx.fill();
        ctx.strokeStyle = PALETTE.furrow;
        ctx.lineWidth = 2;
        for (let f = 1; f <= 2; f += 1) {
          const fy = rect.y + (rect.height / 3) * f;
          ctx.beginPath();
          ctx.moveTo(rect.x + 10, fy);
          ctx.lineTo(rect.x + rect.width - 10, fy);
          ctx.stroke();
        }
        // Moisture bar along the plot's foot.
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(rect.x + 8, rect.y + rect.height - 12, rect.width - 16, 5);
        ctx.fillStyle = PALETTE.water;
        ctx.fillRect(rect.x + 8, rect.y + rect.height - 12, (rect.width - 16) * wet, 5);
        // Fertility dots, top-left.
        for (let f = 0; f < MAX_FERTILITY; f += 1) {
          ctx.fillStyle = f < p.fertility ? PALETTE.highlight : 'rgba(0,0,0,0.25)';
          ctx.beginPath();
          ctx.arc(rect.x + 12 + f * 11, rect.y + rect.height - 22, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        drawPlant(p, rect, ui.time);
        if (ui.hover && ui.hover.bed === bed && ui.hover.plot === plot) {
          ctx.strokeStyle = PALETTE.highlight;
          ctx.lineWidth = 3;
          roundRect(ctx, rect.x - 2, rect.y - 2, rect.width + 4, rect.height + 4, 10);
          ctx.stroke();
        }
      }
    }
    // Bottom strip: hints on the left, the well on the right.
    plainText('Click a plot to use the tool in hand  ·  Keys 1-5 seeds, Q water, E harvest, C compost, R refill, Space end day', GARDEN_STRIP.x + 4, GARDEN_STRIP.y + 22, 14, '#e8f3df', 'left', 'middle');
    plainText(state.message, GARDEN_STRIP.x + 4, GARDEN_STRIP.y + 44, 14, '#ffd23e', 'left', 'middle');
    ctx.fillStyle = '#8d8d8d';
    ctx.beginPath();
    ctx.arc(WELL.x, WELL.y, WELL.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.arc(WELL.x, WELL.y, WELL.r - 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a7ba6';
    ctx.beginPath();
    ctx.ellipse(WELL.x, WELL.y + 2, WELL.r - 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    plainText('Well', WELL.x, WELL.y + WELL.r + 12, 12, '#e8f3df', 'center', 'middle');
  }

  function drawTools(state, ui) {
    const p = PANELS.tools;
    panel(p.x, p.y, p.width, p.height);
    text('Tools', p.x + 12, p.y + 20, 14, PALETTE.muted, 'left', 'middle');
    const names = ['plant', 'water', 'harvest', 'compost'];
    const bw = (p.width - 24 - 3 * 8) / 4;
    names.forEach((name, i) => {
      const bx = p.x + 12 + i * (bw + 8);
      const by = p.y + 26;
      const selected = state.tool === name;
      ctx.fillStyle = selected ? PALETTE.button : '#ffffff';
      roundRect(ctx, bx, by, bw, 30, 7);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.highlight;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.strokeStyle = PALETTE.panelEdge;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      const label = name === 'plant' ? 'Plant' : name === 'water' ? 'Water' : name === 'harvest' ? 'Harvest' : 'Compost';
      text(label, bx + bw / 2, by + 11, 14, selected ? '#ffffff' : PALETTE.ink, 'center', 'middle');
      plainText(TOOL_KEYS[name], bx + bw / 2, by + 24, 10, selected ? '#e8f3df' : PALETTE.muted, 'center', 'middle');
    });
  }

  function drawHand(state) {
    const p = PANELS.hand;
    panel(p.x, p.y, p.width, p.height);
    const inHand = state.tool === 'plant'
      ? `${CROPS[state.selectedSeed].name} seeds ×${state.seeds[state.selectedSeed]}`
      : state.tool === 'water' ? 'Watering can' : state.tool === 'harvest' ? 'Harvest basket' : 'Compost';
    text(`In hand: ${inHand}`, p.x + 12, p.y + 20, 16, PALETTE.ink, 'left', 'middle');
    if (state.tool === 'water') drawWateringCan(p.x + p.width - 40, p.y + 20, 0.8);
    // Tank gauge; click it (or press R) to refill at the well.
    plainText('Water tank', p.x + 12, p.y + 44, 13, PALETTE.muted, 'left', 'middle');
    ctx.fillStyle = '#dfe6d2';
    roundRect(ctx, p.x + 96, p.y + 34, 190, 16, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.water;
    roundRect(ctx, p.x + 96, p.y + 34, 190 * (state.tank / WATER_TANK_MAX), 16, 8);
    ctx.fill();
    plainText(`${state.tank}/${WATER_TANK_MAX}`, p.x + 296, p.y + 44, 13, PALETTE.ink, 'left', 'middle');
  }

  function drawSeeds(state) {
    const p = PANELS.seeds;
    panel(p.x, p.y, p.width, p.height);
    text('Seeds — click a row to plant it, BUY for one more', p.x + 12, p.y + 20, 14, PALETTE.muted, 'left', 'middle');
    CROPS.forEach((crop, i) => {
      const ry = p.y + 28 + i * 28;
      const selected = state.tool === 'plant' && state.selectedSeed === i;
      if (selected) {
        ctx.fillStyle = '#e3f0d4';
        roundRect(ctx, p.x + 6, ry - 2, p.width - 12, 26, 6);
        ctx.fill();
      }
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(p.x + 20, ry + 11, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${crop.name} ×${state.seeds[i]}`, p.x + 34, ry + 11, 15, PALETTE.ink, 'left', 'middle');
      const inSeason = isInSeason(i, seasonOf(state.day));
      plainText(`${crop.growDays}d · ${SEASON_TAG[crop.season]}${inSeason ? ' ★' : ''}`, p.x + 196, ry + 11, 12, inSeason ? '#2b7a2e' : PALETTE.muted, 'left', 'middle');
      const canBuy = state.coins >= crop.seedCost;
      ctx.fillStyle = canBuy ? PALETTE.button : '#9aa08f';
      roundRect(ctx, p.x + p.width - 56, ry, 46, 22, 6);
      ctx.fill();
      plainText(`BUY ${crop.seedCost}c`, p.x + p.width - 33, ry + 11, 11, '#ffffff', 'center', 'middle');
    });
  }

  function drawHarvest(state) {
    const p = PANELS.harvest;
    panel(p.x, p.y, p.width, p.height);
    text('Harvest — ripe crops wait here until you sell them', p.x + 12, p.y + 20, 14, PALETTE.muted, 'left', 'middle');
    const season = seasonOf(state.day);
    let total = 0;
    CROPS.forEach((crop, i) => {
      const ry = p.y + 28 + i * 20;
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(p.x + 20, ry + 8, 6, 0, Math.PI * 2);
      ctx.fill();
      plainText(crop.name, p.x + 34, ry + 8, 13, PALETTE.ink, 'left', 'middle');
      plainText(`×${state.harvest[i]}`, p.x + 150, ry + 8, 13, PALETTE.ink, 'left', 'middle');
      const price = sellPriceOf(i, season);
      plainText(`sells ${price}c${isInSeason(i, season) ? ' ★ in season' : ''}`, p.x + 190, ry + 8, 12, isInSeason(i, season) ? '#2b7a2e' : PALETTE.muted, 'left', 'middle');
      total += state.harvest[i] * price;
    });
    plainText(`Compost ×${state.compost} · buy 4c`, p.x + 12, p.y + 132, 13, PALETTE.ink, 'left', 'middle');
    button(p.x + p.width - 158, p.y + 118, 146, 26, total > 0 ? `Sell all (${total}c)` : 'Sell all', total > 0, null);
  }

  function drawCalendar(state) {
    const p = PANELS.calendar;
    panel(p.x, p.y, p.width, p.height);
    text('Season calendar', p.x + 12, p.y + 18, 14, PALETTE.muted, 'left', 'middle');
    const cell = 17;
    const gap = 5;
    const rowH = 20;
    SEASONS.forEach((name, s) => {
      const ry = p.y + 26 + s * rowH;
      plainText(name, p.x + 12, ry + 8, 12, s === seasonOf(state.day) ? PALETTE.ink : PALETTE.muted, 'left', 'middle');
      for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
        const cx = p.x + 78 + d * (cell + gap);
        const absolute = s * DAYS_PER_SEASON + d;
        const isCurrent = absolute === state.day;
        const isPast = absolute < state.day;
        ctx.fillStyle = isCurrent ? PALETTE.highlight : isPast ? '#8fbf7f' : '#ffffff';
        roundRect(ctx, cx, ry, cell, cell, 4);
        ctx.fill();
        ctx.strokeStyle = isCurrent ? '#b8860b' : PALETTE.panelEdge;
        ctx.lineWidth = isCurrent ? 2 : 1;
        ctx.stroke();
        if (isCurrent) {
          text('•', cx + cell / 2, ry + cell / 2 + 1, 16, '#7a4a21', 'center', 'middle');
        }
      }
    });
  }

  function drawSidebar(state, ui) {
    drawTools(state, ui);
    drawHand(state);
    drawSeeds(state);
    drawHarvest(state);
    drawCalendar(state);
    const p = PANELS.endDay;
    button(p.x, p.y, p.width, p.height, 'End Day  →', true, 'Space · crops grow overnight');
  }

  function drawPanelBox(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = 'rgba(20, 28, 18, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = accent ?? PALETTE.button;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(title, FIELD.width / 2, y + 62, 40, PALETTE.ink, 'center', 'middle');
    lines.forEach((line, i) => {
      plainText(line, FIELD.width / 2, y + 118 + i * 32, 18, PALETTE.muted, 'center', 'middle');
    });
    text(prompt, FIELD.width / 2, y + height - 34, 20, PALETTE.buttonDark, 'center', 'middle');
  }

  function drawTitle(state, best) {
    const lines = [
      'Plant seeds, water them, and harvest before the year ends.',
      'Crops pay best in their own season — check the calendar.',
      'Rain waters every bed for free. Weeds block empty beds: pull them.',
      `Best score: ${best}`,
    ];
    drawPanelBox('Sunpetal Garden', lines, 'Click or press Space to start', PALETTE.highlight);
  }

  function drawSeason(state) {
    const season = seasonOf(state.day);
    const r = state.report;
    const lines = [
      `${SEASONS[season]} has arrived — Day ${dayInSeason(state.day)} of ${DAYS_PER_SEASON}.`,
      `${r.grown} crop${r.grown === 1 ? '' : 's'} grew a stage overnight.`,
      r.withered > 0 ? `${r.withered} plant${r.withered === 1 ? '' : 's'} withered from thirst — clear them for compost.` : 'Nothing withered. The garden is thirsty for more.',
      r.weeds > 0 ? `${r.weeds} weed${r.weeds === 1 ? '' : 's'} sprouted on empty beds.` : 'No weeds sprouted.',
    ];
    drawPanelBox(`${SEASONS[season]} begins`, lines, 'Click to keep gardening', null);
  }

  function drawOver(state, best) {
    const stars = [150, 300, 500].filter((t) => state.earned >= t).length;
    const lines = [
      `Coins earned: ${state.earned}   ·   Harvests: ${state.harvestedCount}`,
      `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${stars === 3 ? 'A legendary garden!' : stars === 2 ? 'A fine harvest!' : stars === 1 ? 'A good first year.' : 'The soil will be kinder next year.'}`,
      `Best score: ${best}`,
    ];
    drawPanelBox('The year is over!', lines, 'Press Space to plant again', PALETTE.highlight);
  }

  function drawPaused() {
    drawPanelBox('Paused', ['The garden waits for you.'], 'Press P to resume', null);
  }

  function drawParticles(ui) {
    for (const p of ui.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of ui.floats) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = alpha;
      text(f.text, f.x, f.y, 18, f.color, 'center', 'middle');
    }
    ctx.globalAlpha = 1;
  }

  /** Paint one frame: the field, the HUD, then a panel for the screen. */
  function draw(state, screen, best, ui) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const season = seasonOf(state.day);
    ctx.fillStyle = SEASON_SKY[season];
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawTopBar(state, best);
    drawGarden(state, ui);
    drawSidebar(state, ui);
    drawParticles(ui);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_SEASON) drawSeason(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    // The watering can in hand follows the mouse over the garden.
    if (screen === SCREEN_PLAY && state.tool === 'water' && ui.mouse.inside) {
      drawWateringCan(ui.mouse.x + 26, ui.mouse.y - 6, 1);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, view };
}
