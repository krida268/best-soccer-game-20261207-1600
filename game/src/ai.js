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

// --- Adaptive lane reading -------------------------------------------------
// Every completed pass records which third of the pitch the receiver took it in.
// A defence that sees four or more passes funnelling into one lane starts
// shading its shape toward that lane, and the ticker tells the player why.
export function laneOf(y) {
  const t = (y - PITCH.y) / PITCH.h;
  return t < 1 / 3 ? 0 : t > 2 / 3 ? 2 : 1;
}

export function laneCenterY(lane) {
  return PITCH.y + PITCH.h * (lane === 0 ? 1 / 6 : lane === 2 ? 5 / 6 : 1 / 2);
}

export function laneName(lane) {
  return lane === 0 ? 'left flank' : lane === 2 ? 'right flank' : 'middle';
}

// The lane the defending team has read from the ball team's passing habits.
export function readLane(state, defTeam) {
  if (!state.lanes) return -1;
  const counts = state.lanes[1 - defTeam];
  const total = counts[0] + counts[1] + counts[2];
  if (total < 4) return -1;
  let fav = 0;
  for (let i = 1; i < 3; i++) if (counts[i] > counts[fav]) fav = i;
  return counts[fav] / total >= 0.45 ? fav : -1;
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
  // Adaptive defence: shade toward the lane the ball team keeps feeding.
  if (!weHaveBall && ball.owner && (p.role === 'DF' || p.role === 'MF')) {
    const fav = readLane(state, p.team);
    if (fav >= 0) {
      const shade = p.role === 'DF' ? 0.38 : 0.24;
      ty += (laneCenterY(fav) - ty) * shade;
    }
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
  const covered = readLane(state, 1 - owner.team);
  let best = null, bestScore = -Infinity;
  for (const q of state.players) {
    if (q.team !== owner.team || q === owner || q.role === 'GK') continue;
    const dx = q.x - owner.x, dy = q.y - owner.y;
    const d = Math.hypot(dx, dy) || 1;
    const aimLen = Math.hypot(aimX - owner.x, aimY - owner.y) || 1;
    const align = (dx * (aimX - owner.x) + dy * (aimY - owner.y)) / (d * aimLen);
    const forward = (dx * dir) / d;
    const { dist: oppD } = nearestOpponent(state, q);
    let score = align * 2.2 + forward * 0.9 + Math.min(oppD, 160) / 160 - d / 900;
    if (covered >= 0 && laneOf(q.y) === covered) score -= 0.55; // the defence is waiting there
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
  // Captains spend their skill when the moment fits it.
  if (owner.captain && state.skill && state.skill[owner.team].cd <= 0) {
    const skillId = state.skill[owner.team].id;
    if (skillId === 'tidal-surge' && distGoal < 440 && pressD < 150) return { type: 'skill' };
    if (skillId === 'blaze-dash' && distGoal < 520 && pressD > 60) return { type: 'skill' };
    if (skillId === 'gale-cross' && pressD < 95) return { type: 'skill' };
  }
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
    switchPlayer: false, press: false, tackle: false, mentality: -1, skill: false,
    pause: false, restart: false, mute: false, aimX: PITCH.cx, aimY: PITCH.cy,
    autopilot: true,
  };
  // Shootout autopilot: place corners, dive on a read.
  if (state.phase === 'shootout' && state.shootout) {
    const so = state.shootout;
    if (so.turnTeam === team) {
      const corners = [-0.85, 0.85, -0.7, 0.72, 0.9];
      input.aimX = corners[so.kicks[team].length % corners.length];
      input.aimY = 0.25 + (so.kicks[team].length % 3) * 0.2;
      input.shoot = so.aimTimer > 0.4;
    } else {
      input.dive = [-1, 1, 0, 1, -1][so.kicks[so.turnTeam].length % 5];
    }
    return input;
  }
  const active = state.players.find((p) => p.id === state.activeId[team]);
  if (!active) return input;
  const ball = state.ball;
  const dir = attackDirOf(state, team);
  // Captains fire their skill off the ball too: dash to close down, wall to hold.
  if (state.skill && state.skill[team].cd <= 0) {
    const cap = state.players.find((p) => p.team === team && p.captain);
    if (cap) {
      const id = state.skill[team].id;
      if (id === 'blaze-dash' && ball.owner && ball.owner.team !== team && distance(cap, ball) < 260) input.skill = true;
      if (id === 'stone-wall' && ball.owner && ball.owner.team !== team && Math.abs(ball.x - ownGoalX(state, team)) < 380) input.skill = true;
      if (ball.owner === cap && (id === 'tidal-surge' || id === 'gale-cross')) input.skill = true;
    }
  }
  if (ball.owner === active) {
    const d = carrierDecision(state, active, state.rng);
    input.aimX = goalX(state, team); input.aimY = PITCH.cy;
    if (d.type === 'skill') input.skill = true;
    else if (d.type === 'shoot') input.shootHeld = true;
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
