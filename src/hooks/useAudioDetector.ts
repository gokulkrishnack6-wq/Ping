import { useCallback, useEffect, useRef, useState } from 'react';
import { MatchStrictness, MicStatus, PatternMode } from '../types';
import {
  cosineSimilarity,
  countPhraseOccurrences,
  extractSpectralFingerprint,
  FINGERPRINT_BANDS,
  getStrictnessConfig,
  hasValidFingerprint,
  ResolvedTrigger,
  scorePresetSpectrum,
} from '../utils/triggers';
import { triggerHaptic } from '../utils/alarm';

interface UseAudioDetectorOptions {
  threshold: number; // 0.1 - 0.9 normalized peak
  pattern: PatternMode;
  activeTrigger?: ResolvedTrigger;
  enabledTriggers?: ResolvedTrigger[];
  strictness?: MatchStrictness;
  onSpike: (
    count: number,
    required: number,
    peak: number,
    trigger?: ResolvedTrigger
  ) => void;
  onPatternTriggered: (pattern: PatternMode, trigger?: ResolvedTrigger) => void;
  onPermissionChange?: (status: MicStatus, detail?: string) => void;
}

interface TriggerRuntimeState {
  timestamps: number[];
  lastSpikeTime: number;
  sustainedStart: number | null;
}

interface SpeechRecognitionAltLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAltLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const DEBOUNCE_MS = 250;
const RESUME_COOLDOWN_MS = 500;
const WINDOW_MS = 2200;
const WAVEFORM_BARS = 56;

export function getRequiredSpikes(pattern: PatternMode): number {
  if (pattern === '2-claps') return 2;
  if (pattern === 'cough-test') return 1;
  return 3;
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function getFallbackTrigger(pattern: PatternMode): ResolvedTrigger {
  const requiredSpikes = getRequiredSpikes(pattern);
  const id =
    pattern === '2-claps'
      ? '3-claps'
      : pattern === 'cough-test'
      ? '3-coughs'
      : '3-claps';
  return {
    id,
    label:
      pattern === '2-claps'
        ? '2 Sharp Claps'
        : pattern === 'cough-test'
        ? '3 Rapid Coughs'
        : '3 Sharp Claps',
    subtitle:
      pattern === '2-claps'
        ? '2 sharp claps to trigger SOS'
        : pattern === 'cough-test'
        ? '3 rapid coughs to trigger SOS'
        : '3 sharp claps to trigger SOS',
    unitLabel: pattern === 'cough-test' ? 'COUGH' : 'CLAP',
    requiredSpikes,
    windowMs: WINDOW_MS,
    debounceMs: DEBOUNCE_MS,
    minIntervalMs: 180,
    maxIntervalMs: 1100,
    mode: 'impulse',
    thresholdOverride: null,
    spectralFingerprint: null,
    phrase: null,
    triggerType: 'preset',
    registered: true,
    legacyPattern: pattern,
    isCustom: false,
  };
}

export function useAudioDetector({
  threshold,
  pattern,
  activeTrigger,
  enabledTriggers,
  strictness = 'high',
  onSpike,
  onPatternTriggered,
  onPermissionChange,
}: UseAudioDetectorOptions) {
  const [isListening, setIsListening] = useState(false);
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [spikeCount, setSpikeCount] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);
  const [noiseFloor, setNoiseFloor] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const wantSpeechRef = useRef(false);
  const isListeningRef = useRef(false);

  // Mutable refs for animation/speech loops without restarting mic stream
  const thresholdRef = useRef(threshold);
  const patternRef = useRef(pattern);
  const activeTriggerRef = useRef<ResolvedTrigger | undefined>(activeTrigger);
  const enabledTriggersRef = useRef<ResolvedTrigger[] | undefined>(
    enabledTriggers
  );
  const strictnessRef = useRef<MatchStrictness>(strictness);
  const onSpikeRef = useRef(onSpike);
  const onTriggeredRef = useRef(onPatternTriggered);
  const onPermissionRef = useRef(onPermissionChange);
  const triggerStatesRef = useRef<Map<string, TriggerRuntimeState>>(new Map());
  const resumeCooldownUntilRef = useRef(0);
  const noiseFloorRef = useRef(0.02);
  const waveformRef = useRef<Float32Array>(new Float32Array(WAVEFORM_BARS));
  const pausedForAlertRef = useRef(false);
  const displayedCountRef = useRef(0);

  thresholdRef.current = threshold;
  patternRef.current = pattern;
  activeTriggerRef.current = activeTrigger;
  enabledTriggersRef.current = enabledTriggers;
  strictnessRef.current = strictness;
  onSpikeRef.current = onSpike;
  onTriggeredRef.current = onPatternTriggered;
  onPermissionRef.current = onPermissionChange;

  const updateDisplayedCount = useCallback((count: number) => {
    if (displayedCountRef.current !== count) {
      displayedCountRef.current = count;
      setSpikeCount(count);
    }
  }, []);

  const stopSpeech = useCallback(() => {
    wantSpeechRef.current = false;
    const rec = speechRef.current;
    speechRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }, []);

  const resetSpikes = useCallback(() => {
    triggerStatesRef.current.clear();
    updateDisplayedCount(0);
  }, [updateDisplayedCount]);

  const getRuntimeState = (id: string): TriggerRuntimeState => {
    let state = triggerStatesRef.current.get(id);
    if (!state) {
      state = { timestamps: [], lastSpikeTime: 0, sustainedStart: null };
      triggerStatesRef.current.set(id, state);
    }
    return state;
  };

  const getArmedTriggerList = useCallback((): ResolvedTrigger[] => {
    if (Array.isArray(enabledTriggersRef.current)) {
      // Strict gating: never fall back to presets when enabledTriggers is explicitly provided
      return enabledTriggersRef.current.filter((t) => t.registered);
    }
    if (activeTriggerRef.current) {
      return activeTriggerRef.current.registered
        ? [activeTriggerRef.current]
        : [];
    }
    return [getFallbackTrigger(patternRef.current)];
  }, []);

  const registerMatchForTrigger = useCallback(
    (
      trigger: ResolvedTrigger,
      state: TriggerRuntimeState,
      scoreOrPeak: number,
      now: number,
      isPrimaryDisplay: boolean,
      repeatHits = 1
    ): boolean => {
      // Enforce realistic inter-spike timing window
      const prev = state.timestamps[state.timestamps.length - 1];
      if (prev !== undefined) {
        const gap = now - prev;
        if (gap < trigger.minIntervalMs) {
          console.debug(
            `[Ping][rejected] "${trigger.label}" too fast (${Math.round(gap)}ms < ${trigger.minIntervalMs}ms)`
          );
          return false;
        }
        if (gap > trigger.maxIntervalMs) {
          console.debug(
            `[Ping][reset] "${trigger.label}" gap exceeded (${Math.round(gap)}ms > ${trigger.maxIntervalMs}ms), starting new sequence`
          );
          state.timestamps = [];
        }
      }

      const recent = state.timestamps.filter((t) => now - t <= trigger.windowMs);
      for (let i = 0; i < repeatHits; i++) {
        recent.push(now + i);
      }
      state.timestamps = recent;
      state.lastSpikeTime = now;

      if (isPrimaryDisplay) {
        updateDisplayedCount(Math.min(trigger.requiredSpikes, recent.length));
      }
      onSpikeRef.current(
        Math.min(trigger.requiredSpikes, recent.length),
        trigger.requiredSpikes,
        scoreOrPeak,
        trigger
      );

      if (recent.length >= trigger.requiredSpikes) {
        pausedForAlertRef.current = true;
        triggerStatesRef.current.clear();
        updateDisplayedCount(trigger.requiredSpikes);
        onTriggeredRef.current(trigger.legacyPattern, trigger);
        return true;
      }
      return false;
    },
    [updateDisplayedCount]
  );

  const startSpeechIfNeeded = useCallback(() => {
    const armed = getArmedTriggerList();
    const phraseTriggers = armed.filter(
      (t) => t.mode === 'phrase' && t.phrase && t.registered
    );
    if (phraseTriggers.length === 0) {
      stopSpeech();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      console.debug(
        '[Ping][speech] Web Speech API is unavailable in this browser; spoken triggers are not armed.'
      );
      stopSpeech();
      return;
    }

    if (speechRef.current) {
      return; // Already running
    }

    wantSpeechRef.current = true;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false; // Strictly ignore interim matches
    rec.maxAlternatives = 1;
    rec.lang = navigator.language || 'en-US';

    rec.onresult = (event) => {
      if (
        pausedForAlertRef.current ||
        !isListeningRef.current ||
        performance.now() < resumeCooldownUntilRef.current
      ) {
        return;
      }

      const strictCfg = getStrictnessConfig(strictnessRef.current);
      const currentArmed = getArmedTriggerList();
      const activePhraseTriggers = currentArmed.filter(
        (t) => t.mode === 'phrase' && t.phrase && t.registered
      );
      const primaryId = activeTriggerRef.current?.id || currentArmed[0]?.id;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result || !result.isFinal) {
          console.debug('[Ping][speech][rejected] Ignored interim speech result');
          continue;
        }
        const alt = result[0];
        if (!alt) continue;

        const transcript = (alt.transcript || '').trim();
        const confidence =
          typeof alt.confidence === 'number' ? alt.confidence : 0;

        // Ignore low-confidence matches when browser provides confidence (> 0)
        if (confidence > 0 && confidence < strictCfg.speechMinConfidence) {
          console.debug(
            `[Ping][speech][rejected] Low confidence (${confidence.toFixed(2)} < ${strictCfg.speechMinConfidence.toFixed(2)}) for "${transcript}"`
          );
          continue;
        }

        const now = performance.now();
        let matchedAny = false;

        for (const trig of activePhraseTriggers) {
          if (!trig.phrase) continue;
          const hits = countPhraseOccurrences(transcript, trig.phrase);
          if (hits === 0) {
            continue;
          }
          matchedAny = true;
          const state = getRuntimeState(trig.id);
          const fired = registerMatchForTrigger(
            trig,
            state,
            confidence || 1,
            now,
            trig.id === primaryId,
            hits
          );
          triggerHaptic(55);
          if (fired) {
            stopSpeech();
            return;
          }
        }

        if (!matchedAny) {
          console.debug(
            `[Ping][speech][rejected] No exact trigger phrase in "${transcript}"`
          );
        }
      }
    };

    rec.onerror = (ev) => {
      const err = ev?.error || 'unknown';
      if (err !== 'no-speech' && err !== 'aborted') {
        console.debug(`[Ping][speech] recognition error: ${err}`);
      }
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        wantSpeechRef.current = false;
      }
    };

    rec.onend = () => {
      speechRef.current = null;
      if (
        wantSpeechRef.current &&
        isListeningRef.current &&
        !pausedForAlertRef.current
      ) {
        window.setTimeout(() => {
          if (
            wantSpeechRef.current &&
            isListeningRef.current &&
            !pausedForAlertRef.current &&
            !speechRef.current
          ) {
            startSpeechIfNeeded();
          }
        }, 250);
      }
    };

    try {
      rec.start();
      speechRef.current = rec;
    } catch (err) {
      console.debug('[Ping][speech] failed to start SpeechRecognition:', err);
      speechRef.current = null;
    }
  }, [getArmedTriggerList, registerMatchForTrigger, stopSpeech]);

  const setPaused = useCallback(
    (paused: boolean) => {
      pausedForAlertRef.current = paused;
      triggerStatesRef.current.clear();
      updateDisplayedCount(0);
      if (paused) {
        stopSpeech();
      } else {
        resumeCooldownUntilRef.current = performance.now() + RESUME_COOLDOWN_MS;
        if (isListeningRef.current) {
          startSpeechIfNeeded();
        }
      }
    },
    [startSpeechIfNeeded, stopSpeech, updateDisplayedCount]
  );

  const stop = useCallback(() => {
    isListeningRef.current = false;
    stopSpeech();
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    waveformRef.current = new Float32Array(WAVEFORM_BARS);
    triggerStatesRef.current.clear();
    pausedForAlertRef.current = false;
    noiseFloorRef.current = 0.02;
    setIsListening(false);
    setMicStatus('idle');
    updateDisplayedCount(0);
    setPeakLevel(0);
    setNoiseFloor(0);
  }, [stopSpeech, updateDisplayedCount]);

  const start = useCallback(async (): Promise<boolean> => {
    setMicError(null);
    stop();

    const armedCheck = getArmedTriggerList();
    if (armedCheck.length === 0) {
      const msg =
        'No registered trigger is ready. Record a sample fingerprint or enter a spoken phrase in Settings before arming.';
      setMicError(msg);
      setMicStatus('error');
      onPermissionRef.current?.('error', msg);
      return false;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      const msg =
        'Microphone API is unavailable. Open Ping over HTTPS or localhost.';
      setMicError(msg);
      setMicStatus('error');
      onPermissionRef.current?.('error', msg);
      return false;
    }

    setMicStatus('requesting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);
      analyserRef.current = analyser;

      const timeDomain = new Float32Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      isListeningRef.current = true;
      setIsListening(true);
      setMicStatus('listening');
      onPermissionRef.current?.('listening');

      // Start Web Speech API strictly for registered spoken-phrase triggers
      startSpeechIfNeeded();

      let frameCounter = 0;

      const tick = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getFloatTimeDomainData(timeDomain);
        analyserRef.current.getByteFrequencyData(freqData);

        let maxAbs = 0;
        let sumSq = 0;
        const step = Math.floor(timeDomain.length / WAVEFORM_BARS);

        for (let b = 0; b < WAVEFORM_BARS; b++) {
          let barPeak = 0;
          const startIdx = b * step;
          for (let j = 0; j < step; j++) {
            const sample = Math.abs(timeDomain[startIdx + j] || 0);
            if (sample > barPeak) barPeak = sample;
            if (sample > maxAbs) maxAbs = sample;
            sumSq += sample * sample;
          }
          const prev = waveformRef.current[b];
          waveformRef.current[b] = barPeak > prev ? barPeak : prev * 0.82;
        }

        const rms = Math.sqrt(sumSq / timeDomain.length);
        const level = Math.min(1, Math.max(maxAbs, rms * 1.4));

        // Adaptive background noise floor
        if (level < thresholdRef.current * 0.9) {
          noiseFloorRef.current = noiseFloorRef.current * 0.96 + rms * 0.04;
        }

        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setPeakLevel(level);
          setNoiseFloor(noiseFloorRef.current);
        }

        const now = performance.now();

        if (
          !pausedForAlertRef.current &&
          now >= resumeCooldownUntilRef.current
        ) {
          const list = getArmedTriggerList();
          const primaryId = activeTriggerRef.current?.id || list[0]?.id;
          const strictCfg = getStrictnessConfig(strictnessRef.current);

          const activeIds = new Set(list.map((t) => t.id));
          for (const key of triggerStatesRef.current.keys()) {
            if (!activeIds.has(key)) {
              triggerStatesRef.current.delete(key);
            }
          }

          let liveFingerprint: number[] | null = null;
          let spikedThisFrame = false;

          for (const trig of list) {
            const state = getRuntimeState(trig.id);
            const isPrimary = trig.id === primaryId;

            if (
              state.timestamps.length > 0 &&
              now - state.timestamps[0] > trig.windowMs
            ) {
              state.timestamps = state.timestamps.filter(
                (t) => now - t <= trig.windowMs
              );
              if (isPrimary) {
                updateDisplayedCount(state.timestamps.length);
              }
            }

            // Spoken phrase triggers are handled solely by Web Speech API
            if (trig.mode === 'phrase') {
              continue;
            }

            const baseThreshold =
              typeof trig.thresholdOverride === 'number'
                ? trig.thresholdOverride
                : thresholdRef.current;

            const effectiveThreshold = Math.min(
              0.95,
              Math.max(baseThreshold, noiseFloorRef.current * 2.0)
            );

            // Check energy + sustained/debounce gate first
            let candidate = false;
            if (trig.mode === 'sustained') {
              const sustainedMs = trig.sustainedMs ?? 240;
              if (level >= effectiveThreshold) {
                if (state.sustainedStart === null) {
                  state.sustainedStart = now;
                } else if (
                  now - state.sustainedStart >= sustainedMs &&
                  now - state.lastSpikeTime >= trig.debounceMs
                ) {
                  state.sustainedStart = null;
                  candidate = true;
                }
              } else {
                state.sustainedStart = null;
              }
            } else if (
              level >= effectiveThreshold &&
              now - state.lastSpikeTime >= trig.debounceMs
            ) {
              candidate = true;
            }

            if (!candidate) continue;

            // Strict spectral matching (never fire on volume alone!)
            let matchScore = 0;
            if (trig.isCustom) {
              if (!hasValidFingerprint(trig.spectralFingerprint)) {
                console.debug(
                  `[Ping][rejected] Custom trigger "${trig.label}" has no spectral fingerprint — refusing volume fallback.`
                );
                continue;
              }
              if (!liveFingerprint) {
                liveFingerprint = extractSpectralFingerprint(
                  freqData,
                  FINGERPRINT_BANDS
                );
              }
              matchScore = cosineSimilarity(
                liveFingerprint,
                trig.spectralFingerprint!
              );
              if (matchScore < strictCfg.cosineThreshold) {
                state.lastSpikeTime = now; // Prevent flooding console on sustained noise
                console.debug(
                  `[Ping][rejected] Near-miss for "${trig.label}" (cosine ${matchScore.toFixed(3)} < ${strictCfg.cosineThreshold.toFixed(2)}, level ${level.toFixed(2)})`
                );
                continue;
              }
            } else {
              matchScore = scorePresetSpectrum(
                trig.id,
                freqData,
                ctx.sampleRate
              );
              if (matchScore < strictCfg.presetSpectralScoreMin) {
                state.lastSpikeTime = now;
                console.debug(
                  `[Ping][rejected] Generic noise rejected for "${trig.label}" (spectral ${matchScore.toFixed(3)} < ${strictCfg.presetSpectralScoreMin.toFixed(2)}, level ${level.toFixed(2)})`
                );
                continue;
              }
            }

            spikedThisFrame = true;
            const fired = registerMatchForTrigger(
              trig,
              state,
              matchScore,
              now,
              isPrimary
            );
            if (fired) {
              stopSpeech();
              break;
            }
          }

          if (spikedThisFrame) {
            triggerHaptic(55);
          }
        }

        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
      return true;
    } catch (err) {
      const isDenied =
        err instanceof Error &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      const msg = isDenied
        ? 'Microphone permission denied. Allow mic access in browser settings and retry.'
        : err instanceof Error
        ? err.message
        : 'Could not access microphone.';
      stop();
      setMicError(msg);
      setMicStatus(isDenied ? 'denied' : 'error');
      onPermissionRef.current?.(isDenied ? 'denied' : 'error', msg);
      return false;
    }
  }, [
    getArmedTriggerList,
    registerMatchForTrigger,
    startSpeechIfNeeded,
    stop,
    stopSpeech,
    updateDisplayedCount,
  ]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isListening,
    micStatus,
    spikeCount,
    peakLevel,
    noiseFloor,
    micError,
    waveformRef,
    start,
    stop,
    resetSpikes,
    setPaused,
  };
}
