import { Link2, Phone, User, X, Zap } from 'lucide-react';
import { PingSettings, PatternMode } from '../types';
import { normalizePhone } from '../utils/dispatch';

interface SettingsDrawerProps {
  isOpen: boolean;
  settings: PingSettings;
  onChange: (next: PingSettings) => void;
  onClose: () => void;
  onSimulateTrigger: () => void;
}

const PATTERN_OPTIONS: { value: PatternMode; label: string }[] = [
  { value: '3-claps', label: '3 Claps' },
  { value: '2-claps', label: '2 Claps' },
  { value: 'cough-test', label: 'Cough (Exp.)' },
];

export function thresholdToDb(value: number): string {
  const db = Math.round(20 * Math.log10(Math.max(0.01, value)));
  return `${db} dB`;
}

export default function SettingsDrawer({
  isOpen,
  settings,
  onChange,
  onClose,
  onSimulateTrigger,
}: SettingsDrawerProps) {
  if (!isOpen) return null;

  function update<K extends keyof PingSettings>(
    key: K,
    value: PingSettings[K]
  ) {
    onChange({ ...settings, [key]: value });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Calibration"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <main className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-xl bg-surface-container border-t border-x border-outline px-page-margin pt-gutter-sm pb-gutter-lg flex flex-col gap-gutter-lg">
        {/* Drawer Handle & Header */}
        <header className="flex flex-col gap-gutter-sm sticky top-0 bg-surface-container pt-1 pb-1 z-10">
          <div className="w-10 h-1 rounded-full bg-outline mx-auto" aria-hidden="true" />
          <div className="flex items-center justify-between gap-gutter-sm">
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              Settings &amp; Calibration
            </h1>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings and Calibration"
              className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-surface-container border border-outline text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Your Profile */}
        <section className="flex flex-col gap-gutter-sm" aria-label="Your profile">
          <div className="flex items-center gap-2 font-label text-label-sm text-primary uppercase">
            <User className="w-4 h-4" aria-hidden="true" />
            <span>Your Profile</span>
          </div>

          <label className="w-full flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Your Full Name
            </span>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => update('userName', e.target.value)}
              placeholder="Enter your full name"
              className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="w-full flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Your Phone Number (+91)
            </span>
            <div className="relative flex items-center">
              <Phone
                className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="tel"
                inputMode="tel"
                value={settings.userPhone}
                onChange={(e) => update('userPhone', e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[48px] pl-11 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>
            {settings.userPhone.trim() &&
              !normalizePhone(settings.userPhone).isValid && (
                <span className="font-body text-mono-sm text-error">
                  Enter a valid 10-digit number or include country code (e.g. +91).
                </span>
              )}
          </label>
        </section>

        {/* Emergency Contact Name & Phone */}
        <section className="flex flex-col gap-gutter-sm pt-2 border-t border-outline" aria-label="Emergency contact">
          <label className="w-full flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Emergency Contact Name
            </span>
            <input
              type="text"
              value={settings.contactName}
              onChange={(e) => update('contactName', e.target.value)}
              placeholder="Enter contact name"
              className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="w-full flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              Emergency Phone (+91)
            </span>
            <div className="relative flex items-center">
              <Phone
                className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="tel"
                inputMode="tel"
                value={settings.contactPhone}
                onChange={(e) => update('contactPhone', e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full min-h-[48px] pl-11 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </div>
            {settings.contactPhone.trim() &&
              !normalizePhone(settings.contactPhone).isValid && (
                <span className="font-body text-mono-sm text-error">
                  Enter a valid 10-digit number or include country code (e.g. +91).
                </span>
              )}
          </label>

          <label className="w-full flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">
              SOS Message Template
            </span>
            <textarea
              rows={2}
              value={settings.messageTemplate}
              onChange={(e) => update('messageTemplate', e.target.value)}
              className="w-full px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none resize-none"
            />
          </label>
        </section>

        {/* Pattern Selector Pills */}
        <section className="flex flex-col gap-gutter-sm" aria-label="Trigger pattern">
          <span className="font-label text-label-sm text-on-surface-variant">
            Acoustic Trigger Pattern
          </span>
          <div
            className="grid grid-cols-3 gap-gutter-sm"
            role="radiogroup"
            aria-label="Trigger pattern"
          >
            {PATTERN_OPTIONS.map((opt) => {
              const active = settings.pattern === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => update('pattern', opt.value)}
                  className={`min-h-[44px] px-gutter-sm py-gutter-sm rounded-full font-label text-label-sm transition-colors duration-state-change ease-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {settings.pattern === 'cough-test' && (
            <p className="font-body text-mono-sm text-secondary bg-secondary-container/60 border border-secondary/40 rounded-md px-3 py-2">
              Prototype sustained-spike mode — plug a Teachable Machine ML model
              into <code className="font-mono">useAudioDetector.ts</code> later.
            </p>
          )}
        </section>

        {/* Sensitivity Threshold Slider */}
        <section
          className="flex flex-col gap-gutter-sm p-gutter-md rounded-xl bg-surface-container-high border border-outline"
          aria-label="Sensitivity threshold"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <label
              htmlFor="sensitivity-slider"
              className="font-title text-title-md text-on-surface"
            >
              Sensitivity Threshold
            </label>
            <span className="font-mono text-mono-sm text-primary tabular-nums">
              {settings.threshold.toFixed(2)} ({thresholdToDb(settings.threshold)})
            </span>
          </div>
          <input
            id="sensitivity-slider"
            type="range"
            min="0.1"
            max="0.9"
            step="0.01"
            value={settings.threshold}
            onChange={(e) => update('threshold', parseFloat(e.target.value))}
            className="w-full ping-slider cursor-pointer"
          />
          <div className="flex items-center justify-between font-label text-label-sm text-on-surface-variant">
            <span>High (0.10)</span>
            <span>Strict (0.90)</span>
          </div>
        </section>

        {/* Countdown Duration Toggle (5s / 10s) */}
        <section
          className="flex items-center justify-between gap-gutter-md"
          aria-label="Countdown duration"
        >
          <span className="font-title text-title-md text-on-surface">
            Countdown Duration
          </span>
          <div
            className="inline-flex p-1 rounded-full bg-surface-container-high border border-outline"
            role="radiogroup"
            aria-label="Countdown duration"
          >
            {([5, 10] as const).map((sec) => {
              const active = settings.countdownSeconds === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => update('countdownSeconds', sec)}
                  className={`min-w-[52px] min-h-[36px] px-gutter-md rounded-full font-mono text-mono-sm tabular-nums transition-colors duration-state-change ease-state-change ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {sec}s
                </button>
              );
            })}
          </div>
        </section>

        {/* Optional Discord / Telegram Webhook URL */}
        <label className="w-full flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface-variant">
            Discord / Telegram Webhook URL (Optional)
          </span>
          <div className="relative flex items-center">
            <Link2
              className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="url"
              value={settings.webhookUrl}
              onChange={(e) => update('webhookUrl', e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full min-h-[48px] pl-11 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-sm placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>
        </label>

        {/* Audible Alarm Toggle */}
        <div className="w-full flex items-center justify-between gap-gutter-md p-gutter-md rounded-xl bg-surface-container-high border border-outline">
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-title-md text-on-surface">
              Audible Alarm
            </span>
            <span
              className="font-body text-body-md text-on-surface-variant"
              id="audible-toggle-desc"
            >
              Sound siren beep during countdown
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.alarmSoundEnabled}
            aria-describedby="audible-toggle-desc"
            onClick={() =>
              update('alarmSoundEnabled', !settings.alarmSoundEnabled)
            }
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-state-change ease-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              settings.alarmSoundEnabled ? 'bg-primary' : 'bg-outline'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 rounded-full transition-transform duration-state-change ease-state-change ${
                settings.alarmSoundEnabled
                  ? 'translate-x-6 bg-on-primary'
                  : 'translate-x-0 bg-on-surface'
              }`}
            />
          </button>
        </div>

        {/* Noisy-Room Demo Trigger */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onSimulateTrigger();
          }}
          className="w-full min-h-[52px] px-gutter-md rounded-md bg-secondary-container border border-secondary text-on-secondary-container font-label text-label-sm inline-flex items-center justify-center gap-gutter-sm transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98]"
        >
          <Zap className="w-4 h-4 text-secondary" aria-hidden="true" />
          <span>Simulate Trigger (Noisy Room Test)</span>
        </button>
      </main>
    </div>
  );
}
