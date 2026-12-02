// Rival drivers. Each AI follows the centerline with a lookahead target,
// brakes for the curvature ahead, keeps a personality lane offset and
// dodges nearby cars. A capped rubber-band keeps the field close.

import { CAR, clamp, wrapAngle } from './config.js';
import { maxCurvatureAhead, sampleAt } from './track.js';

export const AI_PERSONALITIES = {
  bolt: { topSpeed: 1.03, corner: 0.90, aggression: 1.0, lane: -14, driftSkill: 0.25 },
  vex: { topSpeed: 0.99, corner: 1.0, aggression: 0.55, lane: 10, driftSkill: 0.45 },
  nyx: { topSpeed: 0.97, corner: 1.10, aggression: 0.75, lane: -4, driftSkill: 1.0 },
  autopilot: { topSpeed: 1.0, corner: 1.02, aggression: 0.7, lane: 0, driftSkill: 0.8 },
};

function targetSpeedForCurve(curve, personality) {
  if (curve < 0.0008) return CAR.topSpeed * personality.topSpeed;
  // v = sqrt(lateral grip / curvature); braking early is rewarded because
  // the lookahead window sees the hairpin long before the car reaches it.
  const gripBudget = 560 * personality.corner;
  return clamp(Math.sqrt(gripBudget / curve), 118, CAR.topSpeed * personality.topSpeed);
}

export function aiControl(car, track, cars, playerProgress, personality) {
  const lookahead = 64 + car.speed * 0.42;
  let lane = personality.lane + Math.sin(car.progress * 0.004 + car.gridSlot * 2.1) * 7;

  // Simple avoidance: shift lane away from a car just ahead.
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 95 && Math.abs(other.lateral - car.lateral) < 30) {
      lane += car.lateral <= other.lateral ? -24 : 24;
    }
  }
  lane = clamp(lane, -26, 26);

  const target = sampleAt(track, car.arcS + lookahead);
  const tx = target.x + target.nx * lane;
  const ty = target.y + target.ny * lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const angleError = wrapAngle(desired - car.heading);
  const steer = clamp(angleError * 2.1, -1, 1);

  // Rubber-banding, capped at ±12%, measured against the player.
  const band = 1 + clamp((playerProgress - car.progress) / 4200, -0.12, 0.12);
  const curveAhead = maxCurvatureAhead(track, car.arcS + 30, 210);
  const targetSpeed = targetSpeedForCurve(curveAhead, personality) * band;

  let throttle = 1;
  if (car.forwardSpeed > targetSpeed + 26) throttle = -1;
  else if (car.forwardSpeed > targetSpeed + 6) throttle = 0.15;

  const tightCorner = targetSpeed < 205;
  const handbrake = tightCorner &&
    car.forwardSpeed > targetSpeed + 34 &&
    Math.abs(angleError) > 0.32 &&
    personality.driftSkill > 0.4;

  const straightAhead = curveAhead < 0.0016;
  const nitro = straightAhead && car.nitro > 45 && car.forwardSpeed > 210;

  return { throttle, steer, handbrake, nitro };
}
