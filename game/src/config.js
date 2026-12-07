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
  },
  {
    id: 'tide', name: 'Tide Rovers', short: 'TIDE',
    shirt: '#0d9488', shirtDark: '#115e59', shorts: '#f8fafc', trim: '#ccfbf1',
    skin: ['#e8b184', '#8a5a3b', '#f2c79b', '#6f4527', '#c98a5a'],
  },
];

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
};

export const MENTALITIES = [
  { id: 'balanced', label: 'Balanced', push: 0.0, press: 0.5 },
  { id: 'attack', label: 'Attack', push: 0.14, press: 0.85 },
  { id: 'counter', label: 'Counter', push: -0.12, press: 0.25 },
];
