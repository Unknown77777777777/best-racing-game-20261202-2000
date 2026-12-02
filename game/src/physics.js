// Arcade car physics: velocity vector + heading with lateral grip.
// A big slip angle (or the handbrake) breaks the rear loose into a drift;
// leaving the asphalt cuts grip and top speed, so braking early pays.

import { CAR, TOTAL_LAPS, clamp, wrapAngle } from './config.js';
import { nearestOnTrack, sampleAt, wrapArc } from './track.js';

export function createCar(def, track, gridSlot) {
  const car = {
    def,
    name: def.name,
    x: 0, y: 0, vx: 0, vy: 0,
    heading: 0,
    steerVisual: 0,
    speed: 0,
    forwardSpeed: 0,
    slipAngle: 0,
    drifting: false,
    offTrack: false,
    lateral: 0,
    arcS: 0,
    trackIndex: -1,
    progress: 0,
    lap: 1,
    nitro: 35,
    nitroActive: false,
    boostTimer: 0,
    boostCooldown: 0,
    driftTime: 0,
    driftPoints: 0,
    combo: 1,
    offTrackTime: 0,
    crashed: false,
    finished: false,
    finishTime: 0,
    gridSlot,
  };
  placeOnGrid(car, track, gridSlot);
  return car;
}

// Grid is 2x2 behind the finish line; progress is measured from the line,
// so grid cars start slightly negative and lap 1 begins at the line.
export function placeOnGrid(car, track, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2;
  const behind = 60 + row * 80;
  const lane = col === 0 ? -20 : 20;
  const s = track.finishS - behind;
  const at = samplePoint(track, s, lane);
  car.x = at.x;
  car.y = at.y;
  car.vx = 0;
  car.vy = 0;
  car.heading = Math.atan2(at.ty, at.tx);
  car.progress = -behind;
  car.arcS = wrapArc(track, s);
  car.lateral = lane;
  car.trackIndex = at.index;
  car.lap = 1;
  car.finished = false;
  car.finishTime = 0;
}

function samplePoint(track, s, lateral) {
  const at = sampleAt(track, s);
  return {
    x: at.x + at.nx * lateral,
    y: at.y + at.ny * lateral,
    tx: at.tx, ty: at.ty, index: at.index,
  };
}

export function teleportCar(car, track, progress, lateral, speed, headingOffset = 0) {
  const s = track.finishS + progress;
  const at = samplePoint(track, s, lateral);
  car.x = at.x;
  car.y = at.y;
  car.heading = Math.atan2(at.ty, at.tx) + headingOffset;
  car.vx = at.tx * speed;
  car.vy = at.ty * speed;
  car.progress = progress;
  car.arcS = wrapArc(track, s);
  car.lateral = lateral;
  car.trackIndex = at.index;
  car.speed = Math.abs(speed);
  car.forwardSpeed = speed;
  car.lap = clamp(Math.floor(progress / track.length) + 1, 1, TOTAL_LAPS);
}

export function stepCar(car, control, dt, track, locked) {
  car.crashed = false;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateralVel = car.vx * rx + car.vy * ry;

  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = near.dist > track.halfWidth + 4;
  car.offTrackTime = car.offTrack ? car.offTrackTime + dt : 0;

  // Unwrap arc position into continuous race progress (lap + position).
  const newArc = wrapArc(track, near.s);
  let delta = newArc - car.arcS;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  if (Math.abs(delta) < 60) car.progress += delta;
  car.arcS = newArc;

  if (locked) {
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.forwardSpeed = 0;
    car.drifting = false;
    car.nitroActive = false;
    return;
  }

  // Steering: smoothed, stronger while drifting, reversed in reverse gear.
  car.steerVisual += (control.steer - car.steerVisual) * Math.min(1, dt * 10);
  const speedFactor = clamp(Math.abs(forward) / 130, 0, 1);
  const turnRate = control.handbrake && Math.abs(forward) > 90 ? CAR.driftTurnRate : CAR.turnRate;
  car.heading = wrapAngle(
    car.heading + car.steerVisual * turnRate * speedFactor * Math.sign(forward || 1) * dt,
  );

  const wantNitro = control.nitro && car.nitro > 0.5 && forward > 40;
  car.nitroActive = wantNitro;
  if (wantNitro) car.nitro = Math.max(0, car.nitro - CAR.nitroDrain * dt);
  if (car.boostTimer > 0) car.boostTimer -= dt;
  if (car.boostCooldown > 0) car.boostCooldown -= dt;

  let topSpeed = CAR.topSpeed;
  if (wantNitro) topSpeed = CAR.nitroTopSpeed;
  if (car.boostTimer > 0) topSpeed = Math.max(topSpeed, CAR.nitroTopSpeed - 25);
  if (car.offTrack) topSpeed *= CAR.offTrackTopFactor;

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  forward = car.vx * nfx + car.vy * nfy;
  lateralVel = car.vx * nrx + car.vy * nry;

  if (control.throttle > 0) {
    const accel = CAR.engineAccel * control.throttle * (car.offTrack ? 0.55 : 1);
    const easing = clamp(1 - Math.max(0, forward) / (topSpeed * 1.25), 0.12, 1);
    forward += accel * easing * dt;
  } else if (control.throttle < 0) {
    if (forward > 12) forward -= CAR.brakeDecel * dt;
    else forward = Math.max(-CAR.reverseMax, forward - CAR.engineAccel * 0.7 * dt);
  }
  if (wantNitro) forward += CAR.nitroAccel * dt;
  if (car.boostTimer > 0) forward += 300 * dt;

  // Soft top-speed cap and rolling drag.
  if (forward > topSpeed) forward -= (forward - topSpeed) * Math.min(1, dt * 2.4);
  forward *= Math.exp(-CAR.drag * dt * (car.offTrack ? 2.6 : 1));

  // Lateral grip is what separates driving from drifting.
  const grip = control.handbrake
    ? CAR.driftGrip
    : car.offTrack
      ? CAR.offTrackGrip
      : CAR.grip;
  lateralVel *= Math.exp(-grip * dt);
  if (control.handbrake) forward *= Math.exp(-0.55 * dt);

  car.vx = nfx * forward + nrx * lateralVel;
  car.vy = nfy * forward + nry * lateralVel;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.x = clamp(car.x, 24, 1256);
  car.y = clamp(car.y, 24, 696);

  car.forwardSpeed = forward;
  car.speed = Math.hypot(car.vx, car.vy);
  car.slipAngle = car.speed > 30
    ? wrapAngle(Math.atan2(car.vy, car.vx) - car.heading)
    : 0;
  car.drifting = car.speed > 135 && Math.abs(car.slipAngle) > 0.30;

  // Boost pads: a short shove when driven over.
  if (car.boostCooldown <= 0) {
    for (const pad of track.boostPads) {
      if (Math.hypot(car.x - pad.x, car.y - pad.y) < 36) {
        car.boostTimer = 0.85;
        car.boostCooldown = 2.5;
        break;
      }
    }
  }
}

// Soft car-to-car contact: push apart, shed a little speed, flag the hit
// so a drift combo can break. Returns impact strength (0 when no contact).
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = CAR.radius * 2 - 4;
  if (dist === 0 || dist >= minDist) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (minDist - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing > 0) {
    const impulse = closing * 0.42;
    a.vx -= nx * impulse;
    a.vy -= ny * impulse;
    b.vx += nx * impulse;
    b.vy += ny * impulse;
    a.vx *= 0.94;
    a.vy *= 0.94;
    b.vx *= 0.94;
    b.vy *= 0.94;
    if (closing > 55) {
      a.crashed = true;
      b.crashed = true;
    }
    return closing;
  }
  return 0;
}
