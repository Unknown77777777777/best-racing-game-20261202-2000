// Keyboard + mouse input. Keys are tracked by event.code in a boolean set;
// holding the left mouse button steers toward the cursor, holding the right
// button fires nitro, and clicks are reported for menu buttons.

import { VIEW_W, VIEW_H, clamp, wrapAngle } from './config.js';

export function createInput(canvas, handlers) {
  const input = {
    keys: new Set(),
    mouseX: VIEW_W / 2,
    mouseY: VIEW_H / 2,
    leftDown: false,
    rightDown: false,
  };

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  };

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    input.keys.add(event.code);
    handlers.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.leftDown = false;
    input.rightDown = false;
    handlers.onBlur();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handlers.onBlur();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    if (event.button === 0) {
      input.leftDown = true;
      handlers.onClick(p.x, p.y);
    }
    if (event.button === 2) input.rightDown = true;
    handlers.onGesture();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.leftDown = false;
    if (event.button === 2) input.rightDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

export function readPlayerControl(input, playerCar) {
  const keys = input.keys;
  let throttle = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle = 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle = -1;
  let steer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;

  // Mouse steering: hold left button and the car turns toward the cursor.
  if (input.leftDown && steer === 0) {
    const desired = Math.atan2(input.mouseY - playerCar.y, input.mouseX - playerCar.x);
    const error = wrapAngle(desired - playerCar.heading);
    steer = clamp(error * 1.9, -1, 1);
    if (throttle === 0) throttle = 0.85;
  }

  return {
    throttle,
    steer,
    handbrake: keys.has('Space'),
    nitro: keys.has('ShiftLeft') || keys.has('ShiftRight') || input.rightDown,
  };
}
