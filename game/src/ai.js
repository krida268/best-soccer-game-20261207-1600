// Team AI: shape shifting with the ball, pressing, off-ball runs, pass/shoot decisions,
// plus an autopilot that plays the human team for playtests and screenshot staging.
import { MENTALITIES, PITCH, SHAPE, TUNING } from './config.js';
import { homePosition, distance } from './players.js';

export function attackDirOf(state, team) {
  return state.attackDir[team];
}

export function goalX(state, team) {
  return attackDirOf(state, team) > 0 ? PITCH.right : PITCH.x;
}

export function ownGoalX(state, team) {
  return attackDirOf(state, team) > 0 ? PITCH.x : PITCH.right;
}

// Where a player wants to stand when not directly involved: home shape pulled toward
// the ball, pushed up or dropped off by mentality, with forwards making runs.
export function shapeTarget(state, p) {
  const dir = attackDirOf(state, p.team);
  const slot = SHAPE[p.id % 10];
  const home = homePosition(p.team, slot, dir);
  const ball = state.ball;
  const mentality = MENTALITIES[state.mentality[p.team]];
  const weHaveBall = ball.owner && ball.owner.team === p.team;
  const shiftX = (ball.x - PITCH.cx) * 0.34;
  const shiftY = (ball.y - PITCH.cy) * 0.22;
  let tx = home.x + shiftX + dir * mentality.push * PITCH.w * (weHaveBall ? 1 : 0.4);
  let ty = home.y + shiftY;
  const surge = state.surge && state.surge[p.team];
  if (weHaveBall && p.role === 'FW') {
    // Stretch the defence: run beyond the ball toward the far post lane.
    // In Ember Surge the run starts earlier and goes deeper.
    tx = ball.x + dir * (surge ? 260 : 190);
    ty = PITCH.cy + (ball.y < PITCH.cy ? 95 : -95);
  } else if (weHaveBall && p.role === 'MF') {
    tx = ball.x + dir * 60;
    ty = ball.y + (ball.y < PITCH.cy ? 120 : -120);
  }
  if (p.role === 'GK') {
    tx = ownGoalX(state, p.team) + dir * 26;
    ty = PITCH.cy + (ball.y - PITCH.cy) * 0.3;
  }
  tx = Math.max(PITCH.x + 16, Math.min(PITCH.right - 16, tx));
  ty = Math.max(PITCH.y + 16, Math.min(PITCH.bottom - 16, ty));
  return { x: tx, y: ty };
}

export function nearestOpponent(state, p) {
  let best = null, bestD = Infinity;
  for (const q of state.players) {
    if (q.team === p.team) continue;
    const d = distance(p, q);
    if (d < bestD) { bestD = d; best = q; }
  }
  return { player: best, dist: bestD };
}

export function bestPassTarget(state, owner, aimX, aimY) {
  const dir = attackDirOf(state, owner.team);
  let best = null, bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== owner.team || q === owner || q.role === 'GK') continue;
    const dx = q.x - owner.x, dy = q.y - owner.y;
    const d = Math.hypot(dx, dy) || 1;
    const aimLen = Math.hypot(aimX - owner.x, aimY - owner.y) || 1;
    const align = (dx * (aimX - owner.x) + dy * (aimY - owner.y)) / (d * aimLen);
    const forward = (dx * dir) / d;
    const { dist: oppD } = nearestOpponent(state, q);
    const score = align * 2.2 + forward * 0.9 + Math.min(oppD, 160) / 160 - d / 900;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

export function throughTarget(state, owner) {
  const dir = attackDirOf(state, owner.team);
  let best = null, bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== owner.team || q === owner || q.role === 'GK') continue;
    const ahead = (q.x - owner.x) * dir;
    const score = ahead + (q.role === 'FW' ? 120 : 0);
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return null;
  return { player: best, x: best.x + dir * 130, y: best.y + (PITCH.cy - best.y) * 0.25 };
}

// Decide what an AI ball carrier does this tick. Returns an action descriptor.
export function carrierDecision(state, owner, rng) {
  const dir = attackDirOf(state, owner.team);
  const gx = goalX(state, owner.team);
  const distGoal = Math.abs(gx - owner.x);
  const { dist: pressD } = nearestOpponent(state, owner);
  const laneToGoal = Math.abs(owner.y - PITCH.cy) < 190;
  if (distGoal < 310 && laneToGoal && owner.role !== 'GK') {
    const charge = 0.5 + rng() * 0.5;
    const corner = rng() < 0.5 ? -1 : 1;
    return { type: 'shoot', charge, aimX: gx, aimY: PITCH.cy + corner * (26 + rng() * 22) };
  }
  if (pressD < 72) {
    if (rng() < 0.3) {
      const t = throughTarget(state, owner);
      if (t) return { type: 'through', ...t };
    }
    const mate = bestPassTarget(state, owner, owner.x + dir * 200, owner.y);
    if (mate) return { type: 'pass', player: mate };
  }
  if (rng() < 0.0015) {
    const mate = bestPassTarget(state, owner, owner.x + dir * 200, owner.y);
    if (mate) return { type: 'pass', player: mate };
  }
  // Dribble: head for goal, veering away from the nearest presser.
  const { player: presser } = nearestOpponent(state, owner);
  let tx = gx, ty = PITCH.cy + Math.sin(state.time * 0.7 + owner.id) * 60;
  if (presser && pressD < 110) {
    ty += owner.y < presser.y ? -90 : 90;
    tx = owner.x + dir * 160;
  }
  return { type: 'dribble', x: tx, y: Math.max(PITCH.y + 24, Math.min(PITCH.bottom - 24, ty)), sprint: pressD < 120 };
}

// Which defender presses the ball: nearest outfielder; second nearest contains.
export function pressingRoles(state, defendingTeam) {
  const owner = state.ball.owner;
  const outfield = state.players.filter((p) => p.team === defendingTeam && p.role !== 'GK');
  const sorted = [...outfield].sort((a, b) => distance(a, state.ball) - distance(b, state.ball));
  return {
    presser: sorted[0] || null,
    container: sorted[1] || null,
    hasOwner: !!owner,
  };
}

// Autopilot: produces a human-style input frame for a team (playtests + staging).
export function autopilotInput(state, team) {
  const input = {
    moveX: 0, moveY: 0, sprint: false, pass: false, through: false, shootHeld: false,
    switchPlayer: false, press: false, tackle: false, mentality: -1,
    pause: false, restart: false, mute: false, aimX: PITCH.cx, aimY: PITCH.cy,
    autopilot: true,
  };
  const active = state.players.find((p) => p.id === state.activeId[team]);
  if (!active) return input;
  const ball = state.ball;
  const dir = attackDirOf(state, team);
  if (ball.owner === active) {
    const d = carrierDecision(state, active, state.rng);
    input.aimX = goalX(state, team); input.aimY = PITCH.cy;
    if (d.type === 'shoot') input.shootHeld = true;
    else if (d.type === 'pass') { input.pass = true; input.aimX = d.player.x; input.aimY = d.player.y; }
    else if (d.type === 'through') { input.through = true; }
    else {
      input.moveX = Math.sign(d.x - active.x); input.moveY = Math.sign(d.y - active.y);
      input.sprint = !!d.sprint;
    }
  } else if (ball.owner && ball.owner.team !== team) {
    input.press = true;
    input.moveX = Math.sign(ball.owner.x - active.x);
    input.moveY = Math.sign(ball.owner.y - active.y);
    input.sprint = distance(active, ball.owner) > 60;
    if (distance(active, ball.owner) < TUNING.tackleRange + 6) input.tackle = true;
  } else {
    const t = shapeTarget(state, active);
    input.moveX = Math.sign(t.x - active.x); input.moveY = Math.sign(t.y - active.y);
  }
  void dir;
  return input;
}
