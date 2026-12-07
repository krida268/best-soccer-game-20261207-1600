// Ember League: Ninety Seconds — browser shell.
// Fixed-timestep loop over the DOM-free simulation in match.js. Two ways to play:
// a quick ninety-second match, or the Ember League Cup — a four-team knockout
// where Ember must beat Gale in the semi-final, then win a rain-soaked final
// against whoever survives Tide vs Basalt. Drawn knockout matches go to
// penalties; captains carry one skill each; defences learn your favourite lane.
import { MENTALITIES, PITCH, STADIUMS, TEAMS, TUNING, WEATHERS } from './config.js';
import { createMatch, stepMatch, teamName, teamShort, captainOf } from './match.js';
import { autopilotInput } from './ai.js';
import { render, buildCrowd } from './render.js';
import { createInput, emptyInput } from './input.js';
import { createAudio } from './audio.js';
import { createTournament, nextFixture, recordPlayerResult, quickFixture, bracketLines } from './tournament.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const els = {
  scoreLine: document.getElementById('score-line'),
  clock: document.getElementById('clock'),
  momentumFill: document.getElementById('momentum-fill'),
  momentumValue: document.getElementById('momentum-value'),
  momentumLabel: document.getElementById('momentum-label'),
  chainLine: document.getElementById('chain-line'),
  staminaFill: document.getElementById('stamina-fill'),
  skillFill: document.getElementById('skill-fill'),
  skillName: document.getElementById('skill-name'),
  mentalityLine: document.getElementById('mentality-line'),
  stageLine: document.getElementById('stage-line'),
  shootoutDots: document.getElementById('shootout-dots'),
  tickerLine: document.getElementById('ticker-line'),
  banner: document.getElementById('banner'),
  bannerText: document.getElementById('banner-text'),
  bannerSub: document.getElementById('banner-sub'),
  chargeWrap: document.getElementById('charge-wrap'),
  chargeFill: document.getElementById('charge-fill'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlaySub: document.getElementById('overlay-sub'),
  overlayStats: document.getElementById('overlay-stats'),
  bracket: document.getElementById('bracket'),
  overlayBtn: document.getElementById('overlay-btn'),
  overlayBtn2: document.getElementById('overlay-btn2'),
};

const input = createInput(canvas);
const audio = createAudio();
const ui = {
  t: 0,
  crowd: buildCrowd(7),
  excite: 0,
  confetti: [],
  shootAim: { x: 0, y: 0.4 },
};

let state = null;
let tournament = null;
let screen = 'menu';       // menu | bracket | match | awards | champion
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
  });
}

function startQuickMatch() {
  tournament = null;
  seedBase += 17;
  state = fixtureMatch(quickFixture(seedBase), seedBase);
  screen = 'match';
  hideOverlay();
}

function startTournament() {
  seedBase += 31;
  tournament = createTournament(seedBase);
  showBracket('Ember League Cup', 'Four teams. One trophy. Ninety seconds a match.');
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
  els.bracket.hidden = true;
}

function showBracket(title, sub) {
  screen = 'bracket';
  els.overlayTitle.textContent = title;
  els.overlaySub.textContent = sub;
  els.overlayStats.innerHTML = '';
  els.bracket.hidden = false;
  els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
    .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span>${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
    .join('');
  const fixture = nextFixture(tournament);
  els.overlayBtn.textContent = fixture ? `Play ${fixture.stage}` : 'Play again';
  els.overlayBtn2.textContent = 'Quick match';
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
  const s = state.stats;
  const possTotal = Math.max(1, s.possession[0] + s.possession[1]);
  const poss = Math.round((s.possession[0] / possTotal) * 100);
  const pens = state.shootout
    ? `<p>Penalties: <b>${state.shootout.kicks[0].filter(Boolean).length}–${state.shootout.kicks[1].filter(Boolean).length}</b></p>` : '';
  return `<p>Possession ${poss}% · Shots ${s.shots[0]}–${s.shots[1]} · Passes ${s.passesDone[0]}/${s.passes[0]}</p>`
    + `<p>Tackles ${s.tackles[0]}–${s.tackles[1]} · Saves ${s.saves[0]}–${s.saves[1]} · Posts ${s.posts[0]}–${s.posts[1]}</p>`
    + pens + awardsHtml(state);
}

function onFullTime() {
  const won = state.winner === 0;
  ui.excite = won ? 1 : 0.2;
  if (won) spawnConfetti();
  if (tournament) {
    recordPlayerResult(tournament, { winner: state.winner, score: [...state.score], pens: state.shootout ? state.shootout.kicks.map((k) => k.filter(Boolean).length) : null });
    if (tournament.champion !== null) {
      screen = 'champion';
      els.overlayTitle.textContent = tournament.champion === 0 ? 'CHAMPIONS!' : `${TEAMS[tournament.champion].name} win the Cup`;
      els.overlaySub.textContent = tournament.champion === 0
        ? 'Ember Foxes lift the Ember League Cup'
        : 'The Foxes fall short — run it back?';
      els.bracket.hidden = false;
      els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
        .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span>${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
        .join('');
      els.overlayStats.innerHTML = statsHtml(state);
      els.overlayBtn.textContent = 'New Cup run';
      els.overlayBtn2.textContent = 'Quick match';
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
  els.overlay.classList.add('show');
}

els.overlayBtn.addEventListener('click', () => {
  audio.unlock();
  if (screen === 'menu') startQuickMatch();
  else if (screen === 'bracket') playFixture();
  else if (screen === 'awards' && tournament) showBracket('Ember League Cup', nextFixture(tournament) ? 'One match from the trophy.' : '');
  else if (screen === 'champion') startTournament();
  else startQuickMatch();
});
els.overlayBtn2.addEventListener('click', () => {
  audio.unlock();
  if (screen === 'bracket' || screen === 'champion' || (screen === 'awards' && tournament)) startQuickMatch();
  else startTournament();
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

function clockText(state) {
  if (state.phase === 'shootout') return 'PENS';
  const minute = Math.min(90, Math.floor(state.time));
  const second = Math.floor((state.time - Math.floor(state.time)) * 60);
  return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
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
  els.scoreLine.textContent = `${teamShort(state, 0)} ${state.score[0]}–${state.score[1]} ${teamShort(state, 1)}`;
  els.clock.textContent = clockText(state);
  const momentum = Math.round(state.momentum[0]);
  els.momentumFill.style.width = `${momentum}%`;
  els.momentumFill.classList.toggle('surge', state.surge[0]);
  els.momentumValue.textContent = String(momentum);
  els.momentumLabel.textContent = state.strikeArmed[0] ? 'EMBER STRIKE READY' : state.surge[0] ? 'EMBER SURGE' : 'MOMENTUM';
  els.chainLine.textContent = state.passChain[0] >= 3 ? `Pass chain ×${state.passChain[0]}` : '';
  const active = state.players.find((p) => p.id === state.activeId[0]);
  if (active) els.staminaFill.style.width = `${Math.round(active.stamina)}%`;
  const cap = captainOf(state, 0);
  const slot = state.skill[0];
  const kit = TEAMS[state.teams[0]];
  const ready = slot.cd <= 0;
  els.skillFill.style.width = ready ? '100%' : `${Math.round((1 - slot.cd / kit.skill.cooldown) * 100)}%`;
  els.skillFill.classList.toggle('ready', ready);
  els.skillName.textContent = ready ? `${kit.skill.name} READY` : `${kit.skill.name} ${Math.ceil(slot.cd)}s`;
  els.mentalityLine.textContent = `Mentality: ${MENTALITIES[state.mentality[0]].label} (1/2/3) · ${cap ? cap.name + ' ©' : ''}`;
  const stadium = STADIUMS[state.stadium];
  const weather = WEATHERS[state.weather];
  els.stageLine.textContent = `${state.stageLabel} · ${stadium.name} · ${weather.label}`;
  els.shootoutDots.hidden = state.phase !== 'shootout';
  if (state.phase === 'shootout') els.shootoutDots.textContent = shootoutDots(state);
  els.tickerLine.textContent = state.tickerT > 0 ? state.ticker : '';
  if (state.banner.timer > 0 && state.banner.text) {
    els.bannerText.textContent = state.banner.text;
    els.bannerSub.textContent = state.banner.sub;
    els.banner.classList.add('show');
  } else {
    els.banner.classList.remove('show');
  }
  const charging = state.chargeHeld[0];
  els.chargeWrap.classList.toggle('show', charging);
  if (charging) els.chargeFill.style.width = `${Math.round(state.charge[0] * 100)}%`;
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
      if (human.pause) paused = true;
      if (human.restart) {
        if (tournament) playFixture(); else startQuickMatch();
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
  if (staged.screen === 'bracket' && tournament) {
    showBracket(staged.title || 'Ember League Cup', staged.sub || '');
  } else if (staged.screen === 'champion' && tournament) {
    screen = 'champion';
    els.overlayTitle.textContent = staged.title || 'CHAMPIONS!';
    els.overlaySub.textContent = staged.sub || '';
    els.bracket.hidden = false;
    els.bracket.innerHTML = bracketLines(tournament, TEAMS.map((t) => t.name))
      .map((row) => `<div class="bracket-row"><span class="bracket-stage">${row.stage}</span><span>${row.match}</span><span class="bracket-detail">${row.detail}</span></div>`)
      .join('');
    els.overlayStats.innerHTML = staged.statsHtml || statsHtml(state);
    els.overlayBtn.textContent = 'New Cup run';
    els.overlayBtn2.textContent = 'Quick match';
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
  els.overlaySub.textContent = 'Chain passes. Build momentum. Lift the Cup.';
  els.overlayBtn.textContent = 'Quick match';
  els.overlayBtn2.textContent = 'Ember League Cup';
  els.overlay.classList.add('show');
  updateHud(state);
  render(ctx, state, ui);
}
requestAnimationFrame(frame);
