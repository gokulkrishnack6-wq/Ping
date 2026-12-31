import { useCallback, useEffect, useRef, useState } from 'react';
import { MicStatus, PatternMode } from '../types';
import { ResolvedTrigger } from '../utils/triggers';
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
  sustainedStart: number | null;
}

const DEBOUNCE_MS = 250;
const RESUME_COOLDOWN_MS = 450;
const WINDOW_MS = 2500;
const WAVEFORM_BARS = 56;

export function getRequiredSpikes(pattern: PatternMode): number {
  if (pattern === '2-claps') return 2;
  if (pattern === 'cough-test') return 1; // Experimental sustained-spike mode
  return 3;
}

function getFallbackTrigger(pattern: PatternMode): ResolvedTrigger {
  const requiredSpikes = getRequiredSpikes(pattern);
  return {
    id: pattern,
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
        ? 'Experimental sustained-spike trigger'
        : '3 sharp claps to trigger SOS',
    unitLabel: pattern === 'cough-test' ? 'COUGH' : 'CLAP',
    requiredSpikes,
    windowMs: WINDOW_MS,
    debounceMs: DEBOUNCE_MS,
    mode: pattern === 'cough-test' ? 'sustained' : 'impulse',
    sustainedMs: pattern === 'cough-test' ? 450 : undefined,
    thresholdOverride: null,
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
  const [peakLevel, setPeakLevel] = useState(0);
  const [noiseFloor, setNoiseFloor] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Mutable refs for animation loop without restarting mic stream
  const thresholdRef = useRef(threshold);
  const patternRef = useRef(pattern);
  const activeTriggerRef = useRef<ResolvedTrigger | undefined>(activeTrigger);
  const enabledTriggersRef = useRef<ResolvedTrigger[] | undefined>(enabledTriggers);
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
  onSpikeRef.current = onSpike;
  onTriggeredRef.current = onPatternTriggered;
  onPermissionRef.current = onPermissionChange;

  const updateDisplayedCount = useCallback((count: number) => {
    if (displayedCountRef.current !== count) {
      displayedCountRef.current = count;
      setSpikeCount(count);
    }
  }, []);

  const resetSpikes = useCallback(() => {
    triggerStatesRef.current.clear();
    updateDisplayedCount(0);
  }, [updateDisplayedCount]);

  const setPaused = useCallback(
    (paused: boolean) => {
      pausedForAlertRef.current = paused;
      triggerStatesRef.current.clear();
      updateDisplayedCount(0);
      if (!paused) {
        resumeCooldownUntilRef.current = performance.now() + RESUME_COOLDOWN_MS;
      }
    },
    [updateDisplayedCount]
  );

  const stop = useCallback(() => {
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
  }, [updateDisplayedCount]);

  const getRuntimeState = (id: string): TriggerRuntimeState => {
    let state = triggerStatesRef.current.get(id);
    if (!state) {
      state = { timestamps: [], lastSpikeTime: 0, sustainedStart: null };
      triggerStatesRef.current.set(id, state);
    }
    return state;
  };

  const registerSpikeForTrigger = useCallback(
    (
      trigger: ResolvedTrigger,
      state: TriggerRuntimeState,
      peak: number,
      now: number,
      isPrimaryDisplay: boolean
    ): boolean => {
      const recent = state.timestamps.filter((t) => now - t <= trigger.windowMs);
      recent.push(now);
      state.timestamps = recent;
      state.lastSpikeTime = now;

      if (isPrimaryDisplay) {
        updateDisplayedCount(recent.length);
      }
      onSpikeRef.current(recent.length, trigger.requiredSpikes, peak, trigger);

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

  const start = useCallback(async (): Promise<boolean> => {
    setMicError(null);
    stop();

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
      analyser.smoothingTimeConstant = 0.35;
      source.connect(analyser);
      analyserRef.current = analyser;

      const timeDomain = new Float32Array(analyser.fftSize);
      setIsListening(true);
      setMicStatus('listening');
      onPermissionRef.current?.('listening');

      let frameCounter = 0;

      const tick = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getFloatTimeDomainData(timeDomain);

        // Compute normalized peak & RMS directly from live mic samples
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

        // Adaptive background noise floor (tracks steady ambient noise slowly)
        if (level < thresholdRef.current * 0.9) {
          noiseFloorRef.current = noiseFloorRef.current * 0.96 + rms * 0.04;
        }

        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setPeakLevel(level);
          setNoiseFloor(noiseFloorRef.current);
        }

        const now = performance.now();

        if (!pausedForAlertRef.current && now >= resumeCooldownUntilRef.current) {
          const list =
            enabledTriggersRef.current && enabledTriggersRef.current.length > 0
              ? enabledTriggersRef.current
              : [
                  activeTriggerRef.current ||
                    getFallbackTrigger(patternRef.current),
                ];
          const primaryId = activeTriggerRef.current?.id || list[0].id;

          // Clean up removed trigger states
          const activeIds = new Set(list.map((t) => t.id));
          for (const key of triggerStatesRef.current.keys()) {
            if (!activeIds.has(key)) {
              triggerStatesRef.current.delete(key);
            }
          }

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

            const baseThreshold =
              typeof trig.thresholdOverride === 'number'
                ? trig.thresholdOverride
                : thresholdRef.current;

            const effectiveThreshold = Math.min(
              0.95,
              Math.max(baseThreshold, noiseFloorRef.current * 1.8)
            );

            if (trig.mode === 'sustained') {
              const sustainedMs = trig.sustainedMs ?? 450;
              if (level >= effectiveThreshold) {
                if (state.sustainedStart === null) {
                  state.sustainedStart = now;
                } else if (
                  now - state.sustainedStart >= sustainedMs &&
                  now - state.lastSpikeTime >= trig.debounceMs
                ) {
                  state.sustainedStart = null;
                  spikedThisFrame = true;
                  const fired = registerSpikeForTrigger(
                    trig,
                    state,
                    level,
                    now,
                    isPrimary
                  );
                  if (fired) break;
                }
              } else {
                state.sustainedStart = null;
              }
            } else if (
              level >= effectiveThreshold &&
              now - state.lastSpikeTime >= trig.debounceMs
            ) {
              spikedThisFrame = true;
              const fired = registerSpikeForTrigger(
                trig,
                state,
                level,
                now,
                isPrimary
              );
              if (fired) break;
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
  }, [registerSpikeForTrigger, stop, updateDisplayedCount]);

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
