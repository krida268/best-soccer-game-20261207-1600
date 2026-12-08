// Match state machine: clock, halves, goals, restarts, statistics. DOM-free so Node
// playtests can import and simulate a full ninety seconds. A match is played
// between two of the four league kits, in chosen weather at a chosen stadium;
// knockout draws go to a penalty shootout, captains carry one skill each, and
// defences learn the lanes the ball team keeps feeding.
import { MENTALITIES, PITCH, STADIUMS, TEAMS, TUNING, WEATHERS } from './config.js';
import { makeRng } from './rng.js';
import { createTeam, movePlayer, moveToward, distance } from './players.js';
import { createBall, attachToOwner, kickPass, kickShot, stepFreeBall, ballSpeed } from './ball.js';
import { shapeTarget, carrierDecision, pressingRoles, bestPassTarget, throughTarget, goalX, ownGoalX, laneOf, laneName, readLane } from './ai.js';
import { createShootout, stepShootout, shootoutBanner } from './shootout.js';
import { createCommentary, commentaryOn, tickCommentary } from './commentary.js';

export function teamName(state, team) {
  return TEAMS[state.teams[team]].name;
}

export function teamShort(state, team) {
  return TEAMS[state.teams[team]].short;
}

export function captainOf(state, team) {
  return state.players.find((p) => p.team === team && p.captain);
}

// The weather as physics: ball friction, boot slide, stamina cost, crosswind.
export function envFor(state) {
  const w = WEATHERS[state.weather];
  const gust = 0.7 + 0.3 * Math.sin(state.time * 0.35);
  return {
    ballKeep: w.ballKeep,
    slide: w.slide,
    staminaMul: w.staminaMul,
    windY: w.windBase * state.windDir * gust,
  };
}

export function createMatch(seed = 1, opts = {}) {
  const rng = makeRng(seed);
  const teams = [opts.home ?? 0, opts.away ?? 1];
  const state = {
    rng,
    seed,
    teams,
    weather: opts.weather ?? 'clear',
    stadium: opts.stadium ?? 'ember-dome',
    knockout: !!opts.knockout,
    humanTeam: opts.humanTeam ?? 0,
    stageLabel: opts.stage ?? 'Quick match',
    windDir: rng() < 0.5 ? -1 : 1,
    time: 0,
    half: 1,
    phase: 'kickoff',       // kickoff | play | goal | restart | halftime | shootout | fulltime
    phaseTimer: TUNING.kickoffPause,
    attackDir: [1, -1],
    score: [0, 0],
    mentality: [0, 0],
    players: [...createTeam(0, teams[0], 1), ...createTeam(1, teams[1], -1)],
    ball: createBall(),
    activeId: [3, 13],
    charge: [0, 0],
    chargeHeld: [false, false],
    banner: { text: 'KICK OFF', sub: `${TEAMS[teams[0]].name} vs ${TEAMS[teams[1]].name}`, timer: 1.4 },
    restart: null,
    stats: {
      possession: [0, 0], shots: [0, 0], passes: [0, 0], passesDone: [0, 0],
      tackles: [0, 0], saves: [0, 0], posts: [0, 0],
    },
    events: [],
    lastScorer: -1,
    winner: null,           // match team 0|1, or -1 for a drawn quick match
    shootout: null,
    slowmoT: 0,
    lanes: [[0, 0, 0], [0, 0, 0]],
    readShown: [-1, -1],
    ticker: '',
    tickerT: 0,
    lastPass: null,         // { player, team, time } for assist credit
    fireTrail: [],          // Blaze Dash hazards { x, y, ttl, team }
    skill: teams.map((kit) => ({ id: TEAMS[kit].skill.id, cd: 0, wallT: 0 })),
    awards: null,
    // Momentum: chained completed passes build it, losing the ball halves it,
    // standing still on the ball lets it decay. 70+ = Ember Surge, 100 = Ember Strike.
    momentum: [0, 0],
    passChain: [0, 0],
    bestChain: [0, 0],
    emberStrikes: [0, 0],
    surge: [false, false],
    strikeArmed: [false, false],
    stillTimer: [0, 0],
    // Broadcast layer: live commentary, the scorer list, and the half-time
    // stat snapshot the interval screen reads.
    commentary: createCommentary(),
    scorers: [],            // { name, team, minute, assistName }
    halfStats: null,
    prevSurge: [false, false],
    // Season edges: squad buffs per match team (career signings, late rivals).
    buffs: [opts.buffs || null, opts.buffsAway || null],
    // Star moves: rainbow flick on the dribble, rabona on the shot.
    starCd: [0, 0],
    rabonaArmed: [false, false],
    // Goal replay: a rolling snapshot buffer; on a goal the last seconds
    // replay in slow motion before kickoff.
    replayBuf: [],
    replay: null,           // { frames, t } while the goal phase replays
  };
  applyBuffs(state);
  resetKickoff(state, 0);
  commentaryOn(state, 'kickoff', { stadium: STADIUMS[state.stadium].name });
  return state;
}

// Stamp each squad's season edges onto its players: pace, engine, keeper
// reach and dive, tackle reach, pass zip and shot heat.
function applyBuffs(state) {
  for (let team = 0; team < 2; team++) {
    const b = state.buffs[team];
    if (!b) continue;
    for (const p of state.players) {
      if (p.team !== team) continue;
      p.speedMul = b.speed ?? 1;
      p.staminaMul = b.stamina ?? 1;
      p.tackleBonus = b.tackle ?? 0;
      p.passMul = b.pass ?? 1;
      if (p.role === 'GK') {
        p.reachBonus = b.keeperReach ?? 0;
        p.diveMul = b.keeperDive ?? 1;
      }
    }
  }
}

export function clockText(state) {
  const total = Math.min(TUNING.matchSeconds, state.time);
  const mins = Math.floor(total);
  const secs = Math.floor((total - mins) * 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function setBanner(state, text, sub, seconds = 1.6) {
  state.banner = { text, sub, timer: seconds };
}

function resetPositions(state) {
  for (const p of state.players) {
    const fresh = createTeam(p.team, p.kit, state.attackDir[p.team])[p.id % 10];
    p.x = fresh.x; p.y = fresh.y; p.vx = 0; p.vy = 0;
    p.faceX = state.attackDir[p.team]; p.faceY = 0;
    p.stumble = 0; p.dive = 0; p.dashT = 0; p.surgeT = 0; p.boostT = 0;
  }
  state.fireTrail = [];
}

function resetKickoff(state, teamWithBall) {
  resetPositions(state);
  const mf = state.players.find((p) => p.team === teamWithBall && p.role === 'MF');
  mf.x = PITCH.cx - state.attackDir[teamWithBall] * 14;
  mf.y = PITCH.cy;
  attachToOwner(state.ball, mf);
  state.activeId[teamWithBall] = mf.id;
  state.activeId[1 - teamWithBall] = state.players.find((p) => p.team === 1 - teamWithBall && p.role === 'MF').id;
}

function onGoal(state, scoringTeam) {
  state.score[scoringTeam] += 1;
  state.lastScorer = scoringTeam;
  state.phase = 'goal';
  state.phaseTimer = TUNING.goalPause;
  // Freeze the last 1.8 seconds for the slow-motion replay.
  const lastT = state.replayBuf.length ? state.replayBuf[state.replayBuf.length - 1].t : state.time;
  state.replay = {
    frames: state.replayBuf.filter((f) => f.t >= lastT - 1.8),
    team: scoringTeam,
  };
  state.replayBuf = [];
  state.events.push({ type: 'goal', team: scoringTeam });
  state.events.push({ type: 'whistle', long: false });
  // Credit the scorer, and the assist when a completed pass set the shot up.
  const scorer = state.ball.lastTouch;
  let assistPlayer = null;
  if (scorer && scorer.team === scoringTeam) {
    scorer.stats.goals += 1;
    const lp = state.lastPass;
    if (lp && lp.team === scoringTeam && lp.player !== scorer && state.time - lp.time < 7) {
      lp.player.stats.assists += 1;
      assistPlayer = lp.player;
    }
    state.scorers.push({
      name: scorer.name,
      team: scoringTeam,
      minute: Math.min(90, Math.floor(state.time)),
      assistName: assistPlayer ? assistPlayer.name : null,
    });
  }
  state.lastPass = null;
  const late = state.time >= TUNING.lateGoalMinute;
  const level = state.score[0] === state.score[1];
  const leadChange = Math.abs(state.score[0] - state.score[1]) === 1;
  if (late) {
    commentaryOn(state, 'lateGoal', { team: scoringTeam, scorer, assist: assistPlayer });
  } else {
    commentaryOn(state, 'goal', { team: scoringTeam, scorer, assist: assistPlayer });
  }
  if (late) {
    // Stoppage-time drama: the goal phase plays in slow motion.
    state.slowmoT = TUNING.slowmoSeconds * TUNING.slowmoFactor;
    const stunner = level || leadChange;
    setBanner(state, stunner ? 'STOPPAGE-TIME STUNNER!' : 'LATE GOAL!',
      `${teamName(state, scoringTeam)} score — ${state.score[0]}–${state.score[1]}`, TUNING.goalPause);
    state.events.push({ type: 'lateGoal', team: scoringTeam, stunner });
  } else {
    setBanner(state, 'GOAL!', `${teamName(state, scoringTeam)} score — ${state.score[0]}–${state.score[1]}`, TUNING.goalPause);
  }
}

function onOutOfBounds(state, kind) {
  const ball = state.ball;
  const lastTeam = ball.lastTouch ? ball.lastTouch.team : 0;
  const other = 1 - lastTeam;
  let entitled, label, bx, by;
  if (kind === 'out-top' || kind === 'out-bottom') {
    entitled = other; label = 'Throw-in';
    bx = Math.max(PITCH.x + 20, Math.min(PITCH.right - 20, ball.x));
    by = kind === 'out-top' ? PITCH.y + 14 : PITCH.bottom - 14;
  } else {
    const goalTeam = kind === 'out-left' ? (state.attackDir[0] < 0 ? 0 : 1) : (state.attackDir[0] > 0 ? 0 : 1);
    // goalTeam defends this goal; corner if they touched last, else goal kick.
    if (lastTeam === goalTeam) {
      entitled = other; label = 'Corner kick';
      bx = kind === 'out-left' ? PITCH.x + 16 : PITCH.right - 16;
      by = ball.y < PITCH.cy ? PITCH.y + 16 : PITCH.bottom - 16;
    } else {
      entitled = goalTeam; label = 'Goal kick';
      bx = kind === 'out-left' ? PITCH.x + PITCH.sixW : PITCH.right - PITCH.sixW;
      by = PITCH.cy;
    }
  }
  state.phase = 'restart';
  state.phaseTimer = TUNING.restartPause;
  state.restart = { team: entitled, x: bx, y: by, label };
  if (label === 'Corner kick') commentaryOn(state, 'corner', { team: entitled });
  setBanner(state, label, `${teamName(state, entitled)} ball`, TUNING.restartPause);
  state.events.push({ type: 'whistle', long: false });
}

function applyRestart(state) {
  const r = state.restart;
  if (!r) return;
  const taker = state.players
    .filter((p) => p.team === r.team && p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y))[0];
  taker.x = r.x; taker.y = r.y;
  taker.faceX = state.attackDir[r.team]; taker.faceY = 0;
  attachToOwner(state.ball, taker);
  state.activeId[r.team] = taker.id;
  state.restart = null;
}

function switchActive(state, team) {
  const ball = state.ball;
  const candidates = state.players.filter((p) => p.team === team && p.role !== 'GK');
  const sorted = [...candidates].sort((a, b) => distance(a, ball) - distance(b, ball));
  const current = state.activeId[team];
  const next = sorted.find((p) => p.id !== current) || sorted[0];
  if (next) state.activeId[team] = next.id;
}

function doPass(state, owner, aimX, aimY, isThrough) {
  const ball = state.ball;
  if (isThrough) {
    const t = throughTarget(state, owner);
    if (!t) return;
    kickPass(ball, owner, t.x, t.y, TUNING.throughSpeed * (owner.passMul || 1), 'through', t.player);
  } else {
    const mate = bestPassTarget(state, owner, aimX, aimY);
    if (!mate) return;
    const lead = 0.35;
    kickPass(ball, owner, mate.x + mate.vx * lead, mate.y + mate.vy * lead, TUNING.passSpeed * (owner.passMul || 1), 'pass', mate);
  }
  state.stats.passes[owner.team] += 1;
  state.ball.passFromX = owner.x;
  state.ball.passKind = isThrough ? 'through' : 'pass';
  state.events.push({ type: 'kick', power: 0.4 });
}

function addMomentum(state, team, amount) {
  state.momentum[team] = Math.max(0, Math.min(100, state.momentum[team] + amount));
  state.surge[team] = state.momentum[team] >= 70;
  state.strikeArmed[team] = state.momentum[team] >= 100;
}

function onTurnover(state, teamLosingBall) {
  state.momentum[teamLosingBall] *= 0.5;
  state.passChain[teamLosingBall] = 0;
  state.surge[teamLosingBall] = state.momentum[teamLosingBall] >= 70;
  state.prevSurge[teamLosingBall] = state.surge[teamLosingBall];
  state.strikeArmed[teamLosingBall] = false;
  state.lastPass = null;
}

// --- Captain skills ---------------------------------------------------------
// One skill per captain, on a cooldown: Ember's Blaze Dash leaves a fire trail,
// Tide's Tidal Surge shrugs off tackles, Gale's Gale Cross switches play in one
// long ball, Basalt's Stone Wall hardens the defence around its captain.
export function trySkill(state, team) {
  const slot = state.skill[team];
  const cap = captainOf(state, team);
  if (!cap || slot.cd > 0 || state.phase !== 'play') return false;
  const kit = TEAMS[state.teams[team]];
  if (slot.id === 'gale-cross' && state.ball.owner !== cap) return false;
  slot.cd = kit.skill.cooldown;
  if (slot.id === 'blaze-dash') {
    cap.dashT = TUNING.dashSeconds;
    cap.trailTimer = 0;
  } else if (slot.id === 'tidal-surge') {
    cap.surgeT = TUNING.surgeSeconds;
  } else if (slot.id === 'stone-wall') {
    slot.wallT = TUNING.wallSeconds;
  } else if (slot.id === 'gale-cross') {
    // One long diagonal to the farthest teammate, who takes it at full stride.
    const mates = state.players.filter((p) => p.team === team && p !== cap && p.role !== 'GK');
    const target = mates.sort((a, b) => Math.abs(b.y - cap.y) - Math.abs(a.y - cap.y))[0];
    if (target) {
      kickPass(state.ball, cap, target.x, target.y, 560, 'through', target);
      target.boostT = 1.1;
      state.stats.passes[team] += 1;
      state.ball.passFromX = cap.x;
      state.ball.passKind = 'through';
    }
  }
  state.events.push({ type: 'skill', team, id: slot.id });
  state.ticker = `${cap.name} · ${kit.skill.name}!`;
  state.tickerT = 2.2;
  commentaryOn(state, 'skill', { team, player: cap, skillId: slot.id });
  return true;
}

// --- Star moves --------------------------------------------------------------
// The rainbow flick: the carrier pops the ball over the nearest defender and
// bursts past while he is still turning. Ten-second cooldown per team; the
// crowd and the momentum meter both love it.
export function tryStarMove(state, team) {
  const ball = state.ball;
  if (state.phase !== 'play' || state.starCd[team] > 0) return false;
  const carrier = ball.owner;
  if (!carrier || carrier.team !== team || carrier.role === 'GK') return false;
  const foes = state.players.filter((p) => p.team !== team && p.role !== 'GK');
  const nearest = foes.sort((a, b) => distance(a, carrier) - distance(b, carrier))[0];
  if (!nearest || distance(nearest, carrier) > 66) return false;
  state.starCd[team] = 10;
  const dir = state.attackDir[team];
  const tx = carrier.x + dir * 96;
  const ty = carrier.y + (carrier.y < PITCH.cy ? 26 : -26);
  kickPass(ball, carrier, tx, ty, 310, 'through', carrier);
  ball.vz = 340;
  ball.z = 6;
  ball.flickAir = 0.32;
  nearest.stumble = 0.75;
  carrier.boostT = 0.85;
  addMomentum(state, team, 12);
  state.ticker = `${carrier.name} · RAINBOW FLICK!`;
  state.tickerT = 2.4;
  commentaryOn(state, 'starMove', { team, player: carrier });
  state.events.push({ type: 'starMove', team });
  state.events.push({ type: 'crowdRise' });
  return true;
}

function tickSkills(state, dt) {
  for (let team = 0; team < 2; team++) {
    if (state.starCd[team] > 0) state.starCd[team] -= dt;
    const slot = state.skill[team];
    if (slot.cd > 0) slot.cd -= dt;
    if (slot.wallT > 0) {
      slot.wallT -= dt;
      const cap = captainOf(state, team);
      for (const p of state.players) {
        if (p.team === team && distance(p, cap) <= TUNING.wallRadius) {
          p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * 1.2 * dt);
        }
      }
    }
    const cap = captainOf(state, team);
    if (cap && cap.dashT > 0) {
      cap.trailTimer = (cap.trailTimer || 0) - dt;
      if (cap.trailTimer <= 0) {
        cap.trailTimer = 0.05;
        state.fireTrail.push({ x: cap.x, y: cap.y, ttl: TUNING.fireTrailSeconds, team });
      }
    }
  }
  // Fire hazards: opponents who run through the trail stumble and spill the ball.
  state.fireTrail = state.fireTrail.filter((f) => (f.ttl -= dt) > 0);
  for (const f of state.fireTrail) {
    for (const p of state.players) {
      if (p.team === f.team || p.stumble > 0) continue;
      if (Math.hypot(p.x - f.x, p.y - f.y) < 16) {
        p.stumble = TUNING.fireStumble;
        if (state.ball.owner === p) {
          onTurnover(state, p.team);
          state.ball.owner = null;
          state.ball.kind = 'loose';
          state.ball.vx = p.faceX * 120; state.ball.vy = p.faceY * 120;
          state.events.push({ type: 'fireSpill', team: f.team });
        }
      }
    }
  }
  if (state.tickerT > 0) state.tickerT -= dt;
  // Announce a fresh lane read once, when a defence first shades a flank.
  for (let team = 0; team < 2; team++) {
    const fav = readLane(state, team);
    if (fav >= 0 && state.readShown[team] !== fav) {
      state.readShown[team] = fav;
      state.ticker = `${teamName(state, team)} reads the ${laneName(fav)} — lane covered`;
      state.tickerT = 3;
      commentaryOn(state, 'laneRead', { team, laneName: laneName(fav) });
      state.events.push({ type: 'laneRead', team, lane: fav });
    }
  }
}

function doShoot(state, owner, aimX, aimY, charge) {
  const team = owner.team;
  const isStrike = state.strikeArmed[team] && state.momentum[team] >= 100;
  kickShot(state.ball, owner, aimX - owner.x, aimY - owner.y, charge);
  state.ball.shotId = (state.ball.shotId || 0) + 1;
  // The keeper reads the shot with a small error; well-placed corners beat him.
  state.ball.keeperError = (state.rng() - 0.5) * (isStrike ? 84 : 62);
  // Season edge: a finisher's shots run hotter and wrong-foot the keeper.
  const edge = state.buffs[team];
  if (edge) {
    state.ball.vx *= edge.shot ?? 1;
    state.ball.vy *= edge.shot ?? 1;
    state.ball.keeperError += (state.rng() < 0.5 ? -1 : 1) * (edge.keeperErr ?? 0);
  }
  // Rabona: the wrapped-leg strike bends away late and fools the read.
  if (state.rabonaArmed[team]) {
    state.rabonaArmed[team] = false;
    const bend = (state.ball.vy >= 0 ? 1 : -1) * 110;
    state.ball.vy += bend;
    state.ball.vz += 24;
    state.ball.keeperError += (state.rng() < 0.5 ? -1 : 1) * 30;
    state.ticker = `${owner.name} · RABONA!`;
    state.tickerT = 2.4;
    commentaryOn(state, 'rabona', { team, player: owner });
    state.events.push({ type: 'rabona', team });
    addMomentum(state, team, 8);
  }
  if (isStrike) {
    // Ember Strike: faster, higher, burning trail, crowd rises before it lands.
    state.ball.vx *= 1.28; state.ball.vy *= 1.28;
    state.ball.vz += 55;
    state.ball.ember = true;
    state.emberStrikes[team] += 1;
    state.momentum[team] = 40;
    state.surge[team] = false;
    state.strikeArmed[team] = false;
    state.passChain[team] = 0;
    setBanner(state, 'EMBER STRIKE!', 'The crowd is on its feet', 1.4);
    commentaryOn(state, 'emberStrike', { team, player: owner });
    state.events.push({ type: 'emberStrike', team });
    state.events.push({ type: 'crowdRise' });
  } else {
    state.ball.ember = false;
  }
  state.stats.shots[team] += 1;
  owner.stats.shots += 1;
  state.events.push({ type: 'kick', power: 0.5 + charge * 0.5 });
}

export function tryTackle(state, tackler) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team === tackler.team || tackler.tackleCd > 0) return;
  // Tidal Surge: the carrier rides the challenge and the tackler stumbles.
  if (ball.owner.surgeT > 0) {
    tackler.tackleCd = TUNING.tackleCooldown;
    tackler.stumble = 0.3;
    state.events.push({ type: 'surgeShrug', team: ball.owner.team });
    return;
  }
  tackler.tackleCd = TUNING.tackleCooldown;
  tackler.stamina = Math.max(0, tackler.stamina - 6);
  // Stone Wall: defenders near their captain reach further. A signed wall
  // (career edge) reaches further still.
  let range = TUNING.tackleRange + (tackler.tackleBonus || 0);
  const slot = state.skill[tackler.team];
  if (slot.wallT > 0 && distance(tackler, captainOf(state, tackler.team)) <= TUNING.wallRadius) {
    range += TUNING.wallTackleBonus;
  }
  if (distance(tackler, ball.owner) <= range) {
    const victim = ball.owner;
    victim.stumble = 0.55;
    onTurnover(state, victim.team);
    attachToOwner(ball, tackler);
    state.stats.tackles[tackler.team] += 1;
    tackler.stats.tackles += 1;
    state.events.push({ type: 'tackle', team: tackler.team });
    if (state.commentary.quietT > 1.6) commentaryOn(state, 'tackle', { team: tackler.team, player: tackler });
    state.activeId[tackler.team] = tackler.id;
  }
}

function collectBall(state) {
  const ball = state.ball;
  if (ball.owner) return;
  if (ball.flickAir > 0) return; // a flicked ball arcs over everyone first
  const speed = ballSpeed(ball);
  for (const p of state.players) {
    const d = distance(p, ball);
    const isTarget = ball.target === p;
    const radius = isTarget ? TUNING.collectRadius + 8 : TUNING.interceptRadius;
    if (d > radius) continue;
    if (ball.z > 46) continue;
    if (p.role === 'GK') continue; // keepers handled separately
    const sameTeam = ball.lastTouch && ball.lastTouch.team === p.team;
    if (!sameTeam && ball.grace > 0) continue;
    if (speed > 560 && !isTarget) continue; // too hot to control
    const wasPass = ball.kind === 'pass' || ball.kind === 'through';
    p.decisionCd = 0.55 + state.rng() * 0.35; // settle on the ball before the next decision
    const fromX = ball.passFromX ?? ball.x;
    const passKind = ball.passKind || ball.kind;
    attachToOwner(ball, p);
    ball.ember = false;
    if (wasPass && sameTeam) {
      state.stats.passesDone[p.team] += 1;
      state.passChain[p.team] += 1;
      state.bestChain[p.team] = Math.max(state.bestChain[p.team], state.passChain[p.team]);
      state.lanes[p.team][laneOf(p.y)] += 1;
      state.lastPass = { player: ball.lastTouch, team: p.team, time: state.time };
      let gain = passKind === 'through' ? 13 : 9;
      const crossedHalf = (fromX - PITCH.cx) * state.attackDir[p.team] < 0 && (p.x - PITCH.cx) * state.attackDir[p.team] > 0;
      if (crossedHalf) gain += 5;
      addMomentum(state, p.team, gain);
      if (state.surge[p.team]) state.events.push({ type: 'surge', team: p.team });
      if (state.surge[p.team] && !state.prevSurge[p.team]) {
        commentaryOn(state, 'surge', { team: p.team });
      }
      state.prevSurge[p.team] = state.surge[p.team];
    }
    if (!sameTeam && wasPass) {
      state.events.push({ type: 'intercept', team: p.team });
      commentaryOn(state, 'intercept', { team: p.team, player: p });
      if (ball.lastTouch) onTurnover(state, ball.lastTouch.team);
    }
    state.activeId[p.team] = p.id;
    return;
  }
}

function keeperLogic(state, gk, dt) {
  const ball = state.ball;
  const dir = state.attackDir[gk.team];
  const gx = ownGoalX(state, gk.team);
  if (ball.owner === gk) {
    gk.holdTimer = (gk.holdTimer || 0) + dt;
    moveToward(gk, gx + dir * 40, PITCH.cy, false, dt, true, 6, envFor(state));
    if (gk.holdTimer > 1.1) {
      gk.holdTimer = 0;
      const mate = bestPassTarget(state, gk, gk.x + dir * 300, PITCH.cy);
      if (mate) doPass(state, gk, mate.x, mate.y, false);
    }
    return;
  }
  const incoming = !ball.owner && ball.kind === 'shot' && Math.sign(ball.vx) === -dir && ballSpeed(ball) > 240;
  if (incoming) {
    if (gk.reaction === undefined || gk.reactionShot !== ball.shotId) {
      gk.reactionShot = ball.shotId;
      gk.reaction = 0.16 + state.rng() * 0.1; // human reaction delay before the dive
    }
    gk.reaction -= dt;
    const tCross = Math.abs((gx - ball.x) / (ball.vx || 1));
    const predY = ball.y + ball.vy * tCross + (ball.keeperError || 0);
    const clampedY = Math.max(PITCH.cy - PITCH.goalHalf - 6, Math.min(PITCH.cy + PITCH.goalHalf + 6, predY));
    if (Math.abs(clampedY - gk.y) > 24 && gk.dive <= 0) {
      gk.dive = 0.5; gk.diveDirY = Math.sign(clampedY - gk.y);
    }
    const diveSpeed = (gk.reaction > 0 ? 110 : gk.dive > 0 ? TUNING.keeperDiveSpeed : 240) * (gk.diveMul || 1);
    const dy = clampedY - gk.y;
    gk.y += Math.sign(dy) * Math.min(Math.abs(dy), diveSpeed * dt);
    gk.x = gx + dir * 18;
    gk.faceX = -dir; gk.faceY = Math.sign(dy) * 0.6;
    const d = distance(gk, ball);
    if (d <= TUNING.keeperReach + (gk.reachBonus || 0) && ball.z < 58) {
      if (ballSpeed(ball) < 520) {
        attachToOwner(ball, gk);
        state.events.push({ type: 'save', team: gk.team, caught: true });
      } else {
        ball.vx = dir * 300; ball.vy = (ball.y < PITCH.cy ? -1 : 1) * 260;
        ball.vz = 160; ball.kind = 'loose'; ball.target = null;
        state.events.push({ type: 'save', team: gk.team, caught: false });
      }
      state.stats.saves[gk.team] += 1;
      gk.stats.saves += 1;
      commentaryOn(state, 'save', { team: gk.team, player: gk });
    }
    return;
  }
  const t = shapeTarget(state, gk);
  moveToward(gk, t.x, t.y, false, dt, false, 6, envFor(state));
  // Scoop up slow loose balls near the box.
  if (!ball.owner && ball.z < 20 && ballSpeed(ball) < 300 && distance(gk, ball) < 30) {
    attachToOwner(ball, gk);
  }
}

function updateTeamAI(state, team, humanInput, dt) {
  const ball = state.ball;
  const env = envFor(state);
  const active = state.players.find((p) => p.id === state.activeId[team]);
  const { presser, container } = pressingRoles(state, team);
  const mentality = MENTALITIES[state.mentality[team]];

  if (humanInput && humanInput.skill) trySkill(state, team);

  for (const p of state.players) {
    if (p.team !== team) continue;
    if (p.role === 'GK') { keeperLogic(state, p, dt); continue; }
    const hasBall = ball.owner === p;
    const isActive = p === active;

    if (isActive && humanInput && !humanInput.autopilot) {
      if (hasBall) {
        movePlayer(p, humanInput.moveX, humanInput.moveY, humanInput.sprint, dt, true, env);
        // Star key: mid-charge it arms the rabona; on the dribble it flicks.
        if (humanInput.star) {
          if (state.chargeHeld[team]) state.rabonaArmed[team] = true;
          else tryStarMove(state, team);
        }
        if (humanInput.pass) doPass(state, p, humanInput.aimX, humanInput.aimY, false);
        else if (humanInput.through) doPass(state, p, humanInput.aimX, humanInput.aimY, true);
        if (humanInput.shootHeld) {
          state.charge[team] = Math.min(1, state.charge[team] + dt / TUNING.shotChargeTime);
          state.chargeHeld[team] = true;
        } else if (state.chargeHeld[team]) {
          doShoot(state, p, humanInput.aimX, humanInput.aimY, Math.max(0.25, state.charge[team]));
          state.charge[team] = 0; state.chargeHeld[team] = false;
        }
      } else if (ball.owner && ball.owner.team !== team) {
        if (humanInput.press) {
          moveToward(p, ball.owner.x, ball.owner.y, true, dt, false, 10, env);
        } else {
          movePlayer(p, humanInput.moveX, humanInput.moveY, humanInput.sprint, dt, false, env);
        }
        if (humanInput.tackle) tryTackle(state, p);
      } else {
        movePlayer(p, humanInput.moveX, humanInput.moveY, humanInput.sprint, dt, false, env);
      }
      continue;
    }

    if (hasBall) {
      // AI carrier (or autopilot-driven active player). Fresh receivers dribble first.
      if (p.decisionCd > 0) {
        moveToward(p, goalX(state, team), PITCH.cy + Math.sin(state.time * 0.8 + p.id) * 50, false, dt, true, 4, env);
        continue;
      }
      const decision = carrierDecision(state, p, state.rng);
      // A flair carrier occasionally flicks it over the presser.
      if (state.starCd[team] <= 0 && state.rng() < 0.006 && tryStarMove(state, team)) {
        moveToward(p, goalX(state, team), PITCH.cy, true, dt, true, 4, env);
        continue;
      }
      if (decision.type === 'skill') {
        trySkill(state, team);
        moveToward(p, goalX(state, team), PITCH.cy, true, dt, true, 4, env);
      } else if (decision.type === 'shoot') {
        doShoot(state, p, decision.aimX, decision.aimY, decision.charge);
      } else if (decision.type === 'pass') {
        doPass(state, p, decision.player.x, decision.player.y, false);
      } else if (decision.type === 'through') {
        doPass(state, p, decision.x, decision.y, true);
      } else {
        moveToward(p, decision.x, decision.y, decision.sprint, dt, true, 4, env);
      }
      continue;
    }

    if (ball.owner && ball.owner.team !== team) {
      if (p === presser) {
        if (mentality.contain) {
          // Defensive: stay goal-side, shepherd the carrier wide, lunge rarely.
          const gx = ownGoalX(state, team);
          const cx = ball.owner.x + (gx - ball.owner.x) * 0.22;
          const cy = ball.owner.y + (PITCH.cy - ball.owner.y) * 0.18;
          moveToward(p, cx, cy, false, dt, false, 10, env);
          if (distance(p, ball.owner) < TUNING.tackleRange - 6 && state.rng() < 0.004) tryTackle(state, p);
        } else {
          // Ember Surge: the presser closes down at full sprint (stamina is the brake).
          moveToward(p, ball.owner.x, ball.owner.y, mentality.press > 0.3 || state.surge[team], dt, false, 12, env);
          if (distance(p, ball.owner) < TUNING.tackleRange - 4 && state.rng() < 0.012) tryTackle(state, p);
        }
      } else if (p === container) {
        const gx = ownGoalX(state, team);
        if (mentality.secondPress && distance(p, ball.owner) < 250) {
          // Attacking: the second man hunts in a pair and cuts the escape pass.
          moveToward(p, ball.owner.x, ball.owner.y, true, dt, false, 14, env);
          if (distance(p, ball.owner) < TUNING.tackleRange - 4 && state.rng() < 0.010) tryTackle(state, p);
        } else {
          moveToward(p, (ball.owner.x + gx) / 2, ball.owner.y * 0.6 + PITCH.cy * 0.4, false, dt, false, 10, env);
        }
      } else {
        const t = shapeTarget(state, p);
        moveToward(p, t.x, t.y, false, dt, false, 6, env);
      }
      continue;
    }

    if (!ball.owner && ball.target === p) {
      moveToward(p, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, true, dt, false, 4, env);
      continue;
    }
    if (!ball.owner && ball.kind === 'loose') {
      const sorted = state.players.filter((q) => q.team === team && q.role !== 'GK')
        .sort((a, b) => distance(a, ball) - distance(b, ball));
      if (sorted[0] === p) { moveToward(p, ball.x, ball.y, true, dt, false, 4, env); continue; }
    }
    const t = shapeTarget(state, p);
    const sprint = Math.hypot(t.x - p.x, t.y - p.y) > 150;
    moveToward(p, t.x, t.y, sprint, dt, false, 6, env);
  }

  if (humanInput) {
    if (humanInput.switchPlayer) switchActive(state, team);
    if (humanInput.mentality >= 0 && humanInput.mentality <= 2) state.mentality[team] = humanInput.mentality;
  }
  // Auto-switch: when our team gains the ball the receiver becomes active (in collectBall);
  // when defending, keep the active player the closest presser for human control.
  if (humanInput && !humanInput.autopilot && ball.owner && ball.owner.team !== team && presser) {
    if (distance(presser, ball) < distance(active, ball) - 40) state.activeId[team] = presser.id;
  }
}

export function stepMatch(state, inputs, dt) {
  state.events = [];
  if (state.banner.timer > 0) state.banner.timer -= dt;
  if (state.slowmoT > 0) state.slowmoT -= dt;
  if (state.phase === 'fulltime') return state;

  if (state.phase === 'shootout') {
    const so = state.shootout;
    const humanInput = state.humanTeam >= 0 ? inputs[state.humanTeam] : null;
    stepShootout(so, humanInput, dt, state.rng);
    for (const ev of so.events) {
      state.events.push(ev);
      if (ev.type === 'penGoal' || ev.type === 'penSave' || ev.type === 'penMiss') {
        const shooter = state.players.find((q) => q.team === ev.team && q.captain)
          || state.players.find((q) => q.team === ev.team && q.role === 'FW');
        const keeper = state.players.find((q) => q.team === 1 - ev.team && q.role === 'GK');
        if (ev.type === 'penGoal') commentaryOn(state, 'shootoutGoal', { team: ev.team, player: shooter });
        else if (ev.type === 'penSave') commentaryOn(state, 'shootoutSave', { team: 1 - ev.team, player: keeper });
        else commentaryOn(state, 'shootoutMiss', { team: ev.team, player: shooter });
      }
    }
    tickCommentary(state, dt);
    setBanner(state, 'PENALTIES', shootoutBanner(so, [teamName(state, 0), teamName(state, 1)]), 0.5);
    if (so.phase === 'done') finishMatch(state, so.winner);
    return state;
  }

  if (state.phase === 'kickoff' || state.phase === 'goal' || state.phase === 'restart' || state.phase === 'halftime') {
    state.phaseTimer -= dt;
    tickCommentary(state, dt);
    // Players drift back to shape during pauses.
    for (const p of state.players) {
      const t = shapeTarget(state, p);
      moveToward(p, t.x, t.y, false, dt, state.ball.owner === p, 6, envFor(state));
    }
    if (state.ball.owner) attachToOwner(state.ball, state.ball.owner);
    if (state.phaseTimer <= 0) {
      if (state.phase === 'goal') { resetKickoff(state, 1 - state.lastScorer); state.phase = 'kickoff'; state.phaseTimer = 0.7; setBanner(state, 'KICK OFF', '', 0.8); }
      else if (state.phase === 'restart') { applyRestart(state); state.phase = 'play'; }
      else if (state.phase === 'halftime') { resetKickoff(state, 1); state.phase = 'kickoff'; state.phaseTimer = 0.9; setBanner(state, 'SECOND HALF', 'Teams switch sides', 1.2); commentaryOn(state, 'kickoff', { stadium: STADIUMS[state.stadium].name }); state.events.push({ type: 'whistle', long: false }); }
      else { state.phase = 'play'; state.events.push({ type: 'whistle', long: false }); }
    }
    return state;
  }

  state.time += dt;
  tickCommentary(state, dt);
  if (state.half === 1 && state.time >= TUNING.halfSeconds) {
    state.half = 2;
    state.attackDir = [-1, 1];
    state.phase = 'halftime';
    state.phaseTimer = 2.0;
    state.halfStats = statsSnapshot(state);
    const note = state.score[0] === state.score[1]
      ? 'Nothing between them at the break.'
      : `${teamName(state, state.score[0] > state.score[1] ? 0 : 1)} lead at the break.`;
    commentaryOn(state, 'halftime', { note });
    setBanner(state, 'HALF TIME', `${state.score[0]}–${state.score[1]} · teams switch sides`, 2.0);
    state.events.push({ type: 'whistle', long: true });
    return state;
  }
  if (state.time >= TUNING.matchSeconds) {
    if (state.knockout && state.score[0] === state.score[1]) {
      state.phase = 'shootout';
      state.shootout = createShootout(state.humanTeam);
      setBanner(state, 'PENALTIES', 'Level at full time — five kicks each', 2.2);
      state.events.push({ type: 'whistle', long: true });
      return state;
    }
    finishMatch(state, state.score[0] === state.score[1] ? -1 : state.score[0] > state.score[1] ? 0 : 1);
    return state;
  }

  updateTeamAI(state, 0, inputs[0], dt);
  updateTeamAI(state, 1, inputs[1], dt);
  tickSkills(state, dt);

  const ball = state.ball;
  if (ball.owner) {
    attachToOwner(ball, ball.owner);
    state.stats.possession[ball.owner.team] += dt;
    // Momentum decays when the carrier stands still: shape a move, do not stall.
    const team = ball.owner.team;
    const ownerSpeed = Math.hypot(ball.owner.vx, ball.owner.vy);
    if (ownerSpeed < 40) {
      state.stillTimer[team] += dt;
      if (state.stillTimer[team] > 1.2) addMomentum(state, team, -6 * dt);
    } else {
      state.stillTimer[team] = 0;
    }
  } else {
    const ev = stepFreeBall(ball, dt, envFor(state));
    if (ev === 'goal-left' || ev === 'goal-right') {
      const scoringTeam = ev === 'goal-left' ? (state.attackDir[0] < 0 ? 0 : 1) : (state.attackDir[0] > 0 ? 0 : 1);
      onGoal(state, scoringTeam);
    } else if (ev === 'post') {
      state.stats.posts[ball.lastTouch ? ball.lastTouch.team : 0] += 1;
      state.events.push({ type: 'post' });
      commentaryOn(state, 'post', { team: ball.lastTouch ? ball.lastTouch.team : 0 });
      setBanner(state, 'OFF THE POST!', '', 1.0);
    } else if (ev && ev.startsWith('out-')) {
      onOutOfBounds(state, ev);
    } else {
      collectBall(state);
    }
  }
  recordReplayFrame(state);
  return state;
}

// Rolling snapshot of every body on the pitch, kept for the goal replay.
function recordReplayFrame(state) {
  const ball = state.ball;
  state.replayBuf.push({
    t: state.time,
    bx: ball.x, by: ball.y, bz: ball.z,
    ownerId: ball.owner ? ball.owner.id : -1,
    pos: state.players.map((p) => [p.x, p.y, p.faceX, p.faceY, p.runPhase]),
  });
  while (state.replayBuf.length > 2 && state.replayBuf[0].t < state.time - 4.2) {
    state.replayBuf.shift();
  }
}

// The replay frame to draw during the goal phase: celebration first, then
// the build-up and strike again at half speed. Null outside the replay.
export function replayFrame(state) {
  if (state.phase !== 'goal' || !state.replay || state.replay.frames.length < 2) return null;
  const elapsed = TUNING.goalPause - state.phaseTimer;
  if (elapsed < 0.7) return null;
  const frames = state.replay.frames;
  const t0 = frames[0].t;
  const span = frames[frames.length - 1].t - t0;
  const rt = Math.min(span, (elapsed - 0.7) * 0.55);
  let frame = frames[frames.length - 1];
  for (const f of frames) {
    if (f.t - t0 >= rt) { frame = f; break; }
  }
  return frame;
}

function finishMatch(state, winner) {
  state.winner = winner;
  state.phase = 'fulltime';
  state.awards = computeAwards(state);
  commentaryOn(state, 'fulltime', { winner });
  const pens = state.shootout ? ` · pens ${state.shootout.kicks[0].filter(Boolean).length}–${state.shootout.kicks[1].filter(Boolean).length}` : '';
  setBanner(state, 'FULL TIME', `${state.score[0]}–${state.score[1]}${pens}`, 99);
  state.events.push({ type: 'whistle', long: true });
  state.events.push({ type: 'fulltime' });
}

// A frozen copy of the numbers the stat screens show: score, possession,
// shots, pass accuracy, defensive work and the scorer list so far.
export function statsSnapshot(state) {
  const s = state.stats;
  return {
    score: [...state.score],
    possession: possessionPercent(state),
    shots: [...s.shots],
    passes: [...s.passes],
    passesDone: [...s.passesDone],
    passAccuracy: [passAccuracy(state, 0), passAccuracy(state, 1)],
    tackles: [...s.tackles],
    saves: [...s.saves],
    posts: [...s.posts],
    scorers: state.scorers.map((g) => ({ ...g })),
  };
}

export function passAccuracy(state, team) {
  const attempted = state.stats.passes[team];
  if (attempted <= 0) return 100;
  return Math.round((state.stats.passesDone[team] / attempted) * 100);
}

// End-of-match honours from the per-player tallies: goals weigh most, then
// assists, defensive work and ground covered.
export function computeAwards(state) {
  const rated = state.players.map((p) => ({
    player: p,
    rating: p.stats.goals * 3 + p.stats.assists * 2 + p.stats.tackles * 0.7
      + p.stats.saves * 1.2 + p.stats.shots * 0.25 + p.distance / 400,
  }));
  const pick = (score) => [...state.players].sort((a, b) => score(b) - score(a))[0];
  const mvp = [...rated].sort((a, b) => b.rating - a.rating)[0];
  return {
    mvp: { name: mvp.player.name, team: mvp.player.team, rating: Math.round(mvp.rating * 10) / 10 },
    topScorer: pick((p) => p.stats.goals),
    playmaker: pick((p) => p.stats.assists),
    wall: pick((p) => p.stats.tackles + p.stats.saves),
    engine: pick((p) => p.distance),
    bestChain: Math.max(state.bestChain[0], state.bestChain[1]),
  };
}

export function possessionPercent(state) {
  const total = state.stats.possession[0] + state.stats.possession[1];
  if (total <= 0) return [50, 50];
  const a = Math.round((state.stats.possession[0] / total) * 100);
  return [a, 100 - a];
}
