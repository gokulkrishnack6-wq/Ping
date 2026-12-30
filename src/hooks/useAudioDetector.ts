import { useCallback, useEffect, useRef, useState } from 'react';
import { PatternMode } from '../types';
import { triggerHaptic } from '../utils/alarm';

interface UseAudioDetectorOptions {
  threshold: number; // 0.1 - 0.9 normalized peak
  pattern: PatternMode;
  onSpike: (count: number, required: number, peak: number) => void;
  onPatternTriggered: () => void;
}

const DEBOUNCE_MS = 250;
const WINDOW_MS = 2500;
const WAVEFORM_BARS = 56;

export function getRequiredSpikes(pattern: PatternMode): number {
  if (pattern === '2-claps') return 2;
  if (pattern === 'cough-test') return 1; // Placeholder: sustained spike mode
  return 3;
}

export function useAudioDetector({
  threshold,
  pattern,
  onSpike,
  onPatternTriggered,
}: UseAudioDetectorOptions) {
  const [isListening, setIsListening] = useState(false);
  const [spikeCount, setSpikeCount] = useState(0);
  const [peakLevel, setPeakLevel] = useState(0);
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
  const spikeTimestampsRef = useRef<number[]>([]);
  const lastSpikeTimeRef = useRef(0);
  const sustainedStartRef = useRef<number | null>(null);
  const waveformRef = useRef<Float32Array>(new Float32Array(WAVEFORM_BARS));
  const pausedForAlertRef = useRef(false);

  thresholdRef.current = threshold;
  patternRef.current = pattern;
  onSpikeRef.current = onSpike;
  onTriggeredRef.current = onPatternTriggered;

  const resetSpikes = useCallback(() => {
    spikeTimestampsRef.current = [];
    sustainedStartRef.current = null;
    setSpikeCount(0);
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    pausedForAlertRef.current = paused;
    if (paused) {
      spikeTimestampsRef.current = [];
      sustainedStartRef.current = null;
      setSpikeCount(0);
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
    setIsListening(false);
    setSpikeCount(0);
    setPeakLevel(0);
  }, []);

  const registerValidSpike = useCallback((peak: number) => {
    const now = performance.now();
    const required = getRequiredSpikes(patternRef.current);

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
      onTriggeredRef.current();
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
      setMicError('Microphone API is unavailable. Open over HTTPS or localhost.');
      return false;
    }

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

      let frameCounter = 0;

      const tick = () => {
        if (!analyserRef.current) return;

        analyserRef.current.getFloatTimeDomainData(timeDomain);

        // Compute normalized peak & RMS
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
          // Smooth visual decay so bars look responsive & readable
          const prev = waveformRef.current[b];
          waveformRef.current[b] = barPeak > prev ? barPeak : prev * 0.82;
        }

        const rms = Math.sqrt(sumSq / timeDomain.length);
        // Combine peak and boosted RMS so claps clearly stand out
        const level = Math.min(1, Math.max(maxAbs, rms * 1.4));

        // Update React peak readout at ~15fps to avoid excessive re-renders
        frameCounter += 1;
        if (frameCounter % 4 === 0) {
          setPeakLevel(level);
        }

        const now = performance.now();

        if (!pausedForAlertRef.current) {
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

          const activeThreshold = thresholdRef.current;

          if (patternRef.current === 'cough-test') {
            // Placeholder heuristic for sustained spike / cough test.
            // A Teachable Machine audio classifier can replace this block directly.
            if (level >= activeThreshold) {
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
              level >= activeThreshold &&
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
      const msg =
        err instanceof Error
          ? err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Please allow mic access and retry.'
            : err.message
          : 'Could not access microphone.';
      setMicError(msg);
      stop();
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
    spikeCount,
    peakLevel,
    micError,
    waveformRef,
    start,
    stop,
    resetSpikes,
    setPaused,
  };
}
