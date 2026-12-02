// World rendering: track, skid trails, particles, the four cars with
// distinct silhouettes and name labels, the finish gantry and popups.

import { PALETTE, VIEW_W, VIEW_H } from './config.js';
import { drawGantry, drawTrack } from './track.js';

const BODY_SHAPES = {
  wedge: [[20, 0], [8, -9], [-14, -10], [-19, -6], [-19, 6], [-14, 10], [8, 9]],
  boxy: [[18, -8], [18, 8], [10, 10], [-18, 10], [-18, -10], [10, -10]],
  slim: [[21, 0], [10, -6], [-12, -7], [-19, -4], [-19, 4], [-12, 7], [10, 6]],
  wide: [[17, -6], [12, -11], [-16, -12], [-20, -7], [-20, 7], [-16, 12], [12, 11], [17, 6]],
};

function drawSkidMarks(ctx, race) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const skid of race.skids) {
    const alpha = Math.min(0.75, skid.life / 4.5);
    ctx.strokeStyle = 'rgba(255,140,0,' + alpha * 0.55 + ')';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,215,130,' + alpha + ')';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, race) {
  ctx.save();
  for (const p of race.particles) {
    const t = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, t) * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWheel(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#0a0a14';
  ctx.fillRect(-6, -3.4, 12, 6.8);
  ctx.fillStyle = '#3a3a55';
  ctx.fillRect(-2, -3.4, 4, 6.8);
  ctx.restore();
}

function drawCar(ctx, car) {
  const { def } = car;
  ctx.save();
  ctx.translate(car.x, car.y);

  // Headlight cone and soft shadow sit under the body.
  ctx.save();
  ctx.rotate(car.heading);
  const cone = ctx.createLinearGradient(16, 0, 92, 0);
  cone.addColorStop(0, 'rgba(255,244,190,0.20)');
  cone.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(16, -7);
  ctx.lineTo(92, -26);
  ctx.lineTo(92, 26);
  ctx.lineTo(16, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 21, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  drawWheel(ctx, 12, -10, car.steerVisual * 0.45);
  drawWheel(ctx, 12, 10, car.steerVisual * 0.45);
  drawWheel(ctx, -13, -10, 0);
  drawWheel(ctx, -13, 10, 0);

  // Body silhouette per racer, with a darker lower half for depth.
  const shape = BODY_SHAPES[def.shape];
  ctx.beginPath();
  shape.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = def.color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = def.dark;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(-22, 2, 44, 12);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-18, -2.2, 36, 4.4); // racing stripe
  ctx.restore();
  ctx.strokeStyle = 'rgba(5,5,15,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Cockpit glass and rear spoiler.
  ctx.fillStyle = '#101828';
  ctx.beginPath();
  ctx.ellipse(1, 0, 9, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(4, -1.6, 4.6, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = def.dark;
  ctx.fillRect(-21, -11, 5, 22);
  ctx.fillStyle = def.color;
  ctx.fillRect(-21, -11, 2, 22);

  // Headlights and tail lights.
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(17, -6, 2.6, 0, Math.PI * 2);
  ctx.arc(17, 6, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = car.nitroActive ? PALETTE.nitroBlue : '#ff3344';
  ctx.fillRect(-20, -8, 3, 5);
  ctx.fillRect(-20, 3, 3, 5);
  ctx.restore();

  // Name label floating above the car, always upright.
  ctx.font = '800 15px system-ui, sans-serif';
  const labelW = ctx.measureText(def.name).width + 16;
  ctx.fillStyle = 'rgba(5,5,18,0.72)';
  ctx.beginPath();
  ctx.roundRect(-labelW / 2, -44, labelW, 21, 7);
  ctx.fill();
  ctx.strokeStyle = def.color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = def.isPlayer ? '#ffffff' : def.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.name, 0, -33);
  ctx.restore();
}

function drawSpeedLines(ctx, race) {
  if (!race.player.nitroActive) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(150,210,255,0.5)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const y = ((i * 173 + race.clock * 900) % VIEW_H);
    const x = (i * 331) % VIEW_W;
    const len = 46 + (i % 4) * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPopups(ctx, race) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const pop of race.popups) {
    ctx.globalAlpha = Math.min(1, pop.life);
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(5,5,15,0.9)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.restore();
}

export function drawWorld(ctx, race) {
  drawTrack(ctx, race.track, race.clock);
  drawSkidMarks(ctx, race);
  drawParticles(ctx, race);
  // Draw rivals first so the player car stays readable in a pack.
  const ordered = [...race.cars].sort((a, b) => (a.def.isPlayer ? 1 : 0) - (b.def.isPlayer ? 1 : 0));
  for (const car of ordered) drawCar(ctx, car);
  drawGantry(ctx, race.track);
  drawSpeedLines(ctx, race);
  drawPopups(ctx, race);
}
