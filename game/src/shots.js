// The screenshot scenes behind ?shot=start|play|harvest|end. Each one plays the
// real rules forward from a fresh world for a fixed number of days, steered by
// a scripted gardener (plant a spread of crops, water everything, pull weeds,
// harvest what is ripe), so the frame is what a real game looks like and the
// same seed always gives the same frame.
import { BEDS, PLOTS_PER_BED, plotRect } from './config.js';
import { EVENT_YEAR, isMature } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A spread of crops across the beds: fast peas up front, slow berries at back. */
const PLANT_PLAN = [
  [0, 0, 0], [0, 1, 1], [0, 2, 2], [0, 3, 0],
  [1, 0, 1], [1, 1, 2], [1, 2, 3], [1, 3, 0],
  [2, 0, 2], [2, 1, 3], [2, 2, 4], [2, 3, 1],
];

/** Tend every bed once: plant the plan where a bed is free, water all crops, clear weeds. */
function tend(world) {
  const state = world.state;
  for (const [bed, plot, seed] of PLANT_PLAN) {
    const target = state.plots[bed * PLOTS_PER_BED + plot];
    if (target.crop < 0 && !target.weed && !target.withered) {
      // Spent soil grows nothing: compost it before planting again.
      if (target.fertility === 0) {
        if (state.compost === 0) world.buyCompost();
        world.applyCompost(bed, plot);
      }
      state.selectedSeed = seed;
      if (state.seeds[seed] === 0) world.buySeed(seed);
      world.plant(bed, plot);
    }
  }
  for (let bed = 0; bed < BEDS; bed += 1) {
    for (let plot = 0; plot < PLOTS_PER_BED; plot += 1) {
      const target = state.plots[bed * PLOTS_PER_BED + plot];
      if (target.weed || target.withered) {
        world.harvestPlot(bed, plot);
        continue;
      }
      if (target.crop < 0) continue;
      if (state.tank < 25) world.refill();
      world.water(bed, plot);
    }
  }
}

/**
 * Harvest every ripe crop, leaving the first `keep` ripe ones standing for the
 * camera (scanned bed by bed, so the ones left are genuinely mature).
 */
function harvestRipe(world, keep) {
  const state = world.state;
  let kept = 0;
  for (let bed = 0; bed < BEDS; bed += 1) {
    for (let plot = 0; plot < PLOTS_PER_BED; plot += 1) {
      const target = state.plots[bed * PLOTS_PER_BED + plot];
      if (target.crop < 0 || !isMature(target)) continue;
      if (kept < keep) {
        kept += 1;
        continue;
      }
      world.harvestPlot(bed, plot);
    }
  }
}

function playDays(world, days) {
  for (let day = 0; day < days; day += 1) {
    tend(world);
    harvestRipe(world, 0);
    // Sell the day's harvest so the seed economy keeps turning: without this
    // the beds sit empty once the starting seeds run out.
    world.sellAll();
    if (world.endDay() & EVENT_YEAR) break;
  }
}

/** Days of tending with no harvesting, so standing crops reach maturity. */
function growDays(world, days) {
  for (let day = 0; day < days; day += 1) {
    tend(world);
    if (world.endDay() & EVENT_YEAR) break;
  }
}

/** Leave the staged garden looking lived-in: a full can and seeds in stock. */
function stockUp(world) {
  const state = world.state;
  world.refill();
  for (let index = 0; index < 5; index += 1) {
    world.buySeed(index);
  }
  state.tool = 'water';
}

/**
 * Set `world` to the named scene and return the screen to draw over it, the
 * best score to show, and where to hold the mouse (so the watering can shows
 * in hand over a bed).
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'play') {
    playDays(world, 7);
    growDays(world, 3);
    harvestRipe(world, 3);
  } else if (name === 'harvest') {
    playDays(world, 13);
    growDays(world, 4);
    tend(world);
    harvestRipe(world, 3);
  } else if (name === 'end') {
    playDays(world, 28);
  } else {
    playDays(world, 5);
    growDays(world, 1);
  }
  if (name === 'end') {
    return { screen: SCREEN_OVER, best: state.earned, mouse: null, tool: 'water' };
  }
  if (name === 'harvest') {
    // One more morning of tending so the harvested beds show fresh seeds
    // beside the ripe crops left standing; the basket stays full, nothing sold.
    tend(world);
    stockUp(world);
    state.tool = 'harvest';
    const rect = plotRect(1, 1);
    return {
      screen: SCREEN_PLAY,
      best: state.earned,
      mouse: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, inside: true },
      tool: 'harvest',
    };
  }
  if (name === 'play') {
    stockUp(world);
    state.tool = 'water';
    state.selectedSeed = 1;
    const rect = plotRect(0, 1);
    return {
      screen: SCREEN_PLAY,
      best: state.earned,
      mouse: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, inside: true },
      tool: 'water',
    };
  }
  stockUp(world);
  state.tool = 'water';
  state.selectedSeed = 1;
  const rect = plotRect(0, 0);
  return {
    screen: SCREEN_TITLE,
    best: 0,
    mouse: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, inside: true },
    tool: 'water',
  };
}
