import { Shield, Smartphone, Volume2, VolumeX } from 'lucide-react';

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
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, secondsLeft / totalSeconds));
  const strokeDashoffset = circumference * (1 - progress);
  const pct = Math.round(progress * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-surface text-on-surface flex justify-center overflow-y-auto"
      role="alertdialog"
      aria-modal="true"
      aria-live="assertive"
    >
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg border-4 border-error bg-error-container/40 animate-crimson-frame">
        {/* Top Status Indicators: Alarm & Vibration */}
        <header className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
          <span
            role="status"
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-error-container border border-error text-on-error-container font-label text-label-sm"
          >
            <span
              className="w-2 h-2 rounded-full bg-error animate-pulse"
              aria-hidden="true"
            />
            <span>SOS ACTIVE</span>
          </span>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={!soundEnabled}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container border border-outline font-label text-label-sm text-on-surface hover:bg-surface-container-high transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-error" aria-hidden="true" />
              ) : (
                <VolumeX
                  className="w-4 h-4 text-on-surface-variant"
                  aria-hidden="true"
                />
              )}
              <span>{soundEnabled ? 'Alarm' : 'Muted'}</span>
            </button>
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container border border-outline font-label text-label-sm text-on-surface">
              <Smartphone className="w-4 h-4 text-error" aria-hidden="true" />
              <span>Vibrate</span>
            </span>
          </div>
        </header>

        {/* Center Countdown Timer & Heading */}
        <section
          className="flex flex-col items-center justify-center gap-gutter-md my-auto text-center"
          aria-label="Emergency countdown"
        >
          <div className="relative w-48 h-48 flex items-center justify-center">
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
                strokeWidth="12"
              />
              <circle
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                className="stroke-error transition-[stroke-dashoffset] duration-150 linear"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-display text-display-lg-mobile scale-150 text-on-surface tabular-nums">
                {secondsLeft}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              Emergency alert triggered
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              {contactName.trim()
                ? `Sending alert to ${contactName.trim()} unless cancelled.`
                : 'Sending your emergency alert unless cancelled.'}
            </p>
          </div>

          {/* Linear Progress Bar */}
          <div
            className="w-full max-w-xs h-2 rounded-full bg-surface-container overflow-hidden border border-outline"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Countdown progress"
          >
            <div
              className="h-full bg-error rounded-full transition-[width] duration-150 linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </section>

        {/* Massive Cancellation Action */}
        <footer className="w-full flex flex-col gap-gutter-md pb-gutter-xs">
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[160px] px-gutter-lg py-gutter-xl rounded-xl bg-error-deep text-on-error-deep border-2 border-error flex flex-col items-center justify-center gap-gutter-sm text-center transition-transform duration-state-change ease-state-change active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-on-surface"
          >
            <Shield className="w-10 h-10" aria-hidden="true" />
            <span className="font-headline text-headline-lg-mobile">
              I AM SAFE – CANCEL SOS
            </span>
          </button>
        </footer>
      </main>
    </div>
  );
}
