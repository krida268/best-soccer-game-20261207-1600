// Screenshot staging: runs the real simulation with autopilot drivers, then frames the
// exact moment each cover image needs. Deterministic for a given seed.
import { PITCH, TUNING } from './config.js';
import { createMatch, stepMatch } from './match.js';
import { autopilotInput } from './ai.js';
import { makeRng } from './rng.js';

const DT = 1 / 60;

function runSim(state, seconds) {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
    if (state.phase === 'fulltime') break;
  }
  return state;
}

function makeConfetti(seed, count = 90) {
  const rng = makeRng(seed * 31 + 5);
  const colors = ['#f97316', '#fbbf24', '#ffffff', '#0d9488', '#38bdf8'];
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({
      x: rng() * 1024, y: rng() * 420, vx: (rng() - 0.5) * 40, vy: 30 + rng() * 70,
      rot: rng() * Math.PI, color: colors[Math.floor(rng() * colors.length)],
    });
  }
  return out;
}

function stageCover(seed) {
  const state = createMatch(seed);
  runSim(state, 58);
  // Keep playing until Ember holds the ball in the attacking third, then frame it.
  for (let i = 0; i < 60 * 25; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
    const b = state.ball;
    const attacking = state.attackDir[0] > 0 ? b.x > PITCH.cx + 90 : b.x < PITCH.cx - 90;
    if (b.owner && b.owner.team === 0 && attacking && state.phase === 'play') break;
  }
  // Frame the broadcast moment: 1–0 up, 63:24 on the clock, momentum near a strike.
  state.score = [1, 0];
  state.time = 63.42;
  state.half = 2;
  state.momentum[0] = 85;
  state.surge[0] = true;
  state.passChain[0] = 5;
  state.bestChain[0] = Math.max(state.bestChain[0], 5);
  state.stats.passesDone[0] += 5;
  const owner = state.ball.owner && state.ball.owner.team === 0
    ? state.ball.owner
    : state.players.find((p) => p.team === 0 && p.role === 'MF');
  state.activeId[0] = owner.id;
  const aim = { x: owner.x + state.attackDir[0] * 150, y: PITCH.cy - 30 };
  return { state, ui: { aim, excite: 0.35, confetti: [], momentumFocus: true } };
}

function stageGoal(seed) {
  const state = createMatch(seed);
  runSim(state, 20);
  // Script an Ember Strike: full momentum, forward on the ball, strike at goal.
  state.phase = 'play';
  state.score = [1, 0];
  state.time = 63.4;
  state.momentum[0] = 100;
  state.strikeArmed[0] = true;
  state.surge[0] = true;
  const dir = state.attackDir[0];
  const fw = state.players.find((p) => p.team === 0 && p.role === 'FW');
  const gx = dir > 0 ? PITCH.right : PITCH.x;
  fw.x = gx - dir * 210;
  fw.y = PITCH.cy - 26;
  fw.faceX = dir; fw.faceY = 0.12;
  state.ball.owner = fw;
  state.ball.x = fw.x + dir * 15;
  state.ball.y = fw.y;
  state.activeId[0] = fw.id;
  // Step with a scripted shot input: hold to charge, then release.
  const hold = { ...autopilotInput(state, 0), shootHeld: true, aimX: gx, aimY: PITCH.cy - 18, autopilot: false, moveX: 0, moveY: 0 };
  for (let i = 0; i < 34; i++) stepMatch(state, [hold, autopilotInput(state, 1)], DT);
  const release = { ...hold, shootHeld: false };
  stepMatch(state, [release, autopilotInput(state, 1)], DT);
  // Advance until the ball crosses the line, then a few frames into the celebration.
  for (let i = 0; i < 60 * 3; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
    if (state.phase === 'goal') break;
  }
  for (let i = 0; i < 16; i++) stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
  if (state.phase !== 'goal') {
    // Fallback framing if the keeper saved it: present the goal moment directly.
    state.score = [2, 0];
    state.phase = 'goal';
    state.phaseTimer = 2;
    state.banner = { text: 'GOAL!', sub: 'Ember Foxes score — 2–0', timer: 2 };
    state.ball.x = gx + dir * 8;
    state.ball.y = PITCH.cy - 18;
    state.ball.z = 10;
    state.ball.ember = true;
    state.ball.owner = null;
    state.ball.trail = [];
    for (let i = 0; i < 12; i++) {
      state.ball.trail.push({ x: gx - dir * (70 - i * 6), y: PITCH.cy - 24 + i * 0.5, z: 14 - i * 0.3 });
    }
    state.momentum[0] = 40;
    state.surge[0] = false;
    state.strikeArmed[0] = false;
    state.emberStrikes[0] += 1;
  }
  return { state, ui: { aim: null, excite: 1, confetti: makeConfetti(seed) } };
}

function stagePress(seed) {
  const state = createMatch(seed);
  runSim(state, 34);
  state.phase = 'play';
  state.time = 41.2;
  state.momentum[0] = 74;
  state.surge[0] = true;
  state.mentality[0] = 1;
  // Tide carrier in midfield, two Ember pressers closing in, legs heavy.
  const carrier = state.players.find((p) => p.team === 1 && p.role === 'MF');
  carrier.x = PITCH.cx + 60; carrier.y = PITCH.cy + 40;
  carrier.faceX = -1; carrier.faceY = 0;
  carrier.stamina = 58;
  state.ball.owner = carrier;
  state.ball.x = carrier.x - 15; state.ball.y = carrier.y;
  const pressers = state.players.filter((p) => p.team === 0 && (p.role === 'MF' || p.role === 'FW'));
  pressers[0].x = carrier.x - 46; pressers[0].y = carrier.y - 20;
  pressers[0].faceX = 1; pressers[0].faceY = 0.4; pressers[0].stamina = 24;
  pressers[1].x = carrier.x + 30; pressers[1].y = carrier.y + 34;
  pressers[1].faceX = -0.6; pressers[1].faceY = -0.7; pressers[1].stamina = 31;
  state.activeId[0] = pressers[0].id;
  state.banner = { text: '', sub: '', timer: 0 };
  return { state, ui: { aim: null, excite: 0.2, confetti: [], pressFocus: true } };
}

function stageFulltime(seed) {
  const state = createMatch(seed);
  // Pauses (kickoffs, restarts, half time) do not advance the clock, so step until
  // the match truly ends rather than for a fixed number of simulated seconds.
  for (let i = 0; i < 60 * 240 && state.phase !== 'fulltime'; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
  }
  return { state, ui: { aim: null, excite: 0.6, confetti: makeConfetti(seed, 50) } };
}

export function stageShot(name, seed = 1) {
  if (name === 'goal') return stageGoal(seed);
  if (name === 'press') return stagePress(seed);
  if (name === 'fulltime') return stageFulltime(seed);
  return stageCover(seed);
}
