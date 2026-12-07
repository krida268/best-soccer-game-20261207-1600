// Synthesized match audio with WebAudio: whistle, kicks, crowd cheer and ambience.
// No external files; everything is oscillators and filtered noise.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let ambienceGain = null;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    return true;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function whistle(long) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2200, t);
    osc.frequency.linearRampToValueAtTime(2350, t + 0.05);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    const dur = long ? 0.85 : 0.28;
    gain.gain.setValueAtTime(0.12, t + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function kick(power) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 60, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    gain.gain.setValueAtTime(0.25 * power + 0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.2);
  }

  function crowdCheer(big) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.linearRampToValueAtTime(1400, t + 0.4);
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(big ? 0.4 : 0.18, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t); src.stop(t + 2.4);
  }

  function crowdRise() {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(1.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t); src.stop(t + 1.2);
  }

  function startAmbience() {
    if (!ensure() || ambienceGain) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(4);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    ambienceGain = ctx.createGain();
    ambienceGain.gain.value = muted ? 0 : 0.035;
    src.connect(filter).connect(ambienceGain).connect(ctx.destination);
    src.start();
  }

  function skillWhoosh() {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(2400, t + 0.3);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t); src.stop(t + 0.55);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); startAmbience(); },
    toggleMute() {
      muted = !muted;
      if (ambienceGain) ambienceGain.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    get muted() { return muted; },
    play(event) {
      if (!event) return;
      if (event.type === 'whistle') whistle(event.long);
      else if (event.type === 'kick') kick(event.power || 0.5);
      else if (event.type === 'goal') crowdCheer(true);
      else if (event.type === 'save' || event.type === 'post') crowdCheer(false);
      else if (event.type === 'crowdRise' || event.type === 'emberStrike') crowdRise();
      else if (event.type === 'tackle') kick(0.3);
      else if (event.type === 'skill' || event.type === 'fireSpill' || event.type === 'surgeShrug') skillWhoosh();
      else if (event.type === 'penGoal') { kick(0.8); crowdCheer(true); }
      else if (event.type === 'penSave') { kick(0.5); crowdCheer(false); }
      else if (event.type === 'penMiss') crowdCheer(false);
      else if (event.type === 'lateGoal') crowdCheer(true);
    },
  };
}
