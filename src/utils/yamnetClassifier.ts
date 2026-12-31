import type { AudioClassifier } from '@mediapipe/tasks-audio';

export const YAMNET_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite';

export const YAMNET_SAMPLE_RATE = 16000;
export const YAMNET_WINDOW_SAMPLES = 15600; // ~0.975s at 16 kHz (YAMNet native window)

/**
 * Case-insensitive YAMNet category mappings for Ping's built-in sound presets.
 */
export const YAMNET_PRESET_CATEGORIES: Record<string, string[]> = {
  '3-claps': ['clapping', 'hands', 'applause'],
  '3-snaps': ['finger snapping'],
  '3-coughs': ['cough', 'throat clearing'],
  '3-taps': ['knock', 'tap'],
  '2-whistles': ['whistling', 'whistle'],
};

/**
 * Human-readable expected label for live "Ignored: X (waiting for Y)" messages.
 */
export const YAMNET_PRESET_EXPECTED_LABEL: Record<string, string> = {
  '3-claps': 'Clapping',
  '3-snaps': 'Finger snapping',
  '3-coughs': 'Cough',
  '3-taps': 'Knock / Tap',
  '2-whistles': 'Whistling',
};

export function isYamnetPreset(triggerId: string): boolean {
  return Object.prototype.hasOwnProperty.call(YAMNET_PRESET_CATEGORIES, triggerId);
}

export function getExpectedCategoryLabel(triggerId: string): string {
  return YAMNET_PRESET_EXPECTED_LABEL[triggerId] || 'matching sound';
}

export interface YamnetMatchResult {
  matched: boolean;
  matchedCategory: string | null;
  matchedScore: number;
  topCategory: string | null;
  topScore: number;
}

/**
 * Matches YAMNet classification categories (case-insensitive) strictly against
 * a preset's allowed category names. Returns both the best matching allowed
 * category and the overall top non-silence category for live status feedback.
 */
export function matchYamnetCategories(
  presetId: string,
  categories: Array<{ categoryName?: string; displayName?: string; score: number }>,
  minConfidence: number
): YamnetMatchResult {
  const allowed = YAMNET_PRESET_CATEGORIES[presetId] || [];
  if (allowed.length === 0 || categories.length === 0) {
    return {
      matched: false,
      matchedCategory: null,
      matchedScore: 0,
      topCategory: null,
      topScore: 0,
    };
  }

  let bestMatchName: string | null = null;
  let bestMatchScore = 0;
  let topOtherName: string | null = null;
  let topOtherScore = 0;

  for (const cat of categories) {
    const rawName = (cat.categoryName || cat.displayName || '').trim();
    if (!rawName) continue;
    const lower = rawName.toLowerCase();

    if (lower === 'silence') continue;

    const isAllowed = allowed.some((target) => lower === target);
    if (isAllowed) {
      if (cat.score > bestMatchScore) {
        bestMatchScore = cat.score;
        bestMatchName = rawName;
      }
    } else if (cat.score > topOtherScore) {
      topOtherScore = cat.score;
      topOtherName = rawName;
    }
  }

  if (bestMatchName && bestMatchScore >= minConfidence) {
    return {
      matched: true,
      matchedCategory: bestMatchName,
      matchedScore: bestMatchScore,
      topCategory: bestMatchName,
      topScore: bestMatchScore,
    };
  }

  return {
    matched: false,
    matchedCategory: null,
    matchedScore: 0,
    topCategory: topOtherName || bestMatchName,
    topScore: topOtherName ? topOtherScore : bestMatchScore,
  };
}

/**
 * Downsamples mono PCM float audio from `srcRate` Hz to `targetRate` Hz (16 kHz)
 * using simple averaging/linear interpolation when browsers ignore AudioContext sampleRate.
 */
export function resampleTo16kHz(
  input: Float32Array,
  srcRate: number
): Float32Array {
  if (srcRate === YAMNET_SAMPLE_RATE || input.length === 0) {
    return input;
  }
  const ratio = srcRate / YAMNET_SAMPLE_RATE;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(input.length - 1, idx + 1)] ?? s0;
    output[i] = s0 + (s1 - s0) * frac;
  }
  return output;
}

let cachedClassifier: AudioClassifier | null = null;
let loadingPromise: Promise<AudioClassifier> | null = null;

/**
 * Lazily loads `@mediapipe/tasks-audio` and initializes the on-device YAMNet
 * AudioClassifier singleton once per page session.
 */
export async function getOrCreateYamnetClassifier(): Promise<AudioClassifier> {
  if (cachedClassifier) {
    return cachedClassifier;
  }
  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = (async () => {
    const { AudioClassifier: MediaPipeAudioClassifier, FilesetResolver } =
      await import('@mediapipe/tasks-audio');
    const audioFileset = await FilesetResolver.forAudioTasks();
    const classifier = await MediaPipeAudioClassifier.createFromOptions(
      audioFileset,
      {
        baseOptions: {
          modelAssetPath: YAMNET_MODEL_URL,
        },
        maxResults: 6,
      }
    );
    cachedClassifier = classifier;
    return classifier;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}
