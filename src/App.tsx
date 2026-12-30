import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Info,
  MapPin,
  Mic,
  MicOff,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import ActivityLog from './components/ActivityLog';
import CountdownOverlay from './components/CountdownOverlay';
import SettingsDrawer from './components/SettingsDrawer';
import SosSentScreen from './components/SosSentScreen';
import Visualizer from './components/Visualizer';
import { getRequiredSpikes, useAudioDetector } from './hooks/useAudioDetector';
import { useGeolocation } from './hooks/useGeolocation';
import { useWakeLock } from './hooks/useWakeLock';
import {
  ActivityLogEntry,
  AppPhase,
  DispatchState,
  EchoSOSSettings,
  LogTone,
  SosPayload,
} from './types';
import { startAlarm, stopAlarm } from './utils/alarm';
import {
  buildSmsUrl,
  buildSosPayload,
  buildWhatsAppUrl,
  sendWebhookAlert,
} from './utils/dispatch';
import { loadSettings, saveSettings } from './utils/storage';

export default function App() {
  const [settings, setSettings] = useState<EchoSOSSettings>(() =>
    loadSettings()
  );
  const [phase, setPhase] = useState<AppPhase>('idle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [logEntries, setLogEntries] = useState<ActivityLogEntry[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(
    settings.countdownSeconds
  );
  const [sentPayload, setSentPayload] = useState<SosPayload | null>(null);
  const [dispatchState, setDispatchState] = useState<DispatchState>({
    webhookStatus: 'idle',
    webhookDetail: 'Not configured',
    whatsappUrl: null,
    smsUrl: null,
  });

  const countdownTimerRef = useRef<number | null>(null);
  const phaseRef = useRef<AppPhase>(phase);
  phaseRef.current = phase;

  const appendLog = useCallback((message: string, tone: LogTone = 'neutral') => {
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogEntries((prev) => [
      { id: `${Date.now()}-${Math.random()}`, timestamp, message, tone },
      ...prev.slice(0, 39),
    ]);
  }, []);

  const updateSettings = useCallback((next: EchoSOSSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const wakeLock = useWakeLock();
  const geo = useGeolocation(phase === 'armed' || phase === 'countdown');

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const triggerSosDispatch = useCallback(async () => {
    stopAlarm();
    clearCountdownTimer();

    const payload = buildSosPayload(settings, geo.location);
    const whatsappUrl = buildWhatsAppUrl(payload);
    const smsUrl = buildSmsUrl(payload);

    setSentPayload(payload);
    setPhase('sent');
    appendLog('SOS alert triggered & ready for dispatch', 'red');

    if (settings.webhookUrl.trim()) {
      setDispatchState({
        webhookStatus: 'sending',
        webhookDetail: 'Posting alert JSON to webhook...',
        whatsappUrl,
        smsUrl,
      });
      const result = await sendWebhookAlert(settings.webhookUrl, payload);
      setDispatchState({
        webhookStatus: result.ok ? 'sent' : 'failed',
        webhookDetail: result.detail,
        whatsappUrl,
        smsUrl,
      });
      appendLog(
        result.ok
          ? `Webhook sent (${result.detail})`
          : `Webhook failed (${result.detail})`,
        result.ok ? 'emerald' : 'red'
      );
    } else {
      setDispatchState({
        webhookStatus: 'idle',
        webhookDetail: 'No webhook URL configured',
        whatsappUrl,
        smsUrl,
      });
    }
  }, [appendLog, clearCountdownTimer, geo.location, settings]);

  const startCountdown = useCallback(
    (sourceLabel: string) => {
      if (phaseRef.current === 'countdown' || phaseRef.current === 'sent') {
        return;
      }
      clearCountdownTimer();
      setPhase('countdown');
      setSecondsLeft(settings.countdownSeconds);
      startAlarm(settings.alarmSoundEnabled);
      appendLog(sourceLabel, 'red');

      let remaining = settings.countdownSeconds;
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearCountdownTimer();
          setSecondsLeft(0);
          void triggerSosDispatch();
        } else {
          setSecondsLeft(remaining);
        }
      }, 1000);
    },
    [appendLog, clearCountdownTimer, settings.alarmSoundEnabled, settings.countdownSeconds, triggerSosDispatch]
  );

  const audio = useAudioDetector({
    threshold: settings.threshold,
    pattern: settings.pattern,
    onSpike: (count, required, peak) => {
      appendLog(
        `Spike ${count}/${required} detected (peak ${peak.toFixed(2)})`,
        'amber'
      );
    },
    onPatternTriggered: () => {
      startCountdown('Trigger pattern matched — countdown started');
    },
  });

  // Update alarm audio immediately when toggled during countdown
  useEffect(() => {
    if (phase === 'countdown') {
      startAlarm(settings.alarmSoundEnabled);
    }
  }, [phase, settings.alarmSoundEnabled]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopAlarm();
      clearCountdownTimer();
    };
  }, [clearCountdownTimer]);

  const handleToggleArm = async () => {
    if (phase === 'armed') {
      audio.stop();
      await wakeLock.releaseWakeLock();
      setPhase('idle');
      appendLog('Listener disarmed', 'neutral');
      return;
    }

    const ok = await audio.start();
    if (ok) {
      await wakeLock.requestWakeLock();
      geo.requestOnce();
      setPhase('armed');
      appendLog(
        wakeLock.isSupported
          ? 'Armed listener (Wake Lock requested)'
          : 'Armed listener',
        'emerald'
      );
    } else {
      appendLog('Microphone access failed', 'red');
    }
  };

  const handleCancelCountdown = () => {
    stopAlarm();
    clearCountdownTimer();
    audio.setPaused(false);
    audio.resetSpikes();
    setPhase(audio.isListening ? 'armed' : 'idle');
    appendLog('False alarm canceled', 'emerald');
  };

  const handleResetToArmed = async () => {
    stopAlarm();
    clearCountdownTimer();
    setSentPayload(null);

    if (audio.isListening) {
      audio.setPaused(false);
      audio.resetSpikes();
      setPhase('armed');
      appendLog('Reset to armed mode', 'emerald');
    } else {
      const ok = await audio.start();
      if (ok) {
        await wakeLock.requestWakeLock();
        setPhase('armed');
        appendLog('Re-armed listener', 'emerald');
      } else {
        setPhase('idle');
      }
    }
  };

  const handleSimulateTrigger = () => {
    audio.setPaused(true);
    startCountdown('Simulated trigger (test mode)');
  };

  const requiredSpikes = getRequiredSpikes(settings.pattern);
  const patternLabel =
    settings.pattern === '2-claps'
      ? '2 sharp claps in 2.5s'
      : settings.pattern === 'cough-test'
      ? 'Long spike / cough test (ML hook)'
      : '3 sharp claps in 2.5s';

  const isAmber = phase === 'armed' && audio.spikeCount > 0;
  const accentText = isAmber
    ? 'text-amber-400'
    : phase === 'armed'
    ? 'text-emerald-400'
    : 'text-white/75';

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-white flex flex-col">
      {/* Main Container */}
      <div className="w-full max-w-md sm:max-w-lg mx-auto flex-1 flex flex-col px-4 sm:px-5 pt-4 pb-6 gap-4">
        {/* Top Bar */}
        <header className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-emerald-400" />
              </div>
              <span className="text-lg font-black tracking-tight">EchoSOS</span>
            </div>

            {/* Prototype badge + info tooltip */}
            <div className="relative inline-flex items-center">
              <button
                type="button"
                onClick={() => setTooltipOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 text-white/65 transition"
              >
                <Sun
                  className={`w-3 h-3 ${
                    wakeLock.isActive ? 'text-emerald-400' : 'text-white/40'
                  }`}
                />
                <span>Open-Screen Active Monitor (Prototype)</span>
                <Info className="w-3 h-3 text-white/40" />
              </button>

              {tooltipOpen && (
                <div className="absolute left-0 top-full mt-2 z-30 w-72 p-3 rounded-xl bg-[#18181E] border border-white/15 shadow-2xl text-xs text-white/80 leading-relaxed">
                  Keeps your screen awake while armed using the{' '}
                  <span className="font-semibold text-white">Wake Lock API</span>
                  . Keep EchoSOS open on screen so the microphone stays active.
                  {wakeLock.isSupported
                    ? wakeLock.isActive
                      ? ' (Wake Lock active)'
                      : ' (Ready to lock awake when armed)'
                    : ' (Wake Lock unsupported on this browser)'}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition shrink-0"
            aria-label="Open settings"
          >
            <Settings className="w-5 h-5 text-white/80" />
          </button>
        </header>

        {/* GPS & Status Strip */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-white/70 truncate">
            <MapPin
              className={`w-3.5 h-3.5 shrink-0 ${
                geo.status === 'ready'
                  ? 'text-emerald-400'
                  : geo.status === 'denied'
                  ? 'text-red-400'
                  : 'text-white/40'
              }`}
            />
            {geo.location ? (
              <span className="tabular-nums truncate">
                GPS ready · ±{Math.round(geo.location.accuracy)}m
              </span>
            ) : geo.status === 'locating' ? (
              <span>Acquiring GPS…</span>
            ) : geo.status === 'denied' ? (
              <span className="text-red-300">GPS permission denied</span>
            ) : (
              <span>GPS arms with listener</span>
            )}
          </div>

          <span className="text-[11px] font-medium text-white/45 shrink-0">
            {settings.countdownSeconds}s cancel window
          </span>
        </div>

        {/* Center Hero: Arm / Disarm Button */}
        <main className="flex-1 flex flex-col justify-center gap-5 py-2">
          <div className="flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              {phase === 'armed' && (
                <>
                  <span
                    className={`absolute w-52 h-52 sm:w-56 sm:h-56 rounded-full border ${
                      isAmber ? 'border-amber-400/50' : 'border-emerald-400/45'
                    } animate-calm-ring`}
                  />
                  <span
                    className={`absolute w-52 h-52 sm:w-56 sm:h-56 rounded-full border ${
                      isAmber ? 'border-amber-400/35' : 'border-emerald-400/30'
                    } animate-calm-ring`}
                    style={{ animationDelay: '1.2s' }}
                  />
                </>
              )}

              <button
                type="button"
                onClick={handleToggleArm}
                className={`relative z-10 w-48 h-48 sm:w-52 sm:h-52 rounded-full flex flex-col items-center justify-center gap-2.5 border-2 transition-all active:scale-[0.96] shadow-2xl ${
                  phase === 'armed'
                    ? isAmber
                      ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_50px_rgba(245,158,11,0.28)]'
                      : 'bg-emerald-500/12 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.25)]'
                    : 'bg-white/[0.04] border-white/20 hover:border-emerald-400/60 hover:bg-emerald-500/[0.06]'
                }`}
              >
                {phase === 'armed' ? (
                  <Mic className={`w-12 h-12 ${accentText}`} />
                ) : (
                  <MicOff className="w-12 h-12 text-white/60" />
                )}
                <span className="text-lg font-black tracking-wide uppercase">
                  {phase === 'armed' ? 'DISARM' : 'ARM LISTENER'}
                </span>
                <span className={`text-[11px] font-semibold uppercase tracking-widest ${accentText}`}>
                  {phase === 'armed'
                    ? isAmber
                      ? `SPIKE ${audio.spikeCount}/${requiredSpikes}`
                      : 'Listening'
                    : 'Tap to start'}
                </span>
              </button>
            </div>

            {/* Clap Counter Dots */}
            <div className="mt-6 flex flex-col items-center gap-2">
              <div
                className="flex items-center gap-4"
                aria-label={`${audio.spikeCount} of ${requiredSpikes} spikes detected`}
              >
                {Array.from({ length: requiredSpikes }).map((_, idx) => {
                  const active = idx < audio.spikeCount;
                  return (
                    <span
                      key={idx}
                      className={`w-5 h-5 rounded-full border-2 transition-all duration-150 ${
                        active
                          ? 'bg-amber-400 border-amber-300 scale-110 shadow-[0_0_18px_rgba(245,158,11,0.75)]'
                          : 'bg-white/[0.04] border-white/25'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-white/50 font-medium">{patternLabel}</p>
            </div>
          </div>

          {/* Live Mic Error */}
          {audio.micError && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/35 px-4 py-2.5 text-xs text-red-200 text-center">
              {audio.micError}
            </div>
          )}

          {/* Visualizer Card */}
          <div className="glass-card rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold uppercase tracking-wider text-white/60">
                Live Audio Waveform
              </span>
              <span className="font-mono text-white/55 tabular-nums">
                PEAK {audio.peakLevel.toFixed(2)}
              </span>
            </div>

            <Visualizer
              waveformRef={audio.waveformRef}
              threshold={settings.threshold}
              phase={phase}
              spikeCount={audio.spikeCount}
              isListening={audio.isListening}
            />

            {/* Quick Sensitivity Slider right under the visualizer */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-white/50">
                <span>Threshold Sensitivity</span>
                <span className="font-mono text-amber-400 font-semibold tabular-nums">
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
                  updateSettings({
                    ...settings,
                    threshold: parseFloat(e.target.value),
                  })
                }
                className="w-full sos-slider"
                aria-label="Sensitivity threshold"
              />
            </div>

            {/* Teachable Machine notice for Cough Test mode */}
            {settings.pattern === 'cough-test' && (
              <p className="text-[11px] text-amber-300/80 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2 leading-snug">
                Prototype sustained-spike mode. Plug in a Teachable Machine audio
                model inside <code className="font-mono">useAudioDetector.ts</code>{' '}
                to classify real coughs or distress sounds.
              </p>
            )}
          </div>
        </main>

        {/* Collapsible Activity Log */}
        <ActivityLog
          entries={logEntries}
          isOpen={logOpen}
          onToggle={() => setLogOpen((v) => !v)}
          onClear={() => setLogEntries([])}
        />
      </div>

      {/* Settings Drawer */}
      <SettingsDrawer
        isOpen={settingsOpen}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setSettingsOpen(false)}
        onSimulateTrigger={handleSimulateTrigger}
      />

      {/* Full-Screen False-Alarm Cancel Countdown */}
      {phase === 'countdown' && (
        <CountdownOverlay
          secondsLeft={secondsLeft}
          totalSeconds={settings.countdownSeconds}
          soundEnabled={settings.alarmSoundEnabled}
          onToggleSound={() =>
            updateSettings({
              ...settings,
              alarmSoundEnabled: !settings.alarmSoundEnabled,
            })
          }
          onCancel={handleCancelCountdown}
        />
      )}

      {/* SOS Sent Confirmation Screen */}
      {phase === 'sent' && sentPayload && (
        <SosSentScreen
          payload={sentPayload}
          dispatch={dispatchState}
          hasWebhook={Boolean(settings.webhookUrl.trim())}
          onResetToArmed={handleResetToArmed}
        />
      )}
    </div>
  );
}
