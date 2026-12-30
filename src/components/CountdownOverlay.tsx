import { AlertTriangle, Volume2, VolumeX } from 'lucide-react';

interface CountdownOverlayProps {
  secondsLeft: number;
  totalSeconds: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCancel: () => void;
}

export default function CountdownOverlay({
  secondsLeft,
  totalSeconds,
  soundEnabled,
  onToggleSound,
  onCancel,
}: CountdownOverlayProps) {
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0F0505] text-white animate-pulse-border select-none"
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
    >
      {/* Top half: Warning + Circular Countdown */}
      <div className="flex-1 flex flex-col items-center justify-between px-6 pt-8 pb-6 max-w-lg w-full mx-auto">
        <div className="w-full flex items-center justify-between">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-semibold tracking-wider uppercase">
            <AlertTriangle className="w-4 h-4" />
            SOS Triggered
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium transition"
            aria-label={soundEnabled ? 'Mute alarm' : 'Unmute alarm'}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-red-300" />
                Mute
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-white/60" />
                Muted
              </>
            )}
          </button>
        </div>

        <div className="flex flex-col items-center text-center my-auto">
          <div className="relative w-52 h-52 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke="rgba(239, 68, 68, 0.22)"
                strokeWidth="12"
                fill="none"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke="#EF4444"
                strokeWidth="12"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-1000 linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-7xl font-black tabular-nums tracking-tight text-white">
                {secondsLeft}
              </span>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-red-300 mt-1">
                seconds
              </span>
            </div>
          </div>

          <p className="mt-4 text-sm sm:text-base text-red-100/85 max-w-xs">
            Sending emergency alert with your live GPS location when countdown hits zero.
          </p>
        </div>
      </div>

      {/* Lower half: Massive unmistakable cancel button */}
      <div className="px-4 pb-6 pt-2 flex flex-col items-stretch min-h-[44vh] sm:min-h-[38vh] max-w-2xl w-full mx-auto">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 w-full rounded-3xl bg-white text-[#0A0A0C] hover:bg-neutral-100 active:scale-[0.98] transition flex flex-col items-center justify-center gap-2 px-6 shadow-[0_0_50px_rgba(255,255,255,0.2)]"
        >
          <span className="text-2xl sm:text-4xl font-black tracking-tight text-center leading-tight">
            I AM SAFE — CANCEL SOS
          </span>
          <span className="text-xs sm:text-sm font-semibold uppercase tracking-widest text-neutral-600">
            Tap anywhere in this area to abort
          </span>
        </button>
      </div>
    </div>
  );
}
