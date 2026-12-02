// NEON DRIFT — shared constants: canvas, palette, racers, race tuning.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TOTAL_LAPS = 3;
export const STEP = 1 / 60;

export const PALETTE = {
  skyTop: '#070716',
  skyBottom: '#141033',
  infield: '#0d0d24',
  asphalt: '#23233a',
  asphaltDark: '#1a1a2e',
  runoff: '#10101f',
  edgeCyan: '#00f0ff',
  edgePink: '#ff2e9a',
  edgeViolet: '#8b5cff',
  kerbRed: '#e63946',
  kerbWhite: '#f4f4f8',
  driftTrail: '#ffb800',
  nitroBlue: '#4d9fff',
  gold: '#ffd700',
  ink: '#05050f',
  paper: '#ffffff',
  dimText: '#b8bce0',
};

export const RACERS = [
  { id: 'you', name: 'YOU', color: '#ff00a0', dark: '#a30066', shape: 'wedge', isPlayer: true },
  { id: 'bolt', name: 'Bolt', color: '#ffe600', dark: '#b3a100', shape: 'boxy', isPlayer: false },
  { id: 'vex', name: 'Vex', color: '#00ff88', dark: '#00a35a', shape: 'slim', isPlayer: false },
  { id: 'nyx', name: 'Nyx', color: '#b14dff', dark: '#6d24b3', shape: 'wide', isPlayer: false },
];

// Arcade car tuning, in pixels and seconds. The whole track fits one frame,
// so speeds are tuned for a lap of roughly 30 seconds.
export const CAR = {
  length: 38,
  width: 20,
  radius: 17,
  engineAccel: 285,
  brakeDecel: 460,
  reverseMax: 115,
  topSpeed: 338,
  nitroTopSpeed: 438,
  nitroAccel: 340,
  nitroDrain: 34,
  grip: 9.5,
  driftGrip: 2.1,
  offTrackGrip: 5.0,
  turnRate: 2.75,
  driftTurnRate: 3.6,
  drag: 0.32,
  offTrackTopFactor: 0.46,
  kmhFactor: 0.62,
};

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
