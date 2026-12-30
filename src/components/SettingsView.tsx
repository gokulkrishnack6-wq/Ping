import { ChevronRight, Zap } from 'lucide-react';
import { GeoStatus, MicStatus, PatternMode, PingSettings } from '../types';

interface SettingsViewProps {
  settings: PingSettings;
  micStatus: MicStatus;
  geoStatus: GeoStatus;
  onChange: (next: PingSettings) => void;
  onEditProfile: () => void;
  onOpenActivity: () => void;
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

export default function SettingsView({
  settings,
  micStatus,
  geoStatus,
  onChange,
  onEditProfile,
  onOpenActivity,
  onSimulateTrigger,
}: SettingsViewProps) {
  function update<K extends keyof PingSettings>(
    key: K,
    value: PingSettings[K]
  ) {
    onChange({ ...settings, [key]: value });
  }

  const micLabel =
    micStatus === 'listening'
      ? 'Granted'
      : micStatus === 'denied'
      ? 'Denied'
      : micStatus === 'error'
      ? 'Unavailable'
      : 'Not requested';

  const geoLabel =
    geoStatus === 'ready'
      ? 'Granted'
      : geoStatus === 'denied'
      ? 'Denied'
      : geoStatus === 'locating'
      ? 'Acquiring…'
      : geoStatus === 'unavailable'
      ? 'Unavailable'
      : 'Not requested';

  return (
    <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-lg flex flex-col gap-gutter-lg">
      <header className="flex items-center justify-between">
        <h1 className="font-headline text-headline-lg-mobile text-on-surface">
          Settings &amp; Profile
        </h1>
      </header>

      {/* Section 1: My Profile */}
      <section className="flex flex-col gap-gutter-xs" aria-label="My Profile">
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          My Profile
        </h2>
        <div className="rounded-xl bg-surface-container border border-outline divide-y divide-outline">
          <div className="p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md text-on-surface truncate">
                {settings.userName.trim() || 'Not set'}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {settings.userPhone.trim() || 'Add your phone number'}
              </span>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="font-label text-label-sm text-primary hover:underline shrink-0"
            >
              Edit profile
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Emergency Contact */}
      <section
        className="flex flex-col gap-gutter-xs"
        aria-label="Emergency Contact"
      >
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          Emergency Contact
        </h2>
        <div className="rounded-xl bg-surface-container border border-outline divide-y divide-outline">
          <div className="p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md text-on-surface truncate">
                {settings.contactName.trim() || 'Not set'}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {settings.contactPhone.trim() || 'Add contact phone'}
              </span>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="font-label text-label-sm text-primary hover:underline shrink-0"
            >
              Edit contact
            </button>
          </div>
        </div>
      </section>

      {/* Section 3: Sound Detection */}
      <section
        className="flex flex-col gap-gutter-xs"
        aria-label="Sound Detection"
      >
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          Sound Detection
        </h2>
        <div className="rounded-xl bg-surface-container border border-outline divide-y divide-outline">
          <div className="p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-on-surface">
                Trigger pattern
              </span>
              <span className="font-label text-label-sm text-primary">
                {PATTERN_OPTIONS.find((o) => o.value === settings.pattern)?.label}
              </span>
            </div>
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
                    className={`min-h-[38px] px-2 rounded-full font-label text-label-sm transition-colors duration-state-change ${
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
          </div>

          <div className="p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <label
                htmlFor="settings-sensitivity"
                className="font-body text-body-md text-on-surface"
              >
                Detection sensitivity
              </label>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {settings.threshold.toFixed(2)} ({thresholdToDb(settings.threshold)})
              </span>
            </div>
            <input
              id="settings-sensitivity"
              type="range"
              min="0.1"
              max="0.9"
              step="0.01"
              value={settings.threshold}
              onChange={(e) => update('threshold', parseFloat(e.target.value))}
              className="w-full ping-slider cursor-pointer"
            />
          </div>

          <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-body-md text-on-surface">
              Countdown duration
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
                    className={`min-w-[48px] min-h-[32px] px-3 rounded-full font-mono text-mono-sm tabular-nums transition-colors duration-state-change ${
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
          </div>
        </div>
      </section>

      {/* Section 4: Alerts */}
      <section className="flex flex-col gap-gutter-xs" aria-label="Alerts">
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          Alerts
        </h2>
        <div className="rounded-xl bg-surface-container border border-outline divide-y divide-outline">
          <div className="p-gutter-md flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">Alarm</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.alarmSoundEnabled}
              aria-label="Alarm"
              onClick={() =>
                update('alarmSoundEnabled', !settings.alarmSoundEnabled)
              }
              className={`relative inline-flex h-7 w-12 items-center rounded-full p-0.5 transition-colors duration-state-change ${
                settings.alarmSoundEnabled ? 'bg-primary' : 'bg-outline'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full transition-transform duration-state-change ${
                  settings.alarmSoundEnabled
                    ? 'translate-x-5 bg-on-primary'
                    : 'translate-x-0 bg-on-surface'
                }`}
              />
            </button>
          </div>

          <div className="p-gutter-md flex flex-col gap-gutter-xs">
            <label
              htmlFor="webhook-input"
              className="font-body text-body-md text-on-surface"
            >
              Webhook URL (optional)
            </label>
            <input
              id="webhook-input"
              type="url"
              value={settings.webhookUrl}
              onChange={(e) => update('webhookUrl', e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full min-h-[44px] px-3 rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-sm placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Section 5: Privacy and Permissions */}
      <section
        className="flex flex-col gap-gutter-xs"
        aria-label="Privacy and Permissions"
      >
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          Privacy and Permissions
        </h2>
        <div className="rounded-xl bg-surface-container border border-outline divide-y divide-outline">
          <div className="p-gutter-md flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">
              Microphone permission
            </span>
            <span
              className={`font-label text-label-sm ${
                micStatus === 'listening'
                  ? 'text-primary'
                  : micStatus === 'denied' || micStatus === 'error'
                  ? 'text-error'
                  : 'text-on-surface-variant'
              }`}
            >
              {micLabel}
            </span>
          </div>
          <div className="p-gutter-md flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">
              Location permission
            </span>
            <span
              className={`font-label text-label-sm ${
                geoStatus === 'ready'
                  ? 'text-primary'
                  : geoStatus === 'denied'
                  ? 'text-error'
                  : 'text-on-surface-variant'
              }`}
            >
              {geoLabel}
            </span>
          </div>
          <div className="p-gutter-md flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">
              Privacy information
            </span>
            <span className="font-label text-label-sm text-on-surface-variant">
              On-device audio
            </span>
          </div>
        </div>
      </section>

      {/* Section 6: Activity History */}
      <section
        className="flex flex-col gap-gutter-xs"
        aria-label="Activity History"
      >
        <h2 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider px-gutter-xs">
          Activity History
        </h2>
        <button
          type="button"
          onClick={onOpenActivity}
          className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex items-center justify-between hover:bg-surface-container-high transition-colors duration-state-change"
        >
          <span className="font-body text-body-md text-on-surface">
            View recent events
          </span>
          <ChevronRight
            className="w-5 h-5 text-on-surface-variant"
            aria-hidden="true"
          />
        </button>
      </section>

      {/* Demo Test Trigger */}
      <button
        type="button"
        onClick={onSimulateTrigger}
        className="w-full min-h-[50px] px-gutter-md rounded-md bg-secondary-container border border-secondary text-on-secondary-container font-label text-label-sm inline-flex items-center justify-center gap-gutter-sm hover:opacity-90 active:scale-[0.98]"
      >
        <Zap className="w-4 h-4 text-secondary" aria-hidden="true" />
        <span>Test Trigger (Noisy Room Demo)</span>
      </button>
    </main>
  );
}
