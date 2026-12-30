/**
 * Web Audio API repeating emergency alarm + haptic vibration helper.
 * Uses OscillatorNode directly so zero external audio files are needed.
 */

let alarmCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;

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

export function stopAlarm(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  triggerHaptic(0);
}
