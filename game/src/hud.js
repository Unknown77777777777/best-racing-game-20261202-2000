// HUD and screens: position tower, lap/timer, speedometer with nitro bar,
// drift score, plus the start menu, countdown, pause and results panels.
// Panels are translucent and tucked into corners so the road stays visible.
// Returns clickable button rectangles for the mouse handler.

import { CAR, PALETTE, TOTAL_LAPS, VIEW_W, formatTime } from './config.js';
import { standings } from './race.js';

const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.save();
  ctx.fillStyle = 'rgba(7,7,22,0.78)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,240,255,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 800) {
  ctx.save();
  ctx.font = weight + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(4,4,14,0.92)';
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function button(ctx, buttons, x, y, w, h, label, action) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#ff2e9a');
  grad.addColorStop(1, '#b3006e');
  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffd7ef';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 30, '#ffffff', 'center', 900);
  buttons.push({ x, y, w, h, action });
}

function drawPositionTower(ctx, race) {
  const order = standings(race);
  const pos = order.indexOf(race.player) + 1;
  panel(ctx, 14, 14, 176, 176);
  text(ctx, 'P' + pos + '/4', 28, 52, 52, pos === 1 ? PALETTE.gold : '#ffffff', 'left', 900);
  order.forEach((car, i) => {
    const y = 98 + i * 24;
    if (car.def.isPlayer) {
      ctx.fillStyle = 'rgba(255,0,160,0.28)';
      ctx.beginPath();
      ctx.roundRect(22, y - 11, 160, 22, 6);
      ctx.fill();
    }
    text(ctx, String(i + 1), 34, y, 19, PALETTE.dimText, 'center');
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.roundRect(48, y - 7, 18, 14, 3);
    ctx.fill();
    text(ctx, car.name, 74, y, 19, car.def.isPlayer ? '#ffffff' : car.def.color);
  });
}

function drawLapTimer(ctx, race) {
  panel(ctx, VIEW_W - 236, 14, 222, 84);
  text(ctx, 'LAP ' + race.player.lap + '/' + TOTAL_LAPS, VIEW_W - 222, 42, 38, '#ffffff', 'left', 900);
  text(ctx, formatTime(race.time), VIEW_W - 28, 78, 27, PALETTE.edgeCyan, 'right');
  if (race.player.lap === TOTAL_LAPS && race.mode === 'race') {
    text(ctx, 'FINAL LAP', VIEW_W - 222, 78, 20, PALETTE.driftTrail);
  }
}

function drawSpeedometer(ctx, race) {
  const kmh = Math.round(race.player.speed * CAR.kmhFactor);
  panel(ctx, VIEW_W - 252, 592, 238, 114);
  text(ctx, String(kmh), VIEW_W - 128, 638, 58, '#ffffff', 'right', 900);
  text(ctx, 'KM/H', VIEW_W - 116, 650, 24, PALETTE.dimText);
  text(ctx, 'NITRO', VIEW_W - 238, 682, 19, PALETTE.nitroBlue);
  const barX = VIEW_W - 168;
  const barW = 140;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(barX, 672, barW, 18, 8);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, race.player.nitro / 100));
  if (fill > 0.01) {
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#2e7bff');
    grad.addColorStop(1, '#9fdcff');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(barX, 672, barW * fill, 18, 8);
    ctx.fill();
  }
}

function drawDriftScore(ctx, race) {
  panel(ctx, 14, 592, 238, 114);
  text(ctx, 'DRIFT SCORE', 28, 618, 19, PALETTE.driftTrail);
  text(ctx, race.driftScore.toLocaleString('en-US'), 28, 652, 36, '#ffffff', 'left', 900);
  const combo = race.player.combo;
  text(ctx, 'COMBO ×' + combo, 238, 688, 22, combo > 1 ? PALETTE.driftTrail : PALETTE.dimText, 'right', 900);
  if (race.player.drifting && race.player.driftPoints > 5) {
    text(ctx, '+' + Math.round(race.player.driftPoints), 28, 688, 22, PALETTE.driftTrail);
  }
}

function drawBanner(ctx, race) {
  if (!race.banner) return;
  const size = race.banner === 'GO!' ? 110 : 64;
  text(ctx, race.banner, VIEW_W / 2, 196, size, race.banner === 'GO!' ? '#00ff88' : PALETTE.gold, 'center', 900);
}

function drawCountdown(ctx, race) {
  const count = Math.max(1, Math.min(3, Math.ceil(race.countdownT - 0.6)));
  for (let i = 0; i < 3; i++) {
    const x = VIEW_W / 2 + (i - 1) * 74;
    ctx.save();
    ctx.fillStyle = 'rgba(7,7,22,0.85)';
    ctx.beginPath();
    ctx.arc(x, 150, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < 4 - count ? '#ff3344' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(x, 150, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  text(ctx, String(count), VIEW_W / 2, 300, 150, '#ffffff', 'center', 900);
  text(ctx, 'GET READY', VIEW_W / 2, 398, 34, PALETTE.edgeCyan, 'center', 900);
}

function drawMenu(ctx, race, buttons) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px ' + FONT;
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(255,0,160,0.35)';
  ctx.strokeText('NEON DRIFT', VIEW_W / 2, 216);
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(4,4,14,0.95)';
  ctx.strokeText('NEON DRIFT', VIEW_W / 2, 216);
  const grad = ctx.createLinearGradient(0, 174, 0, 260);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#ff7ac4');
  grad.addColorStop(1, '#ff00a0');
  ctx.fillStyle = grad;
  ctx.fillText('NEON DRIFT', VIEW_W / 2, 216);
  ctx.restore();
  text(ctx, 'Drift. Score. Dominate.', VIEW_W / 2, 280, 31, PALETTE.edgeCyan, 'center', 800);
  text(ctx, '3 LAPS · 4 RACERS · DRIFT TO CHARGE NITRO', VIEW_W / 2, 318, 23, '#ffffff', 'center', 800);
  button(ctx, buttons, VIEW_W / 2 - 160, 348, 320, 66, 'START RACE', 'start');
  panel(ctx, VIEW_W / 2 - 330, 432, 660, 76);
  text(ctx, 'W A S D / ARROWS drive · SPACE drift · SHIFT nitro', VIEW_W / 2, 456, 22, '#ffffff', 'center');
  text(ctx, 'Mouse: hold left to steer · hold right for nitro · P pause · M mute', VIEW_W / 2, 486, 21, PALETTE.dimText, 'center');
}

const MEDAL_COLORS = { PLATINUM: '#bfefff', GOLD: '#ffd700', SILVER: '#d7dbe8', BRONZE: '#e08a4c' };

function drawResults(ctx, race, buttons) {
  const results = race.results;
  if (!results) return;
  panel(ctx, VIEW_W / 2 - 290, 104, 580, 512, 20);
  const title = results.position === 1 ? 'FINISH P1!' : 'RACE COMPLETE';
  text(ctx, title, VIEW_W / 2, 152, 56, results.position === 1 ? PALETTE.gold : '#ffffff', 'center', 900);

  // Medal disc.
  const medalColor = MEDAL_COLORS[results.medal];
  ctx.save();
  ctx.fillStyle = medalColor;
  ctx.beginPath();
  ctx.arc(VIEW_W / 2 - 205, 232, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,4,14,0.65)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(4,4,14,0.8)';
  ctx.font = '900 40px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', VIEW_W / 2 - 205, 235);
  ctx.restore();
  text(ctx, results.medal, VIEW_W / 2 - 205, 292, 24, medalColor, 'center', 900);

  results.rows.forEach((row, i) => {
    const y = 214 + i * 40;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255,0,160,0.26)';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - 128, y - 17, 392, 34, 8);
      ctx.fill();
    }
    text(ctx, 'P' + row.position, VIEW_W / 2 - 112, y, 26, PALETTE.dimText, 'left', 900);
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 62, y - 9, 22, 18, 4);
    ctx.fill();
    text(ctx, row.name, VIEW_W / 2 - 30, y, 27, row.isPlayer ? '#ffffff' : row.color);
    text(ctx, row.timeText, VIEW_W / 2 + 252, y, 26, '#ffffff', 'right');
  });

  const lines = [
    ['Position bonus', results.positionPoints],
    ['Drift score', results.driftScore],
    ['Time bonus', results.timeBonus],
  ];
  lines.forEach(([label, value], i) => {
    const y = 392 + i * 34;
    text(ctx, label, VIEW_W / 2 - 240, y, 24, PALETTE.dimText);
    text(ctx, value.toLocaleString('en-US'), VIEW_W / 2 + 240, y, 24, '#ffffff', 'right');
  });
  ctx.strokeStyle = 'rgba(0,240,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 240, 492);
  ctx.lineTo(VIEW_W / 2 + 240, 492);
  ctx.stroke();
  text(ctx, 'TOTAL', VIEW_W / 2 - 240, 522, 30, PALETTE.gold, 'left', 900);
  text(ctx, results.total.toLocaleString('en-US'), VIEW_W / 2 + 240, 522, 34, PALETTE.gold, 'right', 900);
  button(ctx, buttons, VIEW_W / 2 - 160, 552, 320, 56, 'RACE AGAIN', 'start');
}

function drawPause(ctx, buttons) {
  ctx.fillStyle = 'rgba(4,4,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  panel(ctx, VIEW_W / 2 - 210, 240, 420, 240, 20);
  text(ctx, 'PAUSED', VIEW_W / 2, 300, 54, '#ffffff', 'center', 900);
  button(ctx, buttons, VIEW_W / 2 - 140, 348, 280, 54, 'RESUME', 'resume');
  button(ctx, buttons, VIEW_W / 2 - 140, 416, 280, 54, 'RESTART', 'start');
}

export function drawHud(ctx, race, ui) {
  const buttons = [];
  if (race.mode === 'menu') {
    drawMenu(ctx, race, buttons);
  } else if (race.mode === 'finished') {
    drawPositionTower(ctx, race);
    drawLapTimer(ctx, race);
    drawResults(ctx, race, buttons);
  } else {
    drawPositionTower(ctx, race);
    drawLapTimer(ctx, race);
    drawSpeedometer(ctx, race);
    drawDriftScore(ctx, race);
    if (race.mode === 'countdown') drawCountdown(ctx, race);
    drawBanner(ctx, race);
  }
  if (ui.muted) text(ctx, 'MUTED', VIEW_W - 28, 706, 18, PALETTE.dimText, 'right');
  if (race.paused && race.mode !== 'menu') drawPause(ctx, buttons);
  return buttons;
}
