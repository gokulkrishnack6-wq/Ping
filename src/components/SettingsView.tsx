import { Zap } from 'lucide-react';
import { GeoStatus, MicStatus, PatternMode, PingSettings } from '../types';

interface SettingsViewProps {
  settings: PingSettings;
  micStatus: MicStatus;
  geoStatus: GeoStatus;
  onChange: (next: PingSettings) => void;
  onEditProfile: () => void;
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

function Toggle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
        checked ? 'bg-[#0E6F4E]' : 'bg-[#D3DDD7]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export default function SettingsView({
  settings,
  micStatus,
  geoStatus,
  onChange,
  onEditProfile,
  onSimulateTrigger,
}: SettingsViewProps) {
  function update<K extends keyof PingSettings>(
    key: K,
    value: PingSettings[K]
  ) {
    onChange({ ...settings, [key]: value });
  }

  const micBadge =
    micStatus === 'listening'
      ? { text: 'Granted', cls: 'bg-tint-soft text-[#0E6F4E]' }
      : micStatus === 'denied' || micStatus === 'error'
      ? { text: 'Needed', cls: 'bg-crimson-soft text-[#DC2626]' }
      : { text: 'Idle', cls: 'bg-[#F1F5F3] text-ink-muted' };

  const geoBadge =
    geoStatus === 'ready'
      ? { text: 'Granted', cls: 'bg-tint-soft text-[#0E6F4E]' }
      : geoStatus === 'denied'
      ? { text: 'Denied', cls: 'bg-crimson-soft text-[#DC2626]' }
      : geoStatus === 'locating'
      ? { text: 'Locating', cls: 'bg-[#FEF3C7] text-[#92400E]' }
      : { text: 'On arm', cls: 'bg-[#F1F5F3] text-ink-muted' };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="shrink-0 h-[56px] bg-surface border-b border-border px-5 flex items-center justify-between">
        <h1 className="text-[18px] font-bold tracking-tight text-ink">
          Settings
        </h1>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col gap-3.5">
        {/* My Profile */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            My Profile
          </h2>
          <div className="safety-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">
                {settings.userName.trim() || 'Not set'}
              </div>
              <div className="text-[12.5px] text-ink-muted tabular-nums">
                {settings.userPhone.trim() || 'No phone number'}
              </div>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="text-[13px] font-semibold text-[#0E6F4E] hover:underline shrink-0"
            >
              Edit
            </button>
          </div>
        </section>

        {/* Emergency Contact */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Emergency Contact
          </h2>
          <div className="safety-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">
                {settings.contactName.trim() || 'Not set'}
              </div>
              <div className="text-[12.5px] text-ink-muted tabular-nums">
                {settings.contactPhone.trim() || 'No phone number'}
              </div>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="text-[13px] font-semibold text-[#0E6F4E] hover:underline shrink-0"
            >
              Edit
            </button>
          </div>
        </section>

        {/* Sound Detection */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Sound Detection
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="p-3.5 flex flex-col gap-2">
              <span className="text-[13px] font-medium text-ink">
                Trigger pattern
              </span>
              <div
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-canvas border border-border"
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
                      className={`h-9 rounded-lg text-[12px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#0E6F4E] text-white'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="settings-sensitivity" className="font-medium text-ink">
                  Sensitivity
                </label>
                <span className="text-[12px] font-semibold text-[#0E6F4E] tabular-nums">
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
                onChange={(e) =>
                  update('threshold', parseFloat(e.target.value))
                }
                className="w-full ping-slider cursor-pointer"
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">
                Countdown duration
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-canvas border border-border">
                {([5, 10] as const).map((sec) => {
                  const active = settings.countdownSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update('countdownSeconds', sec)}
                      className={`min-w-[44px] h-8 px-2.5 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                        active ? 'bg-[#0E6F4E] text-white' : 'text-ink-muted'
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

        {/* Alerts */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Alerts
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Audible Alarm
              </span>
              <Toggle
                checked={settings.alarmSoundEnabled}
                label="Audible Alarm"
                onToggle={() =>
                  update('alarmSoundEnabled', !settings.alarmSoundEnabled)
                }
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Vibration
              </span>
              <Toggle
                checked={settings.vibrationEnabled}
                label="Vibration"
                onToggle={() =>
                  update('vibrationEnabled', !settings.vibrationEnabled)
                }
              />
            </div>

            <div className="p-3.5 flex flex-col gap-1.5">
              <label
                htmlFor="webhook-input"
                className="text-[13px] font-medium text-ink"
              >
                Webhook URL (optional)
              </label>
              <input
                id="webhook-input"
                type="url"
                value={settings.webhookUrl}
                onChange={(e) => update('webhookUrl', e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full h-10 px-3 rounded-xl bg-canvas border border-border text-[12.5px] text-ink placeholder:text-ink-subtle/60 focus:bg-white focus:border-[#0E6F4E] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Permissions & Test Trigger */}
        <section className="flex flex-col gap-1.5 pb-2">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Permissions
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Microphone
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${micBadge.cls}`}
              >
                {micBadge.text}
              </span>
            </div>
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Location
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${geoBadge.cls}`}
              >
                {geoBadge.text}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSimulateTrigger}
            className="mt-2 w-full h-11 rounded-xl bg-surface hover:bg-tint-soft border border-border text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Zap className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
            <span>Test SOS Trigger</span>
          </button>
        </section>
      </main>
    </div>
  );
}
