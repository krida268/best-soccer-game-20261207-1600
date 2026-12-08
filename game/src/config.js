// Ember League: Ninety Seconds — pitch geometry, team identity and tuning constants.
// World units are pixels on a 1024x640 stage; the pitch sits between two crowd stands.

export const STAGE = { w: 1024, h: 640 };

export const PITCH = {
  x: 44, y: 74, w: 936, h: 492,
  get cx() { return this.x + this.w / 2; },
  get cy() { return this.y + this.h / 2; },
  get right() { return this.x + this.w; },
  get bottom() { return this.y + this.h; },
  goalHalf: 56,        // half the goal mouth, px
  goalDepth: 20,
  boxW: 132, boxH: 250,
  sixW: 52, sixH: 140,
  spotDist: 88,
  circleR: 74,
  postR: 5,
  crossbarZ: 44,       // shots above this height fly over the bar
};

export const TEAMS = [
  {
    id: 'ember', name: 'Ember Foxes', short: 'EMBER',
    shirt: '#f97316', shirtDark: '#9a3412', shorts: '#1c1917', trim: '#ffedd5',
    skin: ['#f2c79b', '#c98a5a', '#8a5a3b', '#e8b184', '#6f4527'],
    players: ['Pell', 'Bram', 'Joss', 'Kael', 'Rian'], captainSlot: 3,
    skill: { id: 'blaze-dash', name: 'Blaze Dash', cooldown: 18 },
  },
  {
    id: 'tide', name: 'Tide Rovers', short: 'TIDE',
    shirt: '#0d9488', shirtDark: '#115e59', shorts: '#f8fafc', trim: '#ccfbf1',
    skin: ['#e8b184', '#8a5a3b', '#f2c79b', '#6f4527', '#c98a5a'],
    players: ['Ondine', 'Corin', 'Mael', 'Maris', 'Fenn'], captainSlot: 3,
    skill: { id: 'tidal-surge', name: 'Tidal Surge', cooldown: 16 },
  },
  {
    id: 'gale', name: 'Gale Harriers', short: 'GALE',
    shirt: '#38bdf8', shirtDark: '#0369a1', shorts: '#0c1a2e', trim: '#e0f2fe',
    skin: ['#8a5a3b', '#f2c79b', '#6f4527', '#c98a5a', '#e8b184'],
    players: ['Aurel', 'Ivo', 'Sef', 'Siro', 'Tam'], captainSlot: 3,
    skill: { id: 'gale-cross', name: 'Gale Cross', cooldown: 16 },
  },
  {
    id: 'basalt', name: 'Basalt Bulls', short: 'BASALT',
    shirt: '#b91c1c', shirtDark: '#450a0a', shorts: '#1c1917', trim: '#fee2e2',
    skin: ['#6f4527', '#e8b184', '#c98a5a', '#f2c79b', '#8a5a3b'],
    players: ['Gorr', 'Rook', 'Dain', 'Hald', 'Voss'], captainSlot: 1,
    skill: { id: 'stone-wall', name: 'Stone Wall', cooldown: 20 },
  },
];

// Match weather: rain slicks the ball and the boots, wind bends free balls sideways.
export const WEATHERS = {
  clear: { id: 'clear', label: 'Clear night', ballKeep: 0.55, slide: 0, staminaMul: 1, windBase: 0 },
  rain: { id: 'rain', label: 'Rain · slick pitch', ballKeep: 0.74, slide: 0.62, staminaMul: 1.15, windBase: 0 },
  wind: { id: 'wind', label: 'Crosswind', ballKeep: 0.55, slide: 0.08, staminaMul: 1, windBase: 95 },
};

// Stadium themes: pitch tint, stand paint, board colours and the night sky
// above the far stand, per tournament stage.
export const STADIUMS = {
  'ember-dome': { id: 'ember-dome', name: 'Ember Dome', stripeA: '#2f9e44', stripeB: '#27853a', stand: '#1e293b', standTrim: '#f97316', board: '#7c2d12', skyTop: '#0b1e3a', skyBottom: '#1d4e5f', stars: 90 },
  'skyport': { id: 'skyport', name: 'Skyport Arena', stripeA: '#34a853', stripeB: '#2b8a44', stand: '#172554', standTrim: '#38bdf8', board: '#075985', skyTop: '#081a33', skyBottom: '#155e75', stars: 130 },
  'storm-bowl': { id: 'storm-bowl', name: 'Storm Bowl', stripeA: '#2b7a4b', stripeB: '#22633d', stand: '#111827', standTrim: '#64748b', board: '#334155', skyTop: '#0a0f1e', skyBottom: '#243447', stars: 40 },
  'grand-ember': { id: 'grand-ember', name: 'Grand Ember Stadium', stripeA: '#33a34a', stripeB: '#2a8a3e', stand: '#291407', standTrim: '#fbbf24', board: '#92400e', skyTop: '#160b2e', skyBottom: '#4a2c14', stars: 110 },
};

// Home shape per role, as fractions of pitch width (attacking +x) and height.
export const SHAPE = [
  { role: 'GK', fx: 0.045, fy: 0.50, num: 1 },
  { role: 'DF', fx: 0.24, fy: 0.30, num: 4 },
  { role: 'DF', fx: 0.24, fy: 0.70, num: 5 },
  { role: 'MF', fx: 0.44, fy: 0.50, num: 8 },
  { role: 'FW', fx: 0.64, fy: 0.50, num: 9 },
];

export const TUNING = {
  matchSeconds: 90,
  halfSeconds: 45,
  playerRadius: 11,
  walkSpeed: 168,
  sprintSpeed: 252,
  dribbleFactor: 0.82,
  staminaDrain: 26,        // per second while sprinting or pressing
  staminaRegen: 7,
  tiredFloor: 0.62,        // speed multiplier at zero stamina
  passSpeed: 430,
  throughSpeed: 470,
  shotSpeedMin: 400,
  shotSpeedMax: 985,
  shotChargeTime: 0.85,
  gravity: 920,
  ballFriction: 0.55,      // velocity kept per second on the ground
  collectRadius: 16,
  interceptRadius: 15,
  tackleRange: 34,
  tackleCooldown: 1.15,
  keeperReach: 22,
  keeperDiveSpeed: 278,
  kickoffPause: 1.1,
  goalPause: 2.6,
  restartPause: 1.2,
  // Captain skills: dash/surge bursts, the Gale switch, the Basalt wall.
  dashSeconds: 1.6,
  dashSpeedMul: 1.75,
  surgeSeconds: 1.2,
  surgeSpeedMul: 1.5,
  wallSeconds: 4,
  wallRadius: 130,
  wallTackleBonus: 16,
  fireTrailSeconds: 1.1,
  fireStumble: 0.7,
  // A goal at or after this minute plays in slow motion and can be a stunner.
  lateGoalMinute: 80,
  slowmoSeconds: 2.4,
  slowmoFactor: 0.35,
};

// Tactics the player switches with 1/2/3. push slides the whole shape up or
// back the pitch; press sets how hungrily the nearest defender closes down.
// Attacking sends a second presser and holds a high line; Defensive drops
// the line, contains instead of lunging, and protects the box.
export const MENTALITIES = [
  { id: 'balanced', label: 'Balanced', push: 0.0, press: 0.5, secondPress: false, contain: false },
  { id: 'attacking', label: 'Attacking', push: 0.15, press: 0.9, secondPress: true, contain: false },
  { id: 'defensive', label: 'Defensive', push: -0.14, press: 0.2, secondPress: false, contain: true },
];
