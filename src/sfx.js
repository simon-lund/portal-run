// Tiny synthesized sound effects (no audio assets): oscillator sweeps through WebAudio.
// The AudioContext is created on the first call, which always follows a key press or click.

const SOUNDS = {
  step: [["square", 520, 520, 0.035, 0.05]],
  push: [["square", 140, 90, 0.09, 0.12]],
  blocked: [["square", 110, 100, 0.08, 0.08]],
  portal: [["sine", 300, 1100, 0.18, 0.15]],
  fizzle: [["square", 400, 150, 0.12, 0.06]],
  teleport: [["sine", 1200, 250, 0.16, 0.15]],
  switch: [["sine", 660, 880, 0.05, 0.08]],
  right: [["sine", 523, 523, 0.08, 0.15], ["sine", 784, 784, 0.12, 0.15]],
  wrong: [["square", 220, 180, 0.18, 0.08]],
  win: [["sine", 523, 523, 0.09, 0.15], ["sine", 659, 659, 0.09, 0.15], ["sine", 784, 784, 0.09, 0.15], ["sine", 1047, 1047, 0.22, 0.15]],
};

let ctx = null;
let muted = false;

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function play(name) {
  if (muted || !SOUNDS[name]) return;
  try {
    ctx ??= new AudioContext();
    let t = ctx.currentTime;
    const detune = 0.95 + Math.random() * 0.1;
    for (const [type, f0, f1, dur, vol] of SOUNDS[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0 * detune, t);
      osc.frequency.linearRampToValueAtTime(f1 * detune, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur;
    }
  } catch {
    // Audio is a nicety; a browser without WebAudio just plays silently.
  }
}
