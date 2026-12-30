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
        checked
          ? 'bg-gradient-to-r from-[#1F4959] to-[#5C7C89] border border-[#B8D5DF]/40'
          : 'bg-[#011425]/65 border border-[#5C7C89]/40'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.55)]' : 'translate-x-0 bg-[#B8D5DF]/80'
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
      ? { text: 'Granted', cls: 'bg-[#1F4959]/80 border border-[#34D399]/35 text-[#34D399]' }
      : micStatus === 'denied' || micStatus === 'error'
      ? { text: 'Needed', cls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]' }
      : { text: 'Idle', cls: 'bg-[#011425]/55 border border-[#5C7C89]/40 text-[#B8D5DF]' };

  const geoBadge =
    geoStatus === 'ready'
      ? { text: 'Granted', cls: 'bg-[#1F4959]/80 border border-[#34D399]/35 text-[#34D399]' }
      : geoStatus === 'denied'
      ? { text: 'Denied', cls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]' }
      : geoStatus === 'locating'
      ? { text: 'Locating', cls: 'bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#FCD34D]' }
      : { text: 'On arm', cls: 'bg-[#011425]/55 border border-[#5C7C89]/40 text-[#B8D5DF]' };

  return (
    <div className="flex-1 min-h-0 flex flex-col ping-settings-glow">
      <header className="shrink-0 h-[56px] ping-header px-5 flex items-center justify-between">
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
              className="px-3 py-1 rounded-full border border-[#B8D5DF]/35 bg-[#011425]/35 text-[13px] font-semibold text-[#B8D5DF] hover:text-white hover:bg-[#1F4959]/70 transition-colors shrink-0"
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
          <div className="ping-contact-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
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
              className="px-3 py-1 rounded-full border border-[#B8D5DF]/35 bg-[#011425]/35 text-[13px] font-semibold text-[#B8D5DF] hover:text-white hover:bg-[#1F4959]/70 transition-colors shrink-0"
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
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#011425]/45 border border-[#B8D5DF]/15"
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
                          ? 'ping-btn-selected'
                          : 'text-[#B8D5DF]/80 hover:text-white'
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
                <span className="text-[12px] font-semibold text-[#B8D5DF] tabular-nums">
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
                style={{
                  background: `linear-gradient(to right, #FFFFFF 0%, #B8D5DF ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, rgba(92, 124, 137, 0.38) ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, rgba(92, 124, 137, 0.38) 100%)`,
                }}
                className="w-full ping-slider cursor-pointer"
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">
                Countdown duration
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#011425]/45 border border-[#B8D5DF]/15">
                {([5, 10] as const).map((sec) => {
                  const active = settings.countdownSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update('countdownSeconds', sec)}
                      className={`min-w-[44px] h-8 px-2.5 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                        active ? 'ping-btn-selected' : 'text-[#B8D5DF]/80 hover:text-white'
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
                className="w-full h-10 px-3 rounded-xl bg-[#011425]/50 border border-[#B8D5DF]/20 text-[12.5px] text-white placeholder:text-[#5C7C89] focus:bg-[#011425]/70 focus:border-[#B8D5DF] focus:outline-none"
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
            className="mt-2 w-full h-11 rounded-xl bg-gradient-to-br from-[#1F4959]/80 to-[#062B3A]/90 hover:from-[#5C7C89]/70 hover:to-[#1F4959]/90 border border-[#B8D5DF]/25 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-[0_6px_18px_rgba(1,20,37,0.4)]"
          >
            <Zap className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
            <span>Test SOS Trigger</span>
          </button>
        </section>
      </main>
    </div>
  );
}
