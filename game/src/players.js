// Player entities: creation from the team shape, stamina-aware movement, facing.
import { PITCH, SHAPE, TEAMS, TUNING } from './config.js';

export function homePosition(team, slot, attackDir) {
  const fx = attackDir > 0 ? slot.fx : 1 - slot.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + slot.fy * PITCH.h };
}

export function createTeam(matchTeam, kitIndex, attackDir) {
  const kit = TEAMS[kitIndex];
  return SHAPE.map((slot, i) => {
    const home = homePosition(matchTeam, slot, attackDir);
    return {
      id: matchTeam * 10 + i,
      team: matchTeam,
      kit: kitIndex,
      name: kit.players[i],
      captain: i === kit.captainSlot,
      role: slot.role,
      num: slot.num,
      skin: kit.skin[i],
      x: home.x, y: home.y,
      vx: 0, vy: 0,
      faceX: attackDir, faceY: 0,
      stamina: 100,
      tackleCd: 0,
      decisionCd: 0,
      stumble: 0,
      dive: 0, diveDirY: 0,
      dashT: 0,        // Blaze Dash burst remaining
      surgeT: 0,       // Tidal Surge burst remaining
      boostT: 0,       // Gale Cross receiver boost remaining
      distance: 0,     // metres run, for the Engine award
      stats: { goals: 0, assists: 0, tackles: 0, saves: 0, shots: 0 },
      runPhase: i * 1.7,
      targetX: home.x, targetY: home.y,
    };
  });
}

export function staminaSpeedFactor(p) {
  const t = Math.max(0, Math.min(100, p.stamina)) / 100;
  return TUNING.tiredFloor + (1 - TUNING.tiredFloor) * t;
}

// env carries the weather: slide 0..1 blends velocity changes (wet boots overshoot),
// staminaMul scales sprint drain. Captain bursts multiply speed while their timers run.
export function movePlayer(p, dirX, dirY, wantSprint, dt, hasBall, env = { slide: 0, staminaMul: 1 }) {
  const len = Math.hypot(dirX, dirY);
  let speed = 0;
  if (len > 0.01) {
    const nx = dirX / len, ny = dirY / len;
    const sprinting = wantSprint && p.stamina > 2;
    speed = (sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed) * staminaSpeedFactor(p) * (p.speedMul || 1);
    if (hasBall) speed *= TUNING.dribbleFactor;
    if (p.stumble > 0) speed *= 0.35;
    if (p.dashT > 0) speed *= TUNING.dashSpeedMul;
    if (p.surgeT > 0) speed *= TUNING.surgeSpeedMul;
    if (p.boostT > 0) speed *= 1.3;
    const blend = 1 - env.slide * 0.75;
    p.vx += (nx * speed - p.vx) * blend;
    p.vy += (ny * speed - p.vy) * blend;
    p.faceX = nx; p.faceY = ny;
    p.stamina = sprinting
      ? Math.max(0, p.stamina - TUNING.staminaDrain * env.staminaMul * (p.staminaMul || 1) * dt)
      : Math.min(100, p.stamina + TUNING.staminaRegen * dt * 0.6);
  } else {
    const keep = 0.6 + env.slide * 0.35;
    p.vx *= keep; p.vy *= keep;
    p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.distance += Math.hypot(p.vx, p.vy) * dt / 12;
  p.x = Math.max(PITCH.x - 14, Math.min(PITCH.right + 14, p.x));
  p.y = Math.max(PITCH.y - 10, Math.min(PITCH.bottom + 10, p.y));
  p.runPhase += Math.hypot(p.vx, p.vy) * dt * 0.09;
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.decisionCd > 0) p.decisionCd -= dt;
  if (p.stumble > 0) p.stumble -= dt;
  if (p.dive > 0) p.dive -= dt;
  if (p.dashT > 0) p.dashT -= dt;
  if (p.surgeT > 0) p.surgeT -= dt;
  if (p.boostT > 0) p.boostT -= dt;
  return speed;
}

export function moveToward(p, tx, ty, wantSprint, dt, hasBall, arriveRadius = 6, env) {
  const dx = tx - p.x, dy = ty - p.y;
  if (Math.hypot(dx, dy) <= arriveRadius) {
    return movePlayer(p, 0, 0, false, dt, hasBall, env);
  }
  return movePlayer(p, dx, dy, wantSprint, dt, hasBall, env);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
