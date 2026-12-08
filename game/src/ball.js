// Ball physics: dribble attachment, pass flight, lofted shots, post bounces, keeper saves.
import { PITCH, TUNING } from './config.js';

export function createBall() {
  return {
    x: PITCH.cx, y: PITCH.cy, z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null,          // player object while dribbled
    lastTouch: null,      // player who last kicked it
    kind: 'idle',         // idle | pass | through | shot | loose
    target: null,         // intended receiver for a pass
    grace: 0,             // seconds before opponents may intercept
    spin: 0,
    flickAir: 0,      // seconds a rainbow-flick ball cannot be collected
    trail: [],
    ember: false,         // true while an Ember Strike is in flight
    passFromX: 0,
    passKind: 'pass',
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function attachToOwner(ball, owner) {
  ball.owner = owner;
  ball.kind = 'idle';
  ball.flickAir = 0;
  ball.target = null;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  ball.x = owner.x + owner.faceX * 15;
  ball.y = owner.y + owner.faceY * 15;
}

export function kickPass(ball, from, toX, toY, speed, kind, receiver) {
  const dx = toX - ball.x, dy = toY - ball.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 26;
  ball.z = Math.max(ball.z, 2);
  ball.owner = null;
  ball.lastTouch = from;
  ball.kind = kind;
  ball.target = receiver || null;
  ball.grace = 0.16;
}

export function kickShot(ball, from, dirX, dirY, charge) {
  const len = Math.max(0.001, Math.hypot(dirX, dirY));
  const speed = TUNING.shotSpeedMin + (TUNING.shotSpeedMax - TUNING.shotSpeedMin) * charge;
  ball.vx = (dirX / len) * speed;
  ball.vy = (dirY / len) * speed;
  ball.vz = 42 + 165 * charge;
  ball.z = Math.max(ball.z, 3);
  ball.owner = null;
  ball.lastTouch = from;
  ball.kind = 'shot';
  ball.target = null;
  ball.grace = 0.05;
}

export function goalMouthY() {
  return { top: PITCH.cy - PITCH.goalHalf, bottom: PITCH.cy + PITCH.goalHalf };
}

// Advance a free ball one tick. env carries the weather: ballKeep is the ground
// friction (rain skids farther), windY bends the ball sideways while it rolls.
// Returns an event string or null:
// 'goal-left' | 'goal-right' | 'post' | 'out-top' | 'out-bottom' | 'out-left' | 'out-right'
export function stepFreeBall(ball, dt, env = { ballKeep: TUNING.ballFriction, windY: 0 }) {
  if (ball.flickAir > 0) ball.flickAir -= dt;
  if (env.windY) ball.vy += env.windY * dt * (ball.z > 30 ? 0.45 : 1);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= TUNING.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.42 : 0;
      ball.vx *= 0.86; ball.vy *= 0.86;
    }
  } else {
    const keep = Math.pow(env.ballKeep, dt);
    ball.vx *= keep; ball.vy *= keep;
  }
  if (ball.grace > 0) ball.grace -= dt;
  ball.spin += ballSpeed(ball) * dt * 0.05;
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();

  const mouth = goalMouthY();
  // Posts: four small circles at the mouth corners.
  for (const gx of [PITCH.x, PITCH.right]) {
    for (const gy of [mouth.top, mouth.bottom]) {
      const d = Math.hypot(ball.x - gx, ball.y - gy);
      if (d < PITCH.postR + 6 && ball.z < PITCH.crossbarZ + 8) {
        const nx = (ball.x - gx) / (d || 1), ny = (ball.y - gy) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
        ball.x = gx + nx * (PITCH.postR + 7);
        ball.y = gy + ny * (PITCH.postR + 7);
        ball.kind = 'loose';
        return 'post';
      }
    }
  }

  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;
  if (ball.x <= PITCH.x) {
    if (inMouth && ball.z < PITCH.crossbarZ) return 'goal-left';
    return 'out-left';
  }
  if (ball.x >= PITCH.right) {
    if (inMouth && ball.z < PITCH.crossbarZ) return 'goal-right';
    return 'out-right';
  }
  if (ball.y < PITCH.y) return 'out-top';
  if (ball.y > PITCH.bottom) return 'out-bottom';
  return null;
}
