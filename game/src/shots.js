// Screenshot staging: runs the real simulation with autopilot drivers, then
// frames the exact moment each cover image needs. Deterministic for a seed.
// Four scenes, one per new system: the rain-soaked Cup Final with a Blaze Dash
// burning (cover), the four-team bracket, a penalty shootout under pressure,
// and the champions screen with the match awards.
import { PITCH } from './config.js';
import { createMatch, stepMatch, trySkill, captainOf, teamName } from './match.js';
import { commentaryOn } from './commentary.js';
import { autopilotInput } from './ai.js';
import { createTournament, nextFixture, recordPlayerResult } from './tournament.js';

const DT = 1 / 60;

function runUntil(state, condition, maxSeconds = 240) {
  let steps = 0;
  while (!condition(state) && steps < maxSeconds / DT) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
    steps += 1;
  }
  return state;
}

function fixtureState(tournament, fixture, seed) {
  return createMatch(seed, {
    home: fixture.home,
    away: fixture.away,
    weather: fixture.weather,
    stadium: fixture.stadium,
    knockout: fixture.knockout,
    humanTeam: 0,
    stage: fixture.stage,
  });
}

// A tournament where Ember has already beaten Gale 2–1 in the semi-final.
function tournamentAtFinal(seed) {
  const t = createTournament(seed);
  recordPlayerResult(t, {
    winner: 0,
    score: [2, 1],
    pens: null,
    scorers: [
      { name: 'Kael', kit: 0, minute: 34, assistName: 'Joss' },
      { name: 'Siro', kit: 2, minute: 58, assistName: null },
      { name: 'Rian', kit: 0, minute: 71, assistName: 'Kael' },
    ],
  });
  return t;
}

// Cover: 87th minute of the Cup Final, rain hammering the Grand Ember Stadium,
// Ember leading 2–1, captain Kael mid Blaze Dash with the fire trail lit and
// Momentum in Ember Surge. The whole game in one frame.
function stageCover(seed) {
  const t = tournamentAtFinal(seed);
  const fixture = nextFixture(t);
  const state = fixtureState(t, fixture, seed + 101);
  runUntil(state, (s) => s.time >= 84 && s.phase === 'play');
  // Frame the moment: 2–1, late, Kael carrying down the right with the dash lit.
  state.score = [2, 1];
  state.scorers = [
    { name: 'Kael', team: 0, minute: 34, assistName: 'Joss' },
    { name: state.players.find((p) => p.team === 1 && p.role === 'FW').name, team: 1, minute: 58, assistName: null },
    { name: 'Rian', team: 0, minute: 71, assistName: 'Kael' },
  ];
  state.stats.possession = [52, 34];
  state.time = 86.4;
  state.half = 2;
  const kael = captainOf(state, 0);
  kael.x = PITCH.cx + 190; kael.y = PITCH.cy - 70;
  kael.vx = 240; kael.vy = 30;
  kael.faceX = 1; kael.faceY = 0.12;
  kael.stamina = 72;
  state.ball.owner = kael;
  state.ball.kind = 'held';
  state.ball.x = kael.x + 14; state.ball.y = kael.y + 2;
  state.ball.lastTouch = kael;
  state.activeId[0] = kael.id;
  state.momentum[0] = 84;
  state.surge[0] = true;
  state.passChain[0] = 6;
  state.skill[0].cd = 0;
  trySkill(state, 0);
  // Let the dash run so the trail paints, then freeze on the burst.
  for (let i = 0; i < 26; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], DT);
    if (state.ball.owner !== kael) { state.ball.owner = kael; state.ball.kind = 'held'; }
  }
  // Freeze with the ball at the captain's feet, mid-dash, trail still burning.
  state.ball.owner = kael;
  state.ball.kind = 'held';
  state.ball.x = kael.x + 15;
  state.ball.y = kael.y + 3;
  state.ball.z = 0;
  state.ball.trail = [];
  state.activeId[0] = kael.id;
  state.banner = { text: '', sub: '', timer: 0 };
  state.ticker = 'Kael · Blaze Dash!';
  state.tickerT = 3;
  state.commentary.current = 'Kael drives at the defence — the crowd rises!';
  state.commentary.currentT = 4;
  state.mentality[0] = 1; // Attacking, as a team chasing a third goal would be
  state.events = [];
  return { state, tournament: t, screen: 'match', excite: 0.7 };
}

// Bracket: the Cup draw after both semi-finals — Ember through, the other
// finalist known, the rain final at the Grand Ember Stadium waiting.
function stageBracket(seed) {
  const t = tournamentAtFinal(seed);
  const fixture = nextFixture(t);
  const state = fixtureState(t, fixture, seed + 101);
  state.banner = { text: '', sub: '', timer: 0 };
  return {
    state,
    tournament: t,
    screen: 'bracket',
    title: 'Ember League Cup',
    sub: 'Ember through — one match from the trophy.',
  };
}

// Shootout: level at full time in the semi-final, Ember's third kick, 2–1 up
// on penalties, the aim reticle parked in the top corner.
function stageShootout(seed) {
  const t = createTournament(seed);
  const fixture = nextFixture(t);
  const state = fixtureState(t, fixture, seed + 7);
  runUntil(state, (s) => s.time >= 88 && s.phase === 'play');
  state.score = [1, 1];
  state.time = 89.6;
  runUntil(state, (s) => s.phase === 'shootout', 30);
  const so = state.shootout;
  so.kicks = [[true, true], [true, false]];
  so.turnTeam = 0;
  so.phase = 'aim';
  so.aimTimer = 0.8;
  so.shot = null;
  state.banner = { text: 'PENALTIES', sub: `${teamName(state, 0)} 2–1 ${teamName(state, 1)} · kick 3`, timer: 3 };
  state.events = [];
  return { state, tournament: t, screen: 'match', shootAim: { x: 0.8, y: 0.72 }, excite: 0.6 };
}

// Half time: the interval stat screen — possession, shots, pass accuracy and
// the scorers so far. Seeds are searched until the first half produced a goal.
function stageHalftime(seed) {
  for (let k = 0; k < 24; k++) {
    const t = tournamentAtFinal(seed + k * 7);
    const fixture = nextFixture(t);
    const state = fixtureState(t, fixture, seed + k * 7 + 101);
    runUntil(state, (s) => s.phase === 'halftime', 120);
    if (state.phase === 'halftime' && state.scorers.length >= 1) {
      state.phaseTimer = 99; // hold the interval screen for the camera
      state.banner = { text: '', sub: '', timer: 0 };
      state.events = [];
      return { state, tournament: t, screen: 'match', excite: 0.35 };
    }
  }
  return stageCover(seed);
}

// Champions: the final played out for real (seed searched until Ember wins),
// then the trophy screen with the bracket and the match awards.
function stageChampion(seed) {
  for (let k = 0; k < 24; k++) {
    const t = tournamentAtFinal(seed + k * 13);
    const fixture = nextFixture(t);
    const state = fixtureState(t, fixture, seed + k * 13 + 101);
    runUntil(state, (s) => s.phase === 'fulltime', 300);
    if (state.winner === 0) {
      recordPlayerResult(t, {
        winner: 0,
        score: [...state.score],
        pens: state.shootout ? state.shootout.kicks.map((kk) => kk.filter(Boolean).length) : null,
        scorers: state.scorers.map((g) => ({
          name: g.name, kit: state.teams[g.team], minute: g.minute, assistName: g.assistName,
        })),
      });
      state.banner = { text: '', sub: '', timer: 0 };
      state.events = [];
      return {
        state,
        tournament: t,
        screen: 'champion',
        title: 'CHAMPIONS!',
        sub: 'Ember Foxes lift the Ember League Cup',
        excite: 1,
      };
    }
  }
  return stageCover(seed);
}

export function stageShot(name, seed = 1) {
  if (name === 'bracket') return stageBracket(seed);
  if (name === 'halftime') return stageHalftime(seed);
  if (name === 'shootout') return stageShootout(seed);
  if (name === 'champion') return stageChampion(seed);
  return stageCover(seed);
}
