// ============================================================================
// soft-keyboard-sound.ts — Cozy Soft Mechanical Keyboard Click Sound (Web Audio API)
// Synthesizes a subtle, warm, thocky mechanical switch sound on click without external audio assets.
// ============================================================================

let audioCtx: AudioContext | null = null;
let lastPlayTime = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Plays a pleasant, subtle "thock" mechanical keycap bottom-out sound.
 */
export function playSoftKeyClick() {
  const nowMs = Date.now();
  // Debounce rapid multi-clicks to prevent audio distortion (min 45ms between clicks)
  if (nowMs - lastPlayTime < 45) return;
  lastPlayTime = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const t = ctx.currentTime;

    // 1. Transient Click (High-frequency snappy key strike)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    const filter1 = ctx.createBiquadFilter();

    // Subtle random frequency pitch variation for natural feel
    const randomPitch = (Math.random() - 0.5) * 40;
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(320 + randomPitch, t);
    osc1.frequency.exponentialRampToValueAtTime(110 + randomPitch, t + 0.035);

    filter1.type = 'lowpass';
    filter1.frequency.setValueAtTime(1800, t);
    filter1.frequency.exponentialRampToValueAtTime(350, t + 0.04);

    gain1.gain.setValueAtTime(0.06, t);
    gain1.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);

    osc1.connect(filter1);
    filter1.connect(gain1);
    gain1.connect(ctx.destination);

    osc1.start(t);
    osc1.stop(t + 0.04);

    // 2. Thock Resonator (Warm body bottom-out sound)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(140 + randomPitch * 0.3, t);
    osc2.frequency.exponentialRampToValueAtTime(55, t + 0.05);

    gain2.gain.setValueAtTime(0.04, t);
    gain2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);

    osc2.connect(gain2);
    gain2.connect(ctx.destination);

    osc2.start(t);
    osc2.stop(t + 0.055);
  } catch (err) {
    // Ignore audio autoplay restrictions gracefully
  }
}
