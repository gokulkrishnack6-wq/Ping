import { useCallback, useEffect, useRef, useState } from 'react';
import { Info, MapPin, Mic, MicOff, Settings } from 'lucide-react';
import ActivityLog from './components/ActivityLog';
import CountdownOverlay from './components/CountdownOverlay';
import SettingsDrawer, { thresholdToDb } from './components/SettingsDrawer';
import SosSentScreen from './components/SosSentScreen';
import Visualizer from './components/Visualizer';
import { getRequiredSpikes, useAudioDetector } from './hooks/useAudioDetector';
import { useGeolocation } from './hooks/useGeolocation';
import { useWakeLock } from './hooks/useWakeLock';
import {
  ActivityLogEntry,
  AppPhase,
  DispatchState,
  PingSettings,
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
  const [settings, setSettings] = useState<PingSettings>(() =>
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

  const updateSettings = useCallback((next: PingSettings) => {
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
    appendLog('SOS dispatched & ready', 'red');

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
    [
      appendLog,
      clearCountdownTimer,
      settings.alarmSoundEnabled,
      settings.countdownSeconds,
      triggerSosDispatch,
    ]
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

  useEffect(() => {
    if (phase === 'countdown') {
      startAlarm(settings.alarmSoundEnabled);
    }
  }, [phase, settings.alarmSoundEnabled]);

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
      appendLog('Monitor disarmed', 'neutral');
      return;
    }

    const ok = await audio.start();
    if (ok) {
      await wakeLock.requestWakeLock();
      geo.requestOnce();
      setPhase('armed');
      appendLog(
        wakeLock.isSupported
          ? 'Armed Ping monitor (Wake Lock requested)'
          : 'Armed Ping monitor',
        'emerald'
      );
    } else {
      appendLog('Microphone permission failed', 'red');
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
        appendLog('Re-armed Ping monitor', 'emerald');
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
  const isAmber = phase === 'armed' && audio.spikeCount > 0;
  const listeningSubtext =
    settings.pattern === '2-claps'
      ? 'Listening for 2 sharp claps'
      : settings.pattern === 'cough-test'
      ? 'Listening for sustained spike (ML hook)'
      : 'Listening for 3 sharp claps';

  const statusText =
    phase === 'idle'
      ? 'Tap microphone or button below to arm Ping'
      : listeningSubtext;

  return (
    <div className="min-h-screen w-full bg-surface text-on-surface flex flex-col">
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-md">
        {/* Top Status Header */}
        <header className="flex flex-col items-center gap-gutter-sm pt-gutter-xs relative">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setTooltipOpen((v) => !v)}
              role="status"
              className={`inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full border font-label text-label-sm transition-colors duration-state-change ease-state-change ${
                isAmber
                  ? 'bg-secondary-container border-secondary text-on-secondary-container'
                  : phase === 'armed'
                  ? 'bg-primary-container border-primary text-on-primary-container'
                  : 'bg-surface-container border-outline text-on-surface-variant'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isAmber
                    ? 'bg-secondary animate-pulse'
                    : phase === 'armed'
                    ? 'bg-primary animate-pulse'
                    : 'bg-on-surface-variant'
                }`}
                aria-hidden="true"
              />
              <span>
                {isAmber
                  ? 'Sound Spike Detected'
                  : 'Open-Screen Active Monitor'}
              </span>
              <Info className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
            </button>
          </div>

          {tooltipOpen && (
            <div className="absolute top-12 z-30 w-full max-w-xs p-3 rounded-md bg-surface-container-high border border-outline font-body text-mono-sm text-on-surface-variant text-center shadow-2xl">
              <span className="font-semibold text-on-surface">Ping</span> keeps
              your screen awake using the Wake Lock API while armed. Keep this
              tab open so mic monitoring stays active.
              {wakeLock.isSupported
                ? wakeLock.isActive
                  ? ' (Wake Lock active)'
                  : ' (Ready)'
                : ' (Unsupported on this browser)'}
            </div>
          )}

          <div className="flex items-center gap-2 font-body text-body-md text-on-surface-variant text-center">
            <span>{statusText}</span>
          </div>

          {/* Compact GPS Status Pill */}
          <div className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-on-surface-variant">
            <MapPin
              className={`w-3.5 h-3.5 ${
                geo.status === 'ready'
                  ? 'text-primary'
                  : geo.status === 'denied'
                  ? 'text-error'
                  : 'text-on-surface-variant'
              }`}
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {geo.location
                ? `GPS ±${Math.round(geo.location.accuracy)}m`
                : geo.status === 'locating'
                ? 'Acquiring GPS…'
                : geo.status === 'denied'
                ? 'GPS denied'
                : 'GPS ready on arm'}
            </span>
          </div>
        </header>

        {/* Center Pulsing Ring + Mic + Live Waveform + Clap Dots */}
        <section
          className="flex flex-col items-center justify-center gap-gutter-lg my-auto"
          aria-label="Ping acoustic monitor"
        >
          {/* Pulsing Ring */}
          <div className="relative flex items-center justify-center w-52 h-52">
            {phase === 'armed' && (
              <>
                <span
                  className={`absolute inset-0 rounded-full border animate-ring-outer ${
                    isAmber
                      ? 'border-secondary bg-amber-glow/25'
                      : 'border-primary bg-emerald-glow/20'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`absolute inset-4 rounded-full border animate-ring-inner ${
                    isAmber
                      ? 'border-secondary bg-amber-glow/35'
                      : 'border-primary bg-emerald-glow/30'
                  }`}
                  aria-hidden="true"
                />
              </>
            )}

            <button
              type="button"
              onClick={handleToggleArm}
              aria-label={
                phase === 'armed'
                  ? 'Disarm Ping microphone monitor'
                  : 'Arm Ping microphone monitor'
              }
              className={`relative z-10 w-32 h-32 rounded-full border-2 flex flex-col items-center justify-center gap-1 transition-all duration-state-change ease-state-change active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 ${
                phase === 'armed'
                  ? isAmber
                    ? 'bg-secondary-container border-secondary text-secondary focus-visible:outline-secondary'
                    : 'bg-primary-container border-primary text-primary focus-visible:outline-primary'
                  : 'bg-surface-container border-outline text-on-surface-variant hover:border-primary/60 focus-visible:outline-primary'
              }`}
            >
              {phase === 'armed' ? (
                <Mic className="w-12 h-12" aria-hidden="true" />
              ) : (
                <MicOff className="w-11 h-11" aria-hidden="true" />
              )}
              <span className="font-mono text-[10px] tracking-widest uppercase">
                Ping
              </span>
            </button>
          </div>

          {/* Live Mic Error */}
          {audio.micError && (
            <div className="w-full rounded-md bg-error-container border border-error px-gutter-md py-gutter-sm font-body text-mono-sm text-on-error-container text-center">
              {audio.micError}
            </div>
          )}

          {/* Live Horizontal Audio Waveform Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface-variant">
                LIVE AUDIO INPUT
              </span>
              <span className="font-mono text-mono-sm text-secondary tabular-nums">
                THRESHOLD {thresholdToDb(settings.threshold)}
              </span>
            </header>

            <Visualizer
              waveformRef={audio.waveformRef}
              threshold={settings.threshold}
              phase={phase}
              spikeCount={audio.spikeCount}
              isListening={audio.isListening}
            />

            <div className="flex items-center justify-between font-mono text-mono-sm text-on-surface-variant pt-0.5 tabular-nums">
              <span>PEAK {audio.peakLevel.toFixed(2)}</span>
              <span>SENS {settings.threshold.toFixed(2)}</span>
            </div>
          </article>

          {/* Large Clap-Indicator Dots */}
          <div
            className="w-full flex flex-col items-center gap-gutter-sm"
            role="group"
            aria-label="Clap detection progress"
          >
            <div className="flex items-center justify-center gap-gutter-lg">
              {Array.from({ length: requiredSpikes }).map((_, idx) => {
                const active = idx < audio.spikeCount;
                return (
                  <span
                    key={idx}
                    className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all duration-state-change ease-state-change ${
                      active
                        ? 'bg-secondary border-secondary text-on-secondary scale-105'
                        : 'bg-surface-container border-outline'
                    }`}
                    aria-label={
                      active
                        ? `Spike ${idx + 1} detected`
                        : `Spike ${idx + 1} waiting`
                    }
                  >
                    {active && (
                      <span
                        className="w-3 h-3 rounded-full bg-on-secondary"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                );
              })}
            </div>

            <span
              className={`font-mono text-mono-sm tabular-nums ${
                audio.spikeCount > 0 ? 'text-secondary' : 'text-on-surface-variant'
              }`}
            >
              {audio.spikeCount} OF {requiredSpikes}{' '}
              {settings.pattern === 'cough-test'
                ? 'SPIKE DETECTED'
                : 'CLAPS DETECTED'}
            </span>
          </div>
        </section>

        {/* Bottom Controls + Collapsible Activity Log */}
        <div className="w-full flex flex-col gap-gutter-sm pt-gutter-xs">
          <footer className="w-full flex items-center gap-gutter-md">
            <button
              type="button"
              onClick={handleToggleArm}
              className={`flex-1 inline-flex items-center justify-center min-h-[64px] px-gutter-lg py-gutter-md rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
                phase === 'armed'
                  ? 'bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high focus-visible:outline-on-surface'
                  : 'bg-primary text-on-primary hover:opacity-90 focus-visible:outline-primary'
              }`}
            >
              <span>{phase === 'armed' ? 'DISARM' : 'ARM LISTENER'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings and Calibration"
              className="inline-flex items-center justify-center w-16 h-16 shrink-0 rounded-md bg-surface-container border border-outline text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container-high active:scale-[0.96] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-surface"
            >
              <Settings className="w-6 h-6" aria-hidden="true" />
            </button>
          </footer>

          <ActivityLog
            entries={logEntries}
            isOpen={logOpen}
            onToggle={() => setLogOpen((v) => !v)}
            onClear={() => setLogEntries([])}
          />
        </div>
      </main>

      {/* Settings & Calibration Bottom-Sheet Drawer */}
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
          contactName={settings.contactName}
          onToggleSound={() =>
            updateSettings({
              ...settings,
              alarmSoundEnabled: !settings.alarmSoundEnabled,
            })
          }
          onCancel={handleCancelCountdown}
        />
      )}

      {/* SOS Dispatched Confirmation Screen */}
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
