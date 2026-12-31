import { Volume2, VolumeX } from 'lucide-react';

interface CountdownOverlayProps {
  secondsLeft: number;
  totalSeconds: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  stealthMode: boolean;
  cancelLocked: boolean;
  showPinFallbackLink: boolean;
  onToggleSound: () => void;
  onCancel: () => void;
  onUsePinFallback?: () => void;
}

export default function CountdownOverlay({
  secondsLeft,
  totalSeconds,
  soundEnabled,
  vibrationEnabled,
  stealthMode,
  cancelLocked,
  showPinFallbackLink,
  onToggleSound,
  onCancel,
  onUsePinFallback,
}: CountdownOverlayProps) {
  const radius = 90;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
  const strokeDashoffset = circumference * (1 - progress);
  const paddedSeconds = String(Math.max(0, secondsLeft)).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-sos-overlay flex items-center justify-center"
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
    >
      <main className="h-full w-full max-w-[420px] mx-auto px-5 py-6 flex flex-col justify-between text-sand-beige sm:border-x sm:border-error/45">
        {/* Top Bar: Alert Pill + Mute Toggle */}
        <header className="flex items-center justify-between gap-2 shrink-0">
          <span
            role="status"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-error-container border border-error/65 text-[11px] font-bold tracking-[0.06em] uppercase text-on-error-container"
          >
            <span
              className="w-2 h-2 rounded-full bg-error animate-pulse"
              aria-hidden="true"
            />
            EMERGENCY ALERT TRIGGERED
          </span>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute alarm' : 'Unmute alarm'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-error-container/70 hover:bg-error-container border border-error/40 transition-colors shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-white" aria-hidden="true" />
            ) : (
              <VolumeX className="w-5 h-5 text-white/80" aria-hidden="true" />
            )}
          </button>
        </header>

        {/* Center Circular Countdown */}
        <section className="flex flex-col items-center text-center gap-5 my-auto">
          <div className="relative w-52 h-52 flex items-center justify-center rounded-full border-4 border-error/30 bg-error-container/40">
            <svg
              className="w-full h-full -rotate-90"
              viewBox="0 0 200 200"
              aria-hidden="true"
            >
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke="rgba(239,68,68,0.22)"
                strokeWidth="6"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke="#EF4444"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-150 linear"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-display text-[76px] leading-none font-extrabold tracking-tight text-white tabular-nums">
                {paddedSeconds}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 max-w-[280px]">
            <p className="text-[16px] font-semibold leading-snug text-white">
              Sending your emergency alert unless cancelled.
            </p>
            <p className="text-[12px] font-medium text-on-error-container/90">
              {stealthMode
                ? 'Stealth Countdown ON · Sound & Vibration suppressed'
                : `Alarm ${soundEnabled ? 'ON' : 'MUTED'} · Vibration ${
                    vibrationEnabled ? 'ON' : 'OFF'
                  }`}
            </p>
          </div>
        </section>

        {/* Massive White Cancel Button */}
        <footer className="shrink-0 pb-1 flex flex-col gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[76px] px-5 rounded-2xl ping-sos-cancel-btn active:scale-[0.98] transition-all text-[18px] font-extrabold tracking-wide"
          >
            {cancelLocked ? 'UNLOCK TO CANCEL SOS' : 'I AM SAFE — CANCEL SOS'}
          </button>

          {showPinFallbackLink && onUsePinFallback && (
            <button
              type="button"
              onClick={onUsePinFallback}
              className="text-[12.5px] font-semibold text-white/85 hover:text-white underline underline-offset-4 py-1"
            >
              Use 4-digit PIN instead
            </button>
          )}
        </footer>
      </main>
    </div>
  );
}
