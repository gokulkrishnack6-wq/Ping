import { CustomTriggerConfig, PatternMode, PingSettings } from '../types';

export interface TriggerPreset {
  id: '3-claps' | '3-snaps' | '3-coughs' | '3-taps' | '2-whistles';
  label: string;
  subtitle: string;
  unitLabel: string;
  requiredSpikes: number;
  windowMs: number;
  debounceMs: number;
  mode: 'impulse' | 'sustained';
  sustainedMs?: number;
  legacyPattern: PatternMode;
}

export const BUILT_IN_TRIGGERS: TriggerPreset[] = [
  {
    id: '3-claps',
    label: '3 Sharp Claps',
    subtitle: '3 sharp claps to trigger SOS',
    unitLabel: 'CLAP',
    requiredSpikes: 3,
    windowMs: 2500,
    debounceMs: 250,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '3-snaps',
    label: '3 Finger Snaps',
    subtitle: '3 finger snaps to trigger SOS',
    unitLabel: 'SNAP',
    requiredSpikes: 3,
    windowMs: 2500,
    debounceMs: 200,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '3-coughs',
    label: '3 Rapid Coughs',
    subtitle: '3 rapid coughs to trigger SOS',
    unitLabel: 'COUGH',
    requiredSpikes: 3,
    windowMs: 3200,
    debounceMs: 320,
    mode: 'impulse',
    legacyPattern: 'cough-test',
  },
  {
    id: '3-taps',
    label: '3 Table / Phone Taps',
    subtitle: '3 table / phone taps to trigger SOS',
    unitLabel: 'TAP',
    requiredSpikes: 3,
    windowMs: 2400,
    debounceMs: 180,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '2-whistles',
    label: '2 Quick Whistles',
    subtitle: '2 quick whistles to trigger SOS',
    unitLabel: 'WHISTLE',
    requiredSpikes: 2,
    windowMs: 3000,
    debounceMs: 280,
    mode: 'sustained',
    sustainedMs: 220,
    legacyPattern: '2-claps',
  },
];

export interface ResolvedTrigger {
  id: string;
  label: string;
  subtitle: string;
  unitLabel: string;
  requiredSpikes: number;
  windowMs: number;
  debounceMs: number;
  mode: 'impulse' | 'sustained';
  sustainedMs?: number;
  thresholdOverride?: number | null;
  legacyPattern: PatternMode;
  isCustom: boolean;
}

function customToResolved(custom: CustomTriggerConfig): ResolvedTrigger {
  const count = custom.repeatCount;
  return {
    id: custom.id,
    label: custom.name,
    subtitle: `${custom.name} to trigger SOS`,
    unitLabel: 'HIT',
    requiredSpikes: count,
    windowMs: Math.max(2500, count * 1000),
    debounceMs: 240,
    mode: 'impulse',
    thresholdOverride: custom.calibratedThreshold ?? null,
    legacyPattern: count === 2 ? '2-claps' : '3-claps',
    isCustom: true,
  };
}

export function resolveTriggerById(
  id: string | undefined,
  customTriggers: CustomTriggerConfig[] = [],
  fallbackPattern: PatternMode = '3-claps'
): ResolvedTrigger {
  const preset = BUILT_IN_TRIGGERS.find((t) => t.id === id);
  if (preset) {
    return {
      ...preset,
      thresholdOverride: null,
      isCustom: false,
    };
  }

  const custom = customTriggers.find((c) => c.id === id);
  if (custom) {
    return customToResolved(custom);
  }

  // Backward-compatible fallback to legacy PatternMode
  if (fallbackPattern === 'cough-test') {
    const cough = BUILT_IN_TRIGGERS.find((t) => t.id === '3-coughs')!;
    return { ...cough, thresholdOverride: null, isCustom: false };
  }
  const defaultPreset = BUILT_IN_TRIGGERS[0];
  return {
    ...defaultPreset,
    requiredSpikes: fallbackPattern === '2-claps' ? 2 : 3,
    subtitle:
      fallbackPattern === '2-claps'
        ? '2 sharp claps to trigger SOS'
        : defaultPreset.subtitle,
    thresholdOverride: null,
    isCustom: false,
  };
}

export function resolveActiveTrigger(settings: PingSettings): ResolvedTrigger {
  return resolveTriggerById(
    settings.activeTriggerId,
    settings.customTriggers || [],
    settings.pattern
  );
}

export function getEnabledTriggers(settings: PingSettings): ResolvedTrigger[] {
  const custom = settings.customTriggers || [];
  const rawIds =
    Array.isArray(settings.enabledTriggerIds) &&
    settings.enabledTriggerIds.length > 0
      ? settings.enabledTriggerIds
      : [settings.activeTriggerId || '3-claps'];

  const seen = new Set<string>();
  const resolved: ResolvedTrigger[] = [];
  for (const id of rawIds) {
    const item = resolveTriggerById(id, custom, settings.pattern);
    if (!seen.has(item.id)) {
      seen.add(item.id);
      resolved.push(item);
    }
  }
  if (resolved.length === 0) {
    resolved.push(resolveActiveTrigger(settings));
  }
  return resolved;
}

export function getHomeTriggerSubtitle(settings: PingSettings): string {
  const active = resolveActiveTrigger(settings);
  const enabled = getEnabledTriggers(settings);
  if (enabled.length > 1) {
    return `${active.label} (+${enabled.length - 1} more) to trigger SOS`;
  }
  return active.subtitle;
}

export interface SampleCalibrationResult {
  ok: boolean;
  peak: number;
  calibratedThreshold: number;
  error?: string;
}

/**
 * Captures a short microphone audio snippet (~2s) to measure peak energy and
 * derive a suggested threshold for a custom trigger.
 * Always stops the microphone stream when finished.
 */
export async function recordAudioSample(
  durationMs = 2000
): Promise<SampleCalibrationResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    return {
      ok: false,
      peak: 0,
      calibratedThreshold: 0.35,
      error: 'Microphone API unavailable in this browser.',
    };
  }

  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is not supported in this browser.');
    }

    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const timeDomain = new Float32Array(analyser.fftSize);
    let maxPeak = 0;

    await new Promise<void>((resolve) => {
      const start = performance.now();
      const poll = () => {
        analyser.getFloatTimeDomainData(timeDomain);
        let maxAbs = 0;
        let sumSq = 0;
        for (let i = 0; i < timeDomain.length; i++) {
          const sample = Math.abs(timeDomain[i] || 0);
          if (sample > maxAbs) maxAbs = sample;
          sumSq += sample * sample;
        }
        const rms = Math.sqrt(sumSq / timeDomain.length);
        const level = Math.min(1, Math.max(maxAbs, rms * 1.4));
        if (level > maxPeak) maxPeak = level;

        if (performance.now() - start >= durationMs) {
          resolve();
          return;
        }
        window.requestAnimationFrame(poll);
      };
      window.requestAnimationFrame(poll);
    });

    if (maxPeak < 0.08) {
      return {
        ok: false,
        peak: maxPeak,
        calibratedThreshold: 0.35,
        error: 'Sample was too quiet. Try recording the sound slightly louder.',
      };
    }

    // Calibrate slightly below peak so real triggers reliably cross threshold
    const calibratedThreshold = Number(
      Math.min(0.88, Math.max(0.15, maxPeak * 0.65)).toFixed(2)
    );

    return {
      ok: true,
      peak: Number(maxPeak.toFixed(2)),
      calibratedThreshold,
    };
  } catch (err) {
    const isDenied =
      err instanceof Error &&
      (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    return {
      ok: false,
      peak: 0,
      calibratedThreshold: 0.35,
      error: isDenied
        ? 'Microphone permission denied. Allow mic access to record a sample.'
        : err instanceof Error
        ? err.message
        : 'Could not record audio sample.',
    };
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (ctx) {
      void ctx.close().catch(() => {});
    }
  }
}
