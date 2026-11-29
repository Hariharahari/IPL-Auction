// Web Audio API procedural sound synthesizer for IPL Live Auction
// Zero external MP3 dependencies - 100% synthesized in-browser

const SFX_MUTE_KEY = 'ipl_sfx_muted';

let audioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getAudioContext(): AudioContext | null {
  return getSharedAudioContext();
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SFX_MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SFX_MUTE_KEY, muted ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('ipl_sfx_mute_changed', { detail: muted }));
  } catch {}
}

export function toggleSfxMuted(): boolean {
  const next = !isSfxMuted();
  setSfxMuted(next);
  return next;
}

/**
 * Pure wooden gavel hammer strike synthesized using Web Audio API.
 * Layer 1: Tight ~18ms filtered noise transient (bandpass around 950 Hz - 1400 Hz)
 * Layer 2: Fast-decaying woody body resonance (210 Hz dropping to 95 Hz over 90ms, exponential decay within 110ms)
 * No musical synth notes or electronic buzzing.
 */
export function playGavelHammer(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Tight ~18ms filtered noise transient simulating hard wood-on-wood impact
    const bufferSize = Math.floor(ctx.sampleRate * 0.025);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(1150, now); // center between 950Hz and 1400Hz
    noiseFilter.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.7, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018); // 18ms tight transient

    whiteNoise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    whiteNoise.start(now);
    whiteNoise.stop(now + 0.025);

    // 2. Fast-decaying woody body resonance: 210Hz dropping to 95Hz over 90ms, exponential gain decay to 0.0001 within 110ms
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();

    bodyOsc.type = 'triangle'; // woody fundamental
    bodyOsc.frequency.setValueAtTime(210, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(95, now + 0.09); // drops to 95Hz over 90ms

    bodyGain.gain.setValueAtTime(0.65, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11); // decay to 0.0001 within 110ms

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);

    bodyOsc.start(now);
    bodyOsc.stop(now + 0.12);
  } catch {
    // Autoplay policy or audio context error fallback
  }
}

/**
 * Pure wooden gavel hammer strike for SOLD hammer down
 */
export function playGavelSold(): void {
  playGavelHammer();
}

/**
 * Pure wooden gavel hammer strike for UNSOLD hammer down
 */
export function playUnsoldThud(): void {
  playGavelHammer();
}

/**
 * Disabled synthetic chimes / beeps (no-op)
 */
export function playBidChime(): void {
  // Pure wooden gavel audio only - no synthetic chime
}

/**
 * Disabled countdown tick (no-op)
 */
export function playFinalTick(): void {
  // Pure wooden gavel audio only - no countdown tick
}
