// Ember League: Ninety Seconds — browser shell.
// Fixed-timestep loop over the DOM-free simulation in match.js. Two ways to play:
// a quick ninety-second match, or the Ember League Cup — a four-team knockout
// where Ember must beat Gale in the semi-final, then win a rain-soaked final
// against whoever survives Tide vs Basalt. Drawn knockout matches go to
// penalties; captains carry one skill each; defences learn your favourite lane.
import { MENTALITIES, PITCH, STADIUMS, TEAMS, TUNING, WEATHERS } from './config.js';
import { createMatch, stepMatch, teamName, teamShort, captainOf, statsSnapshot } from './match.js';
import { autopilotInput } from './ai.js';
import { render, buildCrowd, unprojectPoint } from './render.js';
import { createInput, emptyInput } from './input.js';
import { createAudio } from './audio.js';
import { createTournament, nextFixture, recordPlayerResult, quickFixture, bracketLines, topScorers } from './tournament.js';
import { createCareer, careerFixture, recordCareerResult, takeSigning, tableLines, lastRoundLine, seasonTopScorers, emberPosition, SIGNINGS, SEASON_ROUNDS } from './career.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const els = {
  shootoutDots: document.getElementById('shootout-dots'),
  banner: document.getElementById('banner'),
  bannerText: document.getElementById('banner-text'),
  bannerSub: document.getElementById('banner-sub'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlaySub: document.getElementById('overlay-sub'),
  overlayStats: document.getElementById('overlay-stats'),
  bracket: document.getElementById('bracket'),
  overlayBtn: document.getElementById('overlay-btn'),
  overlayBtn2: document.getElementById('overlay-btn2'),
  overlayBtn3: document.getElementById('overlay-btn3'),
};

const input = createInput(canvas);
const audio = createAudio();
const ui = {
  t: 0,
  crowd: buildCrowd(7),
  excite: 0,
  confetti: [],
  shootAim: { x: 0, y: 0.4 },
  aim: null,          // world-space mouse aim for the carrier's guide line
  trophy: null,       // kit index while the trophy ceremony is on screen
  paused: false,
};

let state = null;
let tournament = null;
let career = null;
let screen = 'menu';       // menu | bracket | match | awards | champion | career | transfer
let paused = false;
let seedBase = 20261208;
let lastExciteKick = 0;

function fixtureMatch(fixture, seed) {
  return createMatch(seed, {
    home: fixture.home,
    away: fixture.away,
    weather: fixture.weather,
    stadium: fixture.stadium,
    knockout: fixture.knockout,
    humanTeam: 0,
    stage: fixture.stage,
    buffs: fixture.buffs || null,
    buffsAway: fixture.buffsAway || null,
  });
}

function startQuickMatch() {
  tournament = null;
  career = null;
  ui.trophy = null;
  seedBase += 17;
  state = fixtureMatch(quickFixture(seedBase), seedBase);
  screen = 'match';
  hideOverlay();
}

function startTournament() {
  seedBase += 31;
  ui.trophy = null;
  career = null;
  tournament = createTournament(seedBase);
  showBracket('Ember League Cup', 'Four teams. One trophy. Ninety seconds a match.');
}

// --- Career Season -------------------------------------------------------------
function startCareer() {
  seedBase += 47;
  ui.trophy = null;
  tournament = null;
  career = createCareer(seedBase);
  showCareerTable('Ember League Season', `Eight rounds. Sign a star each window. Finish top to lift the Shield.`);
}

function careerRowsHtml() {
  const names = TEAMS.map((t) => t.name);
  const rows = tableLines(career, names)
    .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span class="bracket-match">${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`);
  const boot = seasonTopScorers(career, 3);
  if (boot.length) {
    rows.push(`<div class="bracket-row"><span class="bracket-stage">Boot</span><span class="bracket-match">${boot.map((r) => `${r.name} ${r.goals}`).join(' · ')}</span><span class="bracket-detail">${boot.map((r) => names[r.kit]).join(' · ')}</span></div>`);
  }
  return rows.join('');
}

function showCareerTable(title, sub) {
  screen = 'career';
  els.overlayTitle.textContent = title;
  els.overlaySub.textContent = sub;
  els.overlayStats.innerHTML = career.fixtures.length
    ? `<p>${lastRoundLine(career, TEAMS.map((t) => t.name))}</p><p>Ember sit ${emberPosition(career)}${['st', 'nd', 'rd', 'th'][emberPosition(career) - 1]} of 4${career.signings.length ? ` · signed: ${career.signings.map((id) => (SIGNINGS.find((s) => s.id === id) || {}).name?.split(',')[0] || id).join(', ')}` : ''}</p>`
    : '<p>Round 1: Tide Rovers at the Ember Dome. Win and the window opens.</p>';
  els.bracket.hidden = false;
  els.bracket.innerHTML = careerRowsHtml();
  const fixture = careerFixture(career);
  els.overlayBtn.textContent = fixture ? `Play round ${career.round + 1} vs ${TEAMS[fixture.away].short}` : 'New season';
  els.overlayBtn2.textContent = 'Quick match';
  els.overlayBtn3.textContent = 'Ember League Cup';
  els.overlay.classList.add('show');
}

function playCareerFixture() {
  const fixture = careerFixture(career);
  if (!fixture) { startCareer(); return; }
  state = fixtureMatch(fixture, career.seed + career.round * 131 + 7);
  screen = 'match';
  hideOverlay();
}

function showTransfer() {
  screen = 'transfer';
  els.overlayTitle.textContent = 'Transfer window';
  els.overlaySub.textContent = `Round ${career.round} done — Ember sit ${emberPosition(career)}${['st', 'nd', 'rd', 'th'][emberPosition(career) - 1]}. Sign one free agent for the rest of the season.`;
  els.overlayStats.innerHTML = career.offers
    .map((o) => `<p><b>${o.name}</b> — ${o.blurb}</p>`)
    .join('');
  els.bracket.hidden = false;
  els.bracket.innerHTML = careerRowsHtml();
  const btns = [els.overlayBtn, els.overlayBtn2, els.overlayBtn3];
  career.offers.forEach((o, i) => { if (btns[i]) btns[i].textContent = `Sign ${o.name.split(',')[0]}`; });
  els.overlay.classList.add('show');
}

function pickSigning(index) {
  const offer = career.offers[index];
  if (!offer) return;
  takeSigning(career, offer.id);
  showCareerTable('Ember League Season', `${offer.name} signs — ${offer.blurb.toLowerCase()}. Round ${career.round + 1} awaits.`);
}

function playFixture() {
  const fixture = nextFixture(tournament);
  if (!fixture) return;
  state = fixtureMatch(fixture, tournament.seed + (fixture.stage === 'Final' ? 101 : 7));
  screen = 'match';
  hideOverlay();
}

function hideOverlay() {
  els.overlay.classList.remove('show');
  els.overlay.classList.remove('champion-mode');
  els.bracket.hidden = true;
}

function showBracket(title, sub) {
  screen = 'bracket';
  els.overlayTitle.textContent = title;
  els.overlaySub.textContent = sub;
  els.overlayStats.innerHTML = '';
  els.bracket.hidden = false;
  els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
    .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span class="bracket-match">${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
    .join('');
  const fixture = nextFixture(tournament);
  els.overlayBtn.textContent = fixture ? `Play ${fixture.stage}` : 'Play again';
  els.overlayBtn2.textContent = 'Quick match';
  els.overlayBtn3.textContent = 'Career Season';
  els.overlay.classList.add('show');
}

function awardsHtml(state) {
  const a = state.awards;
  if (!a) return '';
  const line = (label, p, note) => `<p>${label}: <b>${p.name}</b> (${teamName(state, p.team)})${note ? ` — ${note}` : ''}</p>`;
  return [
    line('MVP', { name: a.mvp.name, team: a.mvp.team }, `rating ${a.mvp.rating}`),
    line('Top Scorer', a.topScorer, `${a.topScorer.stats.goals} goal${a.topScorer.stats.goals === 1 ? '' : 's'}`),
    line('Playmaker', a.playmaker, `${a.playmaker.stats.assists} assist${a.playmaker.stats.assists === 1 ? '' : 's'}`),
    line('The Wall', a.wall, `${a.wall.stats.tackles + a.wall.stats.saves} stops`),
    line('Engine', a.engine, `${Math.round(a.engine.distance)} m covered`),
    `<p>Longest pass chain: <b>${a.bestChain}</b></p>`,
  ].join('');
}

function statsHtml(state) {
  const snap = statsSnapshot(state);
  const pens = state.shootout
    ? `<p>Penalties: <b>${state.shootout.kicks[0].filter(Boolean).length}–${state.shootout.kicks[1].filter(Boolean).length}</b></p>` : '';
  const scorers = snap.scorers.length
    ? `<p class="scorers">Scorers: ${snap.scorers.map((g) => `${g.name} ${g.minute}'`).join(' · ')}</p>` : '';
  const boot = tournament ? topScorers(tournament, 3) : career ? seasonTopScorers(career, 3) : [];
  const bootLine = boot.length
    ? `<p>Golden Boot race: <b>${boot.map((r) => `${r.name} ${r.goals}`).join(' · ')}</b></p>` : '';
  return `<p>Possession ${snap.possession[0]}%–${snap.possession[1]}% · Shots ${snap.shots[0]}–${snap.shots[1]} · Pass accuracy ${snap.passAccuracy[0]}%–${snap.passAccuracy[1]}%</p>`
    + `<p>Tackles ${snap.tackles[0]}–${snap.tackles[1]} · Saves ${snap.saves[0]}–${snap.saves[1]} · Posts ${snap.posts[0]}–${snap.posts[1]}</p>`
    + scorers + pens + awardsHtml(state) + bootLine;
}

function onFullTime() {
  const won = state.winner === 0;
  ui.excite = won ? 1 : 0.2;
  if (won) spawnConfetti();
  if (career) {
    recordCareerResult(career, {
      winner: state.winner,
      score: [...state.score],
      pens: null,
      scorers: state.scorers.map((g) => ({
        name: g.name, kit: state.teams[g.team], minute: g.minute, assistName: g.assistName,
      })),
    });
    if (career.champion !== null) {
      screen = 'champion';
      ui.trophy = career.champion;
      els.overlayTitle.textContent = career.champion === 0 ? 'SEASON CHAMPIONS!' : `${TEAMS[career.champion].name} win the Season`;
      els.overlaySub.textContent = career.champion === 0
        ? 'Ember Foxes top the table and lift the Season Shield'
        : `Ember finish ${emberPosition(career)}${['st', 'nd', 'rd', 'th'][emberPosition(career) - 1]} — build again next season?`;
      els.bracket.hidden = false;
      els.bracket.innerHTML = careerRowsHtml();
      els.overlayStats.innerHTML = statsHtml(state);
      els.overlayBtn.textContent = 'New season';
      els.overlayBtn2.textContent = 'Quick match';
      els.overlayBtn3.textContent = 'Ember League Cup';
      els.overlay.classList.add('champion-mode');
      els.overlay.classList.add('show');
      return;
    }
    screen = 'awards';
    els.overlayTitle.textContent = state.winner === -1 ? 'Points shared' : won ? 'Three points!' : 'Full time';
    els.overlaySub.textContent = `${teamName(state, 0)} ${state.score[0]}–${state.score[1]} ${teamName(state, 1)} · Ember sit ${emberPosition(career)}${['st', 'nd', 'rd', 'th'][emberPosition(career) - 1]} of 4`;
    els.overlayStats.innerHTML = statsHtml(state);
    els.bracket.hidden = true;
    els.overlayBtn.textContent = 'Transfer window';
    els.overlayBtn2.textContent = 'League table';
    els.overlayBtn3.textContent = 'Quick match';
    els.overlay.classList.add('show');
    return;
  }
  if (tournament) {
    recordPlayerResult(tournament, {
      winner: state.winner,
      score: [...state.score],
      pens: state.shootout ? state.shootout.kicks.map((k) => k.filter(Boolean).length) : null,
      scorers: state.scorers.map((g) => ({
        name: g.name, kit: state.teams[g.team], minute: g.minute, assistName: g.assistName,
      })),
    });
    if (tournament.champion !== null) {
      screen = 'champion';
      ui.trophy = tournament.champion;
      els.overlayTitle.textContent = tournament.champion === 0 ? 'CHAMPIONS!' : `${TEAMS[tournament.champion].name} win the Cup`;
      els.overlaySub.textContent = tournament.champion === 0
        ? 'Ember Foxes lift the Ember League Cup'
        : 'The Foxes fall short — run it back?';
      els.bracket.hidden = false;
      els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
        .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span class="bracket-match">${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
        .join('');
      els.overlayStats.innerHTML = statsHtml(state);
      els.overlayBtn.textContent = 'New Cup run';
      els.overlayBtn2.textContent = 'Quick match';
      els.overlay.classList.add('champion-mode');
      els.overlay.classList.add('show');
      return;
    }
    screen = 'awards';
    els.overlayTitle.textContent = won ? 'Through to the Final!' : 'Full time';
    els.overlaySub.textContent = `${teamName(state, 0)} ${state.score[0]}–${state.score[1]} ${teamName(state, 1)}`;
    els.overlayStats.innerHTML = statsHtml(state);
    els.bracket.hidden = true;
    els.overlayBtn.textContent = 'See the bracket';
    els.overlayBtn2.textContent = 'Quick match';
    els.overlay.classList.add('show');
    return;
  }
  screen = 'awards';
  els.overlayTitle.textContent = state.winner === -1 ? 'Honours even' : won ? 'Victory!' : 'Defeat';
  els.overlaySub.textContent = `${teamName(state, 0)} ${state.score[0]}–${state.score[1]} ${teamName(state, 1)}`;
  els.overlayStats.innerHTML = statsHtml(state);
  els.bracket.hidden = true;
  els.overlayBtn.textContent = 'Play again';
  els.overlayBtn2.textContent = 'Ember League Cup';
  els.overlayBtn3.textContent = 'Career Season';
  els.overlay.classList.add('show');
}

els.overlayBtn.addEventListener('click', () => {
  audio.unlock();
  if (screen === 'transfer') pickSigning(0);
  else if (screen === 'career') playCareerFixture();
  else if (screen === 'menu') startQuickMatch();
  else if (screen === 'bracket') playFixture();
  else if (screen === 'awards' && career) showTransfer();
  else if (screen === 'awards' && tournament) showBracket('Ember League Cup', nextFixture(tournament) ? 'One match from the trophy.' : '');
  else if (screen === 'champion' && career) startCareer();
  else if (screen === 'champion') startTournament();
  else startQuickMatch();
});
els.overlayBtn2.addEventListener('click', () => {
  audio.unlock();
  if (screen === 'transfer') pickSigning(1);
  else if (screen === 'career') startQuickMatch();
  else if (screen === 'awards' && career) showCareerTable('Ember League Season', 'The table after the round — the window is still open.');
  else if (screen === 'bracket' || screen === 'champion' || (screen === 'awards' && tournament)) startQuickMatch();
  else startTournament();
});
els.overlayBtn3.addEventListener('click', () => {
  audio.unlock();
  if (screen === 'transfer') pickSigning(2);
  else if (screen === 'career') startTournament();
  else if (screen === 'awards' && career) startQuickMatch();
  else startCareer();
});

function spawnConfetti() {
  const colors = ['#f97316', '#fbbf24', '#38bdf8', '#f8fafc', '#4ade80'];
  for (let i = 0; i < 140; i++) {
    ui.confetti.push({
      x: Math.random() * 1024, y: -20 - Math.random() * 160,
      vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 140,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 6,
      c: colors[i % colors.length],
    });
  }
}

function stepConfetti(dt) {
  for (const p of ui.confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  ui.confetti = ui.confetti.filter((p) => p.y < 680);
}

function shootoutDots(state) {
  const so = state.shootout;
  const row = (team) => {
    const kicks = so.kicks[team];
    let out = '';
    for (let i = 0; i < Math.max(5, kicks.length); i++) {
      out += i < kicks.length ? (kicks[i] ? '●' : '○') : '·';
    }
    return out;
  };
  return `${teamShort(state, 0)} ${row(0)}  ${row(1)} ${teamShort(state, 1)}`;
}

function updateHud(state) {
  // The canvas carries the broadcast furniture; the DOM only keeps the big
  // centre banner (suppressed while the canvas goal/half-time screens run)
  // and the shootout dots.
  const canvasScreen = state.phase === 'goal' || state.phase === 'halftime' || ui.trophy !== null;
  if (!canvasScreen && state.banner.timer > 0 && state.banner.text) {
    els.bannerText.textContent = state.banner.text;
    els.bannerSub.textContent = state.banner.sub;
    els.banner.classList.add('show');
  } else {
    els.banner.classList.remove('show');
  }
  els.shootoutDots.hidden = state.phase !== 'shootout';
  if (state.phase === 'shootout') els.shootoutDots.textContent = shootoutDots(state);
}

// Map the mouse onto the goal mouth for penalty kicks: aimX across, aimY high.
function shootoutFrame(frame) {
  const gx = PITCH.right;
  const aimX = Math.max(-1.15, Math.min(1.15, (frame.aimY - PITCH.cy) / (PITCH.goalHalf * 0.92)));
  const aimY = Math.max(0, Math.min(1.1, 1 - Math.abs(frame.aimX - gx) / 260));
  ui.shootAim = { x: aimX, y: aimY };
  return { aimX, aimY, shoot: frame.shoot, dive: frame.dive };
}

function handleEvents(state) {
  for (const ev of state.events) {
    audio.play(ev);
    if (ev.type === 'goal' || ev.type === 'penGoal' || ev.type === 'lateGoal') {
      ui.excite = ev.team === 0 ? 1 : 0.45;
      lastExciteKick = ui.t;
      if (ev.team === 0 && ev.type === 'goal') spawnConfetti();
    } else if (ev.type === 'post' || ev.type === 'skill') {
      ui.excite = Math.max(ui.excite, 0.5);
      lastExciteKick = ui.t;
    }
  }
}

const STEP = 1 / 60;
let accumulator = 0;
let lastTs = 0;
let fulltimeHandled = false;

function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  ui.t += dt;
  stepConfetti(dt);
  ui.excite = Math.max(0, ui.excite - dt * 0.25);

  if (!state) {
    render(ctx, idleState, ui);
    return;
  }
  if (screen === 'match' && !paused) {
    // Stoppage-time slow motion: the sim clock crawls while slowmoT lasts.
    const scale = state.slowmoT > 0 ? TUNING.slowmoFactor : 1;
    accumulator += dt * scale;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      accumulator -= STEP;
      guard += 1;
      const human = input.frame();
      // The mouse speaks screen pixels; the simulation speaks world units.
      const worldAim = unprojectPoint(human.aimX, human.aimY);
      human.aimX = worldAim.x;
      human.aimY = worldAim.y;
      ui.aim = worldAim;
      if (human.pause) paused = true;
      if (human.restart) {
        if (career) playCareerFixture();
        else if (tournament) playFixture(); else startQuickMatch();
        break;
      }
      if (human.mute) audio.toggleMute();
      if (human.mentality >= 0) state.mentality[0] = human.mentality;
      if (human.switchPlayer && state.ball.owner && state.ball.owner.team !== 0) {
        const mates = state.players.filter((p) => p.team === 0 && p.role !== 'GK')
          .sort((a, b) => Math.hypot(a.x - state.ball.x, a.y - state.ball.y) - Math.hypot(b.x - state.ball.x, b.y - state.ball.y));
        if (mates[0]) state.activeId[0] = mates[0].id;
      }
      const frame0 = state.phase === 'shootout' ? { ...human, ...shootoutFrame(human) } : human;
      stepMatch(state, [frame0, autopilotInput(state, 1)], STEP);
      handleEvents(state);
      if (state.phase === 'fulltime' && !fulltimeHandled) {
        fulltimeHandled = true;
        onFullTime();
      }
    }
  } else {
    const human = input.frame();
    if (human.pause) paused = false;
  }
  if (screen !== 'match') fulltimeHandled = false;
  ui.paused = paused && screen === 'match' && !shotName;
  updateHud(state);
  render(ctx, state, ui);
}

// Menu backdrop: a staged final under rain, so the title screen already shows
// the game at its most dramatic.
const shotName = new URLSearchParams(location.search).get('shot');
let idleState;
if (shotName) {
  const staged = stageShot(shotName, 20261208);
  state = staged.state;
  tournament = staged.tournament || null;
  career = staged.career || null;
  if (staged.screen === 'career' && career) {
    showCareerTable(staged.title || 'Ember League Season', staged.sub || '');
  } else if (staged.screen === 'transfer' && career) {
    showTransfer();
  } else if (staged.screen === 'bracket' && tournament) {
    showBracket(staged.title || 'Ember League Cup', staged.sub || '');
  } else if (staged.screen === 'champion' && tournament) {
    screen = 'champion';
    ui.trophy = tournament.champion;
    els.overlayTitle.textContent = staged.title || 'CHAMPIONS!';
    els.overlaySub.textContent = staged.sub || '';
    els.bracket.hidden = false;
    els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
      .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span class="bracket-match">${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
      .join('');
    els.overlayStats.innerHTML = staged.statsHtml || statsHtml(state);
    els.overlayBtn.textContent = 'New Cup run';
    els.overlayBtn2.textContent = 'Quick match';
    els.overlay.classList.add('champion-mode');
    els.overlay.classList.add('show');
    spawnConfetti();
    for (const p of ui.confetti) p.y = Math.random() * 560;
  } else {
    screen = 'match';
    hideOverlay();
  }
  if (staged.shootAim) ui.shootAim = staged.shootAim;
  if (staged.excite) ui.excite = staged.excite;
  paused = true; // staged scenes hold still for the camera
  idleState = state;
  updateHud(state);
  render(ctx, state, ui);
} else {
  idleState = stageShot('cover', 20261208).state;
  state = idleState;
  els.overlayTitle.textContent = 'Ember League: Ninety Seconds';
  els.overlaySub.textContent = 'Chain passes. Flick it over them. Win the Cup — or the whole Season.';
  els.overlayBtn.textContent = 'Quick match';
  els.overlayBtn2.textContent = 'Ember League Cup';
  els.overlay.classList.add('show');
  updateHud(state);
  render(ctx, state, ui);
}
requestAnimationFrame(frame);
