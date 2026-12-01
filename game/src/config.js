// Sunpetal Garden: every tuning number, colour and layout rect in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

// The garden year: four seasons, seven days each. After Winter day 7 the year
// ends and the final score is shown.
export const DAYS_PER_SEASON = 7;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const TOTAL_DAYS = DAYS_PER_SEASON * SEASONS.length;

export const START_COINS = 20;
export const WATER_TANK_MAX = 100;
export const WATER_PER_POUR = 25;
export const MOISTURE_PER_POUR = 50;
export const MOISTURE_PER_DAY = 25;
export const COMPOST_COST = 4;
export const MAX_FERTILITY = 3;

/** One crop: its price, payoff, schedule and the season that rewards it. */
export const CROPS = [
  {
    id: 'moonpea', name: 'Moonpea', seedCost: 2, sellPrice: 6, growDays: 2,
    season: 0, leaf: '#7dc383', fruit: '#b8e986', blurb: 'Fast and thrifty',
  },
  {
    id: 'sunpetal', name: 'Sunpetal', seedCost: 5, sellPrice: 13, growDays: 3,
    season: 1, leaf: '#5da85f', fruit: '#ffd23e', blurb: 'Summer gold',
  },
  {
    id: 'tomato', name: 'Ember Tomato', seedCost: 8, sellPrice: 21, growDays: 4,
    season: 1, leaf: '#4e9a51', fruit: '#e5533d', blurb: 'Slow, rich harvest',
  },
  {
    id: 'dewmelon', name: 'Dewmelon', seedCost: 13, sellPrice: 34, growDays: 5,
    season: 2, leaf: '#3f8f5f', fruit: '#7bc96f', blurb: 'Autumn heavyweight',
  },
  {
    id: 'frostberry', name: 'Frostberry', seedCost: 18, sellPrice: 48, growDays: 6,
    season: 3, leaf: '#5b7fa6', fruit: '#7aa7e8', blurb: 'Loves the cold',
  },
];

/** Growth stages 0..4: seed, sprout, leafy, budding, mature. */
export const STAGE_NAMES = ['Seed', 'Sprout', 'Leafy', 'Budding', 'Mature'];

export const WEATHER = [
  { id: 'sunny', name: 'Sunny', chance: 0.55 },
  { id: 'cloudy', name: 'Cloudy', chance: 0.25 },
  { id: 'rainy', name: 'Rainy', chance: 0.2 },
];

export const TOOLS = {
  plant: 'plant',
  water: 'water',
  harvest: 'harvest',
  compost: 'compost',
};

export const TOOL_LABELS = {
  plant: 'Plant',
  water: 'Water',
  harvest: 'Harvest',
  compost: 'Compost',
};

// ---- Layout (logical 1280x720 coordinates) ---------------------------------

export const TOP_BAR = { x: 0, y: 0, width: 1280, height: 56 };
export const GARDEN = { x: 16, y: 72, width: 864, height: 632 };
/** The beds live in the top of the garden; the strip below holds the well. */
export const GARDEN_BEDS = { x: 16, y: 72, width: 864, height: 568 };
export const GARDEN_STRIP = { x: 16, y: 648, width: 864, height: 56 };
export const SIDEBAR = { x: 896, y: 72, width: 368, height: 632 };

export const BEDS = 3;
export const PLOTS_PER_BED = 4;

/** The rect of one garden plot, in logical coordinates. */
export function plotRect(bed, plot) {
  const bedGap = 14;
  const bedHeight = (GARDEN_BEDS.height - bedGap * (BEDS - 1)) / BEDS;
  const bedY = GARDEN_BEDS.y + bed * (bedHeight + bedGap);
  const plotGap = 12;
  const plotWidth = (GARDEN_BEDS.width - plotGap * (PLOTS_PER_BED - 1)) / PLOTS_PER_BED;
  const plotHeight = bedHeight - 26;
  return {
    x: GARDEN_BEDS.x + plot * (plotWidth + plotGap),
    y: bedY + 22,
    width: plotWidth,
    height: plotHeight,
    bedY,
    bedHeight,
  };
}

/** The well the player clicks (or presses R) to refill the watering can. */
export const WELL = { x: GARDEN_STRIP.x + GARDEN_STRIP.width - 46, y: GARDEN_STRIP.y + 28, r: 24 };

/** Sidebar panels, top to bottom. */
export const PANELS = {
  tools: { x: SIDEBAR.x, y: SIDEBAR.y, width: SIDEBAR.width, height: 64 },
  hand: { x: SIDEBAR.x, y: SIDEBAR.y + 72, width: SIDEBAR.width, height: 58 },
  seeds: { x: SIDEBAR.x, y: SIDEBAR.y + 138, width: SIDEBAR.width, height: 168 },
  harvest: { x: SIDEBAR.x, y: SIDEBAR.y + 314, width: SIDEBAR.width, height: 148 },
  calendar: { x: SIDEBAR.x, y: SIDEBAR.y + 470, width: SIDEBAR.width, height: 104 },
  endDay: { x: SIDEBAR.x, y: SIDEBAR.y + 582, width: SIDEBAR.width, height: 50 },
};

export const PALETTE = {
  backdrop: '#20291f',
  skySpring: '#bfe3c0',
  skySummer: '#ffe9a8',
  skyAutumn: '#f2c98f',
  skyWinter: '#cdd9e8',
  soil: '#6b4a2f',
  soilDark: '#54371f',
  furrow: '#7d5a38',
  bedEdge: '#4a6b3a',
  grass: '#79a85b',
  panel: '#f7f3e6',
  panelEdge: '#d8cfae',
  ink: '#2e3a26',
  muted: '#6f7a63',
  coin: '#e8a91c',
  water: '#4aa8dd',
  waterDark: '#2b7fb8',
  button: '#5da85f',
  buttonDark: '#478a49',
  danger: '#c65a3d',
  highlight: '#ffd23e',
  weed: '#4e7a3a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'sunpetal-garden.best';

/** Star thresholds on lifetime coins earned, shown at the year-end screen. */
export const STAR_COINS = [150, 300, 500];
