// Ember League: Ninety Seconds — entry point. Wires input, match simulation, rendering,
// HUD and audio together with a fixed-timestep loop. Also hosts the ?shot= staging mode
// used to capture the cover screenshots from the real game.
import { MENTALITIES, TEAMS } from './config.js';
import { createInput, emptyInput } from './input.js';
import { createMatch, stepMatch, clockText, possessionPercent } from './match.js';
import { autopilotInput } from './ai.js';
import { render, buildCrowd } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const DT = 1 / 60;
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const els = {
  scoreLine: document.getElementById('score-line'),
  clock: document.getElementById('clock'),
  momentumFill: document.getElementById('momentum-fill'),
  momentumLabel: document.getElementById('momentum-label'),
  momentumValue: document.getElementById('momentum-value'),
  chain: document.getElementById('chain-line'),
  staminaFill: document.getElementById('stamina-fill'),
  mentality: document.getElementById('mentality-line'),
  banner: document.getElementById('banner'),
  bannerText: document.getElementById('banner-text'),
  bannerSub: document.getElementById('banner-sub'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlaySub: document.getElementById('overlay-sub'),
  overlayStats: document.getElementById('overlay-stats'),
  overlayBtn: document.getElementById('overlay-btn'),
  chargeWrap: document.getElementById('charge-wrap'),
  chargeFill: document.getElementById('charge-fill'),
};

const crowd = buildCrowd(7);
const audio = createAudio();
let state = createMatch(1);
let paused = false;
let started = false;
let ui = { crowd, excite: 0, t: 0, confetti: [], aim: null };
let exciteTimer = 0;

function spawnConfetti() {
  const colors = ['#f97316', '#fbbf24', '#ffffff', '#0d9488', '#38bdf8'];
  for (let i = 0; i < 70; i++) {
    ui.confetti.push({
      x: Math.random() * 1024, y: -10 - Math.random() * 120,
      vx: (Math.random() - 0.5) * 50, vy: 60 + Math.random() * 90,
      rot: Math.random() * Math.PI, color: colors[i % colors.length],
    });
  }
}

function handleEvents() {
  for (const ev of state.events) {
    audio.play(ev);
    if (ev.type === 'goal') { exciteTimer = 3; spawnConfetti(); }
    if (ev.type === 'crowdRise') exciteTimer = Math.max(exciteTimer, 1.2);
  }
}

function updateHud() {
  els.scoreLine.textContent = `${TEAMS[0].short} ${state.score[0]}–${state.score[1]} ${TEAMS[1].short}`;
  els.clock.textContent = clockText(state);
  const m = Math.round(state.momentum[0]);
  els.momentumFill.style.width = `${m}%`;
  els.momentumValue.textContent = String(m);
  els.momentumLabel.textContent = state.strikeArmed[0] ? 'EMBER STRIKE READY' : state.surge[0] ? 'EMBER SURGE' : 'MOMENTUM';
  els.momentumFill.classList.toggle('surge', state.surge[0]);
  els.chain.textContent = state.passChain[0] >= 2 ? `Pass chain ×${state.passChain[0]}` : '';
  const teamStamina = state.players.filter((p) => p.team === 0).reduce((s, p) => s + p.stamina, 0) / 5;
  els.staminaFill.style.width = `${Math.round(teamStamina)}%`;
  els.mentality.textContent = `Mentality: ${MENTALITIES[state.mentality[0]].label} (1/2/3)`;
  if (state.banner.timer > 0 && state.banner.text) {
    els.banner.classList.add('show');
    els.bannerText.textContent = state.banner.text;
    els.bannerSub.textContent = state.banner.sub || '';
  } else {
    els.banner.classList.remove('show');
  }
  const charging = state.chargeHeld[0] && state.charge[0] > 0;
  els.chargeWrap.classList.toggle('show', charging);
  if (charging) els.chargeFill.style.width = `${Math.round(state.charge[0] * 100)}%`;
}

function showOverlay(kind) {
  els.overlay.classList.add('show');
  if (kind === 'kickoff') {
    els.overlayTitle.textContent = 'Ember League: Ninety Seconds';
    els.overlaySub.textContent = 'Chain passes. Build momentum. Strike with fire.';
    els.overlayStats.innerHTML = '<p>Ember Foxes vs Tide Rovers · 5v5 · 90 seconds = 90 minutes</p>';
    els.overlayBtn.textContent = 'Kick off';
  } else {
    state.banner.timer = 0; // the overlay replaces the centre banner at full time
    const poss = possessionPercent(state);
    els.overlayTitle.textContent = 'Full time';
    els.overlaySub.textContent = `${TEAMS[0].name} ${state.score[0]}–${state.score[1]} ${TEAMS[1].name}`;
    els.overlayStats.innerHTML = [
      `<p>Possession ${poss[0]}% – ${poss[1]}%</p>`,
      `<p>Shots ${state.stats.shots[0]} – ${state.stats.shots[1]} · Passes ${state.stats.passesDone[0]} – ${state.stats.passesDone[1]}</p>`,
      `<p>Tackles ${state.stats.tackles[0]} – ${state.stats.tackles[1]} · Saves ${state.stats.saves[0]} – ${state.stats.saves[1]}</p>`,
      `<p>Best pass chain ${state.bestChain[0]} · Ember Strikes ${state.emberStrikes[0]}</p>`,
    ].join('');
    els.overlayBtn.textContent = 'Rematch';
  }
}

function hideOverlay() {
  els.overlay.classList.remove('show');
}

function startMatch(seed) {
  state = createMatch(seed);
  ui.confetti = [];
  exciteTimer = 0;
  paused = false;
  started = true;
  hideOverlay();
  audio.unlock();
}

const input = createInput(canvas);
els.overlayBtn.addEventListener('click', () => startMatch((Date.now() % 100000) + 1));
canvas.addEventListener('mousedown', () => audio.unlock());

function frame() {
  requestAnimationFrame(frame);
  if (!started) {
    render(ctx, state, ui);
    updateHud();
    return;
  }
  const human = input.frame();
  if (human.pause) paused = !paused;
  if (human.mute) audio.toggleMute();
  if (human.restart) { startMatch(state.seed + 1); return; }
  if (paused) { render(ctx, state, ui); return; }
  ui.t += DT;
  ui.aim = state.ball.owner && state.ball.owner.team === 0 ? { x: human.aimX, y: human.aimY } : null;
  stepMatch(state, [human, autopilotInput(state, 1)], DT);
  handleEvents();
  if (state.phase === 'fulltime' && started) {
    started = false;
    showOverlay('fulltime');
  }
  if (exciteTimer > 0) exciteTimer -= DT;
  ui.excite = Math.max(0, Math.min(1, exciteTimer / 1.5));
  for (const c of ui.confetti) { c.x += c.vx * DT; c.y += c.vy * DT; c.rot += DT * 3; }
  ui.confetti = ui.confetti.filter((c) => c.y < 660);
  render(ctx, state, ui);
  updateHud();
}

// Screenshot mode: ?shot=cover|goal|press|fulltime&seed=1 renders one staged frame.
const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  const staged = stageShot(params.get('shot'), Number(params.get('seed') || 1));
  state = staged.state;
  ui = { crowd, excite: staged.ui.excite, t: 2.4, confetti: staged.ui.confetti, aim: staged.ui.aim };
  if (state.phase === 'fulltime') showOverlay('fulltime');
  else hideOverlay();
  render(ctx, state, ui);
  updateHud();
  document.title = `shot:${params.get('shot')}`;
} else {
  showOverlay('kickoff');
  render(ctx, state, ui);
  updateHud();
  requestAnimationFrame(frame);
}

void emptyInput;
