// Broadcast renderer: a tilted pseudo-3D stadium under a starry night sky.
// World coordinates stay flat (the simulation never changes); every sprite,
// line and goal is projected through one perspective mapping so the far
// touchline compresses and the near touchline looms. Players are kit-wearing
// sprites with animated legs, name tags ride over the ball carrier and the
// active player, and the canvas carries the TV furniture: score bug, tactic
// indicator, live commentary ticker, minimap, possession and momentum bars,
// goal and half-time screens, and the trophy ceremony.
import { MENTALITIES, PITCH, STAGE, STADIUMS, TEAMS, WEATHERS } from './config.js';
import { makeRng } from './rng.js';
import { commentaryLine } from './commentary.js';
import { possessionPercent, statsSnapshot, replayFrame } from './match.js';

// --- Perspective -------------------------------------------------------------
// The pitch is a trapezoid: narrow and high at the far touchline, wide and
// low at the near one. t runs 0 (far) to 1 (near) across the pitch height.
const VIEW = {
  farY: 172,
  nearY: 560,
  farLeft: 128,
  farRight: 896,
  nearLeft: 16,
  nearRight: 1008,
};

export function depthT(y) {
  return Math.max(0, Math.min(1, (y - PITCH.y) / PITCH.h));
}

export function depthScale(y) {
  const t = depthT(y);
  return 0.55 + t * 0.78;
}

export function projectPoint(x, y) {
  const t = depthT(y);
  const u = (x - PITCH.x) / PITCH.w;
  const topX = VIEW.farLeft + (VIEW.farRight - VIEW.farLeft) * u;
  const botX = VIEW.nearLeft + (VIEW.nearRight - VIEW.nearLeft) * u;
  const sx = topX + (botX - topX) * t;
  const sy = VIEW.farY + (VIEW.nearY - VIEW.farY) * Math.pow(t, 1.08);
  return { x: sx, y: sy, s: depthScale(y), t };
}

// Inverse of projectPoint: screen pixels back to world coordinates, so the
// mouse aim lands where the player sees it on the tilted pitch.
export function unprojectPoint(sx, sy) {
  const frac = Math.max(0, Math.min(1, (sy - VIEW.farY) / (VIEW.nearY - VIEW.farY)));
  const t = Math.pow(frac, 1 / 1.08);
  const leftAtT = VIEW.farLeft + (VIEW.nearLeft - VIEW.farLeft) * t;
  const widthAtT = (VIEW.farRight - VIEW.farLeft) + ((VIEW.nearRight - VIEW.nearLeft) - (VIEW.farRight - VIEW.farLeft)) * t;
  const u = (sx - leftAtT) / widthAtT;
  return { x: PITCH.x + u * PITCH.w, y: PITCH.y + t * PITCH.h };
}

function polyline(ctx, points) {
  ctx.beginPath();
  points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
}

function projectLine(ctx, x1, y1, x2, y2, segments = 8) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    pts.push(projectPoint(x1 + ((x2 - x1) * i) / segments, y1 + ((y2 - y1) * i) / segments));
  }
  polyline(ctx, pts);
}

function projectCircle(ctx, cx, cy, r, from = 0, to = Math.PI * 2) {
  const pts = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    pts.push(projectPoint(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
  }
  polyline(ctx, pts);
}

function projectQuad(ctx, x1, y1, x2, y2) {
  const a = projectPoint(x1, y1), b = projectPoint(x2, y1);
  const c = projectPoint(x2, y2), d = projectPoint(x1, y2);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fill();
}

// --- Crowd -------------------------------------------------------------------
const CROWD_COLORS = ['#f97316', '#0d9488', '#f8fafc', '#fbbf24', '#38bdf8', '#f472b6', '#a3e635', '#e2e8f0', '#fca5a5', '#93c5fd'];

export function buildCrowd(seed = 7) {
  const rng = makeRng(seed);
  const fans = [];
  // Far stand: five raked rows under the sky.
  for (let row = 0; row < 5; row++) {
    for (let x = 60; x < STAGE.w - 50; x += 11) {
      fans.push({
        x: x + rng() * 4, y: 104 + row * 11, r: 2.6 + row * 0.22,
        c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * Math.PI * 2, near: false,
      });
    }
  }
  // Near stand: two bigger rows along the bottom edge, backs of heads.
  for (let row = 0; row < 2; row++) {
    for (let x = 8; x < STAGE.w - 4; x += 15) {
      fans.push({
        x: x + rng() * 6, y: 592 + row * 22, r: 5.2 + row * 1.6,
        c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * Math.PI * 2, near: true,
      });
    }
  }
  return fans;
}

function buildStars(theme, seed = 11) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < (theme.stars || 80); i++) {
    stars.push({ x: rng() * STAGE.w, y: rng() * 96, r: 0.6 + rng() * 1.3, tw: rng() * Math.PI * 2 });
  }
  return stars;
}

function drawSky(ctx, theme, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, 130);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(1, theme.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.w, 130);
  for (const s of buildStars(theme)) {
    ctx.globalAlpha = 0.45 + 0.4 * Math.abs(Math.sin(t * 0.7 + s.tw));
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight pylons with glow cones.
  for (const fx of [46, STAGE.w - 46]) {
    ctx.strokeStyle = 'rgba(148,163,184,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, 150); ctx.lineTo(fx, 52); ctx.stroke();
    const glow = ctx.createRadialGradient(fx, 48, 4, fx, 48, 210);
    glow.addColorStop(0, 'rgba(255,246,200,0.5)');
    glow.addColorStop(1, 'rgba(255,246,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 210, -60, 420, 320);
    ctx.fillStyle = '#fef9c3';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(fx + i * 9, 48, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawStands(ctx, fans, excite, t, theme, state) {
  // Far stand block with a roof line and team banners.
  ctx.fillStyle = theme.stand;
  ctx.fillRect(40, 92, STAGE.w - 80, 66);
  ctx.fillStyle = theme.standTrim;
  ctx.fillRect(40, 92, STAGE.w - 80, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 5; i++) ctx.fillRect(40, 106 + i * 11, STAGE.w - 80, 1.4);
  // Banners: stadium name centre, club names either side.
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(theme.name.toUpperCase(), STAGE.w / 2, 90);
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[state.teams[0]].shirt;
  ctx.fillText(TEAMS[state.teams[0]].name.toUpperCase(), 170, 90);
  ctx.fillStyle = TEAMS[state.teams[1]].shirt;
  ctx.fillText(TEAMS[state.teams[1]].name.toUpperCase(), STAGE.w - 170, 90);
  // Near stand strip.
  ctx.fillStyle = theme.stand;
  ctx.fillRect(0, 578, STAGE.w, STAGE.h - 578);
  for (const f of fans) {
    const bounce = excite > 0
      ? Math.abs(Math.sin(t * 9 + f.ph)) * (f.near ? 7 : 4.5) * excite
      : Math.sin(t * 1.6 + f.ph) * 0.8;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(f.x, f.y - bounce, f.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(f.x - f.r * 0.9, f.y - bounce + f.r * 0.8, f.r * 1.8, f.r * 1.5);
  }
  drawBoards(ctx, theme, state);
}

function drawBoards(ctx, theme, state) {
  const boards = [
    { text: 'EMBER LEAGUE', bg: theme.board, fg: '#fef3c7' },
    { text: TEAMS[state.teams[0]].short, bg: TEAMS[state.teams[0]].shirtDark, fg: '#ffffff' },
    { text: theme.name.toUpperCase(), bg: theme.board, fg: '#fef3c7' },
    { text: TEAMS[state.teams[1]].short, bg: TEAMS[state.teams[1]].shirtDark, fg: '#ffffff' },
    { text: 'EMBER LEAGUE', bg: theme.board, fg: '#fef3c7' },
  ];
  const x0 = 52, totalW = STAGE.w - 104, bw = totalW / boards.length;
  ctx.font = '800 10.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  boards.forEach((b, i) => {
    ctx.fillStyle = b.bg;
    ctx.fillRect(x0 + i * bw + 2, 156, bw - 4, 15);
    ctx.fillStyle = b.fg;
    ctx.fillText(b.text, x0 + i * bw + bw / 2, 167.5);
  });
}

// --- Pitch -------------------------------------------------------------------
function drawPitch(ctx, theme) {
  // Apron around the trapezoid.
  ctx.fillStyle = '#1d5c2a';
  ctx.fillRect(0, 158, STAGE.w, 430);
  const stripes = 12;
  const sw = PITCH.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? theme.stripeA : theme.stripeB;
    projectQuad(ctx, PITCH.x + i * sw, PITCH.y, PITCH.x + (i + 1) * sw + 1, PITCH.bottom);
  }
  // Mowing sheen: a soft light fall from the floodlights.
  const sheen = ctx.createLinearGradient(0, VIEW.farY, 0, VIEW.nearY);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.13)');
  ctx.fillStyle = sheen;
  projectQuad(ctx, PITCH.x, PITCH.y, PITCH.right, PITCH.bottom);

  ctx.strokeStyle = 'rgba(255,255,255,0.94)';
  ctx.lineWidth = 2.2;
  projectLine(ctx, PITCH.x, PITCH.y, PITCH.right, PITCH.y);
  projectLine(ctx, PITCH.x, PITCH.bottom, PITCH.right, PITCH.bottom);
  projectLine(ctx, PITCH.x, PITCH.y, PITCH.x, PITCH.bottom);
  projectLine(ctx, PITCH.right, PITCH.y, PITCH.right, PITCH.bottom);
  projectLine(ctx, PITCH.cx, PITCH.y, PITCH.cx, PITCH.bottom);
  projectCircle(ctx, PITCH.cx, PITCH.cy, PITCH.circleR);
  const spot = projectPoint(PITCH.cx, PITCH.cy);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(spot.x, spot.y, 3 * spot.s, 0, Math.PI * 2); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    const boxX = side === 0 ? gx : gx - PITCH.boxW;
    projectLine(ctx, boxX, PITCH.cy - PITCH.boxH / 2, boxX + PITCH.boxW, PITCH.cy - PITCH.boxH / 2);
    projectLine(ctx, boxX, PITCH.cy + PITCH.boxH / 2, boxX + PITCH.boxW, PITCH.cy + PITCH.boxH / 2);
    projectLine(ctx, boxX + (side === 0 ? PITCH.boxW : 0), PITCH.cy - PITCH.boxH / 2, boxX + (side === 0 ? PITCH.boxW : 0), PITCH.cy + PITCH.boxH / 2);
    const sixX = side === 0 ? gx : gx - PITCH.sixW;
    projectLine(ctx, sixX, PITCH.cy - PITCH.sixH / 2, sixX + PITCH.sixW, PITCH.cy - PITCH.sixH / 2);
    projectLine(ctx, sixX, PITCH.cy + PITCH.sixH / 2, sixX + PITCH.sixW, PITCH.cy + PITCH.sixH / 2);
    projectLine(ctx, sixX + (side === 0 ? PITCH.sixW : 0), PITCH.cy - PITCH.sixH / 2, sixX + (side === 0 ? PITCH.sixW : 0), PITCH.cy + PITCH.sixH / 2);
    const pen = projectPoint(gx + dir * PITCH.spotDist, PITCH.cy);
    ctx.beginPath(); ctx.arc(pen.x, pen.y, 3 * pen.s, 0, Math.PI * 2); ctx.fill();
    projectCircle(ctx, gx + dir * PITCH.spotDist, PITCH.cy, 62, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9);
    for (const cy of [PITCH.y, PITCH.bottom]) {
      const startA = cy === PITCH.y ? (dir > 0 ? 0 : Math.PI / 2) : (dir > 0 ? -Math.PI / 2 : Math.PI);
      projectCircle(ctx, gx, cy, 12, startA, startA + Math.PI / 2);
    }
    drawGoal(ctx, gx, dir);
  }
}

function drawGoal(ctx, gx, dir) {
  const topY = PITCH.cy - PITCH.goalHalf;
  const botY = PITCH.cy + PITCH.goalHalf;
  const postA = projectPoint(gx, topY);
  const postB = projectPoint(gx, botY);
  const backA = projectPoint(gx - dir * PITCH.goalDepth, topY);
  const backB = projectPoint(gx - dir * PITCH.goalDepth, botY);
  const barH = 30 * postA.s;
  // Net: back frame and side webs.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(postA.x, postA.y - barH); ctx.lineTo(backA.x, backA.y - barH * 0.82);
  ctx.moveTo(postB.x, postB.y - barH); ctx.lineTo(backB.x, backB.y - barH * 0.82);
  ctx.moveTo(backA.x, backA.y - barH * 0.82); ctx.lineTo(backB.x, backB.y - barH * 0.82);
  ctx.moveTo(backA.x, backA.y); ctx.lineTo(backB.x, backB.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  for (let i = 1; i < 6; i++) {
    const f = i / 6;
    const fx = postA.x + (postB.x - postA.x) * f;
    const fy = postA.y + (postB.y - postA.y) * f;
    const bx = backA.x + (backB.x - backA.x) * f;
    const by = backA.y + (backB.y - backA.y) * f;
    ctx.beginPath(); ctx.moveTo(fx, fy - barH); ctx.lineTo(bx, by - barH * 0.82); ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2, 3.4 * postA.s);
  ctx.beginPath();
  ctx.moveTo(postA.x, postA.y); ctx.lineTo(postA.x, postA.y - barH);
  ctx.lineTo(postB.x, postB.y - barH); ctx.lineTo(postB.x, postB.y);
  ctx.stroke();
}

// --- Players -----------------------------------------------------------------
function drawPlayer(ctx, p, state, ui) {
  const team = TEAMS[state.teams[p.team]];
  const pt = projectPoint(p.x, p.y);
  const s = pt.s;
  const isActive = state.activeId[p.team] === p.id && p.team === state.humanTeam;
  const hasBall = state.ball.owner === p;
  const speed = Math.hypot(p.vx, p.vy);
  const run = Math.min(1, speed / 200);
  const legSwing = Math.sin(p.runPhase * 6) * 6.5 * run * s;
  const bob = Math.abs(Math.sin(p.runPhase * 6)) * 2.2 * run * s;
  const celebrate = state.phase === 'goal' && p.team === state.lastScorer;
  const jump = celebrate ? Math.abs(Math.sin(ui.t * 7 + p.id)) * 9 * s : 0;
  const baseY = pt.y - jump;
  const lean = Math.max(-1, Math.min(1, p.faceX)) * 3.2 * s;

  // Stone Wall aura.
  if (p.captain && state.skill[p.team].wallT > 0) {
    ctx.strokeStyle = 'rgba(248,113,113,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 3 * s, 130 * s * 0.9, 130 * s * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 2.5 * s, 10.5 * s, 3.6 * s, 0, 0, Math.PI * 2); ctx.fill();
  if (isActive) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 2.5 * s, 15 * s, 5.4 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Blaze Dash flames.
  if (p.dashT > 0) {
    for (let i = 0; i < 4; i++) {
      const fx = pt.x - p.faceX * (9 + i * 7) * s;
      const fy = baseY - 8 * s - p.faceY * (6 + i * 5) * s + Math.sin(ui.t * 22 + i * 2) * 2 * s;
      ctx.fillStyle = `rgba(249,115,22,${0.75 - i * 0.16})`;
      ctx.beginPath(); ctx.arc(fx, fy, (6 - i * 1.2) * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (p.surgeT > 0) {
    ctx.strokeStyle = 'rgba(45,212,191,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, (17 + Math.sin(ui.t * 14) * 2) * s, 7 * s, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save();
  ctx.translate(pt.x, baseY - bob);
  if (p.dive > 0) ctx.rotate(p.diveDirY * 0.85);
  // Legs with boots.
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 3.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(lean * 0.4, -9 * s); ctx.lineTo(legSwing, -1 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lean * 0.4, -9 * s); ctx.lineTo(-legSwing, -1 * s); ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.fillRect(legSwing - 2.4 * s, -2.4 * s, 4.8 * s, 2.4 * s);
  ctx.fillRect(-legSwing - 2.4 * s, -2.4 * s, 4.8 * s, 2.4 * s);
  // Torso: shirt, darker band, trim, number.
  const torsoW = 13.5 * s, torsoH = 15 * s;
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.roundRect(lean - torsoW / 2, -9 * s - torsoH, torsoW, torsoH, 4 * s);
  ctx.fill();
  ctx.fillStyle = team.shirtDark;
  ctx.fillRect(lean - torsoW / 2, -13.5 * s, torsoW, 3.4 * s);
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.3 * s;
  ctx.beginPath();
  ctx.roundRect(lean - torsoW / 2, -9 * s - torsoH, torsoW, torsoH, 4 * s);
  ctx.stroke();
  // Arms swing opposite the legs; celebrating arms go up.
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 3 * s;
  if (celebrate) {
    ctx.beginPath(); ctx.moveTo(lean - torsoW / 2, -21 * s); ctx.lineTo(lean - torsoW / 2 - 4 * s, -30 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lean + torsoW / 2, -21 * s); ctx.lineTo(lean + torsoW / 2 + 4 * s, -30 * s); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(lean - torsoW / 2, -21 * s); ctx.lineTo(lean - torsoW / 2 - 2 * s, -13 * s - legSwing * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lean + torsoW / 2, -21 * s); ctx.lineTo(lean + torsoW / 2 + 2 * s, -13 * s + legSwing * 0.5); ctx.stroke();
  }
  // Head with hair.
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(lean, -27.5 * s, 4.7 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#292524';
  ctx.beginPath(); ctx.arc(lean, -29 * s, 4.7 * s, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
  // Number on the shirt.
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${8.5 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(p.num), lean, -15.5 * s);
  // Captain armband + cooldown arc.
  if (p.captain) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(lean + torsoW / 2 - 1.5 * s, -22 * s, 3 * s, 3.4 * s);
    const slot = state.skill[p.team];
    const ready = slot.cd <= 0;
    ctx.strokeStyle = ready ? '#fbbf24' : 'rgba(251,191,36,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2.5 * s, 14.5 * s, 5 * s, 0, 0, Math.PI * 2); ctx.stroke();
    if (!ready) {
      ctx.strokeStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(0, 2.5 * s, 14.5 * s, 5 * s, 0, -Math.PI / 2, -Math.PI / 2 + (1 - slot.cd / team.skill.cooldown) * Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Name tag: the ball carrier and the human's active player are labelled,
  // like a broadcast graphic.
  if (hasBall || isActive) {
    const label = `${p.num} ${p.name}`;
    ctx.font = `800 ${Math.max(10, 11.5 * s)}px system-ui, sans-serif`;
    const w = ctx.measureText(label).width + 12;
    const lx = pt.x - w / 2, ly = baseY - 46 * s;
    ctx.fillStyle = 'rgba(2,6,23,0.78)';
    ctx.beginPath(); ctx.roundRect(lx, ly, w, 16, 5); ctx.fill();
    ctx.fillStyle = team.shirt;
    ctx.fillRect(lx, ly, 4, 16);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(label, pt.x + 2, ly + 12);
    // Stamina sliver under the tag.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(lx + 6, ly + 13.4, w - 12, 1.8);
    ctx.fillStyle = p.stamina > 45 ? '#4ade80' : p.stamina > 22 ? '#facc15' : '#ef4444';
    ctx.fillRect(lx + 6, ly + 13.4, ((w - 12) * Math.max(0, p.stamina)) / 100, 1.8);
  }
  // Aim line for the human carrier.
  if (ui && ui.aim && hasBall && p.team === state.humanTeam) {
    const aimPt = projectPoint(ui.aim.x, ui.aim.y);
    ctx.strokeStyle = 'rgba(253,224,71,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(pt.x, baseY - 8 * s); ctx.lineTo(aimPt.x, aimPt.y - 6 * aimPt.s); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(aimPt.x, aimPt.y - 6 * aimPt.s, 6 * aimPt.s, 0, Math.PI * 2); ctx.stroke();
  }
  // Shot charge arc above the active carrier.
  if (isActive && state.chargeHeld[p.team]) {
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pt.x, baseY - 40 * s, 10 * s, -Math.PI / 2, -Math.PI / 2 + state.charge[p.team] * Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, ball) {
  const pt = projectPoint(ball.x, ball.y);
  if (ball.trail.length > 1) {
    for (let i = 0; i < ball.trail.length; i++) {
      const tp = ball.trail[i];
      const pp = projectPoint(tp.x, tp.y);
      const a = i / ball.trail.length;
      ctx.fillStyle = ball.ember ? `rgba(249,115,22,${a * 0.75})` : `rgba(255,255,255,${a * 0.25})`;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y - tp.z * 0.5 * pp.s, ((ball.ember ? 7 : 5) * a + 1) * pp.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(pt.x + ball.z * 0.18 * pt.s, pt.y + 2 * pt.s, 7 * pt.s, 2.8 * pt.s, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 7 * pt.s * (1 + ball.z / 150);
  const by = pt.y - ball.z * 0.5 * pt.s - r * 0.6;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(pt.x, by, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 5; i++) {
    const a = ball.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(pt.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(pt.x, by, r * 0.26, 0, Math.PI * 2); ctx.fill();
}

export function drawConfetti(ctx, particles) {
  for (const c of particles) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.c || c.color;
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

function drawFireTrail(ctx, state, t) {
  for (const f of state.fireTrail) {
    const pt = projectPoint(f.x, f.y);
    const a = Math.min(1, f.ttl / 0.5);
    const flicker = 0.75 + Math.sin(t * 24 + f.x * 0.4) * 0.25;
    ctx.fillStyle = `rgba(249,115,22,${0.5 * a * flicker})`;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, 9 * flicker * pt.s, 4 * pt.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(251,191,36,${0.65 * a})`;
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y - 2 * pt.s, 4.5 * flicker * pt.s, 2.2 * pt.s, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWeather(ctx, state, t) {
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(191,219,254,0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 150; i++) {
      const seed = i * 97.3;
      const wx = PITCH.x + ((seed * 13.7 + t * 260) % PITCH.w);
      const wy = PITCH.y + ((seed * 7.9 + t * 620) % PITCH.h);
      const pt = projectPoint(wx, wy);
      ctx.moveTo(pt.x, pt.y - 26 * pt.s);
      ctx.lineTo(pt.x - 3 * pt.s, pt.y - 12 * pt.s);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(191,219,254,0.35)';
    for (let i = 0; i < 26; i++) {
      const seed = i * 61.7;
      const pt = projectPoint(PITCH.x + ((seed * 11.3) % PITCH.w), PITCH.y + ((seed * 5.1) % PITCH.h));
      const r = (2 + ((t * 3 + i * 0.37) % 1) * 5) * pt.s;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, r, r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (state.weather === 'wind') {
    const dir = state.windDir;
    ctx.fillStyle = 'rgba(254,249,195,0.5)';
    for (let i = 0; i < 46; i++) {
      const seed = i * 83.1;
      const wx = PITCH.x + ((seed * 9.7 + t * 90) % PITCH.w);
      const wy = PITCH.y + (((seed * 6.3 + t * 120 * dir) % PITCH.h) + PITCH.h) % PITCH.h;
      const pt = projectPoint(wx, wy);
      ctx.beginPath(); ctx.arc(pt.x, pt.y - 8 * pt.s, 1.8 * pt.s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// --- Shootout ----------------------------------------------------------------
function drawShootout(ctx, state, ui) {
  const so = state.shootout;
  const gx = PITCH.right;
  const spotX = gx - PITCH.spotDist;
  const shooterTeam = so.turnTeam;
  const keeperTeam = 1 - shooterTeam;
  const keeper = state.players.find((p) => p.team === keeperTeam && p.role === 'GK');
  const shooter = state.players.find((p) => p.team === shooterTeam && p.captain)
    || state.players.find((p) => p.team === shooterTeam && p.role === 'FW');
  ctx.fillStyle = 'rgba(2,6,23,0.3)';
  ctx.fillRect(0, 158, STAGE.w, 430);
  drawGoal(ctx, gx, -1);
  const spot = projectPoint(spotX, PITCH.cy);
  ctx.fillStyle = '#fde047';
  ctx.beginPath(); ctx.arc(spot.x, spot.y, 4 * spot.s, 0, Math.PI * 2); ctx.fill();
  let keeperY = PITCH.cy;
  let ballX = spotX, ballY = PITCH.cy, ballZ = 0;
  if (so.shot && (so.phase === 'flight' || so.phase === 'pause')) {
    const prog = so.phase === 'flight' ? 1 - Math.max(0, so.timer) / 0.5 : 1;
    const targetY = PITCH.cy + so.shot.x * PITCH.goalHalf * 0.92;
    ballX = spotX + (gx - spotX) * prog;
    ballY = PITCH.cy + (targetY - PITCH.cy) * prog;
    ballZ = Math.sin(prog * Math.PI) * so.shot.y * 26;
    keeperY = PITCH.cy + so.shot.keeperZone * PITCH.goalHalf * 0.62 * prog;
    keeper.dive = prog > 0.3 && so.shot.keeperZone !== 0 ? 0.4 : 0;
    keeper.diveDirY = Math.sign(so.shot.keeperZone) || 0;
  } else {
    keeper.dive = 0;
  }
  drawPlayer(ctx, { ...keeper, x: gx - 14, y: keeperY, faceX: -1, faceY: 0 }, state, ui);
  drawPlayer(ctx, { ...shooter, x: spotX - 26, y: PITCH.cy + 12, faceX: 1, faceY: -0.2 }, state, ui);
  drawBall(ctx, { x: ballX, y: ballY, z: ballZ, spin: ui.t * 4, trail: [], ember: false });
  if (so.phase === 'aim' && so.humanTeam === shooterTeam && ui.shootAim) {
    const goalPt = projectPoint(gx, PITCH.cy + ui.shootAim.x * PITCH.goalHalf * 0.92);
    const ax = goalPt.x, ay = goalPt.y - 14 * goalPt.s;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(ax, ay, 9 * goalPt.s, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax - 14 * goalPt.s, ay); ctx.lineTo(ax + 14 * goalPt.s, ay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax, ay - 14 * goalPt.s); ctx.lineTo(ax, ay + 14 * goalPt.s); ctx.stroke();
    ctx.strokeStyle = 'rgba(253,224,71,0.5)';
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(spot.x, spot.y - 6 * spot.s); ctx.lineTo(ax, ay); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// --- Broadcast HUD -----------------------------------------------------------
function clockText(state) {
  if (state.phase === 'shootout') return 'PENS';
  const minute = Math.min(90, Math.floor(state.time));
  const second = Math.floor((state.time - Math.floor(state.time)) * 60);
  return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

function drawScoreBug(ctx, state) {
  const x = 14, y = 12;
  const t0 = TEAMS[state.teams[0]], t1 = TEAMS[state.teams[1]];
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, 252, 54, 8); ctx.fill();
  ctx.fillStyle = t0.shirt;
  ctx.fillRect(x, y, 5, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${t0.short}  ${state.score[0]}–${state.score[1]}  ${t1.short}`, x + 14, y + 24);
  ctx.fillStyle = t1.shirt;
  ctx.fillRect(x + 247, y, 5, 54);
  ctx.fillStyle = '#fde047';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(clockText(state), x + 14, y + 45);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 11.5px system-ui, sans-serif';
  const half = state.phase === 'shootout' ? 'PENALTIES' : state.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(`${half} · ${state.stageLabel}`, x + 66, y + 45);
}

function drawTacticBug(ctx, state) {
  const x = STAGE.w - 196, y = 12;
  const team = state.humanTeam < 0 ? 0 : state.humanTeam;
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, 182, 54, 8); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TACTIC', x + 12, y + 20);
  ctx.fillStyle = '#fde047';
  ctx.fillText(MENTALITIES[state.mentality[team]].label.toUpperCase(), x + 66, y + 20);
  for (let i = 0; i < 3; i++) {
    const active = state.mentality[team] === i;
    ctx.fillStyle = active ? '#fde047' : 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(x + 20 + i * 18, y + 38, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = active ? '#111827' : '#cbd5e1';
    ctx.font = '800 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), x + 20 + i * 18, y + 41);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillText(`${STADIUMS[state.stadium].name} · ${WEATHERS[state.weather].label}`, x + 78, y + 42);
}

function drawPlayerPanel(ctx, state) {
  const team = state.humanTeam < 0 ? 0 : state.humanTeam;
  const active = state.players.find((p) => p.id === state.activeId[team]);
  if (!active) return;
  const kit = TEAMS[state.teams[team]];
  const x = 14, y = STAGE.h - 108;
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, 228, 46, 8); ctx.fill();
  ctx.fillStyle = kit.shirt;
  ctx.fillRect(x, y, 5, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const nameText = `${active.num} ${active.name}${active.captain ? ' ©' : ''}`;
  ctx.fillText(nameText, x + 13, y + 19);
  const nameW = ctx.measureText(nameText).width;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillText(kit.name, x + 13 + nameW + 8, y + 19);
  // Stamina + captain skill bars.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 13, y + 27, 118, 6);
  ctx.fillStyle = active.stamina > 45 ? '#4ade80' : active.stamina > 22 ? '#facc15' : '#ef4444';
  ctx.fillRect(x + 13, y + 27, (118 * Math.max(0, active.stamina)) / 100, 6);
  const slot = state.skill[team];
  const ready = slot.cd <= 0;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 142, y + 27, 74, 6);
  ctx.fillStyle = ready ? '#fde047' : '#f59e0b';
  ctx.fillRect(x + 142, y + 27, 74 * (ready ? 1 : 1 - slot.cd / kit.skill.cooldown), 6);
  ctx.fillStyle = '#fef3c7';
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(ready ? `${kit.skill.name} READY · E` : `${kit.skill.name} ${Math.ceil(slot.cd)}s`, x + 216, y + 19);
  ctx.textAlign = 'left';
}

function drawTicker(ctx, state) {
  const line = commentaryLine(state) || (state.tickerT > 0 ? state.ticker : '');
  const x = 244, y = STAGE.h - 108, w = STAGE.w - 244 - 196;
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 46, 8); ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.beginPath(); ctx.roundRect(x + 8, y + 8, 44, 30, 5); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIVE', x + 30, y + 28);
  ctx.textAlign = 'left';
  ctx.font = '700 14.5px system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  const text = line || `${TEAMS[state.teams[0]].name} ${state.score[0]}–${state.score[1]} ${TEAMS[state.teams[1]].name} · ${clockText(state)}`;
  ctx.fillText(text, x + 62, y + 29, w - 74);
}

function drawMinimap(ctx, state) {
  const w = 172, h = 92, x = STAGE.w - w - 14, y = STAGE.h - 108;
  ctx.fillStyle = 'rgba(2,6,23,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h + 26, 8); ctx.fill();
  const mx = x + 8, my = y + 8, mw = w - 16, mh = h - 16;
  ctx.fillStyle = '#14532d';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);
  ctx.beginPath(); ctx.moveTo(mx + mw / 2, my); ctx.lineTo(mx + mw / 2, my + mh); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx + mw / 2, my + mh / 2, 11, 0, Math.PI * 2); ctx.stroke();
  const toMap = (wx, wy) => ({
    x: mx + ((wx - PITCH.x) / PITCH.w) * mw,
    y: my + ((wy - PITCH.y) / PITCH.h) * mh,
  });
  for (const p of state.players) {
    const mp = toMap(p.x, p.y);
    ctx.fillStyle = TEAMS[state.teams[p.team]].shirt;
    ctx.beginPath(); ctx.arc(mp.x, mp.y, p.id === state.activeId[p.team] && p.team === state.humanTeam ? 3.6 : 2.6, 0, Math.PI * 2); ctx.fill();
    if (p.id === state.activeId[p.team] && p.team === state.humanTeam) {
      ctx.strokeStyle = '#fde047';
      ctx.beginPath(); ctx.arc(mp.x, mp.y, 5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  const bp = toMap(state.ball.x, state.ball.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(bp.x, bp.y, 2.4, 0, Math.PI * 2); ctx.fill();
  // Possession + momentum under the map.
  const poss = possessionPercent(state);
  const barY = y + h + 6;
  ctx.fillStyle = TEAMS[state.teams[0]].shirt;
  ctx.fillRect(mx, barY, (mw * poss[0]) / 100, 5);
  ctx.fillStyle = TEAMS[state.teams[1]].shirt;
  ctx.fillRect(mx + (mw * poss[0]) / 100, barY, (mw * poss[1]) / 100, 5);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${poss[0]}%`, mx, barY + 16);
  ctx.textAlign = 'right';
  ctx.fillText(`${poss[1]}%`, mx + mw, barY + 16);
  const team = state.humanTeam < 0 ? 0 : state.humanTeam;
  ctx.textAlign = 'center';
  ctx.fillStyle = state.strikeArmed[team] ? '#fde047' : '#fdba74';
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.fillText(state.strikeArmed[team] ? 'EMBER STRIKE READY' : state.surge[team] ? 'EMBER SURGE' : `MOMENTUM ${Math.round(state.momentum[team])}`, mx + mw / 2, barY + 16);
}

function drawHud(ctx, state, ui) {
  drawScoreBug(ctx, state);
  drawTacticBug(ctx, state);
  drawPlayerPanel(ctx, state);
  drawTicker(ctx, state);
  drawMinimap(ctx, state);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(2,6,23,0.55)';
    ctx.fillRect(0, 0, STAGE.w, STAGE.h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', STAGE.w / 2, STAGE.h / 2);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('P to resume · R to restart · 1/2/3 tactics', STAGE.w / 2, STAGE.h / 2 + 30);
  }
}

// --- Goal + half-time screens --------------------------------------------------
function drawGoalScreen(ctx, state, ui) {
  const last = state.scorers[state.scorers.length - 1];
  ctx.fillStyle = 'rgba(2,6,23,0.42)';
  ctx.fillRect(0, 158, STAGE.w, 430);
  const pulse = 1 + Math.sin(ui.t * 6) * 0.03;
  ctx.save();
  ctx.translate(STAGE.w / 2, 300);
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(249,115,22,0.85)';
  ctx.shadowBlur = 34;
  ctx.fillText(state.banner.text || 'GOAL!', 0, 0);
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillStyle = '#fef3c7';
  if (last) {
    ctx.fillText(`${last.name} ${last.minute}'${last.assistName ? ` · assist ${last.assistName}` : ''}`, STAGE.w / 2, 344);
  }
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${TEAMS[state.teams[0]].short} ${state.score[0]}–${state.score[1]} ${TEAMS[state.teams[1]].short}`, STAGE.w / 2, 392);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#fdba74';
  ctx.fillText('The crowd rises!', STAGE.w / 2, 420);
}

function drawHalftimeScreen(ctx, state) {
  const snap = state.halfStats || statsSnapshot(state);
  const w = 560, h = 330, x = (STAGE.w - w) / 2, y = 170;
  ctx.fillStyle = 'rgba(2,6,23,0.95)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(253,224,71,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('HALF TIME', STAGE.w / 2, y + 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[state.teams[0]].short} ${snap.score[0]}–${snap.score[1]} ${TEAMS[state.teams[1]].short}`, STAGE.w / 2, y + 82);
  // Scorers.
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = '#fef3c7';
  const scorerLine = snap.scorers.length
    ? snap.scorers.map((g) => `${g.name} ${g.minute}'`).join('  ·  ')
    : 'No goals yet — the second half decides it';
  ctx.fillText(scorerLine, STAGE.w / 2, y + 108);
  // Stat rows with twin bars.
  const rows = [
    ['Possession', snap.possession[0], snap.possession[1], '%'],
    ['Shots', snap.shots[0], snap.shots[1], ''],
    ['Pass accuracy', snap.passAccuracy[0], snap.passAccuracy[1], '%'],
    ['Tackles', snap.tackles[0], snap.tackles[1], ''],
    ['Saves', snap.saves[0], snap.saves[1], ''],
  ];
  rows.forEach((row, i) => {
    const ry = y + 140 + i * 34;
    const [label, a, b, suffix] = row;
    const max = Math.max(a, b, 1);
    // Bars first, then the numbers outside them so nothing is covered.
    ctx.fillStyle = TEAMS[state.teams[0]].shirt;
    ctx.fillRect(STAGE.w / 2 - 84 - (a / max) * 56, ry - 3, (a / max) * 56, 7);
    ctx.fillStyle = TEAMS[state.teams[1]].shirt;
    ctx.fillRect(STAGE.w / 2 + 84, ry - 3, (b / max) * 56, 7);
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[state.teams[0]].shirt;
    ctx.textAlign = 'right';
    ctx.fillText(`${a}${suffix}`, STAGE.w / 2 - 150, ry + 5);
    ctx.fillStyle = TEAMS[state.teams[1]].shirt;
    ctx.textAlign = 'left';
    ctx.fillText(`${b}${suffix}`, STAGE.w / 2 + 150, ry + 5);
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillText(label, STAGE.w / 2, ry + 5);
  });
  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Second half coming up — teams switch sides', STAGE.w / 2, y + h - 18);
}

// --- Goal replay bug -------------------------------------------------------------
function drawReplayBug(ctx, state, ui) {
  const last = state.scorers[state.scorers.length - 1];
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.beginPath(); ctx.roundRect(18, 96, 196, 44, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(253,224,71,0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(18, 96, 196, 44, 8); ctx.stroke();
  const blink = Math.sin(ui.t * 5) > -0.2;
  ctx.fillStyle = blink ? '#f87171' : '#7f1d1d';
  ctx.beginPath(); ctx.arc(38, 118, 6, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('REPLAY', 52, 113);
  ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(last ? `${last.name} ${last.minute}' · slow motion` : 'slow motion', 52, 130);
  // Letterbox bars sell the broadcast replay.
  ctx.fillStyle = 'rgba(2,6,23,0.55)';
  ctx.fillRect(0, 0, STAGE.w, 26);
  ctx.fillRect(0, STAGE.h - 26, STAGE.w, 26);
}

// --- Trophy ceremony -----------------------------------------------------------
function drawTrophy(ctx, state, ui) {
  const kit = TEAMS[ui.trophy];
  // The DOM overlay carries the words (title, awards, bracket) at the bottom
  // of the stage, so the ceremony itself is just the cup and the champions,
  // staged high where the overlay never covers them.
  const cx = STAGE.w / 2, cy = 118;
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 220);
  glow.addColorStop(0, 'rgba(251,191,36,0.42)');
  glow.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 220, cy - 220, 440, 440);
  // Cup: bowl, handles, stem, base.
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy - 78);
  ctx.lineTo(cx + 52, cy - 78);
  ctx.quadraticCurveTo(cx + 48, cy - 6, cx + 14, cy + 8);
  ctx.lineTo(cx - 14, cy + 8);
  ctx.quadraticCurveTo(cx - 48, cy - 6, cx - 52, cy - 78);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx - 58, cy - 52, 20, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx + 58, cy - 52, 20, Math.PI * 1.5, Math.PI * 0.6, true); ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(cx - 7, cy + 8, 14, 26);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(cx - 34, cy + 34, 68, 12);
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath(); ctx.arc(cx, cy - 44, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f97316';
  ctx.beginPath(); ctx.arc(cx, cy - 44, 7, 0, Math.PI * 2); ctx.fill();
  // The champions celebrate in a row under the cup.
  const champs = state.players.filter((p) => p.kit === ui.trophy);
  champs.forEach((p, i) => {
    const wx = PITCH.cx + (i - (champs.length - 1) / 2) * 120;
    drawPlayer(ctx, { ...p, x: wx, y: PITCH.cy + 60, vx: 0, vy: 0, faceX: 0, faceY: 1 }, { ...state, phase: 'goal', lastScorer: p.team, ball: { ...state.ball, owner: null } }, ui);
  });
}

// --- Main render ---------------------------------------------------------------
export function render(ctx, state, ui) {
  const theme = STADIUMS[state.stadium] || STADIUMS['ember-dome'];
  ctx.clearRect(0, 0, STAGE.w, STAGE.h);
  drawSky(ctx, theme, ui.t);
  drawPitch(ctx, theme);
  drawStands(ctx, ui.crowd, ui.excite, ui.t, theme, state);
  if (state.phase === 'shootout' && state.shootout) {
    drawShootout(ctx, state, ui);
  } else {
    drawFireTrail(ctx, state, ui.t);
    // During the goal replay the bodies on screen are the recorded ones.
    const rf = replayFrame(state);
    const bodies = rf
      ? state.players.map((p, i) => ({ ...p, x: rf.pos[i][0], y: rf.pos[i][1], faceX: rf.pos[i][2], faceY: rf.pos[i][3], runPhase: rf.pos[i][4], vx: 0, vy: 0 }))
      : state.players;
    const sorted = [...bodies].sort((a, b) => a.y - b.y);
    const dispState = rf ? { ...state, phase: 'play', ball: { ...state.ball, owner: null } } : state;
    for (const p of sorted) drawPlayer(ctx, p, dispState, ui);
    drawBall(ctx, rf ? { ...state.ball, x: rf.bx, y: rf.by, z: rf.bz, owner: null, trail: [] } : state.ball);
    if (rf) drawReplayBug(ctx, state, ui);
  }
  drawWeather(ctx, state, ui.t);
  if (state.slowmoT > 0) {
    ctx.fillStyle = 'rgba(249,115,22,0.10)';
    ctx.fillRect(0, 0, STAGE.w, STAGE.h);
  }
  if (ui.trophy !== null && ui.trophy !== undefined) drawTrophy(ctx, state, ui);
  else if (state.phase === 'goal' && !replayFrame(state)) drawGoalScreen(ctx, state, ui);
  else if (state.phase === 'halftime') drawHalftimeScreen(ctx, state);
  if (ui.confetti && ui.confetti.length) drawConfetti(ctx, ui.confetti);
  drawHud(ctx, state, ui);
}
