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
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSeconds)));
  const strokeDashoffset = circumference * (1 - progress);
  const paddedSeconds = String(Math.max(0, secondsLeft)).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full bg-[#111827]/95 backdrop-blur-md flex items-center justify-center p-6 text-white"
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
    >
      <main className="h-full max-h-[760px] w-full max-w-[420px] flex flex-col items-center justify-between py-4">
        {/* Top Bar */}
        <header className="w-full flex items-center justify-between gap-2">
          <span
            role="status"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FF3B30]/20 text-[#FF7A6B] text-[12px] font-semibold"
          >
            <span
              className="w-2 h-2 rounded-full bg-[#FF3B30] animate-ping"
              aria-hidden="true"
            />
            {stealthMode ? 'Stealth Countdown' : 'SOS Triggered'}
          </span>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute alarm' : 'Unmute alarm'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 transition-colors shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-white" aria-hidden="true" />
            ) : (
              <VolumeX className="w-5 h-5 text-white/75" aria-hidden="true" />
            )}
          </button>
        </header>

        {/* Center Heading + Circular Countdown */}
        <section className="flex flex-col items-center text-center gap-6 my-auto">
          <div>
            <h2 className="text-[28px] font-extrabold tracking-tight">
              Sending Alert
            </h2>
            <p className="text-[13.5px] text-gray-300 mt-1">
              WhatsApp &amp; SMS with live GPS location
            </p>
          </div>

          <div className="relative w-48 h-48 flex items-center justify-center">
            <svg
              className="w-full h-full -rotate-90"
              viewBox="0 0 120 120"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r={radius}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                stroke="#FF4B2B"
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-150 linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[56px] font-extrabold leading-none tabular-nums">
                {paddedSeconds}
              </span>
              <span className="text-[11px] uppercase tracking-widest text-gray-400 mt-1">
                seconds
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-[12px] text-gray-300 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-white/10">
              {stealthMode ? 'Silent Mode ON' : `Alarm ${soundEnabled ? 'ON' : 'Muted'}`}
            </span>
            {!stealthMode && (
              <span className="px-3 py-1 rounded-full bg-white/10">
                Vibration {vibrationEnabled ? 'ON' : 'OFF'}
              </span>
            )}
          </div>
        </section>

        {/* Cancel Controls */}
        <footer className="w-full flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[56px] rounded-full bg-white/15 hover:bg-white/25 active:scale-[0.98] text-white font-bold text-[15px] transition"
          >
            {cancelLocked ? 'Cancel Alert (Lock Required)' : 'I Am Safe — Cancel SOS'}
          </button>

          {showPinFallbackLink && onUsePinFallback && (
            <button
              type="button"
              onClick={onUsePinFallback}
              className="text-[12.5px] font-semibold text-gray-300 hover:text-white underline underline-offset-4 py-1"
            >
              Use 4-digit PIN instead
            </button>
          )}
        </footer>
      </main>
    </div>
  );
}
