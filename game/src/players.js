// Player entities: creation from the team shape, stamina-aware movement, facing.
import { PITCH, SHAPE, TEAMS, TUNING } from './config.js';

export function homePosition(team, slot, attackDir) {
  const fx = attackDir > 0 ? slot.fx : 1 - slot.fx;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + slot.fy * PITCH.h };
}

export function createTeam(teamIndex, attackDir) {
  return SHAPE.map((slot, i) => {
    const home = homePosition(teamIndex, slot, attackDir);
    return {
      id: teamIndex * 10 + i,
      team: teamIndex,
      role: slot.role,
      num: slot.num,
      skin: TEAMS[teamIndex].skin[i],
      x: home.x, y: home.y,
      vx: 0, vy: 0,
      faceX: attackDir, faceY: 0,
      stamina: 100,
      tackleCd: 0,
      decisionCd: 0,
      stumble: 0,
      dive: 0, diveDirY: 0,
      runPhase: i * 1.7,
      targetX: home.x, targetY: home.y,
    };
  });
}

export function staminaSpeedFactor(p) {
  const t = Math.max(0, Math.min(100, p.stamina)) / 100;
  return TUNING.tiredFloor + (1 - TUNING.tiredFloor) * t;
}

export function movePlayer(p, dirX, dirY, wantSprint, dt, hasBall) {
  const len = Math.hypot(dirX, dirY);
  let speed = 0;
  if (len > 0.01) {
    const nx = dirX / len, ny = dirY / len;
    const sprinting = wantSprint && p.stamina > 2;
    speed = (sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed) * staminaSpeedFactor(p);
    if (hasBall) speed *= TUNING.dribbleFactor;
    if (p.stumble > 0) speed *= 0.35;
    p.vx = nx * speed; p.vy = ny * speed;
    p.faceX = nx; p.faceY = ny;
    p.stamina = sprinting
      ? Math.max(0, p.stamina - TUNING.staminaDrain * dt)
      : Math.min(100, p.stamina + TUNING.staminaRegen * dt * 0.6);
  } else {
    p.vx *= 0.6; p.vy *= 0.6;
    p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(PITCH.x - 14, Math.min(PITCH.right + 14, p.x));
  p.y = Math.max(PITCH.y - 10, Math.min(PITCH.bottom + 10, p.y));
  p.runPhase += Math.hypot(p.vx, p.vy) * dt * 0.09;
  if (p.tackleCd > 0) p.tackleCd -= dt;
  if (p.decisionCd > 0) p.decisionCd -= dt;
  if (p.stumble > 0) p.stumble -= dt;
  if (p.dive > 0) p.dive -= dt;
  return speed;
}

export function moveToward(p, tx, ty, wantSprint, dt, hasBall, arriveRadius = 6) {
  const dx = tx - p.x, dy = ty - p.y;
  if (Math.hypot(dx, dy) <= arriveRadius) {
    return movePlayer(p, 0, 0, false, dt, hasBall);
  }
  return movePlayer(p, dx, dy, wantSprint, dt, hasBall);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
