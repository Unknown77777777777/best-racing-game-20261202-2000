// The circuit: one closed Catmull-Rom centerline that fits the whole
// 1280x720 frame — start/finish straight at the bottom, a long sweeper on
// the right, a tight hairpin at the top and an S-chicane on the left.
// Also owns track sampling, progress lookup and drawing the circuit.

import { PALETTE, VIEW_W, VIEW_H, clamp } from './config.js';
import { makeRng } from './random.js';

export const TRACK_HALF_WIDTH = 40;

const CONTROL_POINTS = [
  [300, 600], [560, 600], [820, 600], [1010, 565], [1115, 470],
  [1105, 350], [1000, 255], [860, 205], [740, 215], [650, 150],
  [540, 120], [430, 155], [360, 235], [430, 315], [350, 395],
  [235, 380], [175, 480], [205, 575],
];

const SAMPLES_PER_SEGMENT = 26;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT);
      points.push({ x, y, tx: 1, ty: 0, nx: 0, ny: 1, s: 0, curve: 0 });
    }
  }
  const count = points.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < count; i++) {
    const prev = points[(i + count - 2) % count];
    const next = points[(i + 2) % count];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / d;
    points[i].ty = dy / d;
    points[i].nx = -points[i].ty;
    points[i].ny = points[i].tx;
  }
  for (let i = 0; i < count; i++) {
    const a = points[(i + count - 4) % count];
    const b = points[(i + 4) % count];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    const arc = Math.max(1, (8 * length) / count);
    points[i].curve = Math.abs(Math.atan2(cross, dot)) / arc;
  }
  // Smooth curvature so AI braking targets do not jitter sample to sample.
  const raw = points.map((p) => p.curve);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += raw[(i + k + count) % count];
    points[i].curve = sum / 7;
  }

  const track = { points, length, halfWidth: TRACK_HALF_WIDTH, finishS: 0, boostPads: [], stars: [] };
  track.finishS = nearestOnTrack(track, 640, 600, -1).s;
  for (const [px, py] of [[790, 600], [1108, 392]]) {
    const near = nearestOnTrack(track, px, py, -1);
    const at = sampleAt(track, near.s);
    track.boostPads.push({ s: near.s, x: at.x, y: at.y, angle: Math.atan2(at.ty, at.tx) });
  }
  const rng = makeRng(20261202);
  for (let i = 0; i < 130; i++) {
    track.stars.push({ x: rng() * VIEW_W, y: rng() * VIEW_H, r: 0.6 + rng() * 1.5, a: 0.25 + rng() * 0.6 });
  }
  return track;
}

export function wrapArc(track, s) {
  const L = track.length;
  return ((s % L) + L) % L;
}

export function sampleAt(track, s) {
  const pts = track.points;
  const wrapped = wrapArc(track, s);
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % pts.length];
  const segLen = (lo + 1 < pts.length ? b.s : track.length) - a.s || 1;
  const t = clamp((wrapped - a.s) / segLen, 0, 1);
  let tx = a.tx + (b.tx - a.tx) * t;
  let ty = a.ty + (b.ty - a.ty) * t;
  const d = Math.hypot(tx, ty) || 1;
  tx /= d;
  ty /= d;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx, ty, nx: -ty, ny: tx,
    curve: a.curve + (b.curve - a.curve) * t,
    index: lo,
  };
}

export function nearestOnTrack(track, x, y, lastIndex) {
  const pts = track.points;
  const count = pts.length;
  let best = -1;
  let bestDist2 = Infinity;
  const scan = (from, to) => {
    for (let i = from; i <= to; i++) {
      const p = pts[((i % count) + count) % count];
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist2) {
        bestDist2 = d2;
        best = ((i % count) + count) % count;
      }
    }
  };
  if (lastIndex >= 0) scan(lastIndex - 80, lastIndex + 80);
  if (best < 0 || bestDist2 > 150 * 150) scan(0, count - 1);
  const p = pts[best];
  const dx = x - p.x;
  const dy = y - p.y;
  return {
    index: best,
    s: p.s + dx * p.tx + dy * p.ty,
    dist: Math.sqrt(bestDist2),
    lateral: dx * p.nx + dy * p.ny,
    curve: p.curve,
  };
}

export function maxCurvatureAhead(track, s, distance) {
  let worst = 0;
  for (let d = 0; d <= distance; d += 24) {
    const c = sampleAt(track, s + d).curve;
    if (c > worst) worst = c;
  }
  return worst;
}

// ---------------------------------------------------------------- drawing

function traceCenterline(ctx, track) {
  const pts = track.points;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function strokeCenterline(ctx, track, width, style, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCenterline(ctx, track);
  ctx.stroke();
  ctx.restore();
}

function drawBackdrop(ctx, track) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const star of track.stars) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = '#cfd6ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Synthwave sun low in the infield, behind everything.
  const sunX = 640;
  const sunY = 352;
  const sunGrad = ctx.createLinearGradient(0, sunY - 105, 0, sunY + 105);
  sunGrad.addColorStop(0, '#ff2e9a');
  sunGrad.addColorStop(1, '#ffb800');
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 105, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = PALETTE.infield;
  for (let i = 0; i < 5; i++) ctx.fillRect(sunX - 110, sunY + 18 + i * 18, 220, 4 + i * 2);
  ctx.restore();
  // Faint perspective grid on the infield floor.
  ctx.save();
  ctx.strokeStyle = '#2a2a5e';
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW_W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW_H);
    ctx.stroke();
  }
  for (let y = 0; y <= VIEW_H; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  ctx.restore();
  // Neon-outline city blocks tucked into empty corners of the infield.
  const blocks = [
    [470, 250, 54, 34], [790, 300, 66, 40], [560, 470, 74, 36],
    [300, 470, 48, 30], [880, 440, 56, 34], [660, 250, 40, 26],
  ];
  ctx.save();
  ctx.lineWidth = 2;
  blocks.forEach(([x, y, w, h], i) => {
    ctx.strokeStyle = i % 2 ? PALETTE.edgeViolet : PALETTE.edgeCyan;
    ctx.globalAlpha = 0.4;
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = i % 2 ? PALETTE.edgeViolet : PALETTE.edgeCyan;
    ctx.fillRect(x, y, w, h);
  });
  ctx.restore();
}

function drawKerbsAndEdges(ctx, track) {
  const pts = track.points;
  const hw = track.halfWidth;
  const sectorColors = [PALETTE.edgeCyan, PALETTE.edgeViolet, PALETTE.edgePink];
  for (let i = 0; i < pts.length; i += 2) {
    const a = pts[i];
    const b = pts[(i + 2) % pts.length];
    const sector = Math.floor((a.s / track.length) * 3) % 3;
    // Red/white kerbs where the corner is tight enough to matter.
    if (a.curve > 0.0072) {
      ctx.lineWidth = 9;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = Math.floor(i / 6) % 2 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * side * (hw + 3), a.y + a.ny * side * (hw + 3));
        ctx.lineTo(b.x + b.nx * side * (hw + 3), b.y + b.ny * side * (hw + 3));
        ctx.stroke();
      }
    }
    // Neon edge lines, tinted per sector.
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = sectorColors[sector];
    ctx.globalAlpha = 0.95;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * hw, a.y + a.ny * side * hw);
      ctx.lineTo(b.x + b.nx * side * hw, b.y + b.ny * side * hw);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawDirectionArrows(ctx, track) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  for (let s = 160; s < track.length; s += 320) {
    const at = sampleAt(track, s);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(Math.atan2(at.ty, at.tx));
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -13);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-8, 13);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawBoostPads(ctx, track, time) {
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.globalAlpha = 0.28 * pulse;
    ctx.fillStyle = PALETTE.nitroBlue;
    ctx.fillRect(-26, -30, 52, 60);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#bfe0ff';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 16 + 10, 0);
      ctx.lineTo(i * 16 - 6, -20);
      ctx.lineTo(i * 16 - 6, 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFinishLine(ctx, track) {
  const at = sampleAt(track, track.finishS);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.atan2(at.ty, at.tx));
  // Bold checkered band across the full track width, wide enough to read
  // at a glance; nothing is drawn over it (see drawGantry).
  const bandW = 26;
  const cols = 8;
  const rows = 2;
  const cellW = (track.halfWidth * 2) / cols;
  const cellH = bandW / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#0a0a12' : '#ffffff';
      ctx.fillRect(-bandW / 2 + r * cellH, -track.halfWidth + c * cellW, cellH, cellW);
    }
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(-bandW / 2, -track.halfWidth, bandW, track.halfWidth * 2);
  ctx.restore();
}

export function drawTrack(ctx, track, time) {
  drawBackdrop(ctx, track);
  const hw = track.halfWidth;
  strokeCenterline(ctx, track, hw * 2 + 34, PALETTE.edgeCyan, 0.10); // neon halo
  strokeCenterline(ctx, track, hw * 2 + 22, PALETTE.runoff, 1); // runoff apron
  strokeCenterline(ctx, track, hw * 2 + 6, '#2c2c4a', 1); // shoulder
  strokeCenterline(ctx, track, hw * 2, PALETTE.asphalt, 1);
  strokeCenterline(ctx, track, hw * 2 - 26, PALETTE.asphaltDark, 0.55); // worn racing line
  ctx.save();
  ctx.setLineDash([22, 30]);
  strokeCenterline(ctx, track, 3, 'rgba(255,255,255,0.28)', 1);
  ctx.restore();
  drawKerbsAndEdges(ctx, track);
  drawDirectionArrows(ctx, track);
  drawBoostPads(ctx, track, time);
  drawFinishLine(ctx, track);
}

// Finish gantry posts flanking the line, drawn after the cars. The posts
// and the NEON DRIFT sign sit outside the track edges so the checkered
// finish band itself stays fully visible.
export function drawGantry(ctx, track) {
  const at = sampleAt(track, track.finishS);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(Math.atan2(at.ty, at.tx));
  const hw = track.halfWidth;
  for (const side of [-1, 1]) {
    const postY = side * (hw + 9);
    ctx.fillStyle = '#191932';
    ctx.fillRect(-6, postY - 9, 12, 18);
    ctx.strokeStyle = PALETTE.edgeCyan;
    ctx.lineWidth = 2;
    ctx.strokeRect(-6, postY - 9, 12, 18);
    // Checkered cap on each post, echoing the finish band.
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#0a0a12' : '#ffffff';
        ctx.fillRect(-6 + r * 6, postY - 9 + c * 6, 6, 6);
      }
    }
  }
  // Small sign board beyond the outer edge of the track.
  const signY = hw + 32;
  const banner = ctx.createLinearGradient(-84, 0, 84, 0);
  banner.addColorStop(0, '#2a0a3a');
  banner.addColorStop(0.5, '#141033');
  banner.addColorStop(1, '#2a0a3a');
  ctx.fillStyle = banner;
  ctx.beginPath();
  ctx.roundRect(-84, signY - 14, 168, 28, 7);
  ctx.fill();
  ctx.strokeStyle = PALETTE.edgePink;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON DRIFT', 0, signY + 1);
  ctx.restore();
}
