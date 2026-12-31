import {
  CustomTriggerConfig,
  CustomTriggerType,
  MatchStrictness,
  PatternMode,
  PingSettings,
} from '../types';

export const FINGERPRINT_BANDS = 32;

export interface StrictnessConfig {
  id: MatchStrictness;
  label: string;
  cosineThreshold: number;
  speechMinConfidence: number;
  presetSpectralScoreMin: number;
  description: string;
}

export const STRICTNESS_PROFILES: Record<MatchStrictness, StrictnessConfig> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    cosineThreshold: 0.78,
    speechMinConfidence: 0.6,
    presetSpectralScoreMin: 0.55,
    description: 'Balanced strictness for noisy rooms',
  },
  high: {
    id: 'high',
    label: 'High',
    cosineThreshold: 0.86,
    speechMinConfidence: 0.75,
    presetSpectralScoreMin: 0.7,
    description: 'Recommended — blocks generic loud noises',
  },
  maximum: {
    id: 'maximum',
    label: 'Maximum',
    cosineThreshold: 0.92,
    speechMinConfidence: 0.85,
    presetSpectralScoreMin: 0.82,
    description: 'Near-exact spectral or spoken phrase match',
  },
};

export function getStrictnessConfig(
  strictness?: MatchStrictness
): StrictnessConfig {
  if (strictness === 'standard' || strictness === 'maximum') {
    return STRICTNESS_PROFILES[strictness];
  }
  return STRICTNESS_PROFILES.high;
}

export interface TriggerPreset {
  id: '3-claps' | '3-snaps' | '3-coughs' | '3-taps' | '2-whistles';
  label: string;
  subtitle: string;
  unitLabel: string;
  requiredSpikes: number;
  windowMs: number;
  debounceMs: number;
  minIntervalMs: number;
  maxIntervalMs: number;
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
    windowMs: 2200,
    debounceMs: 240,
    minIntervalMs: 180,
    maxIntervalMs: 1100,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '3-snaps',
    label: '3 Finger Snaps',
    subtitle: '3 finger snaps to trigger SOS',
    unitLabel: 'SNAP',
    requiredSpikes: 3,
    windowMs: 2100,
    debounceMs: 190,
    minIntervalMs: 160,
    maxIntervalMs: 1000,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '3-coughs',
    label: '3 Rapid Coughs',
    subtitle: '3 rapid coughs to trigger SOS',
    unitLabel: 'COUGH',
    requiredSpikes: 3,
    windowMs: 2800,
    debounceMs: 300,
    minIntervalMs: 250,
    maxIntervalMs: 1350,
    mode: 'impulse',
    legacyPattern: 'cough-test',
  },
  {
    id: '3-taps',
    label: '3 Table / Phone Taps',
    subtitle: '3 table / phone taps to trigger SOS',
    unitLabel: 'TAP',
    requiredSpikes: 3,
    windowMs: 1900,
    debounceMs: 170,
    minIntervalMs: 140,
    maxIntervalMs: 900,
    mode: 'impulse',
    legacyPattern: '3-claps',
  },
  {
    id: '2-whistles',
    label: '2 Quick Whistles',
    subtitle: '2 quick whistles to trigger SOS',
    unitLabel: 'WHISTLE',
    requiredSpikes: 2,
    windowMs: 2600,
    debounceMs: 280,
    minIntervalMs: 260,
    maxIntervalMs: 1800,
    mode: 'sustained',
    sustainedMs: 240,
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
  minIntervalMs: number;
  maxIntervalMs: number;
  mode: 'impulse' | 'sustained' | 'phrase';
  sustainedMs?: number;
  thresholdOverride?: number | null;
  spectralFingerprint?: number[] | null;
  phrase?: string | null;
  triggerType: 'preset' | CustomTriggerType;
  registered: boolean;
  legacyPattern: PatternMode;
  isCustom: boolean;
}

export function hasValidFingerprint(fp?: number[] | null): boolean {
  if (!Array.isArray(fp) || fp.length < 8) return false;
  let normSq = 0;
  for (let i = 0; i < fp.length; i++) {
    const v = fp[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return false;
    normSq += v * v;
  }
  return normSq > 0.01;
}

export function hasValidPhrase(phrase?: string | null): boolean {
  return typeof phrase === 'string' && phrase.trim().length >= 2;
}

export function isCustomTriggerRegistered(
  custom: CustomTriggerConfig
): boolean {
  if (custom.triggerType === 'phrase') {
    return hasValidPhrase(custom.phrase);
  }
  if (custom.triggerType === 'sound') {
    return hasValidFingerprint(custom.spectralFingerprint);
  }
  return (
    hasValidPhrase(custom.phrase) ||
    hasValidFingerprint(custom.spectralFingerprint)
  );
}

function customToResolved(custom: CustomTriggerConfig): ResolvedTrigger {
  const count = custom.repeatCount;
  const isPhrase =
    custom.triggerType === 'phrase' ||
    (!custom.triggerType &&
      hasValidPhrase(custom.phrase) &&
      !hasValidFingerprint(custom.spectralFingerprint));
  const registered = isCustomTriggerRegistered(custom);

  return {
    id: custom.id,
    label: custom.name,
    subtitle: registered
      ? isPhrase
        ? `Say "${(custom.phrase || '').trim()}" ${count > 1 ? `(${count}×)` : ''} to trigger SOS`
        : `${custom.name} (strict sample match) to trigger SOS`
      : `${custom.name} — reference required before arming`,
    unitLabel: isPhrase ? 'WORD' : 'MATCH',
    requiredSpikes: count,
    windowMs: Math.max(2000, count * (isPhrase ? 2200 : 950)),
    debounceMs: isPhrase ? 450 : 220,
    minIntervalMs: isPhrase ? 350 : 160,
    maxIntervalMs: isPhrase ? 2600 : 1150,
    mode: isPhrase ? 'phrase' : 'impulse',
    thresholdOverride: custom.calibratedThreshold ?? null,
    spectralFingerprint: hasValidFingerprint(custom.spectralFingerprint)
      ? custom.spectralFingerprint!
      : null,
    phrase: hasValidPhrase(custom.phrase) ? custom.phrase!.trim() : null,
    triggerType: isPhrase ? 'phrase' : 'sound',
    registered,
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
      spectralFingerprint: null,
      phrase: null,
      triggerType: 'preset',
      registered: true,
      isCustom: false,
    };
  }

  const custom = customTriggers.find((c) => c.id === id);
  if (custom) {
    return customToResolved(custom);
  }

  // Backward-compatible fallback for legacy PatternMode ONLY when id is unset
  if (!id) {
    if (fallbackPattern === 'cough-test') {
      const cough = BUILT_IN_TRIGGERS.find((t) => t.id === '3-coughs')!;
      return {
        ...cough,
        thresholdOverride: null,
        spectralFingerprint: null,
        phrase: null,
        triggerType: 'preset',
        registered: true,
        isCustom: false,
      };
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
      spectralFingerprint: null,
      phrase: null,
      triggerType: 'preset',
      registered: true,
      isCustom: false,
    };
  }

  // Unknown custom ID: do NOT fall back to a preset (strict gating).
  return {
    id,
    label: 'Unregistered Trigger',
    subtitle: 'Reference required before arming',
    unitLabel: 'MATCH',
    requiredSpikes: 3,
    windowMs: 2200,
    debounceMs: 240,
    minIntervalMs: 180,
    maxIntervalMs: 1100,
    mode: 'impulse',
    thresholdOverride: null,
    spectralFingerprint: null,
    phrase: null,
    triggerType: 'sound',
    registered: false,
    legacyPattern: fallbackPattern,
    isCustom: true,
  };
}

export function resolveActiveTrigger(settings: PingSettings): ResolvedTrigger {
  return resolveTriggerById(
    settings.activeTriggerId,
    settings.customTriggers || [],
    settings.pattern
  );
}

/**
 * Returns only strictly registered enabled triggers.
 * Unregistered custom triggers are NEVER armed and NEVER fall back to presets.
 */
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
    if (!seen.has(item.id) && item.registered) {
      seen.add(item.id);
      resolved.push(item);
    }
  }
  return resolved;
}

export function getHomeTriggerSubtitle(settings: PingSettings): string {
  const active = resolveActiveTrigger(settings);
  const enabled = getEnabledTriggers(settings);
  if (!active.registered && enabled.length === 0) {
    return 'Reference required — record sample or set phrase in Settings';
  }
  if (!active.registered && enabled.length > 0) {
    return `${enabled[0].label}${enabled.length > 1 ? ` (+${enabled.length - 1} more)` : ''} to trigger SOS`;
  }
  if (enabled.length > 1) {
    return `${active.label} (+${enabled.length - 1} more) to trigger SOS`;
  }
  return active.subtitle;
}

/**
 * Compresses AnalyserNode byte frequency bins into an L2-normalized vector
 * of `bands` log-weighted spectral energy bins.
 */
export function extractSpectralFingerprint(
  freqData: Uint8Array,
  bands: number = FINGERPRINT_BANDS
): number[] {
  const totalBins = freqData.length;
  if (totalBins === 0 || bands <= 0) return [];

  // Focus on ~80 Hz .. ~12 kHz (skip DC bin 0 & near-Nyquist hiss)
  const usableStart = Math.min(2, totalBins - 1);
  const usableEnd = Math.max(usableStart + bands, Math.floor(totalBins * 0.72));
  const span = Math.max(bands, usableEnd - usableStart);

  const vec = new Array<number>(bands).fill(0);
  let normSq = 0;

  for (let b = 0; b < bands; b++) {
    const startRatio = Math.pow(b / bands, 1.45);
    const endRatio = Math.pow((b + 1) / bands, 1.45);
    const startIdx = usableStart + Math.floor(startRatio * span);
    const endIdx = Math.max(
      startIdx + 1,
      Math.min(totalBins, usableStart + Math.ceil(endRatio * span))
    );
    let sum = 0;
    let count = 0;
    for (let i = startIdx; i < endIdx; i++) {
      sum += freqData[i] / 255;
      count += 1;
    }
    const avg = count > 0 ? sum / count : 0;
    vec[b] = avg;
    normSq += avg * avg;
  }

  const norm = Math.sqrt(normSq);
  if (norm < 1e-5) {
    return vec;
  }
  return vec.map((v) => Number((v / norm).toFixed(4)));
}

/**
 * Cosine similarity between two equal-length non-negative vectors (0..1).
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-6) return 0;
  return dot / denom;
}

/**
 * Computes a spectral shape compatibility score (0..1) for built-in presets
 * so generic loud noises (door slams, bass thumps, fans, distant rumble) are
 * rejected instead of firing solely on volume.
 */
export function scorePresetSpectrum(
  presetId: string,
  freqData: Uint8Array,
  sampleRate: number
): number {
  const nyquist = sampleRate / 2;
  const n = freqData.length;
  if (n === 0 || nyquist <= 0) return 0;

  const bandAvg = (loHz: number, hiHz: number): number => {
    const start = Math.max(1, Math.floor((loHz / nyquist) * n));
    const end = Math.min(n, Math.max(start + 1, Math.ceil((hiHz / nyquist) * n)));
    let sum = 0;
    let peak = 0;
    for (let i = start; i < end; i++) {
      const v = freqData[i] / 255;
      sum += v;
      if (v > peak) peak = v;
    }
    return sum / (end - start);
  };

  const bandPeak = (loHz: number, hiHz: number): number => {
    const start = Math.max(1, Math.floor((loHz / nyquist) * n));
    const end = Math.min(n, Math.max(start + 1, Math.ceil((hiHz / nyquist) * n)));
    let peak = 0;
    for (let i = start; i < end; i++) {
      const v = freqData[i] / 255;
      if (v > peak) peak = v;
    }
    return peak;
  };

  const subLow = bandAvg(60, 260);
  const lowMid = bandAvg(260, 900);
  const mid = bandAvg(900, 2800);
  const highMid = bandAvg(2800, 6200);
  const high = bandAvg(6200, 11000);
  const total = subLow + lowMid + mid + highMid + high + 1e-5;

  switch (presetId) {
    case '3-claps': {
      // Claps carry strong broadband mid + high-mid energy vs sub-bass rumble.
      const clapShare = (mid + highMid) / total;
      const rumblePenalty = subLow / total > 0.48 ? 0.35 : 0;
      return Math.max(0, Math.min(1, clapShare * 1.45 - rumblePenalty));
    }
    case '3-snaps': {
      // Finger snaps peak sharply in high-mid / high frequencies.
      const snapShare = (highMid + high * 0.9) / total;
      const lowPenalty = (subLow + lowMid) / total > 0.55 ? 0.35 : 0;
      return Math.max(0, Math.min(1, snapShare * 1.65 - lowPenalty));
    }
    case '3-coughs': {
      // Coughs concentrate energy in low-mid and mid vocal bands.
      const coughShare = (lowMid + mid) / total;
      return Math.max(0, Math.min(1, coughShare * 1.35));
    }
    case '3-taps': {
      // Table/phone taps are crisp low-mid knocks with measurable mid transient.
      const tapShare = (subLow * 0.55 + lowMid + mid * 0.8) / total;
      return Math.max(0, Math.min(1, tapShare * 1.25));
    }
    case '2-whistles': {
      // Whistles are narrowband tonal peaks between 900 Hz and 4200 Hz.
      const tonalPeak = bandPeak(900, 4200);
      const tonalAvg = bandAvg(900, 4200) + 1e-5;
      const crest = tonalPeak / tonalAvg;
      const outsideAvg = (subLow + lowMid + high) / 3 + 1e-5;
      const isolation = Math.min(1, tonalPeak / (outsideAvg * 3.5));
      const narrowness = Math.min(1, Math.max(0, (crest - 1.8) / 4.5));
      return Math.max(0, Math.min(1, narrowness * 0.6 + isolation * 0.4));
    }
    default:
      return 0;
  }
}

export function normalizeSpeechText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Counts exact word-boundary matches of `targetPhrase` inside `transcript`.
 * Prevents partial matches like "mom" inside "moment" or "mommy".
 */
export function countPhraseOccurrences(
  transcript: string,
  targetPhrase: string
): number {
  const normText = normalizeSpeechText(transcript);
  const normTarget = normalizeSpeechText(targetPhrase);
  if (!normText || !normTarget) return 0;

  const escaped = normTarget.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, 'g');
  let count = 0;
  while (regex.exec(normText) !== null) {
    count += 1;
  }
  return count;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export interface SampleCalibrationResult {
  ok: boolean;
  peak: number;
  calibratedThreshold: number;
  spectralFingerprint: number[] | null;
  error?: string;
}

/**
 * Captures a short microphone audio snippet (~2.2s) to measure peak energy,
 * derive a suggested threshold, AND extract an averaged L2-normalized spectral
 * fingerprint via AnalyserNode for strict cosine-similarity matching.
 * Always stops the microphone stream when finished.
 */
export async function recordAudioSample(
  durationMs = 2200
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
      spectralFingerprint: null,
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
    analyser.smoothingTimeConstant = 0.25;
    source.connect(analyser);

    const timeDomain = new Float32Array(analyser.fftSize);
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const accFingerprint = new Array<number>(FINGERPRINT_BANDS).fill(0);
    let capturedFrames = 0;
    let maxPeak = 0;

    // Track loud frames separately so silence never dilutes the fingerprint
    const candidateFrames: { level: number; vec: number[] }[] = [];

    await new Promise<void>((resolve) => {
      const start = performance.now();
      const poll = () => {
        analyser.getFloatTimeDomainData(timeDomain);
        analyser.getByteFrequencyData(freqData);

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

        if (level >= 0.08) {
          const vec = extractSpectralFingerprint(freqData, FINGERPRINT_BANDS);
          candidateFrames.push({ level, vec });
        }

        if (performance.now() - start >= durationMs) {
          resolve();
          return;
        }
        window.requestAnimationFrame(poll);
      };
      window.requestAnimationFrame(poll);
    });

    if (maxPeak < 0.12 || candidateFrames.length === 0) {
      return {
        ok: false,
        peak: maxPeak,
        calibratedThreshold: 0.35,
        spectralFingerprint: null,
        error: 'Sample was too quiet. Record the exact trigger sound closer to the mic.',
      };
    }

    // Average only frames within the top energy slice (>= 45% of peak)
    const energyGate = maxPeak * 0.45;
    for (const frame of candidateFrames) {
      if (frame.level >= energyGate) {
        for (let b = 0; b < FINGERPRINT_BANDS; b++) {
          accFingerprint[b] += frame.vec[b] || 0;
        }
        capturedFrames += 1;
      }
    }

    if (capturedFrames === 0) {
      return {
        ok: false,
        peak: maxPeak,
        calibratedThreshold: 0.35,
        spectralFingerprint: null,
        error: 'Could not isolate a clear trigger sound. Please try again.',
      };
    }

    let normSq = 0;
    const avgVec = accFingerprint.map((sum) => {
      const v = sum / capturedFrames;
      normSq += v * v;
      return v;
    });
    const norm = Math.sqrt(normSq);
    const spectralFingerprint =
      norm > 1e-5
        ? avgVec.map((v) => Number((v / norm).toFixed(4)))
        : null;

    if (!spectralFingerprint || !hasValidFingerprint(spectralFingerprint)) {
      return {
        ok: false,
        peak: maxPeak,
        calibratedThreshold: 0.35,
        spectralFingerprint: null,
        error: 'Could not compute spectral fingerprint. Please re-record.',
      };
    }

    // Stricter threshold slightly below peak so weak background sounds stay rejected
    const calibratedThreshold = Number(
      Math.min(0.88, Math.max(0.2, maxPeak * 0.72)).toFixed(2)
    );

    return {
      ok: true,
      peak: Number(maxPeak.toFixed(2)),
      calibratedThreshold,
      spectralFingerprint,
    };
  } catch (err) {
    const isDenied =
      err instanceof Error &&
      (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    return {
      ok: false,
      peak: 0,
      calibratedThreshold: 0.35,
      spectralFingerprint: null,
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
