import { useCallback, useEffect, useRef, useState } from 'react';
import { Info, MapPin, Mic, MicOff, Settings, Sun } from 'lucide-react';
import ActivityLog from './components/ActivityLog';
import CountdownOverlay from './components/CountdownOverlay';
import OnboardingScreen from './components/OnboardingScreen';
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
  LogTone,
  MicStatus,
  PingSettings,
  SosPayload,
} from './types';
import { startAlarm, stopAlarm } from './utils/alarm';
import {
  buildSmsUrl,
  buildSosPayload,
  buildWhatsAppUrl,
  createSosEventId,
  dispatchViaBackend,
  sendWebhookAlert,
} from './utils/dispatch';
import {
  clearActivityLogStorage,
  loadActivityLog,
  loadSettings,
  saveActivityLog,
  saveSettings,
  shouldShowOnboarding,
} from './utils/storage';

export default function App() {
  const [settings, setSettings] = useState<PingSettings>(() =>
    loadSettings()
  );
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(() =>
    shouldShowOnboarding(loadSettings())
  );
  const [phase, setPhase] = useState<AppPhase>('idle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const [logEntries, setLogEntries] = useState<ActivityLogEntry[]>(() =>
    loadActivityLog()
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(
    settings.countdownSeconds
  );
  const [sentPayload, setSentPayload] = useState<SosPayload | null>(null);
  const [dispatchState, setDispatchState] = useState<DispatchState>({
    whatsapp: { status: 'pending', detail: 'Waiting for SOS trigger' },
    sms: { status: 'pending', detail: 'Waiting for SOS trigger' },
    webhookStatus: 'idle',
    webhookDetail: 'Not configured',
    whatsappUrl: null,
    smsUrl: null,
    gpsFetching: false,
    dispatchedAt: null,
    duplicatePrevented: false,
  });

  const countdownTimerRef = useRef<number | null>(null);
  const countdownEndAtRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const dispatchLockRef = useRef(false);
  const phaseRef = useRef<AppPhase>(phase);
  const bootedRef = useRef(false);
  phaseRef.current = phase;

  const appendLog = useCallback((message: string, tone: LogTone = 'neutral') => {
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogEntries((prev) => {
      const next = [
        { id: `${Date.now()}-${Math.random()}`, timestamp, message, tone },
        ...prev.slice(0, 49),
      ];
      saveActivityLog(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    appendLog('Application initialized', 'neutral');
  }, [appendLog]);

  const updateSettings = useCallback((next: PingSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const wakeLock = useWakeLock();
  const geo = useGeolocation(phase === 'armed' || phase === 'countdown', {
    onFix: (loc) => {
      appendLog(
        `GPS location retrieved (±${Math.round(loc.accuracy)}m)`,
        'emerald'
      );
    },
    onError: (reason) => {
      appendLog(`GPS retrieval failed: ${reason}`, 'amber');
    },
  });

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    countdownEndAtRef.current = null;
  }, []);

  const triggerSosDispatch = useCallback(async () => {
    // Hard guard against race conditions / duplicate dispatches after cancel
    if (cancelledRef.current || dispatchLockRef.current) {
      return;
    }
    dispatchLockRef.current = true;

    stopAlarm();
    clearCountdownTimer();

    const eventId = createSosEventId();

    // Show SOS screen immediately with best known GPS so UI never hangs
    const initialPayload = buildSosPayload(settings, geo.location, eventId);
    const initialWa = buildWhatsAppUrl(initialPayload);
    const initialSms = buildSmsUrl(initialPayload);

    setSentPayload(initialPayload);
    setPhase('sent');
    setDispatchState({
      whatsapp: { status: 'pending', detail: 'Preparing automatic dispatch…' },
      sms: { status: 'pending', detail: 'Preparing automatic dispatch…' },
      webhookStatus: settings.webhookUrl.trim() ? 'sending' : 'idle',
      webhookDetail: settings.webhookUrl.trim()
        ? 'Waiting for GPS fix...'
        : 'No webhook URL configured',
      whatsappUrl: initialWa,
      smsUrl: initialSms,
      gpsFetching: !geo.location,
      dispatchedAt: null,
      duplicatePrevented: false,
    });
    appendLog(`SOS dispatch initiated (${eventId.slice(0, 8)})`, 'red');

    // Bounded non-blocking GPS refresh (max 3.5s)
    const freshLoc = await geo.getFreshLocation(3500);
    if (cancelledRef.current) return;

    const finalPayload = buildSosPayload(settings, freshLoc, eventId);
    const whatsappUrl = buildWhatsAppUrl(finalPayload);
    const smsUrl = buildSmsUrl(finalPayload);

    setSentPayload(finalPayload);
    setDispatchState((prev) => ({
      ...prev,
      whatsapp: {
        status: 'pending',
        detail: 'Sending via WhatsApp Cloud API…',
      },
      sms: {
        status: 'pending',
        detail: 'Sending via SMS Gateway…',
      },
      whatsappUrl,
      smsUrl,
      gpsFetching: false,
    }));

    // Run automatic backend dispatch (WhatsApp + SMS independently) and optional webhook in parallel
    const backendPromise = dispatchViaBackend(finalPayload);
    const webhookPromise = settings.webhookUrl.trim()
      ? sendWebhookAlert(settings.webhookUrl, finalPayload)
      : Promise.resolve(null);

    const [backendResult, webhookResult] = await Promise.all([
      backendPromise,
      webhookPromise,
    ]);
    if (cancelledRef.current) return;

    setDispatchState({
      whatsapp: backendResult.whatsapp,
      sms: backendResult.sms,
      webhookStatus: webhookResult
        ? webhookResult.ok
          ? 'accepted'
          : 'failed'
        : 'idle',
      webhookDetail: webhookResult
        ? webhookResult.detail
        : 'No webhook URL configured',
      whatsappUrl,
      smsUrl,
      gpsFetching: false,
      dispatchedAt: backendResult.dispatchedAt || new Date().toISOString(),
      duplicatePrevented: backendResult.duplicate,
    });

    appendLog(
      `WhatsApp: ${backendResult.whatsapp.status} (${backendResult.whatsapp.detail})`,
      backendResult.whatsapp.status === 'accepted' ? 'emerald' : 'amber'
    );
    appendLog(
      `SMS: ${backendResult.sms.status} (${backendResult.sms.detail})`,
      backendResult.sms.status === 'accepted' ? 'emerald' : 'amber'
    );

    if (webhookResult) {
      appendLog(
        webhookResult.ok
          ? `Webhook request accepted (${webhookResult.detail})`
          : `Webhook failed (${webhookResult.detail})`,
        webhookResult.ok ? 'emerald' : 'red'
      );
    }
  }, [appendLog, clearCountdownTimer, geo, settings]);

  const startCountdown = useCallback(
    (sourceLabel: string) => {
      if (phaseRef.current === 'countdown' || phaseRef.current === 'sent') {
        return;
      }
      clearCountdownTimer();
      cancelledRef.current = false;
      dispatchLockRef.current = false;

      const totalMs = settings.countdownSeconds * 1000;
      const endAt = Date.now() + totalMs;
      countdownEndAtRef.current = endAt;

      setPhase('countdown');
      setSecondsLeft(settings.countdownSeconds);
      appendLog(sourceLabel, 'red');

      // Drift-free timer comparing against exact target timestamp
      countdownTimerRef.current = window.setInterval(() => {
        if (cancelledRef.current || countdownEndAtRef.current === null) {
          clearCountdownTimer();
          return;
        }
        const remainingMs = countdownEndAtRef.current - Date.now();
        const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
        setSecondsLeft(remainingSec);

        if (remainingMs <= 0) {
          clearCountdownTimer();
          setSecondsLeft(0);
          void triggerSosDispatch();
        }
      }, 150);
    },
    [
      appendLog,
      clearCountdownTimer,
      settings.countdownSeconds,
      triggerSosDispatch,
    ]
  );

  const handleMicPermission = useCallback(
    (status: MicStatus, detail?: string) => {
      if (status === 'listening') {
        appendLog('Microphone permission granted', 'emerald');
      } else if (status === 'denied') {
        appendLog(
          detail || 'Microphone permission denied',
          'red'
        );
      } else if (status === 'error') {
        appendLog(detail || 'Microphone initialization error', 'red');
      }
    },
    [appendLog]
  );

  const audio = useAudioDetector({
    threshold: settings.threshold,
    pattern: settings.pattern,
    onSpike: (count, required, peak) => {
      appendLog(
        `Sound spike ${count}/${required} detected (peak ${peak.toFixed(2)})`,
        'amber'
      );
    },
    onPatternTriggered: (matchedPattern) => {
      const label =
        matchedPattern === '2-claps'
          ? '2-clap pattern detected — countdown started'
          : matchedPattern === 'cough-test'
          ? 'Sustained spike detected (exp.) — countdown started'
          : 'Three-clap pattern detected — countdown started';
      startCountdown(label);
    },
    onPermissionChange: handleMicPermission,
  });

  // Single owner for emergency alarm lifecycle (prevents duplicate restarts)
  useEffect(() => {
    if (phase === 'countdown') {
      startAlarm(settings.alarmSoundEnabled);
      return () => stopAlarm();
    }
    stopAlarm();
  }, [phase, settings.alarmSoundEnabled]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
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
      const wl = await wakeLock.requestWakeLock();
      geo.requestOnce();
      setPhase('armed');
      appendLog(
        wl
          ? 'Monitor armed (Wake Lock active)'
          : wakeLock.isSupported
          ? 'Monitor armed (Wake Lock unavailable)'
          : 'Monitor armed (Wake Lock unsupported)',
        'emerald'
      );
    }
  };

  const handleCancelCountdown = () => {
    cancelledRef.current = true;
    dispatchLockRef.current = false;
    stopAlarm();
    clearCountdownTimer();
    audio.setPaused(false);
    audio.resetSpikes();
    setPhase(audio.isListening ? 'armed' : 'idle');
    appendLog('Emergency countdown cancelled (false alarm)', 'emerald');
  };

  const handleResetToArmed = () => {
    cancelledRef.current = true;
    dispatchLockRef.current = false;
    stopAlarm();
    clearCountdownTimer();
    setSentPayload(null);
    audio.resetSpikes();

    if (audio.isListening) {
      audio.setPaused(false);
      setPhase('armed');
      appendLog('Emergency reset — monitor listening', 'emerald');
    } else {
      setPhase('idle');
      appendLog('Emergency reset — tap ARM LISTENER to resume', 'neutral');
    }
  };

  const handleSimulateTrigger = () => {
    audio.setPaused(true);
    startCountdown('Simulated trigger (test mode) — countdown started');
  };

  const handleClearLog = () => {
    setLogEntries([]);
    clearActivityLogStorage();
  };

  const handleCompleteOnboarding = (profile: {
    userName: string;
    userPhone: string;
    contactName: string;
    contactPhone: string;
  }) => {
    const next: PingSettings = {
      ...settings,
      ...profile,
      onboardingCompleted: true,
    };
    updateSettings(next);
    setNeedsOnboarding(false);
    appendLog(
      `Emergency profile saved (contact: ${profile.contactName})`,
      'emerald'
    );
  };

  if (needsOnboarding) {
    return (
      <OnboardingScreen
        initialUserName={settings.userName}
        initialUserPhone={settings.userPhone}
        initialContactName={settings.contactName}
        initialContactPhone={settings.contactPhone}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  const requiredSpikes = getRequiredSpikes(settings.pattern);
  const isAmber = phase === 'armed' && audio.spikeCount > 0;
  const listeningSubtext =
    settings.pattern === '2-claps'
      ? 'Listening for 2 sharp claps in 2.5s'
      : settings.pattern === 'cough-test'
      ? 'Experimental sustained-spike test'
      : 'Listening for 3 sharp claps in 2.5s';

  const statusText =
    phase === 'idle'
      ? 'Not monitoring — tap below to arm Ping'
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
                  ? 'SOUND SPIKE DETECTED'
                  : phase === 'armed'
                  ? 'LISTENING · ACTIVE'
                  : 'NOT MONITORING'}
              </span>
              <Info className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
            </button>
          </div>

          {tooltipOpen && (
            <div className="absolute top-12 z-30 w-full max-w-xs p-3 rounded-md bg-surface-container-high border border-outline font-body text-mono-sm text-on-surface-variant text-center shadow-2xl">
              <span className="font-semibold text-on-surface">Ping</span> is an{' '}
              <span className="font-semibold text-on-surface">
                open-screen active monitor
              </span>
              . Keep this tab open on screen so the microphone stays active. It
              does not monitor when locked or in the background.
            </div>
          )}

          <p className="font-body text-body-md text-on-surface-variant text-center">
            {statusText}
          </p>

          {/* Telemetry Pills: GPS + Wake Lock */}
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm font-mono text-mono-sm text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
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
                  ? 'GPS acquiring…'
                  : geo.status === 'denied'
                  ? 'GPS denied'
                  : 'GPS on arm'}
              </span>
            </span>

            <span className="text-outline" aria-hidden="true">
              •
            </span>

            <span className="inline-flex items-center gap-1.5">
              <Sun
                className={`w-3.5 h-3.5 ${
                  wakeLock.isActive ? 'text-primary' : 'text-on-surface-variant'
                }`}
                aria-hidden="true"
              />
              <span>
                {!wakeLock.isSupported
                  ? 'No wake lock'
                  : wakeLock.isActive
                  ? 'Screen awake'
                  : 'Wake lock idle'}
              </span>
            </span>
          </div>

          {settings.contactName.trim() && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="font-mono text-mono-sm text-on-surface-variant hover:text-primary transition-colors duration-state-change"
            >
              Alert contact:{' '}
              <span className="text-on-surface">{settings.contactName.trim()}</span>
            </button>
          )}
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
              <span>NOISE {audio.noiseFloor.toFixed(2)}</span>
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
              <span>
                {audio.micStatus === 'requesting'
                  ? 'REQUESTING MIC…'
                  : phase === 'armed'
                  ? 'DISARM'
                  : 'ARM LISTENER'}
              </span>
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
            onClear={handleClearLog}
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
