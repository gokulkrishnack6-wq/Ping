import { Shield, Volume2, VolumeX } from 'lucide-react';

interface CountdownOverlayProps {
  secondsLeft: number;
  totalSeconds: number;
  soundEnabled: boolean;
  contactName: string;
  onToggleSound: () => void;
  onCancel: () => void;
}

export default function CountdownOverlay({
  secondsLeft,
  totalSeconds,
  soundEnabled,
  contactName,
  onToggleSound,
  onCancel,
}: CountdownOverlayProps) {
  const radius = 88;
  const circumference = 2 * Math.PI * radius; // ~552.92
  const progress = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
  const strokeDashoffset = circumference * (1 - progress);

  const recipientLabel = contactName.trim()
    ? contactName.trim()
    : 'your emergency contact';

  return (
    <div
      className="fixed inset-0 z-50 bg-surface text-on-surface flex justify-center overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
    >
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg animate-crimson-frame border-4 border-error bg-surface">
        {/* Top Alert Header & Mute Toggle */}
        <header className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
          <span
            role="status"
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full bg-error-container border border-error text-on-error-container font-label text-label-sm"
          >
            <span
              className="w-2 h-2 rounded-full bg-error animate-pulse"
              aria-hidden="true"
            />
            <span>SOS TRIGGERED</span>
          </span>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={!soundEnabled}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-full bg-surface-container border border-outline text-on-surface-variant font-label text-label-sm transition-colors duration-state-change ease-state-change hover:bg-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:outline-error"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-4 h-4 text-error" aria-hidden="true" />
                <span>Alarm Active</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                <span>Alarm Muted</span>
              </>
            )}
          </button>
        </header>

        {/* Center Large Circular Countdown Timer */}
        <section
          className="flex flex-col items-center justify-center gap-gutter-md my-auto"
          aria-label="SOS dispatch countdown"
        >
          <div className="relative w-56 h-56 flex items-center justify-center">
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
                className="stroke-error-container"
                strokeWidth="10"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                className="stroke-error transition-[stroke-dashoffset] duration-1000 linear"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-display-lg-mobile scale-150 text-on-surface tabular-nums">
                {secondsLeft}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-gutter-xs text-center">
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              Sending Emergency Alert
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Live GPS coordinates will dispatch to {recipientLabel}
            </p>
          </div>
        </section>

        {/* Massive Lower-Half Cancel Button */}
        <section
          className="w-full flex flex-col gap-gutter-md pb-gutter-xs"
          aria-label="Cancel emergency alert"
        >
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[240px] px-gutter-lg py-gutter-xl rounded-xl bg-error-deep text-on-error-deep border-2 border-error flex flex-col items-center justify-center gap-gutter-md text-center transition-transform duration-state-change ease-state-change active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-surface"
          >
            <Shield className="w-12 h-12" aria-hidden="true" />
            <span className="font-headline text-headline-lg-mobile text-balance">
              I AM SAFE — CANCEL SOS
            </span>
            <span className="font-body text-body-md text-on-error-container">
              Tap anywhere on this panel to disarm
            </span>
          </button>
        </section>
      </main>
    </div>
  );
}
