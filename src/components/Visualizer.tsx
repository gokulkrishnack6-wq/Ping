import React, { useEffect, useRef } from 'react';
import { AppPhase } from '../types';

interface VisualizerProps {
  waveformRef: React.MutableRefObject<Float32Array>;
  threshold: number;
  phase: AppPhase;
  spikeCount: number;
  isListening: boolean;
}

const DISPLAY_BARS = 32;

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
      const height = Math.max(36, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const bars = waveformRef.current;
      const srcLen = bars.length;
      const gap = 3;
      const barWidth = Math.max(3, (width - gap * (DISPLAY_BARS - 1)) / DISPLAY_BARS);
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
          : 0.14 + 0.08 * Math.sin(i * 0.65);
        const barH = Math.max(4, value * maxHalfHeight * 2);
        const x = i * (barWidth + gap);
        const y = midY - barH / 2;
        const crosses = isListening && value >= threshold;

        if (phase === 'countdown' || phase === 'sent') {
          ctx.fillStyle = crosses ? '#FF3B30' : 'rgba(255, 59, 48, 0.35)';
        } else if (!isListening) {
          ctx.fillStyle = 'rgba(107, 114, 128, 0.22)';
        } else if (crosses) {
          ctx.fillStyle = '#FF3B30';
        } else if (spikeCount > 0) {
          ctx.fillStyle = i % 2 === 0 ? '#FF6B35' : '#FF8E53';
        } else {
          ctx.fillStyle = i % 3 === 0 ? '#FF6B35' : 'rgba(255, 107, 53, 0.45)';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 999);
        ctx.fill();
      }

      // Dashed sensitivity threshold line
      const thresholdY = Math.max(
        4,
        Math.min(height - 4, midY - threshold * maxHalfHeight)
      );
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isListening
        ? 'rgba(255, 75, 43, 0.45)'
        : 'rgba(107, 114, 128, 0.22)';
      ctx.lineWidth = 1.25;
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
    <div className="h-11 w-full">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
