import React, { useEffect, useRef } from 'react';
import { AppPhase } from '../types';

interface VisualizerProps {
  waveformRef: React.MutableRefObject<Float32Array>;
  threshold: number;
  phase: AppPhase;
  spikeCount: number;
  isListening: boolean;
}

const DISPLAY_BARS = 22;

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
      const height = Math.max(48, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const bars = waveformRef.current;
      const srcLen = bars.length;
      const gap = Math.max(4, Math.floor((width * 0.25) / DISPLAY_BARS));
      const barWidth = Math.max(4, (width - gap * (DISPLAY_BARS - 1)) / DISPLAY_BARS);
      const midY = height / 2;
      const maxHalfHeight = (height - 6) / 2;

      for (let i = 0; i < DISPLAY_BARS; i++) {
        const start = Math.floor((i * srcLen) / DISPLAY_BARS);
        const end = Math.max(start + 1, Math.floor(((i + 1) * srcLen) / DISPLAY_BARS));
        let peak = 0;
        for (let j = start; j < end; j++) {
          if (bars[j] > peak) peak = bars[j];
        }

        const value = isListening
          ? Math.min(1, peak)
          : 0.14 + 0.08 * Math.sin(i * 0.8);
        const barH = Math.max(6, value * maxHalfHeight * 2);
        const x = i * (barWidth + gap);
        const y = midY - barH / 2;
        const crosses = isListening && value >= threshold;

        if (phase === 'countdown' || phase === 'sent') {
          ctx.fillStyle = crosses ? '#EF4444' : 'rgba(239, 68, 68, 0.4)';
        } else if (!isListening) {
          ctx.fillStyle = 'rgba(154, 166, 160, 0.22)';
        } else if (crosses) {
          ctx.fillStyle = '#F59E0B';
        } else if (spikeCount > 0) {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.45 + value * 0.45).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(16, 185, 129, ${(0.38 + value * 0.6).toFixed(2)})`;
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, Math.min(barWidth / 2, 999));
        ctx.fill();
      }

      // Dashed threshold line
      const thresholdY = Math.max(
        4,
        Math.min(height - 4, midY - threshold * maxHalfHeight)
      );
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = isListening
        ? 'rgba(245, 158, 11, 0.72)'
        : 'rgba(154, 166, 160, 0.35)';
      ctx.lineWidth = 1.5;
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
    <div className="h-14 w-full px-1">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
