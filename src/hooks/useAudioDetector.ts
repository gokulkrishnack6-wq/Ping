import { useCallback, useEffect, useRef, useState } from 'react';
import { MicStatus, PatternMode } from '../types';
import {
  countPhraseOccurrences,
  isSpeechRecognitionSupported,
  ResolvedTrigger,
} from '../utils/triggers';
import { triggerHaptic } from '../utils/alarm';

interface UseAudioDetectorOptions {
  threshold: number; // 0.1 - 0.9 normalized peak
  pattern: PatternMode;
  activeTrigger?: ResolvedTrigger;
  enabledTriggers?: ResolvedTrigger[];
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

const SOUND_DEBOUNCE_MS = 150;
const SOUND_WINDOW_MS = 3500;
const CLAP_DECAY_MAX_MS = 300;
const NOISE_FLOOR_FREEZE_MS = 300;
const SPEECH_MATCH_DEBOUNCE_MS = 400;
const RESUME_COOLDOWN_MS = 450;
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
  const id = pattern === 'cough-test' ? '3-coughs' : '3-claps';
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
    windowMs: SOUND_WINDOW_MS,
    debounceMs: SOUND_DEBOUNCE_MS,
    minIntervalMs: SOUND_DEBOUNCE_MS,
    maxIntervalMs: SOUND_WINDOW_MS,
    mode: 'impulse',
    thresholdOverride: null,
    spectralFingerprint: null,
    sampleAvgIntervalMs: null,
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
  onSpike,
  onPatternTriggered,
  onPermissionChange,
}: UseAudioDetectorOptions) {
  const [isListening, setIsListening] = useState(false);
  const [micStatus, setMicStatus] = useState<MicStatus>('idle');
  const [spikeCount, setSpikeCount] = useState(0);
  const [speechMatchCount, setSpeechMatchCount] = useState(0);
  const [lastHeardTranscript, setLastHeardTranscript] = useState('');
  const [peakLevel, setPeakLevel] = useState(0);
  const [noiseFloor, setNoiseFloor] = useState(0);
  const [lastFeedback, setLastFeedback] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const windowTimerRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const wantSpeechRef = useRef(false);
  const isListeningRef = useRef(false);

  // Mutable refs for animation/speech loops without restarting streams
  const thresholdRef = useRef(threshold);
  const patternRef = useRef(pattern);
  const activeTriggerRef = useRef<ResolvedTrigger | undefined>(activeTrigger);
  const enabledTriggersRef = useRef<ResolvedTrigger[] | undefined>(
    enabledTriggers
  );
  const onSpikeRef = useRef(onSpike);
  const onTriggeredRef = useRef(onPatternTriggered);
  const onPermissionRef = useRef(onPermissionChange);
  const triggerStatesRef = useRef<Map<string, TriggerRuntimeState>>(new Map());
  const resumeCooldownUntilRef = useRef(0);
  const noiseFloorRef = useRef(0.02);
  const noiseFloorFreezeUntilRef = useRef(0);
  const prevLevelRef = useRef(0);
  const lastFeedbackAtRef = useRef(0);
  const pendingSpikeRef = useRef<{
    triggerId: string;
    peak: number;
    startedAt: number;
    isPrimary: boolean;
    trigger: ResolvedTrigger;
  } | null>(null);
  const waveformRef = useRef<Float32Array>(new Float32Array(WAVEFORM_BARS));
  const pausedForAlertRef = useRef(false);
  const displayedCountRef = useRef(0);
  const displayedSpeechRef = useRef(0);

  thresholdRef.current = threshold;
  patternRef.current = pattern;
  activeTriggerRef.current = activeTrigger;
  enabledTriggersRef.current = enabledTriggers;
  onSpikeRef.current = onSpike;
  onTriggeredRef.current = onPatternTriggered;
  onPermissionRef.current = onPermissionChange;

  const updateDisplayedCount = useCallback((count: number) => {
    if (displayedCountRef.current !== count) {
      displayedCountRef.current = count;
      setSpikeCount(count);
    }
  }, []);

  const updateSpeechCount = useCallback((count: number) => {
    if (displayedSpeechRef.current !== count) {
      displayedSpeechRef.current = count;
      setSpeechMatchCount(count);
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

  const clearWindowTimer = useCallback(() => {
    if (windowTimerRef.current !== null) {
      window.clearInterval(windowTimerRef.current);
      windowTimerRef.current = null;
    }
  }, []);

  const resetSpikes = useCallback(() => {
    triggerStatesRef.current.clear();
    updateDisplayedCount(0);
    updateSpeechCount(0);
  }, [updateDisplayedCount, updateSpeechCount]);

  const getRuntimeState = (id: string): TriggerRuntimeState => {
    let state = triggerStatesRef.current.get(id);
    if (!state) {
      state = { timestamps: [], lastSpikeTime: 0 };
      triggerStatesRef.current.set(id, state);
    }
    return state;
  };

  /**
   * Returns only the triggers matching the active trigger's mode so there is
   * zero cross-triggering between Sound, Spoken Word, and Screen Tap modes.
   */
  const getArmedTriggerList = useCallback((): ResolvedTrigger[] => {
    const active = activeTriggerRef.current;
    const pool =
      Array.isArray(enabledTriggersRef.current) &&
      enabledTriggersRef.current.length > 0
        ? enabledTriggersRef.current.filter((t) => t.registered)
        : active && active.registered
        ? [active]
        : [getFallbackTrigger(patternRef.current)];

    if (!active) return pool;

    if (active.mode === 'phrase') {
      const phraseOnly = pool.filter((t) => t.mode === 'phrase' && t.phrase);
      if (phraseOnly.length > 0) return phraseOnly;
      return active.registered ? [active] : [];
    }
    if (active.mode === 'tap') {
      const tapOnly = pool.filter((t) => t.mode === 'tap');
      return tapOnly.length > 0 ? tapOnly : [active];
    }
    const soundOnly = pool.filter(
      (t) => t.mode === 'impulse' || t.mode === 'sustained'
    );
    return soundOnly.length > 0 ? soundOnly : [active];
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
      const windowMs = trigger.mode === 'phrase' ? trigger.windowMs : Math.max(SOUND_WINDOW_MS, trigger.windowMs);
      const recent = state.timestamps.filter((t) => now - t <= windowMs);

      for (let i = 0; i < repeatHits; i++) {
        recent.push(now + i);
      }
      state.timestamps = recent;
      state.lastSpikeTime = now;

      const clampedCount = Math.min(trigger.requiredSpikes, recent.length);
      if (isPrimaryDisplay) {
        updateDisplayedCount(clampedCount);
      }
      if (trigger.mode === 'phrase') {
        updateSpeechCount(clampedCount);
      }

      onSpikeRef.current(clampedCount, trigger.requiredSpikes, scoreOrPeak, trigger);

      if (recent.length >= trigger.requiredSpikes) {
        pausedForAlertRef.current = true;
        triggerStatesRef.current.clear();
        updateDisplayedCount(0);
        if (trigger.mode === 'phrase') {
          updateSpeechCount(0);
        }
        onTriggeredRef.current(trigger.legacyPattern, trigger);
        return true;
      }
      return false;
    },
    [updateDisplayedCount, updateSpeechCount]
  );

  // Silent Screen Tap Pattern handler — completely independent of microphone
  const registerScreenTap = useCallback((): boolean => {
    if (!isListeningRef.current || pausedForAlertRef.current) {
      return false;
    }
    const armed = getArmedTriggerList();
    const tapTriggers = armed.filter((t) => t.mode === 'tap');
    if (tapTriggers.length === 0) {
      return false;
    }

    const now = performance.now();
    const primaryId = activeTriggerRef.current?.id || tapTriggers[0]?.id;
    let triggered = false;
    let matchedAny = false;

    for (const trig of tapTriggers) {
      const state = getRuntimeState(trig.id);
      if (now - state.lastSpikeTime < 90) {
        continue;
      }
      matchedAny = true;
      const fired = registerMatchForTrigger(
        trig,
        state,
        1,
        now,
        trig.id === primaryId
      );
      if (fired) {
        triggered = true;
        break;
      }
    }

    if (matchedAny) {
      triggerHaptic(35);
    }
    return triggered;
  }, [getArmedTriggerList, registerMatchForTrigger]);

  // Periodically expire phrase & tap counters on window expiry
  const startWindowExpiryLoop = useCallback(() => {
    clearWindowTimer();
    windowTimerRef.current = window.setInterval(() => {
      if (!isListeningRef.current || pausedForAlertRef.current) return;
      const now = performance.now();
      const armed = getArmedTriggerList();
      const primaryId = activeTriggerRef.current?.id || armed[0]?.id;
      for (const trig of armed) {
        if (trig.mode !== 'phrase' && trig.mode !== 'tap') continue;
        const state = triggerStatesRef.current.get(trig.id);
        if (!state || state.timestamps.length === 0) continue;
        const kept = state.timestamps.filter((t) => now - t <= trig.windowMs);
        if (kept.length !== state.timestamps.length) {
          state.timestamps = kept;
          if (trig.id === primaryId) {
            updateDisplayedCount(kept.length);
          }
          if (trig.mode === 'phrase') {
            updateSpeechCount(kept.length);
          }
        }
      }
    }, 250);
  }, [clearWindowTimer, getArmedTriggerList, updateDisplayedCount, updateSpeechCount]);

  const startSpeechLoop = useCallback(() => {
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
      const msg =
        'Web Speech API is not supported in this browser. Open Ping in Chrome or Edge to use Spoken Word triggers.';
      setMicError(msg);
      stopSpeech();
      return;
    }

    if (speechRef.current) {
      return;
    }

    wantSpeechRef.current = true;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false; // Ignore interimResults for counting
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

      const currentArmed = getArmedTriggerList();
      const activePhraseTriggers = currentArmed.filter(
        (t) => t.mode === 'phrase' && t.phrase && t.registered
      );
      const primaryId = activeTriggerRef.current?.id || activePhraseTriggers[0]?.id;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result || !result.isFinal) {
          continue;
        }
        const alt = result[0];
        if (!alt) continue;

        const transcript = (alt.transcript || '').trim();
        if (transcript) {
          setLastHeardTranscript(transcript);
        }

        const now = performance.now();

        for (const trig of activePhraseTriggers) {
          if (!trig.phrase) continue;
          const hits = countPhraseOccurrences(transcript, trig.phrase);
          if (hits === 0) {
            continue;
          }

          const state = getRuntimeState(trig.id);
          if (
            state.lastSpikeTime > 0 &&
            now - state.lastSpikeTime < SPEECH_MATCH_DEBOUNCE_MS
          ) {
            continue;
          }

          const fired = registerMatchForTrigger(
            trig,
            state,
            alt.confidence || 1,
            now,
            trig.id === primaryId,
            Math.min(hits, trig.requiredSpikes)
          );
          triggerHaptic(55);
          if (fired) {
            stopSpeech();
            return;
          }
        }
      }
    };

    rec.onerror = (ev) => {
      const err = ev?.error || 'unknown';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        wantSpeechRef.current = false;
        setMicError(
          'Microphone permission denied. Allow mic access in browser settings for Spoken Word triggers.'
        );
      } else if (err !== 'no-speech' && err !== 'aborted') {
        console.debug(`[Ping][speech] error: ${err}`);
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
            startSpeechLoop();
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
      updateSpeechCount(0);
      if (paused) {
        stopSpeech();
      } else {
        resumeCooldownUntilRef.current = performance.now() + RESUME_COOLDOWN_MS;
        if (isListeningRef.current) {
          startSpeechLoop();
        }
      }
    },
    [startSpeechLoop, stopSpeech, updateDisplayedCount, updateSpeechCount]
  );

  const stop = useCallback(() => {
    isListeningRef.current = false;
    stopSpeech();
    clearWindowTimer();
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
    updateSpeechCount(0);
    setLastHeardTranscript('');
    setPeakLevel(0);
    setNoiseFloor(0);
  }, [clearWindowTimer, stopSpeech, updateDisplayedCount, updateSpeechCount]);

  const start = useCallback(async (): Promise<boolean> => {
    setMicError(null);
    stop();

    const armed = getArmedTriggerList();
    if (armed.length === 0) {
      const msg =
        'Enter a Spoken Word phrase in Settings before starting Spoken Word monitoring.';
      setMicError(msg);
      setMicStatus('error');
      onPermissionRef.current?.('error', msg);
      return false;
    }

    const mode = activeTriggerRef.current?.mode ?? armed[0].mode;

    // 1. Screen Tap Pattern — works silently, completely independent of the microphone
    if (mode === 'tap') {
      isListeningRef.current = true;
      setIsListening(true);
      setMicStatus('listening');
      startWindowExpiryLoop();
      onPermissionRef.current?.('listening');
      return true;
    }

    // 2. Spoken Word Phrase — Web Speech API ONLY (volume/impulse detector completely disabled)
    if (mode === 'phrase') {
      if (!isSpeechRecognitionSupported()) {
        const msg =
          'Web Speech API is not supported in this browser. Use Chrome or Edge for Spoken Word triggers.';
        setMicError(msg);
        setMicStatus('error');
        onPermissionRef.current?.('error', msg);
        return false;
      }

      isListeningRef.current = true;
      setIsListening(true);
      setMicStatus('listening');
      setLastHeardTranscript('');
      updateSpeechCount(0);
      startWindowExpiryLoop();
      startSpeechLoop();
      onPermissionRef.current?.('listening');
      return true;
    }

    // 3. Sound Triggers — clean, immediate microphone impulse/volume-peak detection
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
      // Disable filters that swallow sharp claps on laptop mics; fall back cleanly if rejected.
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } catch (constraintErr) {
        const name = constraintErr instanceof Error ? constraintErr.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          throw constraintErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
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
      analyser.smoothingTimeConstant = 0.35;
      source.connect(analyser);
      analyserRef.current = analyser;

      const timeDomain = new Float32Array(analyser.fftSize);
      const freqBins = new Uint8Array(analyser.frequencyBinCount);
      // Accurate bin width from actual device AudioContext sampleRate (e.g. 44100 or 48000 Hz)
      const binHz = ctx.sampleRate / analyser.fftSize;
      const lowEndBin = Math.max(1, Math.floor(350 / binHz));
      const clapStartBin = Math.max(lowEndBin + 1, Math.floor(700 / binHz));
      const clapEndBin = Math.min(
        freqBins.length - 1,
        Math.ceil(5000 / binHz)
      );
      isListeningRef.current = true;
      setIsListening(true);
      setMicStatus('listening');
      setLastFeedback('');
      onPermissionRef.current?.('listening');

      const emitFeedback = (msg: string, force = false) => {
        const t = performance.now();
        if (force || t - lastFeedbackAtRef.current >= 450) {
          lastFeedbackAtRef.current = t;
          setLastFeedback(msg);
        }
      };

      let frameCounter = 0;

      const tick = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getFloatTimeDomainData(timeDomain);
        analyserRef.current.getByteFrequencyData(freqBins);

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

        // Compute low rumble (<350 Hz) vs clap-band (700–5000 Hz) FFT energy
        let lowSum = 0;
        for (let i = 0; i <= lowEndBin; i++) lowSum += freqBins[i];
        const lowEnergy = lowSum / (lowEndBin + 1);

        let clapSum = 0;
        let clapCount = 0;
        for (let i = clapStartBin; i <= clapEndBin; i++) {
          clapSum += freqBins[i];
          clapCount += 1;
        }
        const clapEnergy = clapCount > 0 ? clapSum / clapCount : 0;
        const isHighFreqClap =
          clapEnergy >= 32 && clapEnergy >= lowEnergy * 0.75;

        const riseDelta = level - prevLevelRef.current;
        prevLevelRef.current = level;

        const now = performance.now();

        // Freeze rolling noise floor during and right after any detected spike
        if (
          !pendingSpikeRef.current &&
          now >= noiseFloorFreezeUntilRef.current &&
          level < thresholdRef.current * 0.75
        ) {
          noiseFloorRef.current = noiseFloorRef.current * 0.96 + rms * 0.04;
        }

        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setPeakLevel(level);
          setNoiseFloor(noiseFloorRef.current);
        }

        if (
          !pausedForAlertRef.current &&
          now >= resumeCooldownUntilRef.current
        ) {
          // Confirm pending spike decays within ~300ms (forgiving of room echo/reverb)
          const pending = pendingSpikeRef.current;
          if (pending) {
            const elapsed = now - pending.startedAt;
            if (level <= pending.peak * 0.72) {
              pendingSpikeRef.current = null;
              noiseFloorFreezeUntilRef.current = now + NOISE_FLOOR_FREEZE_MS;
              const state = getRuntimeState(pending.triggerId);
              const nextNum = Math.min(
                pending.trigger.requiredSpikes,
                state.timestamps.filter((t) => now - t <= SOUND_WINDOW_MS).length + 1
              );
              emitFeedback(
                `${pending.trigger.unitLabel} ${nextNum}/${pending.trigger.requiredSpikes} detected`,
                true
              );
              const fired = registerMatchForTrigger(
                pending.trigger,
                state,
                pending.peak,
                now,
                pending.isPrimary
              );
              triggerHaptic(55);
              if (fired) {
                rafIdRef.current = requestAnimationFrame(tick);
                return;
              }
            } else if (elapsed > CLAP_DECAY_MAX_MS) {
              // Continuous sound (shouting / music / fan) — reject
              pendingSpikeRef.current = null;
              emitFeedback('Filtered: sustained sound');
            }
          }

          const soundList = getArmedTriggerList().filter(
            (t) => t.mode === 'impulse' || t.mode === 'sustained'
          );
          const primaryId = activeTriggerRef.current?.id || soundList[0]?.id;

          for (const trig of soundList) {
            const state = getRuntimeState(trig.id);
            const isPrimary = trig.id === primaryId;
            const windowMs = Math.max(SOUND_WINDOW_MS, trig.windowMs || SOUND_WINDOW_MS);

            if (
              state.timestamps.length > 0 &&
              now - state.timestamps[0] > windowMs
            ) {
              state.timestamps = state.timestamps.filter(
                (t) => now - t <= windowMs
              );
              if (isPrimary) {
                updateDisplayedCount(state.timestamps.length);
              }
            }

            // Balanced threshold: respects Sensitivity slider directly (0.15 Sensitive → 0.35 Balanced → 0.75 Strict)
            const baseThreshold =
              typeof trig.thresholdOverride === 'number'
                ? trig.thresholdOverride
                : thresholdRef.current;
            const effectiveThreshold = Math.min(
              0.92,
              Math.max(baseThreshold, noiseFloorRef.current * 2.2)
            );
            const debounceMs = Math.max(SOUND_DEBOUNCE_MS, Math.min(200, trig.debounceMs || SOUND_DEBOUNCE_MS));
            const isAbruptRise = riseDelta >= 0.08 || level >= effectiveThreshold * 1.1;

            if (
              !pendingSpikeRef.current &&
              level >= effectiveThreshold &&
              now - state.lastSpikeTime >= debounceMs
            ) {
              if (!isHighFreqClap) {
                emitFeedback('Filtered: low-frequency sound');
                continue;
              }
              if (!isAbruptRise) {
                continue;
              }
              // Begin forgiving short-decay verification (<300ms)
              noiseFloorFreezeUntilRef.current = now + NOISE_FLOOR_FREEZE_MS;
              pendingSpikeRef.current = {
                triggerId: trig.id,
                peak: level,
                startedAt: now,
                isPrimary,
                trigger: trig,
              };
              break;
            }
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
    startSpeechLoop,
    startWindowExpiryLoop,
    stop,
    updateDisplayedCount,
    updateSpeechCount,
  ]);

  // Auto-resume suspended AudioContext on user gesture / tab focus (common on laptops & mobile)
  useEffect(() => {
    const resumeIfSuspended = () => {
      const ctx = audioCtxRef.current;
      if (isListeningRef.current && ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') resumeIfSuspended();
    };
    window.addEventListener('pointerdown', resumeIfSuspended, { passive: true });
    window.addEventListener('touchstart', resumeIfSuspended, { passive: true });
    window.addEventListener('keydown', resumeIfSuspended, { passive: true });
    window.addEventListener('focus', resumeIfSuspended);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', resumeIfSuspended);
      window.removeEventListener('touchstart', resumeIfSuspended);
      window.removeEventListener('keydown', resumeIfSuspended);
      window.removeEventListener('focus', resumeIfSuspended);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isListening,
    micStatus,
    spikeCount,
    speechMatchCount,
    lastHeardTranscript,
    peakLevel,
    noiseFloor,
    lastFeedback,
    micError,
    waveformRef,
    start,
    stop,
    resetSpikes,
    registerScreenTap,
    setPaused,
  };
}
