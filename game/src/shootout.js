// Penalty shootout: best of five, then sudden death. Pure logic, DOM-free — the
// match state machine delegates here when a knockout game ends level.
// Shot coordinates: x -1..1 across the goal mouth, y 0..1 up to the bar.
// The keeper commits to a zone (left, centre, right) and reaches part-way to the
// corners, so placed corners score and central shots are read.

export const SHOOTOUT_KICKS = 5;

export function createShootout(humanTeam = 0) {
  return {
    humanTeam,
    kicks: [[], []],        // per team: true = scored, in the order taken
    turnTeam: 0,
    phase: 'aim',           // aim | flight | pause | done
    timer: 0,
    aimTimer: 0,
    shot: null,             // { x, y, keeperZone, outcome: goal|saved|miss }
    keeperDive: null,       // human keeper's chosen zone: -1 | 0 | 1
    suddenDeath: false,
    winner: null,
    events: [],
  };
}

export function shootoutScore(so) {
  return [so.kicks[0].filter(Boolean).length, so.kicks[1].filter(Boolean).length];
}

export function zoneOf(x) {
  return x < -0.33 ? -1 : x > 0.33 ? 1 : 0;
}

function keeperCentre(zone) {
  return zone * 0.62;
}

// The AI keeper reads the shot zone with a chance that drops for placed corners.
function aiKeeperZone(so, shotX, rng) {
  const trueZone = zoneOf(shotX);
  const placed = Math.abs(shotX) > 0.78;
  const readChance = placed ? 0.38 : 0.58;
  if (rng() < readChance) return trueZone;
  const others = [-1, 0, 1].filter((z) => z !== trueZone);
  return others[Math.floor(rng() * others.length)];
}

function resolveShot(so, aimX, aimY, rng) {
  const keeperIsHuman = so.humanTeam === 1 - so.turnTeam;
  const keeperZone = keeperIsHuman ? (so.keeperDive ?? 0) : aiKeeperZone(so, aimX, rng);
  let outcome;
  if (Math.abs(aimX) > 1.02 || aimY > 1) {
    outcome = 'miss';
  } else {
    let reach = 0.36;
    if (Math.abs(aimX) > 0.8) reach = 0.26;
    if (aimY > 0.7) reach *= 0.8;
    outcome = Math.abs(aimX - keeperCentre(keeperZone)) <= reach ? 'saved' : 'goal';
  }
  so.shot = { x: aimX, y: aimY, keeperZone, outcome };
  so.phase = 'flight';
  so.timer = 0.5;
}

// The AI shooter picks a zone, places it with jitter, and occasionally drags it wide.
function aiAim(rng) {
  const zones = [-1, -1, 0, 1, 1];
  const zone = zones[Math.floor(rng() * zones.length)];
  let x = zone * (0.62 + rng() * 0.3) + (rng() - 0.5) * 0.12;
  const y = 0.12 + rng() * 0.68;
  if (rng() < 0.06) x = Math.sign(x || 1) * (1.05 + rng() * 0.15);
  return { x, y };
}

// Decided when one side's goals are beyond the other's remaining kicks; in sudden
// death, only after both sides have kicked in the round.
function checkDecided(so) {
  const [g0, g1] = shootoutScore(so);
  const t0 = so.kicks[0].length, t1 = so.kicks[1].length;
  if (!so.suddenDeath) {
    if (g0 > g1 + (SHOOTOUT_KICKS - t1)) return 0;
    if (g1 > g0 + (SHOOTOUT_KICKS - t0)) return 1;
    if (t0 >= SHOOTOUT_KICKS && t1 >= SHOOTOUT_KICKS) {
      if (g0 !== g1) return g0 > g1 ? 0 : 1;
      so.suddenDeath = true;
    }
    return null;
  }
  if (t0 === t1 && g0 !== g1) return g0 > g1 ? 0 : 1;
  return null;
}

// input: { aimX, aimY, shoot, dive } — dive is -1|0|1 or null.
export function stepShootout(so, input, dt, rng) {
  so.events = [];
  if (so.phase === 'done') return so;
  const shooterIsHuman = so.humanTeam === so.turnTeam;
  if (!shooterIsHuman && input && input.dive !== null && input.dive !== undefined) {
    so.keeperDive = input.dive;
  }

  if (so.phase === 'aim') {
    so.aimTimer += dt;
    if (shooterIsHuman) {
      if (input && input.shoot) resolveShot(so, input.aimX ?? 0, input.aimY ?? 0.3, rng);
    } else if (so.aimTimer >= 1.15) {
      const aim = aiAim(rng);
      resolveShot(so, aim.x, aim.y, rng);
    }
    return so;
  }

  if (so.phase === 'flight') {
    so.timer -= dt;
    if (so.timer <= 0) {
      const scored = so.shot.outcome === 'goal';
      so.kicks[so.turnTeam].push(scored);
      so.events.push({
        type: so.shot.outcome === 'goal' ? 'penGoal' : so.shot.outcome === 'saved' ? 'penSave' : 'penMiss',
        team: so.turnTeam,
      });
      so.phase = 'pause';
      so.timer = 1.05;
    }
    return so;
  }

  // pause: let the result land, then decide or hand over.
  so.timer -= dt;
  if (so.timer > 0) return so;
  const winner = checkDecided(so);
  if (winner !== null) {
    so.winner = winner;
    so.phase = 'done';
    so.events.push({ type: 'shootoutDone', team: winner });
    return so;
  }
  so.turnTeam = 1 - so.turnTeam;
  so.shot = null;
  so.keeperDive = null;
  so.aimTimer = 0;
  so.phase = 'aim';
  return so;
}

export function shootoutBanner(so, teamNames) {
  const [g0, g1] = shootoutScore(so);
  if (so.phase === 'done') return `${teamNames[so.winner]} win the shootout ${g0}–${g1}`;
  if (so.suddenDeath) return `Sudden death · ${g0}–${g1}`;
  return `Penalties · ${g0}–${g1}`;
}
