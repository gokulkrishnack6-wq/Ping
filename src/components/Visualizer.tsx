import React, { useEffect, useRef } from 'react';
import { AppPhase } from '../types';

interface VisualizerProps {
  waveformRef: React.MutableRefObject<Float32Array>;
  threshold: number;
  phase: AppPhase;
  spikeCount: number;
  isListening: boolean;
}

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
      const width = Math.max(100, Math.floor(rect.width));
      const height = Math.max(60, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height - 10);
      ctx.lineTo(width, height - 10);
      ctx.stroke();

      // Determine bar accent color from state
      let accent = '#10B981'; // emerald armed
      let accentGlow = 'rgba(16, 185, 129, 0.28)';
      if (phase === 'countdown' || phase === 'sent') {
        accent = '#EF4444';
        accentGlow = 'rgba(239, 68, 68, 0.35)';
      } else if (spikeCount > 0) {
        accent = '#F59E0B';
        accentGlow = 'rgba(245, 158, 11, 0.32)';
      } else if (!isListening) {
        accent = 'rgba(255, 255, 255, 0.22)';
        accentGlow = 'transparent';
      }

      const drawableHeight = height - 16;
      const bars = waveformRef.current;
      const barCount = bars.length;
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        const value = isListening ? Math.min(1, bars[i]) : 0.03;
        const barH = Math.max(3, value * drawableHeight);
        const x = i * (barWidth + gap);
        const y = height - 10 - barH;

        const crosses = isListening && value >= threshold;
        ctx.fillStyle = crosses ? '#F59E0B' : accent;
        if (crosses && (phase === 'countdown' || phase === 'sent')) {
          ctx.fillStyle = '#EF4444';
        }
        if (crosses) {
          ctx.shadowColor = accentGlow;
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        const r = Math.min(2.5, barWidth / 2);
        ctx.roundRect(x, y, barWidth, barH, [r, r, 0, 0]);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Dashed horizontal threshold line
      const thresholdY = height - 10 - threshold * drawableHeight;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle =
        phase === 'countdown' || phase === 'sent'
          ? 'rgba(239, 68, 68, 0.85)'
          : 'rgba(245, 158, 11, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, thresholdY);
      ctx.lineTo(width, thresholdY);
      ctx.stroke();
      ctx.restore();

      // Threshold numeric label
      ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const label = `THRESH ${threshold.toFixed(2)}`;
      const textY = thresholdY > 18 ? thresholdY - 5 : thresholdY + 12;
      ctx.fillText(label, 6, textY);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isListening, phase, spikeCount, threshold, waveformRef]);

  return (
    <div className="relative w-full h-36 sm:h-40 rounded-xl bg-black/50 border border-white/[0.07] overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {!isListening && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="text-xs font-medium tracking-wider uppercase text-white/40 bg-black/60 px-3 py-1 rounded-full border border-white/10">
            Mic idle — tap Arm Listener
          </span>
        </div>
      )}
    </div>
  );
}
