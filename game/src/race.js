// Race state machine: menu grid, countdown, three laps, positions from
// track progress, drift scoring with combos, and the finish results.

import { PALETTE, RACERS, TOTAL_LAPS, clamp, formatTime } from './config.js';
import { makeRng, rngRange } from './random.js';
import { buildTrack } from './track.js';
import { collideCars, createCar, placeOnGrid, stepCar } from './physics.js';
import { AI_PERSONALITIES, aiControl } from './ai-drivers.js';

const GRID_SLOTS = { you: 1, bolt: 0, vex: 2, nyx: 3 };
const POSITION_POINTS = [2000, 1400, 900, 500];

export function createRace(seed) {
  const track = buildTrack();
  const race = {
    track,
    rng: makeRng(seed),
    seed,
    cars: RACERS.map((def) => createCar(def, track, GRID_SLOTS[def.id])),
    mode: 'menu',
    paused: false,
    clock: 0,
    time: 0,
    countdownT: 0,
    lastCount: 4,
    banner: null,
    bannerUntil: 0,
    popups: [],
    particles: [],
    skids: [],
    events: [],
    driftScore: 0,
    playerPosition: 2,
    positionBannerCooldown: 0,
    results: null,
  };
  race.player = race.cars[0];
  return race;
}

export function resetRace(race) {
  race.rng = makeRng(race.seed);
  for (const car of race.cars) {
    placeOnGrid(car, race.track, car.gridSlot);
    car.nitro = 35;
    car.combo = 1;
    car.driftTime = 0;
    car.driftPoints = 0;
    car.lastSkid = null;
  }
  race.mode = 'menu';
  race.paused = false;
  race.time = 0;
  race.banner = null;
  race.popups.length = 0;
  race.particles.length = 0;
  race.skids.length = 0;
  race.driftScore = 0;
  race.results = null;
  race.playerPosition = 2;
}

export function startCountdown(race) {
  resetRace(race);
  race.mode = 'countdown';
  race.countdownT = 3.6;
  race.lastCount = 4;
}

export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

function showBanner(race, text, seconds) {
  race.banner = text;
  race.bannerUntil = race.clock + seconds;
}

export function spawnParticles(race, x, y, count, options) {
  for (let i = 0; i < count; i++) {
    if (race.particles.length >= 260) race.particles.shift();
    const angle = rngRange(race.rng, 0, Math.PI * 2);
    const speed = rngRange(race.rng, options.speed[0], options.speed[1]);
    race.particles.push({
      x, y,
      vx: Math.cos(angle) * speed + (options.vx || 0),
      vy: Math.sin(angle) * speed + (options.vy || 0),
      life: 0,
      maxLife: rngRange(race.rng, options.life[0], options.life[1]),
      size: rngRange(race.rng, options.size[0], options.size[1]),
      color: options.colors[Math.floor(race.rng() * options.colors.length)],
      gravity: options.gravity || 0,
      drag: options.drag ?? 1.6,
    });
  }
}

function updateParticles(race, dt) {
  for (let i = race.particles.length - 1; i >= 0; i--) {
    const p = race.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      race.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    const damp = Math.exp(-p.drag * dt);
    p.vx *= damp;
    p.vy *= damp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = race.skids.length - 1; i >= 0; i--) {
    race.skids[i].life -= dt;
    if (race.skids[i].life <= 0) race.skids.splice(i, 1);
  }
  for (let i = race.popups.length - 1; i >= 0; i--) {
    const pop = race.popups[i];
    pop.life -= dt;
    pop.y -= 34 * dt;
    if (pop.life <= 0) race.popups.splice(i, 1);
  }
  if (race.banner && race.clock > race.bannerUntil) race.banner = null;
}

function rearWheelPositions(car) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  return {
    lx: car.x - fx * 13 + rx * 8,
    ly: car.y - fy * 13 + ry * 8,
    rx: car.x - fx * 13 - rx * 8,
    ry: car.y - fy * 13 - ry * 8,
  };
}

function scoreDrift(race, car, dt) {
  if (car.drifting) {
    car.driftTime += dt;
    car.driftPoints += dt * 155 * car.combo;
    car.nitro = clamp(car.nitro + dt * 27, 0, 100);
    const wheels = rearWheelPositions(car);
    if (car.lastSkid) {
      race.skids.push({ ...car.lastSkid, x2: wheels.lx, y2: wheels.ly, side: 0, life: 4.5 });
      race.skids.push({
        x1: car.lastSkid.rx, y1: car.lastSkid.ry, x2: wheels.rx, y2: wheels.ry, side: 1, life: 4.5,
      });
      if (race.skids.length > 420) race.skids.splice(0, race.skids.length - 420);
    }
    car.lastSkid = { x1: wheels.lx, y1: wheels.ly, rx: wheels.rx, ry: wheels.ry };
    spawnParticles(race, wheels.lx, wheels.ly, 1, {
      speed: [8, 42], life: [0.35, 0.8], size: [4, 9],
      colors: ['#ffb800', '#ff7a00', 'rgba(220,220,235,0.8)'],
      vx: -car.vx * 0.12, vy: -car.vy * 0.12,
    });
  } else {
    if (car.driftTime > 0.55 && car.driftPoints > 40) {
      const points = Math.round(car.driftPoints / 10) * 10;
      if (car.def.isPlayer) {
        race.driftScore += points;
        race.popups.push({
          x: car.x, y: car.y - 42, life: 1.5,
          text: '+' + points + '  ×' + car.combo,
          color: PALETTE.driftTrail,
        });
      }
      car.combo = Math.min(4, car.combo + 1);
    }
    car.driftTime = 0;
    car.driftPoints = 0;
    car.lastSkid = null;
  }
  if (car.crashed || car.offTrackTime > 1.2) {
    if (car.combo > 1 && car.def.isPlayer && car.crashed) {
      race.popups.push({ x: car.x, y: car.y - 42, life: 1.2, text: 'COMBO LOST', color: '#ff5566' });
    }
    car.combo = 1;
    car.driftTime = 0;
    car.driftPoints = 0;
  }
}

export function computeResults(race) {
  const order = standings(race);
  const leaderProgress = Math.max(...race.cars.map((c) => c.progress));
  const rows = order.map((car, i) => ({
    position: i + 1,
    name: car.name,
    color: car.def.color,
    isPlayer: car.def.isPlayer,
    timeText: car.finished
      ? formatTime(car.finishTime)
      : '+' + Math.max(0.1, (leaderProgress - car.progress) / 235).toFixed(1) + 's',
  }));
  const pos = rows.find((r) => r.isPlayer).position;
  const positionPoints = POSITION_POINTS[pos - 1];
  const timeBonus = Math.max(0, Math.round(1800 - race.time * 11));
  const total = positionPoints + race.driftScore + timeBonus;
  const medal = total >= 5400 ? 'PLATINUM' : total >= 4300 ? 'GOLD' : total >= 3200 ? 'SILVER' : 'BRONZE';
  return { rows, position: pos, positionPoints, driftScore: race.driftScore, timeBonus, total, medal };
}

function finishRace(race) {
  race.mode = 'finished';
  race.results = computeResults(race);
  race.events.push('finish');
  spawnParticles(race, race.player.x, race.player.y - 30, 90, {
    speed: [60, 300], life: [0.9, 1.9], size: [3, 6],
    colors: ['#ff00a0', '#00f0ff', '#ffe600', '#00ff88', '#ffffff'],
    gravity: 260, drag: 0.7,
  });
}

export function updateRace(race, playerControl, dt) {
  race.clock += dt;
  updateParticles(race, dt);
  if (race.paused) return;

  if (race.mode === 'countdown') {
    race.countdownT -= dt;
    const count = Math.ceil(race.countdownT - 0.6);
    if (count !== race.lastCount && count >= 1 && count <= 3) {
      race.lastCount = count;
      race.events.push('beep');
    }
    if (race.countdownT <= 0.6) {
      race.mode = 'race';
      race.events.push('go');
      showBanner(race, 'GO!', 0.9);
    }
    return;
  }
  if (race.mode !== 'race') return;

  race.time += dt;
  const player = race.player;
  for (const car of race.cars) {
    const control = car.def.isPlayer
      ? playerControl
      : aiControl(car, race.track, race.cars, player.progress, AI_PERSONALITIES[car.def.id]);
    stepCar(car, control, dt, race.track, false);
    if (car.nitroActive || car.boostTimer > 0) {
      const bx = car.x - Math.cos(car.heading) * 22;
      const by = car.y - Math.sin(car.heading) * 22;
      spawnParticles(race, bx, by, 2, {
        speed: [10, 46], life: [0.16, 0.34], size: [4, 8],
        colors: ['#4d9fff', '#bfe0ff', '#ffffff'],
        vx: -Math.cos(car.heading) * 190, vy: -Math.sin(car.heading) * 190, drag: 2.4,
      });
    }
  }
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      const impact = collideCars(race.cars[i], race.cars[j]);
      if (impact > 70) {
        const a = race.cars[i];
        const b = race.cars[j];
        spawnParticles(race, (a.x + b.x) / 2, (a.y + b.y) / 2, 10, {
          speed: [60, 220], life: [0.2, 0.5], size: [2, 4],
          colors: ['#ffffff', '#ffd700', '#ff7a00'], drag: 2.2,
        });
        if (a.def.isPlayer || b.def.isPlayer) race.events.push('crash');
      }
    }
  }
  for (const car of race.cars) scoreDrift(race, car, dt);

  const raceDistance = TOTAL_LAPS * race.track.length;
  for (const car of race.cars) {
    const newLap = clamp(Math.floor(car.progress / race.track.length) + 1, 1, TOTAL_LAPS);
    if (car.def.isPlayer && newLap > car.lap) {
      showBanner(race, newLap === TOTAL_LAPS ? 'FINAL LAP' : 'LAP ' + newLap, 1.6);
      race.events.push('lap');
    }
    car.lap = newLap;
    if (!car.finished && car.progress >= raceDistance) {
      car.finished = true;
      car.finishTime = race.time;
    }
  }

  const pos = playerPosition(race);
  race.positionBannerCooldown -= dt;
  if (pos !== race.playerPosition && race.time > 3 && race.positionBannerCooldown <= 0) {
    showBanner(race, 'P' + pos, 1.0);
    race.positionBannerCooldown = 2.5;
  }
  race.playerPosition = pos;

  if (player.finished) finishRace(race);
}
