// The garden's rules and state, with no drawing and no browser in it: plots,
// crops, water, soil, seasons, weather, seeds and harvests. Actions return what
// happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens. Nothing here allocates after
// createWorld returns, except the small per-day report object.
import {
  BEDS, COMPOST_COST, CROPS, DAYS_PER_SEASON, MAX_FERTILITY, MOISTURE_PER_DAY,
  MOISTURE_PER_POUR, PLOTS_PER_BED, SEASONS, START_COINS, TOTAL_DAYS,
  WATER_PER_POUR, WATER_TANK_MAX, WEATHER,
} from './config.js';

export const EVENT_PLANT = 1;
export const EVENT_WATER = 2;
export const EVENT_HARVEST = 4;
export const EVENT_SELL = 8;
export const EVENT_DAY = 16;
export const EVENT_SEASON = 32;
export const EVENT_YEAR = 64;
export const EVENT_ERROR = 128;
export const EVENT_WEED = 256;
export const EVENT_WITHER = 512;
export const EVENT_BUY = 1024;
export const EVENT_COMPOST = 2048;
export const EVENT_REFILL = 4096;
export const EVENT_CLEAR = 8192;

function makePlot() {
  return {
    crop: -1, progress: 0, moisture: 40, fertility: 2,
    weed: false, withered: false, dryDays: 0, fallowDays: 0,
  };
}

/** The season index (0..3) of an absolute day (0..27). */
export function seasonOf(day) {
  return Math.min(SEASONS.length - 1, Math.floor(day / DAYS_PER_SEASON));
}

/** The day number inside its season, 1-based. */
export function dayInSeason(day) {
  return (day % DAYS_PER_SEASON) + 1;
}

/** True when this crop is in its favourite season right now. */
export function isInSeason(cropIndex, season) {
  return CROPS[cropIndex].season === season;
}

/** What one harvested unit sells for today (in-season crops pay +50%). */
export function sellPriceOf(cropIndex, season) {
  const base = CROPS[cropIndex].sellPrice;
  return isInSeason(cropIndex, season) ? Math.round(base * 1.5) : base;
}

/** Growth stage 0..4 of a plot, or -1 when nothing is planted. */
export function stageOf(plot) {
  if (plot.crop < 0) return -1;
  const crop = CROPS[plot.crop];
  return Math.min(4, Math.floor((plot.progress / crop.growDays) * 4));
}

export function isMature(plot) {
  return plot.crop >= 0 && plot.progress >= CROPS[plot.crop].growDays;
}

function rollWeather(random) {
  const roll = random();
  let acc = 0;
  for (const w of WEATHER) {
    acc += w.chance;
    if (roll < acc) return w.id;
  }
  return 'sunny';
}

export function createWorld(random) {
  const plots = [];
  for (let index = 0; index < BEDS * PLOTS_PER_BED; index += 1) plots.push(makePlot());

  const state = {
    plots,
    seeds: [3, 2, 1, 0, 0],
    harvest: [0, 0, 0, 0, 0],
    compost: 1,
    coins: START_COINS,
    earned: 0,
    harvestedCount: 0,
    day: 0,
    weather: 'sunny',
    tank: WATER_TANK_MAX,
    tool: 'plant',
    selectedSeed: 0,
    // What the last day cost or gave the garden; shown on the season summary.
    report: { sold: 0, withered: 0, weeds: 0, grown: 0 },
    message: 'Welcome to Sunpetal Garden!',
  };

  function plotAt(bed, plot) {
    return plots[bed * PLOTS_PER_BED + plot];
  }

  function reset() {
    for (const plot of plots) {
      plot.crop = -1;
      plot.progress = 0;
      plot.moisture = 40;
      plot.fertility = 2;
      plot.weed = false;
      plot.withered = false;
      plot.dryDays = 0;
      plot.fallowDays = 0;
    }
    state.seeds = [3, 2, 1, 0, 0];
    state.harvest = [0, 0, 0, 0, 0];
    state.compost = 1;
    state.coins = START_COINS;
    state.earned = 0;
    state.harvestedCount = 0;
    state.day = 0;
    state.weather = rollWeather(random);
    state.tank = WATER_TANK_MAX;
    state.tool = 'plant';
    state.selectedSeed = 0;
    state.report = { sold: 0, withered: 0, weeds: 0, grown: 0 };
    state.message = 'Welcome to Sunpetal Garden!';
  }

  function plant(bed, plot) {
    const target = plotAt(bed, plot);
    const seed = state.selectedSeed;
    if (target.weed) {
      state.message = 'Pull the weed first (Harvest tool).';
      return EVENT_ERROR;
    }
    if (target.withered) {
      state.message = 'Clear the withered plant first (Harvest tool).';
      return EVENT_ERROR;
    }
    if (target.crop >= 0) {
      state.message = 'Something already grows here.';
      return EVENT_ERROR;
    }
    if (state.seeds[seed] <= 0) {
      state.message = `No ${CROPS[seed].name} seeds left — buy more below.`;
      return EVENT_ERROR;
    }
    state.seeds[seed] -= 1;
    target.crop = seed;
    target.progress = 0;
    target.dryDays = 0;
    target.fallowDays = 0;
    state.message = `Planted ${CROPS[seed].name}. Keep it watered!`;
    return EVENT_PLANT;
  }

  function water(bed, plot) {
    const target = plotAt(bed, plot);
    if (state.tank < WATER_PER_POUR) {
      state.message = 'The can is empty — click the well or press R to refill.';
      return EVENT_ERROR;
    }
    if (target.crop < 0 && !target.weed) {
      state.message = 'Nothing planted here to water.';
      return EVENT_ERROR;
    }
    state.tank -= WATER_PER_POUR;
    target.moisture = Math.min(100, target.moisture + MOISTURE_PER_POUR);
    target.dryDays = 0;
    state.message = 'Watered. The soil drinks it in.';
    return EVENT_WATER;
  }

  function harvestPlot(bed, plot) {
    const target = plotAt(bed, plot);
    if (target.weed) {
      target.weed = false;
      target.fallowDays = 0;
      state.message = 'Weed pulled. The bed is clear again.';
      return EVENT_CLEAR;
    }
    if (target.withered) {
      target.withered = false;
      target.crop = -1;
      target.progress = 0;
      state.compost += 1;
      state.message = 'Cleared the withered plant — composted it (+1 compost).';
      return EVENT_CLEAR;
    }
    if (target.crop < 0) {
      state.message = 'Nothing to harvest here.';
      return EVENT_ERROR;
    }
    if (!isMature(target)) {
      state.message = `${CROPS[target.crop].name} is still ${['a seed', 'a sprout', 'leafy', 'budding'][stageOf(target)]} — not ripe yet.`;
      return EVENT_ERROR;
    }
    const crop = target.crop;
    state.harvest[crop] += 1;
    state.harvestedCount += 1;
    target.crop = -1;
    target.progress = 0;
    target.fertility = Math.max(0, target.fertility - 1);
    target.fallowDays = 0;
    state.message = `Harvested ${CROPS[crop].name}! Sell it in the harvest panel.`;
    return EVENT_HARVEST;
  }

  function applyCompost(bed, plot) {
    const target = plotAt(bed, plot);
    if (state.compost <= 0) {
      state.message = 'No compost left — clear withered plants or buy some.';
      return EVENT_ERROR;
    }
    if (target.fertility >= MAX_FERTILITY) {
      state.message = 'This soil is already at its richest.';
      return EVENT_ERROR;
    }
    state.compost -= 1;
    target.fertility += 1;
    state.message = 'Compost worked into the soil. Rich earth!';
    return EVENT_COMPOST;
  }

  function buySeed(index) {
    const crop = CROPS[index];
    if (state.coins < crop.seedCost) {
      state.message = `Not enough coins for ${crop.name} seeds (${crop.seedCost}c).`;
      return EVENT_ERROR;
    }
    state.coins -= crop.seedCost;
    state.seeds[index] += 1;
    state.message = `Bought 1 ${crop.name} seed.`;
    return EVENT_BUY;
  }

  function buyCompost() {
    if (state.coins < COMPOST_COST) {
      state.message = `Compost costs ${COMPOST_COST} coins.`;
      return EVENT_ERROR;
    }
    state.coins -= COMPOST_COST;
    state.compost += 1;
    state.message = 'Bought 1 compost.';
    return EVENT_BUY;
  }

  function sellAll() {
    const season = seasonOf(state.day);
    let total = 0;
    for (let index = 0; index < CROPS.length; index += 1) {
      total += state.harvest[index] * sellPriceOf(index, season);
      state.harvest[index] = 0;
    }
    if (total <= 0) {
      state.message = 'Nothing harvested to sell yet.';
      return EVENT_ERROR;
    }
    state.coins += total;
    state.earned += total;
    state.report.sold += total;
    state.message = `Sold the harvest for ${total} coins!`;
    return EVENT_SELL;
  }

  function refill() {
    if (state.tank >= WATER_TANK_MAX) {
      state.message = 'The can is already full.';
      return EVENT_ERROR;
    }
    state.tank = WATER_TANK_MAX;
    state.message = 'Can refilled at the well.';
    return EVENT_REFILL;
  }

  /** Apply the tool the player currently holds to a plot. */
  function applyTool(bed, plot) {
    if (state.tool === 'plant') return plant(bed, plot);
    if (state.tool === 'water') return water(bed, plot);
    if (state.tool === 'harvest') return harvestPlot(bed, plot);
    return applyCompost(bed, plot);
  }

  /**
   * End the day: crops grow where the soil is wet, water dries, weeds sprout,
   * and the calendar moves on. Returns EVENT_DAY, plus EVENT_SEASON when the
   * season turns and EVENT_YEAR when the year is over.
   */
  function endDay() {
    const season = seasonOf(state.day);
    const rainy = state.weather === 'rainy';
    let events = EVENT_DAY;
    let withered = 0;
    let weeds = 0;
    let grown = 0;
    for (const plot of plots) {
      if (plot.weed || plot.withered) {
        if (plot.withered) {
          // A withered plant keeps the bed occupied; nothing else changes.
        }
        continue;
      }
      if (plot.crop >= 0) {
        const crop = CROPS[plot.crop];
        const wet = rainy || plot.moisture > 0;
        if (!wet) {
          plot.dryDays += 1;
          if (plot.dryDays >= 2) {
            plot.withered = true;
            withered += 1;
          }
        } else {
          plot.dryDays = 0;
          let gain = plot.fertility === 0 ? 0 : 1;
          if (isInSeason(plot.crop, season)) gain += 1;
          if (season === 3 && crop.season !== 3) gain *= 0.5;
          const before = stageOf(plot);
          plot.progress = Math.min(crop.growDays, plot.progress + gain);
          if (stageOf(plot) !== before) grown += 1;
        }
        plot.moisture = rainy ? 100 : Math.max(0, plot.moisture - MOISTURE_PER_DAY);
      } else {
        // A fallow bed rests: each empty day restores one fertility.
        plot.fallowDays += 1;
        plot.fertility = Math.min(MAX_FERTILITY, plot.fertility + 1);
        if (random() < 0.18) {
          plot.weed = true;
          weeds += 1;
        }
      }
    }
    state.report = { sold: 0, withered, weeds, grown };
    state.day += 1;
    if (state.day >= TOTAL_DAYS) {
      state.message = 'The year is over — see how your garden did!';
      return events | EVENT_YEAR;
    }
    const nextSeason = seasonOf(state.day);
    state.weather = rollWeather(random);
    if (nextSeason !== season) {
      state.message = `${SEASONS[nextSeason]} has arrived. ${rainy ? 'Rain watered every bed!' : 'A new season begins.'}`;
      return events | EVENT_SEASON;
    }
    state.message = rainy
      ? 'Rain fell overnight — every bed is soaked.'
      : `Day ${dayInSeason(state.day)} of ${SEASONS[nextSeason]}. The garden waits.`;
    return events;
  }

  reset();
  return {
    state, reset, plant, water, harvestPlot, applyCompost, buySeed, buyCompost,
    sellAll, refill, applyTool, endDay, plotAt,
  };
}
