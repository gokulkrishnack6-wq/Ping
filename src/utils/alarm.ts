/**
 * Web Audio API emergency beep, loud dual-tone siren, and haptic vibration helper.
 * Uses OscillatorNode directly so zero external audio files are needed.
 */

let alarmCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;
let sirenOsc: OscillatorNode | null = null;
let sirenGain: GainNode | null = null;
let sirenSweepTimer: number | null = null;

function ensureAlarmContext(): AudioContext | null {
  try {
    if (!alarmCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      alarmCtx = new AudioCtx();
    }
    if (alarmCtx.state === 'suspended') {
      void alarmCtx.resume();
    }
    return alarmCtx;
  } catch {
    return null;
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on browsers that block or lack vibrate
  }
}

function playSingleBeep(): void {
  const ctx = ensureAlarmContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(660, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  } catch {
    // Ignore playback errors
  }
}

export function startAlarm(soundEnabled: boolean, vibrationEnabled = true): void {
  stopAlarm();

  if (soundEnabled) {
    playSingleBeep();
  }
  if (vibrationEnabled) {
    triggerHaptic([200, 100, 200]);
  }

  alarmIntervalId = window.setInterval(() => {
    if (soundEnabled) {
      playSingleBeep();
    }
    if (vibrationEnabled) {
      triggerHaptic([200, 100, 200]);
    }
  }, 650);
}

/**
 * Loud sweeping emergency siren (700Hz <-> 1400Hz) for active SOS screen.
 */
export function startSiren(): boolean {
  stopSiren();
  const ctx = ensureAlarmContext();
  if (!ctx) return false;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(720, ctx.currentTime);
    gain.gain.setValueAtTime(0.32, ctx.currentTime);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    sirenOsc = osc;
    sirenGain = gain;

    let high = false;
    sirenSweepTimer = window.setInterval(() => {
      if (!sirenOsc || !alarmCtx) return;
      high = !high;
      const now = alarmCtx.currentTime;
      sirenOsc.frequency.cancelScheduledValues(now);
      sirenOsc.frequency.linearRampToValueAtTime(high ? 1380 : 720, now + 0.42);
    }, 450);

    return true;
  } catch {
    stopSiren();
    return false;
  }
}

export function stopSiren(): void {
  if (sirenSweepTimer !== null) {
    window.clearInterval(sirenSweepTimer);
    sirenSweepTimer = null;
  }
  if (sirenOsc) {
    try {
      sirenOsc.stop();
      sirenOsc.disconnect();
    } catch {
      // Ignore already stopped oscillator
    }
    sirenOsc = null;
  }
  if (sirenGain) {
    try {
      sirenGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    sirenGain = null;
  }
}

export function stopAlarm(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  stopSiren();
  triggerHaptic(0);
}
