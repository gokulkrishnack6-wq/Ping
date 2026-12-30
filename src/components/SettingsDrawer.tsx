import {
  Bell,
  Phone,
  ShieldAlert,
  Sliders,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import { EchoSOSSettings, PatternMode } from '../types';

interface SettingsDrawerProps {
  isOpen: boolean;
  settings: EchoSOSSettings;
  onChange: (next: EchoSOSSettings) => void;
  onClose: () => void;
  onSimulateTrigger: () => void;
}

const PATTERN_OPTIONS: { value: PatternMode; label: string; desc: string }[] = [
  { value: '3-claps', label: '3 Claps (Default)', desc: '3 spikes in 2.5s' },
  { value: '2-claps', label: '2 Claps', desc: '2 spikes in 2.5s' },
  {
    value: 'cough-test',
    label: 'Long Spike / Cough Test',
    desc: 'Prototype sustained-spike hook for Teachable Machine ML',
  },
];

export default function SettingsDrawer({
  isOpen,
  settings,
  onChange,
  onClose,
  onSimulateTrigger,
}: SettingsDrawerProps) {
  if (!isOpen) return null;

  function update<K extends keyof EchoSOSSettings>(
    key: K,
    value: EchoSOSSettings[K]
  ) {
    onChange({ ...settings, [key]: value });
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="EchoSOS Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-[#101014] border-l border-white/10 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold tracking-tight">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-white/10 transition"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Emergency Contact */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
              <Phone className="w-4 h-4 text-emerald-400" />
              Emergency Contact
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs text-white/60 mb-1">
                  Contact Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Amma / Roommate"
                  value={settings.contactName}
                  onChange={(e) => update('contactName', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-white/60 mb-1">
                  Phone Number (with country code)
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +919876543210"
                  value={settings.contactPhone}
                  onChange={(e) => update('contactPhone', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-white/60 mb-1">
                  SOS Message Template
                </label>
                <textarea
                  rows={2}
                  value={settings.messageTemplate}
                  onChange={(e) => update('messageTemplate', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>
            </div>
          </section>

          {/* Acoustic Detection */}
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Acoustic Trigger Pattern
            </div>

            <div className="space-y-2">
              {PATTERN_OPTIONS.map((opt) => {
                const active = settings.pattern === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('pattern', opt.value)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl border transition ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-white'
                        : 'bg-white/[0.03] border-white/10 text-white/75 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{opt.label}</div>
                    <div className="text-xs text-white/50 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Sensitivity Slider */}
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-white/60">Sensitivity Threshold</span>
                <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                  {settings.threshold.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="0.1"
                max="0.9"
                step="0.01"
                value={settings.threshold}
                onChange={(e) =>
                  update('threshold', parseFloat(e.target.value))
                }
                className="w-full sos-slider"
              />
              <div className="flex justify-between text-[11px] text-white/40 mt-1">
                <span>More sensitive (0.10)</span>
                <span>Loud claps only (0.90)</span>
              </div>
            </div>

            {/* Countdown Duration */}
            <div className="pt-2">
              <label className="block text-xs text-white/60 mb-2">
                Cancel Countdown Duration
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([5, 10] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => update('countdownSeconds', sec)}
                    className={`py-2.5 rounded-xl border text-sm font-semibold transition ${
                      settings.countdownSeconds === sec
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-white/[0.03] border-white/10 text-white/65 hover:bg-white/[0.06]'
                    }`}
                  >
                    {sec} seconds
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Alarm & Webhook */}
          <section className="space-y-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/55">
              <Bell className="w-4 h-4 text-red-400" />
              Alarm &amp; Live Dispatch
            </div>

            <label className="flex items-center justify-between px-3.5 py-3 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer">
              <div>
                <div className="text-sm font-medium">Audible Alarm Beep</div>
                <div className="text-xs text-white/45">
                  Mute for quiet demo venues
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.alarmSoundEnabled}
                onChange={(e) =>
                  update('alarmSoundEnabled', e.target.checked)
                }
                className="w-5 h-5 accent-emerald-500"
              />
            </label>

            <div>
              <label className="flex items-center gap-1.5 text-xs text-white/60 mb-1">
                <Webhook className="w-3.5 h-3.5" />
                Optional Webhook URL (Discord / Telegram / JSON)
              </label>
              <input
                type="url"
                placeholder="https://discord.com/api/webhooks/..."
                value={settings.webhookUrl}
                onChange={(e) => update('webhookUrl', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-emerald-500"
              />
              <p className="text-[11px] text-white/40 mt-1">
                Automatically POSTs JSON alert payload when countdown reaches zero.
              </p>
            </div>
          </section>

          {/* Demo Helper: Simulate Trigger */}
          <section className="pt-2 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSimulateTrigger();
              }}
              className="w-full py-3 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 transition"
            >
              <Zap className="w-4 h-4" />
              Simulate Trigger (Noisy Room Demo)
            </button>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs text-white/45">
          <span>Saved automatically in localStorage</span>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-emerald-400 hover:text-emerald-300"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
