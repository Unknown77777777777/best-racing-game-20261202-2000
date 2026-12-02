// Deterministic screenshot staging. With ?shot=<name>&seed=1 the race is
// placed in a prepared state, then simulated with fixed steps and an
// autopilot player so positions, skid trails and particles are the game's
// own, and the frame is frozen for capture.

import { STEP, TOTAL_LAPS } from './config.js';
import { nearestOnTrack } from './track.js';
import { teleportCar } from './physics.js';
import { AI_PERSONALITIES, aiControl } from './ai-drivers.js';
import { computeResults, resetRace, spawnParticles, updateRace } from './race.js';

export function readShotParams(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') || '1', 10);
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}

function progressNearPoint(race, x, y, lapIndex) {
  const near = nearestOnTrack(race.track, x, y, -1);
  let rel = near.s - race.track.finishS;
  if (rel < 0) rel += race.track.length;
  return lapIndex * race.track.length + rel;
}

function simulate(race, steps, playerOverride) {
  race.mode = 'race';
  for (let i = 0; i < steps; i++) {
    const auto = aiControl(
      race.player, race.track, race.cars, race.player.progress, AI_PERSONALITIES.autopilot,
    );
    updateRace(race, { ...auto, ...playerOverride(i, auto) }, STEP);
  }
  race.events.length = 0;
}

function stageCover(race) {
  const L = race.track.length;
  const [player, bolt, vex, nyx] = race.cars;
  teleportCar(player, race.track, 2 * L - 345, -4, 328, 0.46);
  teleportCar(bolt, race.track, 2 * L - 252, -19, 318, 0);
  teleportCar(vex, race.track, 2 * L - 422, -17, 312, 0);
  teleportCar(nyx, race.track, 2 * L - 432, 16, 306, 0);
  player.nitro = 72;
  player.combo = 3;
  race.driftScore = 3240;
  race.time = 27.4;
  simulate(race, 30, (i) => ({
    throttle: 1,
    steer: i < 20 ? -0.72 : 0.12,
    handbrake: true,
    nitro: true,
  }));
}

function stageDrift(race) {
  const [player, bolt, vex, nyx] = race.cars;
  const hairpin = progressNearPoint(race, 650, 150, 1);
  teleportCar(player, race.track, hairpin - 170, 10, 288, 0.34);
  teleportCar(nyx, race.track, hairpin - 330, -16, 268, 0.1);
  teleportCar(bolt, race.track, hairpin + 270, -12, 278, 0);
  teleportCar(vex, race.track, hairpin - 540, 14, 272, 0);
  player.nitro = 56;
  player.combo = 3;
  race.driftScore = 2180;
  race.time = 19.6;
  simulate(race, 32, () => ({ throttle: 1, handbrake: true, nitro: false }));
  race.popups.length = 0;
  race.popups.push({
    x: player.x - 46, y: player.y - 72, life: 1.5, text: '+450  ×3', color: '#ffb800',
  });
}

function stageFinish(race) {
  const L = race.track.length;
  const [player, bolt, vex, nyx] = race.cars;
  teleportCar(player, race.track, TOTAL_LAPS * L + 330, -6, 240, 0);
  teleportCar(bolt, race.track, TOTAL_LAPS * L - 430, -16, 250, 0);
  teleportCar(vex, race.track, TOTAL_LAPS * L - 560, 15, 244, 0);
  teleportCar(nyx, race.track, TOTAL_LAPS * L - 760, -10, 238, 0);
  race.time = 41.8;
  race.driftScore = 1760;
  player.finished = true;
  player.finishTime = race.time;
  player.lap = TOTAL_LAPS;
  race.mode = 'finished';
  race.results = computeResults(race);
  race.playerPosition = 1;
  spawnParticles(race, player.x, player.y - 64, 46, {
    speed: [60, 290], life: [0.9, 1.9], size: [3, 6],
    colors: ['#ff00a0', '#00f0ff', '#ffe600', '#00ff88', '#ffffff'],
    gravity: 240, drag: 0.7,
  });
  for (let i = 0; i < 14; i++) updateRace(race, { throttle: 0, steer: 0, handbrake: false, nitro: false }, STEP);
  race.events.length = 0;
}

export function stageShot(race, name) {
  resetRace(race);
  if (name === 'start') {
    race.mode = 'menu';
    return true;
  }
  if (name === 'cover') stageCover(race);
  else if (name === 'drift') stageDrift(race);
  else if (name === 'finish') stageFinish(race);
  else return false;
  return true;
}
