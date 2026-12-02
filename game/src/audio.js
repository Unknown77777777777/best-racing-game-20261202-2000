// Synthesized WebAudio sound: engine hum that follows speed, drift
// screech, countdown beeps, UI clicks and a finish jingle. No audio files.
// Starts only after a user gesture; M toggles mute.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let screechGain = null;
  let muted = false;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();

    const noiseLength = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < noiseLength; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      data[i] = seed / 1073741824 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 2.2;
    screechGain = ctx.createGain();
    screechGain.gain.value = 0;
    noise.connect(band).connect(screechGain).connect(master);
    noise.start();
  }

  function tone(freq, seconds, type, volume, delay = 0) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    update(speedRatio, drifting, racing) {
      if (!ctx) return;
      const targetGain = racing ? 0.05 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(65 + speedRatio * 235, ctx.currentTime, 0.06);
      screechGain.gain.setTargetAtTime(drifting && racing ? 0.055 : 0, ctx.currentTime, 0.05);
    },
    beep() {
      tone(440, 0.16, 'square', 0.16);
    },
    go() {
      tone(880, 0.42, 'square', 0.2);
    },
    click() {
      tone(660, 0.07, 'triangle', 0.14);
    },
    crash() {
      tone(95, 0.18, 'sawtooth', 0.22);
    },
    lap() {
      tone(587, 0.14, 'triangle', 0.16);
      tone(880, 0.2, 'triangle', 0.16, 0.12);
    },
    finishJingle() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.34, 'triangle', 0.2, i * 0.15));
    },
  };
}
