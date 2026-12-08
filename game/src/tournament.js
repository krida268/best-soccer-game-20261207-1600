// Ember League Cup: a four-team knockout. The player (Ember Foxes) plays a
// semi-final and, if they survive, the final; the other semi-final is simulated
// with the same match engine. Draws go to penalties. Weather and stadium change
// per round: a crosswind semi at Skyport, a rain-soaked final at Grand Ember.
import { createMatch, stepMatch } from './match.js';
import { autopilotInput } from './ai.js';

export const CUP_TEAMS = [0, 1, 2, 3]; // Ember, Tide, Gale, Basalt

// Run a full AI-versus-AI match (shootout included) and report the result.
export function simulateMatch(seed, home, away, weather = 'clear', stadium = 'ember-dome') {
  const state = createMatch(seed, {
    home, away, weather, stadium, knockout: true, humanTeam: -1, stage: 'Simulated',
  });
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 300 && state.phase !== 'fulltime'; i++) {
    stepMatch(state, [autopilotInput(state, 0), autopilotInput(state, 1)], dt);
  }
  return {
    score: [...state.score],
    winner: state.winner,
    pens: state.shootout ? [state.shootout.kicks[0].filter(Boolean).length, state.shootout.kicks[1].filter(Boolean).length] : null,
    stats: state.stats,
    awards: state.awards,
    // Scorer list with kit indices, for the bracket and the Golden Boot race.
    scorers: state.scorers.map((g) => ({
      name: g.name, kit: state.teams[g.team], minute: g.minute, assistName: g.assistName,
    })),
  };
}

export function createTournament(seed = 1) {
  const otherSemi = simulateMatch(seed * 7 + 3, 1, 3, 'clear', 'ember-dome');
  return {
    seed,
    stage: 'semi',            // semi | final | champion | eliminated
    semis: [
      { home: 0, away: 2, weather: 'wind', stadium: 'skyport', label: 'Semi-final', result: null },
      { home: 1, away: 3, weather: 'clear', stadium: 'ember-dome', label: 'Semi-final', result: otherSemi },
    ],
    final: { home: null, away: null, weather: 'rain', stadium: 'grand-ember', label: 'Final', result: null },
    champion: null,
  };
}

// The fixture the player plays next, or null when the cup is decided for them.
export function nextFixture(t) {
  if (t.stage === 'semi') return { ...t.semis[0], stage: t.semis[0].label, knockout: true };
  if (t.stage === 'final') return { ...t.final, stage: t.final.label, knockout: true };
  return null;
}

export function recordPlayerResult(t, result) {
  if (t.stage === 'semi') {
    t.semis[0].result = result;
    const playerWon = result.winner === 0; // Ember is match team 0 in their semi
    const otherWinner = t.semis[1].result.winner === 0 ? t.semis[1].home : t.semis[1].away;
    if (!playerWon) {
      // The cup goes on without Ember: simulate the final for the bracket.
      const galeKit = t.semis[0].away;
      t.final.home = galeKit;
      t.final.away = otherWinner;
      t.final.result = simulateMatch(t.seed * 13 + 5, galeKit, otherWinner, 'rain', 'grand-ember');
      t.champion = t.final.result.winner === 0 ? galeKit : otherWinner;
      t.stage = 'eliminated';
      return t;
    }
    t.final.home = 0;
    t.final.away = otherWinner;
    t.stage = 'final';
    return t;
  }
  if (t.stage === 'final') {
    t.final.result = result;
    const playerWon = result.winner === 0;
    t.champion = playerWon ? t.final.home : t.final.away;
    t.stage = playerWon ? 'champion' : 'eliminated';
    return t;
  }
  return t;
}

// A one-off quick match: random opponent, weather and stadium drawn from the seed.
export function quickFixture(seed) {
  const opponents = [1, 2, 3];
  const weathers = ['clear', 'rain', 'wind'];
  const stadiums = ['ember-dome', 'skyport', 'storm-bowl'];
  const pick = (arr, n) => arr[Math.abs(n) % arr.length];
  return {
    home: 0,
    away: pick(opponents, seed),
    weather: pick(weathers, Math.floor(seed / 3)),
    stadium: pick(stadiums, Math.floor(seed / 7)),
    label: 'Quick match',
    stage: 'Quick match',
    knockout: false,
    result: null,
  };
}

function scoreText(fixture, teamNames) {
  if (!fixture.result) return `${teamNames[fixture.home]} vs ${teamNames[fixture.away]}`;
  const r = fixture.result;
  const pens = r.pens ? ` (${r.pens[0]}–${r.pens[1]} pens)` : '';
  return `${teamNames[fixture.home]} ${r.score[0]}–${r.score[1]} ${teamNames[fixture.away]}${pens}`;
}

// "Kael 34', Maris 71'" for one fixture, or '' before it is played.
export function scorersText(fixture) {
  if (!fixture.result || !fixture.result.scorers || fixture.result.scorers.length === 0) return '';
  const parts = fixture.result.scorers.map((g) => `${g.name} ${g.minute}'`);
  if (parts.length > 5) return `${parts.slice(0, 5).join(', ')} …`;
  return parts.join(', ');
}

// The Golden Boot race across every played fixture: goals, then assists,
// then the earlier first goal. Returns up to five { name, kit, goals, assists }.
export function topScorers(t, limit = 5) {
  const table = new Map();
  const fixtures = [...t.semis, t.final];
  for (const fixture of fixtures) {
    if (!fixture.result || !fixture.result.scorers) continue;
    for (const g of fixture.result.scorers) {
      const key = `${g.kit}:${g.name}`;
      const row = table.get(key) || { name: g.name, kit: g.kit, goals: 0, assists: 0, firstMinute: 999 };
      row.goals += 1;
      row.firstMinute = Math.min(row.firstMinute, g.minute);
      table.set(key, row);
      if (g.assistName) {
        const aKey = `${g.kit}:${g.assistName}`;
        const aRow = table.get(aKey) || { name: g.assistName, kit: g.kit, goals: 0, assists: 0, firstMinute: 999 };
        aRow.assists += 1;
        table.set(aKey, aRow);
      }
    }
  }
  return [...table.values()]
    .filter((r) => r.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.firstMinute - b.firstMinute)
    .slice(0, limit);
}

// Bracket rows for the overlay: both semis, the final, and the champion when known.
// Played fixtures carry their scorers; the Golden Boot race rides along once
// anyone has scored.
export function bracketLines(t, teamNames) {
  const row = (stage, fixture, detail) => ({
    stage,
    match: scoreText(fixture, teamNames),
    detail: detail || scorersText(fixture) || `${fixture.weather} · ${fixture.stadium.replace(/-/g, ' ')}`,
  });
  const lines = [
    row('Semi-final 1', t.semis[0]),
    row('Semi-final 2', t.semis[1]),
  ];
  if (t.final.home !== null) lines.push(row('Final', t.final));
  else lines.push({ stage: 'Final', match: 'Winners meet', detail: 'rain · grand ember stadium' });
  if (t.champion !== null) lines.push({ stage: 'Champions', match: teamNames[t.champion], detail: 'Ember League Cup' });
  const boot = topScorers(t, 3);
  if (boot.length > 0) {
    lines.push({
      stage: 'Golden Boot',
      match: boot.map((r) => `${r.name} ${r.goals}`).join(' · '),
      detail: boot.map((r) => teamNames[r.kit]).join(' · '),
    });
  }
  return lines;
}
