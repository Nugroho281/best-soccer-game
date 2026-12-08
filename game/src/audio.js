// All sound is synthesised with WebAudio: no audio files, nothing fetched. A kick thump,
// a referee whistle, a rising crowd roar on a goal, and a short click for menus.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdLevel = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0;
      noise.connect(filter).connect(crowdGain).connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function blip(freq, dur, type, vol) {
    const c = ensure();
    if (!c) return;
    try {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  return {
    unlock() { ensure(); },
    setCrowd(level) {
      crowdLevel = level;
      if (ctx && crowdGain) {
        crowdGain.gain.setTargetAtTime(0.015 + level * 0.05, ctx.currentTime, 0.4);
      }
    },
    crowdLevel() { return crowdLevel; },
    kick(power) { blip(90 + power * 60, 0.12, 'sine', 0.25 + power * 0.3); },
    pass() { blip(220, 0.07, 'triangle', 0.12); },
    bounce() { blip(140, 0.06, 'sine', 0.1); },
    click() { blip(660, 0.05, 'square', 0.06); },
    whistle(times) {
      for (let i = 0; i < times; i += 1) {
        setTimeout(() => blip(2350, 0.28, 'square', 0.08), i * 340);
      }
    },
    goalCheer() {
      const c = ensure();
      if (!c || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(0.22, c.currentTime, 0.08);
      setTimeout(() => {
        if (crowdGain) crowdGain.gain.setTargetAtTime(0.015 + crowdLevel * 0.05, c.currentTime, 1.2);
      }, 1800);
      blip(523, 0.5, 'triangle', 0.1);
      setTimeout(() => blip(659, 0.5, 'triangle', 0.1), 140);
      setTimeout(() => blip(784, 0.7, 'triangle', 0.12), 280);
    },
  };
}
