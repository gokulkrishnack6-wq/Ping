import React, { useEffect, useRef } from 'react';
import { AppPhase } from '../types';

interface VisualizerProps {
  waveformRef: React.MutableRefObject<Float32Array>;
  threshold: number;
  phase: AppPhase;
  spikeCount: number;
  isListening: boolean;
}

const DISPLAY_BARS = 28;

export default function Visualizer({
  waveformRef,
  threshold,
  phase,
  spikeCount,
  isListening,
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(120, Math.floor(rect.width));
      const height = Math.max(64, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const bars = waveformRef.current;
      const srcLen = bars.length;
      const gap = Math.max(3, Math.floor((width * 0.22) / DISPLAY_BARS));
      const barWidth = Math.max(4, (width - gap * (DISPLAY_BARS - 1)) / DISPLAY_BARS);
      const midY = height / 2;
      const maxHalfHeight = (height - 8) / 2;

      // Downsample live waveform buffer to Stitch-style bold pill bars
      for (let i = 0; i < DISPLAY_BARS; i++) {
        const start = Math.floor((i * srcLen) / DISPLAY_BARS);
        const end = Math.max(start + 1, Math.floor(((i + 1) * srcLen) / DISPLAY_BARS));
        let peak = 0;
        for (let j = start; j < end; j++) {
          if (bars[j] > peak) peak = bars[j];
        }

        const value = isListening ? Math.min(1, peak) : 0.08 + 0.04 * Math.sin(i * 0.7);
        const barH = Math.max(8, value * maxHalfHeight * 2);
        const x = i * (barWidth + gap);
        const y = midY - barH / 2;

        const crosses = isListening && value >= threshold;

        if (phase === 'countdown' || phase === 'sent') {
          ctx.fillStyle = crosses ? '#EF4444' : 'rgba(239, 68, 68, 0.45)';
        } else if (!isListening) {
          ctx.fillStyle = 'rgba(172, 170, 176, 0.25)';
        } else if (crosses) {
          ctx.fillStyle = '#F59E0B';
        } else if (spikeCount > 0) {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.45 + value * 0.4).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.38 + value * 0.55).toFixed(2)})`;
        }

        ctx.beginPath();
        const radius = Math.min(barWidth / 2, 999);
        ctx.roundRect(x, y, barWidth, barH, radius);
        ctx.fill();
      }

      // Dashed horizontal sensitivity threshold line (matches Stitch top-aligned threshold guide)
      const thresholdY = Math.max(
        6,
        Math.min(height - 6, midY - threshold * maxHalfHeight)
      );
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle =
        phase === 'countdown' || phase === 'sent'
          ? 'rgba(239, 68, 68, 0.85)'
          : 'rgba(245, 158, 11, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, thresholdY);
      ctx.lineTo(width, thresholdY);
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isListening, phase, spikeCount, threshold, waveformRef]);

  return (
    <div className="relative h-20 w-full px-1">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {!isListening && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-mono-sm text-on-surface-variant bg-surface-container/90 px-3 py-1 rounded-full border border-outline">
            MIC IDLE
          </span>
        </div>
      )}
    </div>
  );
}
