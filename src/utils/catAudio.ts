let sharedCtx: AudioContext | null = null;
let lastMeowTimestamp = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedCtx;
}

export function unlockCatAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Synthesizes a soft, warm, gentle kitten/Persian "mew~" vocalization using
 * pure harmonic sine partials and a smooth low-pass vocal tract contour
 * (zero harsh sawtooth buzz or sharp metallic bandpass spikes).
 */
export function playCatMeow(gainLevel = 0.14): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  const nowMs = Date.now();
  if (nowMs - lastMeowTimestamp < 420) return false;
  lastMeowTimestamp = nowMs;

  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') {
      return false;
    }

    const t0 = ctx.currentTime + 0.015;
    const duration = 0.48;
    // Slight organic pitch variation so repeated meows feel natural
    const pitchMult = 0.96 + Math.random() * 0.08;

    const fStart = 540 * pitchMult;
    const fPeak = 845 * pitchMult;
    const fMid = 740 * pitchMult;
    const fEnd = 510 * pitchMult;

    // Pure sinusoidal harmonic stack (flute-like gentle feline voice, no buzzsaw harmonics)
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc3.type = 'sine';

    const schedulePitch = (osc: OscillatorNode, mult: number) => {
      osc.frequency.setValueAtTime(fStart * mult, t0);
      osc.frequency.exponentialRampToValueAtTime(fPeak * mult, t0 + 0.14);
      osc.frequency.exponentialRampToValueAtTime(fMid * mult, t0 + 0.27);
      osc.frequency.exponentialRampToValueAtTime(fEnd * mult, t0 + duration);
    };

    schedulePitch(osc1, 1);
    schedulePitch(osc2, 2);
    schedulePitch(osc3, 3);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    const g3 = ctx.createGain();
    g1.gain.setValueAtTime(0.72, t0);
    g2.gain.setValueAtTime(0.2, t0);
    g3.gain.setValueAtTime(0.05, t0);

    // Subtle slow vocal warmth vibrato
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.8, t0);
    lfoGain.gain.setValueAtTime(5.5, t0);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    // Gentle low-pass vocal tract filter: closed mouth "m" -> open "eow" -> soft close
    const vocalFilter = ctx.createBiquadFilter();
    vocalFilter.type = 'lowpass';
    vocalFilter.Q.setValueAtTime(1.1, t0);
    vocalFilter.frequency.setValueAtTime(780, t0);
    vocalFilter.frequency.exponentialRampToValueAtTime(1850, t0 + 0.16);
    vocalFilter.frequency.exponentialRampToValueAtTime(880, t0 + duration);

    // Subtle breath puff for organic feline airiness
    const noiseLen = Math.floor(ctx.sampleRate * 0.22);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(1450, t0);
    noiseFilter.Q.setValueAtTime(0.9, t0);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t0);
    noiseGain.gain.linearRampToValueAtTime(gainLevel * 0.06, t0 + 0.05);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);

    // Smooth velvet volume envelope (no clicks)
    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, t0);
    masterEnv.gain.linearRampToValueAtTime(gainLevel * 0.85, t0 + 0.065);
    masterEnv.gain.linearRampToValueAtTime(gainLevel, t0 + 0.16);
    masterEnv.gain.linearRampToValueAtTime(gainLevel * 0.62, t0 + 0.31);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(vocalFilter);
    g2.connect(vocalFilter);
    g3.connect(vocalFilter);
    vocalFilter.connect(masterEnv);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    masterEnv.connect(ctx.destination);

    lfo.start(t0);
    osc1.start(t0);
    osc2.start(t0);
    osc3.start(t0);
    noiseSrc.start(t0);

    const stopAt = t0 + duration + 0.03;
    lfo.stop(stopAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
    noiseSrc.stop(t0 + 0.22);

    return true;
  } catch {
    return false;
  }
}
