import { useCallback, useEffect, useRef, useState } from 'react';
import { MicStatus, PatternMode } from '../types';
import { triggerHaptic } from '../utils/alarm';

interface UseAudioDetectorOptions {
  threshold: number; // 0.1 - 0.9 normalized peak
  pattern: PatternMode;
  onSpike: (count: number, required: number, peak: number) => void;
  onPatternTriggered: (pattern: PatternMode) => void;
  onPermissionChange?: (status: MicStatus, detail?: string) => void;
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

export function useAudioDetector({
  threshold,
  pattern,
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
  const onSpikeRef = useRef(onSpike);
  const onTriggeredRef = useRef(onPatternTriggered);
  const onPermissionRef = useRef(onPermissionChange);
  const spikeTimestampsRef = useRef<number[]>([]);
  const lastSpikeTimeRef = useRef(0);
  const resumeCooldownUntilRef = useRef(0);
  const noiseFloorRef = useRef(0.02);
  const sustainedStartRef = useRef<number | null>(null);
  const waveformRef = useRef<Float32Array>(new Float32Array(WAVEFORM_BARS));
  const pausedForAlertRef = useRef(false);

  thresholdRef.current = threshold;
  patternRef.current = pattern;
  onSpikeRef.current = onSpike;
  onTriggeredRef.current = onPatternTriggered;
  onPermissionRef.current = onPermissionChange;

  const resetSpikes = useCallback(() => {
    spikeTimestampsRef.current = [];
    sustainedStartRef.current = null;
    setSpikeCount(0);
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    pausedForAlertRef.current = paused;
    spikeTimestampsRef.current = [];
    sustainedStartRef.current = null;
    setSpikeCount(0);
    if (!paused) {
      resumeCooldownUntilRef.current = performance.now() + RESUME_COOLDOWN_MS;
    }
  }, []);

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
    spikeTimestampsRef.current = [];
    sustainedStartRef.current = null;
    pausedForAlertRef.current = false;
    noiseFloorRef.current = 0.02;
    setIsListening(false);
    setMicStatus('idle');
    setSpikeCount(0);
    setPeakLevel(0);
    setNoiseFloor(0);
  }, []);

  const registerValidSpike = useCallback((peak: number) => {
    const now = performance.now();
    const currentPattern = patternRef.current;
    const required = getRequiredSpikes(currentPattern);

    // Filter out spikes older than the rolling window
    const recent = spikeTimestampsRef.current.filter(
      (t) => now - t <= WINDOW_MS
    );
    recent.push(now);
    spikeTimestampsRef.current = recent;
    lastSpikeTimeRef.current = now;

    setSpikeCount(recent.length);
    triggerHaptic(55);
    onSpikeRef.current(recent.length, required, peak);

    if (recent.length >= required) {
      pausedForAlertRef.current = true;
      spikeTimestampsRef.current = [];
      setSpikeCount(required);
      onTriggeredRef.current(currentPattern);
    }
  }, []);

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
          noiseFloorRef.current =
            noiseFloorRef.current * 0.96 + rms * 0.04;
        }

        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setPeakLevel(level);
          setNoiseFloor(noiseFloorRef.current);
        }

        const now = performance.now();

        if (!pausedForAlertRef.current && now >= resumeCooldownUntilRef.current) {
          // Expire rolling window automatically
          if (
            spikeTimestampsRef.current.length > 0 &&
            now - spikeTimestampsRef.current[0] > WINDOW_MS
          ) {
            spikeTimestampsRef.current = spikeTimestampsRef.current.filter(
              (t) => now - t <= WINDOW_MS
            );
            setSpikeCount(spikeTimestampsRef.current.length);
          }

          // Effective threshold stays above user slider AND minimally above ambient noise
          const effectiveThreshold = Math.min(
            0.95,
            Math.max(thresholdRef.current, noiseFloorRef.current * 1.8)
          );

          if (patternRef.current === 'cough-test') {
            // Experimental sustained-amplitude test (NOT ML cough recognition).
            if (level >= effectiveThreshold) {
              if (sustainedStartRef.current === null) {
                sustainedStartRef.current = now;
              } else if (now - sustainedStartRef.current >= 450) {
                sustainedStartRef.current = null;
                registerValidSpike(level);
              }
            } else {
              sustainedStartRef.current = null;
            }
          } else {
            // Clap spike detection with 250ms debounce
            if (
              level >= effectiveThreshold &&
              now - lastSpikeTimeRef.current >= DEBOUNCE_MS
            ) {
              registerValidSpike(level);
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
  }, [registerValidSpike, stop]);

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
