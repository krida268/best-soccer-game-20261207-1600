// Ember League Season: an eight-round career. Ember Foxes play one league
// match per round while the other two clubs settle theirs with the same match
// engine, so the table moves even when you are not on the pitch. Between
// rounds the transfer window opens: sign one of three free agents and the
// squad carries that edge for the rest of the season. Rivals sharpen late —
// rounds six to eight bring quicker, fitter opponents. Finish top of the
// table after round eight to lift the Season Shield.
import { simulateMatch } from './tournament.js';

export const SEASON_ROUNDS = 8;

// Ember's fixture list: every rival twice, then the two return grudge matches.
const OPPONENTS = [1, 2, 3, 2, 1, 3, 1, 2];
const ROUND_WEATHER = ['clear', 'wind', 'rain', 'clear', 'rain', 'wind', 'rain', 'wind'];
const ROUND_STADIUM = ['ember-dome', 'skyport', 'storm-bowl', 'skyport', 'grand-ember', 'storm-bowl', 'grand-ember', 'grand-ember'];

// The free-agent pool. Each signing stacks one permanent squad edge; the
// window offers three at a time, rotating by seed and round.
export const SIGNINGS = [
  { id: 'vex', name: 'Vex, the winger', blurb: 'Squad pace +6%', apply: (b) => { b.speed *= 1.06; } },
  { id: 'bramwall', name: 'Bramwall, keeper coach', blurb: 'Keeper reach +5, dives 10% quicker', apply: (b) => { b.keeperReach += 5; b.keeperDive *= 1.1; } },
  { id: 'solenne', name: 'Solenne, the engine', blurb: 'Sprint stamina drain −18%', apply: (b) => { b.stamina *= 0.82; } },
  { id: 'kaito', name: 'Kaito, the finisher', blurb: 'Shots 7% hotter, harder to read', apply: (b) => { b.shot *= 1.07; b.keeperErr += 10; } },
  { id: 'mira', name: 'Mira, the metronome', blurb: 'Passes fly 8% quicker', apply: (b) => { b.pass *= 1.08; } },
  { id: 'dain2', name: 'Odo, the wall', blurb: 'Tackles reach 5px further', apply: (b) => { b.tackle += 5; } },
  { id: 'pavel', name: 'Pavel, the presser', blurb: 'Pace +3%, tackles reach 3px further', apply: (b) => { b.speed *= 1.03; b.tackle += 3; } },
  { id: 'yuna', name: 'Yuna, the sniper', blurb: 'Shots 5% hotter, keeper read worsens', apply: (b) => { b.shot *= 1.05; b.keeperErr += 6; } },
];

export function freshBuffs() {
  return { speed: 1, keeperReach: 0, keeperDive: 1, stamina: 1, shot: 1, keeperErr: 0, pass: 1, tackle: 0 };
}

export function createCareer(seed = 1) {
  return {
    seed,
    round: 0,               // next round to play, 0..7; 8 = season over
    stage: 'table',         // table | transfer | champion | finished
    table: [0, 1, 2, 3].map((kit) => ({ kit, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })),
    fixtures: [],           // played rounds: { round, player: result, other: result }
    buffs: freshBuffs(),
    signings: [],           // signing ids taken
    offers: [],
    champion: null,
  };
}

function applyResult(career, homeKit, awayKit, score) {
  const home = career.table[homeKit];
  const away = career.table[awayKit];
  home.p += 1; away.p += 1;
  home.gf += score[0]; home.ga += score[1];
  away.gf += score[1]; away.ga += score[0];
  if (score[0] > score[1]) { home.w += 1; away.l += 1; home.pts += 3; }
  else if (score[0] < score[1]) { away.w += 1; home.l += 1; away.pts += 3; }
  else { home.d += 1; away.d += 1; home.pts += 1; away.pts += 1; }
}

export function sortedTable(career) {
  return [...career.table].sort((a, b) =>
    b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.kit - b.kit);
}

export function emberPosition(career) {
  return sortedTable(career).findIndex((r) => r.kit === 0) + 1;
}

// The fixture Ember plays this round, or null once the season is done.
export function careerFixture(career) {
  if (career.round >= SEASON_ROUNDS) return null;
  const r = career.round;
  // Late-season rivals arrive sharper: a small pace and engine edge.
  const rivalBuffs = r >= 5
    ? { ...freshBuffs(), speed: 1.03 + (r - 5) * 0.015, stamina: 0.94 }
    : freshBuffs();
  return {
    home: 0,
    away: OPPONENTS[r],
    weather: ROUND_WEATHER[r],
    stadium: ROUND_STADIUM[r],
    label: `Round ${r + 1} of ${SEASON_ROUNDS}`,
    stage: `Season · Round ${r + 1}`,
    knockout: false,
    buffs: career.buffs,
    buffsAway: rivalBuffs,
    result: null,
  };
}

// Three signings on offer this window: rotate the pool by seed and round,
// skipping anyone already signed.
export function transferOffers(career) {
  const start = Math.abs(career.seed + career.round * 2) % SIGNINGS.length;
  const offers = [];
  for (let i = 0; i < SIGNINGS.length && offers.length < 3; i++) {
    const s = SIGNINGS[(start + i) % SIGNINGS.length];
    if (!career.signings.includes(s.id)) offers.push(s);
  }
  return offers;
}

export function takeSigning(career, signingId) {
  const signing = SIGNINGS.find((s) => s.id === signingId);
  if (!signing || career.signings.includes(signingId)) return null;
  signing.apply(career.buffs);
  career.signings.push(signingId);
  career.stage = career.round >= SEASON_ROUNDS ? 'finished' : 'table';
  return signing;
}

// Record Ember's match, simulate the other fixture of the round, move the
// table, and open the transfer window (or close the season).
export function recordCareerResult(career, result) {
  const r = career.round;
  const opponent = OPPONENTS[r];
  applyResult(career, 0, opponent, result.score);
  const others = [1, 2, 3].filter((k) => k !== opponent);
  const other = simulateMatch(career.seed * 17 + r * 31 + 5, others[0], others[1], ROUND_WEATHER[(r + 3) % 8], ROUND_STADIUM[(r + 2) % 8]);
  applyResult(career, others[0], others[1], other.score);
  career.fixtures.push({
    round: r,
    player: { home: 0, away: opponent, score: [...result.score], scorers: result.scorers || [] },
    other: { home: others[0], away: others[1], score: [...other.score], scorers: other.scorers || [] },
  });
  career.round += 1;
  if (career.round >= SEASON_ROUNDS) {
    career.champion = sortedTable(career)[0].kit;
    career.stage = career.champion === 0 ? 'champion' : 'finished';
  } else {
    career.offers = transferOffers(career);
    career.stage = 'transfer';
  }
  return career;
}

// Season Golden Boot across every played fixture.
export function seasonTopScorers(career, limit = 3) {
  const tally = new Map();
  const feed = (scorers) => {
    for (const g of scorers || []) {
      const key = `${g.kit}:${g.name}`;
      const row = tally.get(key) || { name: g.name, kit: g.kit, goals: 0, assists: 0 };
      row.goals += 1;
      tally.set(key, row);
      if (g.assistName) {
        const aKey = `${g.kit}:${g.assistName}`;
        const aRow = tally.get(aKey) || { name: g.assistName, kit: g.kit, goals: 0, assists: 0 };
        aRow.assists += 1;
        tally.set(aKey, aRow);
      }
    }
  };
  for (const f of career.fixtures) { feed(f.player.scorers); feed(f.other.scorers); }
  return [...tally.values()]
    .filter((r) => r.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, limit);
}

// Table rows for the overlay: position, club, record, goal difference, points.
export function tableLines(career, teamNames) {
  return sortedTable(career).map((row, i) => ({
    stage: `${i + 1}`,
    match: `${teamNames[row.kit]}${row.kit === 0 ? ' ★' : ''}`,
    detail: `P${row.p} W${row.w} D${row.d} L${row.l} · GD ${row.gf - row.ga >= 0 ? '+' : ''}${row.gf - row.ga} · ${row.pts} pts`,
  }));
}

export function lastRoundLine(career, teamNames) {
  const f = career.fixtures[career.fixtures.length - 1];
  if (!f) return '';
  const p = f.player;
  const o = f.other;
  return `Round ${f.round + 1}: ${teamNames[p.home]} ${p.score[0]}–${p.score[1]} ${teamNames[p.away]} · ${teamNames[o.home]} ${o.score[0]}–${o.score[1]} ${teamNames[o.away]}`;
}
