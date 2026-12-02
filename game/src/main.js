// NEON DRIFT entry point: fixed-timestep loop, wiring input, audio,
// race simulation, rendering and HUD together. In shot mode the staged
// frame is frozen so screenshots are deterministic.

import { STEP, VIEW_W, VIEW_H } from './config.js';
import { createRace, resetRace, startCountdown, updateRace } from './race.js';
import { createInput, readPlayerControl } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld } from './render.js';
import { drawHud } from './hud.js';
import { readShotParams, stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const { shot, seed } = readShotParams(window.location.search);
const race = createRace(shot ? seed : 20261202);
const shotMode = shot ? stageShot(race, shot) : false;
const audio = createAudio();
let buttons = [];

function beginRace() {
  audio.unlock();
  audio.click();
  startCountdown(race);
}

const input = createInput(canvas, {
  onGesture() {
    audio.unlock();
  },
  onClick(x, y) {
    for (const b of buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.action === 'start') beginRace();
        if (b.action === 'resume') {
          race.paused = false;
          audio.click();
        }
        return;
      }
    }
  },
  onKey(code) {
    audio.unlock();
    if (code === 'KeyM') audio.toggleMute();
    if (code === 'Enter' && (race.mode === 'menu' || race.mode === 'finished')) beginRace();
    if (code === 'KeyR' && race.mode !== 'menu') beginRace();
    if ((code === 'KeyP' || code === 'Escape') &&
        (race.mode === 'race' || race.mode === 'countdown')) {
      race.paused = !race.paused;
    }
  },
  onBlur() {
    if (race.mode === 'race' || race.mode === 'countdown') race.paused = true;
  },
});

function drainAudioEvents() {
  for (const event of race.events) {
    if (event === 'beep') audio.beep();
    else if (event === 'go') audio.go();
    else if (event === 'crash') audio.crash();
    else if (event === 'lap') audio.lap();
    else if (event === 'finish') audio.finishJingle();
  }
  race.events.length = 0;
}

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (!shotMode) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      const control = readPlayerControl(input, race.player);
      updateRace(race, control, STEP);
      accumulator -= STEP;
    }
    drainAudioEvents();
    audio.update(
      Math.min(1, race.player.speed / 430),
      race.player.drifting,
      race.mode === 'race' && !race.paused,
    );
  }

  drawWorld(ctx, race);
  buttons = drawHud(ctx, race, { muted: audio.muted });
}

if (!shotMode && race.mode === 'menu') resetRace(race);
requestAnimationFrame(frame);
