// Realistic Matte Paper Foley Synthesizer (Web Audio API — zero external assets)
let audioCtx = null;
let noiseBuffer = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Slightly pinked white noise for natural paper fiber texture
  let b0 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.72 * b0 + 0.28 * white;
    data[i] = b0 * 1.4;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playPaperNoise({ enabled, duration = 0.09, freqStart = 1800, freqEnd = 900, q = 1.6, gainPeak = 0.08 }) {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.014, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.15, duration + 0.02);
  } catch {
    // ignore
  }
}

export function playCardTap(enabled = true) {
  playPaperNoise({ enabled, duration: 0.05, freqStart: 2200, freqEnd: 1300, q: 2.2, gainPeak: 0.045 });
}

export function playCardSend(enabled = true) {
  // Smooth matte paper slide across felt table
  playPaperNoise({ enabled, duration: 0.13, freqStart: 2600, freqEnd: 780, q: 1.4, gainPeak: 0.085 });
}

export function playCardFlip(enabled = true) {
  // Crisp paper flick + soft table settle
  playPaperNoise({ enabled, duration: 0.075, freqStart: 1200, freqEnd: 3100, q: 2.0, gainPeak: 0.075 });
}

export function playSwapTwist(enabled = true) {
  // Dual reverse paper swoosh for Presente de Grego 50% swap
  playPaperNoise({ enabled, duration: 0.14, freqStart: 900, freqEnd: 2900, q: 1.5, gainPeak: 0.09 });
  setTimeout(() => {
    playPaperNoise({ enabled, duration: 0.12, freqStart: 2800, freqEnd: 1100, q: 1.6, gainPeak: 0.075 });
  }, 95);
}

export function playTimerTick(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.025);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  } catch {
    // ignore
  }
}

export function playWinChime(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Soft tactile stamp thud onto paper
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    thudGain.gain.setValueAtTime(0.11, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.14);

    // 2. Subtle paper contact brush
    playPaperNoise({ enabled, duration: 0.06, freqStart: 1500, freqEnd: 700, q: 1.2, gainPeak: 0.05 });

    // 3. Restrained Apple-like warm two-note harmonic chime
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + 0.07 + i * 0.085;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.036, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // ignore
  }
}
