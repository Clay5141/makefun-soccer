// All sound is synthesized with WebAudio: no audio files, no network. A kick
// thump, a two-tone referee whistle, a goal horn, and a crowd that swells on a
// goal and murmurs through the match. Created lazily on first user gesture so
// browsers allow it; muted with M.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let crowdGain = null;
  let crowdSource = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      // A looping crowd bed: brown-ish noise through a low-pass, kept quiet.
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      crowdSource = ctx.createBufferSource();
      crowdSource.buffer = buffer;
      crowdSource.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.018;
      crowdSource.connect(filter).connect(crowdGain).connect(ctx.destination);
      crowdSource.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    kick(power) {
      ensure();
      tone(140 + power * 0.12, 0.09, 'sine', 0.5);
      tone(70, 0.07, 'triangle', 0.35);
    },
    whistle(long) {
      ensure();
      const blows = long ? [0, 0.35, 0.7] : [0];
      for (const when of blows) {
        tone(2350, 0.3, 'square', 0.12, when);
        tone(2480, 0.3, 'square', 0.08, when);
      }
    },
    goalCheer() {
      ensure();
      if (!ctx || muted) return;
      crowdGain.gain.setValueAtTime(0.16, ctx.currentTime);
      crowdGain.gain.exponentialRampToValueAtTime(0.03, ctx.currentTime + 2.4);
      tone(523, 0.5, 'sawtooth', 0.1);
      tone(659, 0.5, 'sawtooth', 0.1, 0.12);
      tone(784, 0.8, 'sawtooth', 0.12, 0.24);
    },
    click() { ensure(); tone(880, 0.05, 'sine', 0.15); },
  };
}
