// Canvas renderer: striped pitch, crowd stands, floodlights, players, ball and effects.
import { PITCH, STAGE, TEAMS } from './config.js';
import { makeRng } from './rng.js';

const CROWD_COLORS = ['#f97316', '#0d9488', '#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#e2e8f0'];

export function buildCrowd(seed = 7) {
  const rng = makeRng(seed);
  const fans = [];
  for (let row = 0; row < 4; row++) {
    for (let x = 14; x < STAGE.w - 10; x += 13) {
      fans.push({ x: x + rng() * 5, y: 12 + row * 13, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * Math.PI * 2 });
      fans.push({ x: x + rng() * 5, y: STAGE.h - 58 + row * 13, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * Math.PI * 2 });
    }
  }
  return fans;
}

function drawStands(ctx, fans, excite, t) {
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, STAGE.w, 64);
  ctx.fillRect(0, STAGE.h - 64, STAGE.w, 64);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 58, STAGE.w, 6);
  ctx.fillRect(0, STAGE.h - 64, STAGE.w, 6);
  for (const f of fans) {
    const bounce = excite > 0 ? Math.abs(Math.sin(t * 9 + f.ph)) * 5 * excite : Math.sin(t * 1.6 + f.ph) * 0.8;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(f.x, f.y - bounce, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(f.x - 3, f.y - bounce + 3, 6, 5);
  }
  // Floodlight glow in the four corners.
  for (const [gx, gy] of [[30, 30], [STAGE.w - 30, 30], [30, STAGE.h - 30], [STAGE.w - 30, STAGE.h - 30]]) {
    const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, 190);
    grad.addColorStop(0, 'rgba(255,244,200,0.30)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(gx - 190, gy - 190, 380, 380);
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(gx, gy, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPitch(ctx) {
  const stripes = 12;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#27853a';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.h);
  }
  ctx.fillStyle = '#237032';
  ctx.fillRect(0, 64, STAGE.w, 10);
  ctx.fillRect(0, STAGE.h - 74, STAGE.w, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath(); ctx.moveTo(PITCH.cx, PITCH.y); ctx.lineTo(PITCH.cx, PITCH.bottom); ctx.stroke();
  ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, PITCH.circleR, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 3.5, 0, Math.PI * 2); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    // Penalty box, six-yard box, spot and arc.
    ctx.strokeRect(side === 0 ? gx : gx - PITCH.boxW, PITCH.cy - PITCH.boxH / 2, PITCH.boxW, PITCH.boxH);
    ctx.strokeRect(side === 0 ? gx : gx - PITCH.sixW, PITCH.cy - PITCH.sixH / 2, PITCH.sixW, PITCH.sixH);
    ctx.beginPath(); ctx.arc(gx + dir * PITCH.spotDist, PITCH.cy, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * PITCH.spotDist, PITCH.cy, 62, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs (quarter circles inside the pitch).
    for (const cy of [PITCH.y, PITCH.bottom]) {
      const startA = cy === PITCH.y ? (dir > 0 ? 0 : Math.PI / 2) : (dir > 0 ? -Math.PI / 2 : Math.PI);
      ctx.beginPath();
      ctx.arc(gx, cy, 12, startA, startA + Math.PI / 2);
      ctx.stroke();
    }
    drawGoal(ctx, gx, dir);
  }
}

function drawGoal(ctx, gx, dir) {
  const top = PITCH.cy - PITCH.goalHalf;
  const depth = PITCH.goalDepth;
  const nx = dir > 0 ? gx - depth : gx;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(nx, top, depth, PITCH.goalHalf * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(nx + (depth / 4) * i, top); ctx.lineTo(nx + (depth / 4) * i, top + PITCH.goalHalf * 2); ctx.stroke();
  }
  for (let i = 1; i < 6; i++) {
    ctx.beginPath(); ctx.moveTo(nx, top + (PITCH.goalHalf * 2 / 6) * i); ctx.lineTo(nx + depth, top + (PITCH.goalHalf * 2 / 6) * i); ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, top + PITCH.goalHalf * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const gy of [top, top + PITCH.goalHalf * 2]) {
    ctx.beginPath(); ctx.arc(gx, gy, PITCH.postR, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(ctx, p, state, ui) {
  const team = TEAMS[p.team];
  const isActive = state.activeId[p.team] === p.id && p.team === 0;
  const bob = Math.sin(p.runPhase * 6) * 1.4;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
  if (isActive) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 9, 15, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const diveStretch = p.dive > 0 ? 1.5 : 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  ctx.scale(diveStretch, 1);
  // Legs.
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 4;
  const legSwing = Math.sin(p.runPhase * 6) * 5;
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(legSwing, 11); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-legSwing, 11); ctx.stroke();
  // Body: shirt with trim stripe.
  ctx.fillStyle = team.shirt;
  ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = team.shirtDark;
  ctx.fillRect(-10.5, 2, 21, 4);
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.stroke();
  // Head.
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(p.faceX * 3, -6 + p.faceY * 2, 4.6, 0, Math.PI * 2); ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(p.num), 0, 3.5);
  ctx.restore();
  // Stamina bar under every player.
  const w = 22;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(p.x - w / 2, p.y + 14, w, 3.4);
  ctx.fillStyle = p.stamina > 45 ? '#4ade80' : p.stamina > 22 ? '#facc15' : '#ef4444';
  ctx.fillRect(p.x - w / 2, p.y + 14, (w * Math.max(0, p.stamina)) / 100, 3.4);
  // Aim indicator for the human ball carrier.
  if (ui && ui.aim && state.ball.owner === p && p.team === 0) {
    ctx.strokeStyle = 'rgba(253,224,71,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ui.aim.x, ui.aim.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(ui.aim.x, ui.aim.y, 6, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  // Trail: orange fire for an Ember Strike, faint white otherwise.
  if (ball.trail.length > 1) {
    for (let i = 0; i < ball.trail.length; i++) {
      const t = ball.trail[i];
      const a = i / ball.trail.length;
      ctx.fillStyle = ball.ember ? `rgba(249,115,22,${a * 0.75})` : `rgba(255,255,255,${a * 0.25})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z * 0.55, (ball.ember ? 7 : 5) * a + 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Ground shadow separates as the ball rises.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + ball.z * 0.22, ball.y + 4, 7, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 7 * (1 + ball.z / 130);
  const by = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ball.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Rotating pentagon pattern.
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, by, r * 0.26, 0, Math.PI * 2); ctx.fill();
}

export function drawConfetti(ctx, particles) {
  for (const c of particles) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

export function render(ctx, state, ui) {
  ctx.clearRect(0, 0, STAGE.w, STAGE.h);
  drawPitch(ctx);
  drawStands(ctx, ui.crowd, ui.excite, ui.t);
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, state, ui);
  drawBall(ctx, state.ball);
  if (ui.confetti && ui.confetti.length) drawConfetti(ctx, ui.confetti);
}
