import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioWaveform, Mic, MicOff, User } from 'lucide-react';
import ActivityView from './components/ActivityView';
import BottomNav, { MainTab } from './components/BottomNav';
import CountdownOverlay from './components/CountdownOverlay';
import OnboardingScreen from './components/OnboardingScreen';
import SettingsView from './components/SettingsView';
import SosSentScreen from './components/SosSentScreen';
import Visualizer from './components/Visualizer';
import WelcomeScreen from './components/WelcomeScreen';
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

type SetupStep = 'welcome' | 'profile' | 'done';

export default function App() {
  const [settings, setSettings] = useState<PingSettings>(() => loadSettings());
  const [setupStep, setSetupStep] = useState<SetupStep>(() =>
    shouldShowOnboarding(loadSettings()) ? 'welcome' : 'done'
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [phase, setPhase] = useState<AppPhase>('idle');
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
    if (cancelledRef.current || dispatchLockRef.current) return;
    dispatchLockRef.current = true;

    stopAlarm();
    clearCountdownTimer();

    const eventId = createSosEventId();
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

    const freshLoc = await geo.getFreshLocation(3500);
    if (cancelledRef.current) return;

    const finalPayload = buildSosPayload(settings, freshLoc, eventId);
    const whatsappUrl = buildWhatsAppUrl(finalPayload);
    const smsUrl = buildSmsUrl(finalPayload);

    setSentPayload(finalPayload);
    setDispatchState((prev) => ({
      ...prev,
      whatsapp: { status: 'pending', detail: 'Sending via WhatsApp Cloud API…' },
      sms: { status: 'pending', detail: 'Sending via SMS Gateway…' },
      whatsappUrl,
      smsUrl,
      gpsFetching: false,
    }));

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
      `WhatsApp: ${backendResult.whatsapp.status} — ${backendResult.whatsapp.detail}`,
      backendResult.whatsapp.status === 'accepted' ? 'emerald' : 'amber'
    );
    appendLog(
      `SMS: ${backendResult.sms.status} — ${backendResult.sms.detail}`,
      backendResult.sms.status === 'accepted' ? 'emerald' : 'amber'
    );

    if (webhookResult) {
      appendLog(
        webhookResult.ok
          ? `Webhook accepted (${webhookResult.detail})`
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

      const endAt = Date.now() + settings.countdownSeconds * 1000;
      countdownEndAtRef.current = endAt;

      setPhase('countdown');
      setSecondsLeft(settings.countdownSeconds);
      appendLog(sourceLabel, 'red');

      countdownTimerRef.current = window.setInterval(() => {
        if (cancelledRef.current || countdownEndAtRef.current === null) {
          clearCountdownTimer();
          return;
        }
        const remainingMs = countdownEndAtRef.current - Date.now();
        setSecondsLeft(Math.max(0, Math.ceil(remainingMs / 1000)));
        if (remainingMs <= 0) {
          clearCountdownTimer();
          setSecondsLeft(0);
          void triggerSosDispatch();
        }
      }, 150);
    },
    [appendLog, clearCountdownTimer, settings.countdownSeconds, triggerSosDispatch]
  );

  const handleMicPermission = useCallback(
    (status: MicStatus, detail?: string) => {
      if (status === 'listening') {
        appendLog('Microphone permission granted', 'emerald');
      } else if (status === 'denied') {
        appendLog(detail || 'Microphone permission denied', 'red');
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
          : '3 sharp claps detected — countdown started';
      startCountdown(label);
    },
    onPermissionChange: handleMicPermission,
  });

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
      appendLog('Monitoring deactivated', 'neutral');
      return;
    }

    const ok = await audio.start();
    if (ok) {
      const wl = await wakeLock.requestWakeLock();
      geo.requestOnce();
      setPhase('armed');
      appendLog(
        wl ? 'Monitoring activated (Wake Lock active)' : 'Monitoring activated',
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
    appendLog('SOS cancelled during countdown', 'neutral');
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
      appendLog('Returned to listening dashboard', 'emerald');
    } else {
      setPhase('idle');
      appendLog('Emergency reset — tap Activate Monitoring', 'neutral');
    }
    setActiveTab('home');
  };

  const handleSimulateTrigger = () => {
    audio.setPaused(true);
    startCountdown('Simulated trigger (test mode) — countdown started');
  };

  const handleClearLog = () => {
    setLogEntries([]);
    clearActivityLogStorage();
  };

  const handleSaveProfile = (profile: {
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
    setSetupStep('done');
    setEditingProfile(false);
    appendLog(
      `Profile saved (emergency contact: ${profile.contactName})`,
      'emerald'
    );
  };

  // --- Screen 1a: Welcome ---
  if (setupStep === 'welcome') {
    return <WelcomeScreen onGetStarted={() => setSetupStep('profile')} />;
  }

  // --- Screen 1b: Profile Setup (Initial Onboarding or Edit from Settings) ---
  if (setupStep === 'profile' || editingProfile) {
    return (
      <OnboardingScreen
        initialUserName={settings.userName}
        initialUserPhone={settings.userPhone}
        initialContactName={settings.contactName}
        initialContactPhone={settings.contactPhone}
        mode={editingProfile ? 'edit' : 'onboarding'}
        onBack={() => {
          if (editingProfile) {
            setEditingProfile(false);
          } else {
            setSetupStep('welcome');
          }
        }}
        onComplete={handleSaveProfile}
      />
    );
  }

  const requiredSpikes = getRequiredSpikes(settings.pattern);
  const isAmber = phase === 'armed' && audio.spikeCount > 0;
  const isArmed = phase === 'armed';

  const patternHint =
    settings.pattern === '2-claps'
      ? '2 sharp claps to trigger SOS'
      : settings.pattern === 'cough-test'
      ? 'Experimental sustained spike trigger'
      : '3 sharp claps to trigger SOS';

  return (
    <div className="min-h-screen w-full bg-surface text-on-surface flex flex-col">
      <div className="min-h-screen w-full max-w-md mx-auto flex flex-col justify-between">
        {/* --- Screen 2: Monitoring Dashboard (Home Tab) --- */}
        {activeTab === 'home' && (
          <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-md flex flex-col justify-between gap-gutter-lg">
            {/* Top Bar: Logo, Status Pill, Profile Icon */}
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm shrink-0">
                <div
                  className="w-9 h-9 rounded-md bg-primary-container border border-primary flex items-center justify-center text-primary"
                  aria-hidden="true"
                >
                  <AudioWaveform className="w-5 h-5" />
                </div>
                <span className="font-headline text-headline-sm text-on-surface">
                  PING
                </span>
              </div>

              <span
                role="status"
                className={`inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full border font-label text-label-sm ${
                  isAmber
                    ? 'bg-secondary-container border-secondary text-on-secondary-container'
                    : isArmed
                    ? 'bg-primary-container border-primary text-on-primary-container'
                    : 'bg-surface-container border-outline text-on-surface-variant'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isAmber
                      ? 'bg-secondary animate-pulse'
                      : isArmed
                      ? 'bg-primary'
                      : 'bg-on-surface-variant'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">
                  {isAmber
                    ? 'Spike detected'
                    : isArmed
                    ? 'Ping is listening'
                    : 'Monitoring is OFF'}
                </span>
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-label="Open Profile and Settings"
                className="inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-md bg-surface-container border border-outline text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <User className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>

            {/* Center: Pulsing Mic Ring, Heading, Waveform + 3 Clap Dots */}
            <section
              className="flex flex-col items-center gap-gutter-md my-auto"
              aria-label="Acoustic listening monitor"
            >
              <div className="relative flex items-center justify-center w-44 h-44">
                <span
                  className={`absolute inset-0 rounded-full border transition-opacity duration-state-change ${
                    isArmed
                      ? isAmber
                        ? 'border-secondary bg-secondary-container/40 animate-calm-ring opacity-100'
                        : 'border-primary bg-primary-container/40 animate-calm-ring opacity-100'
                      : 'border-outline opacity-25'
                  }`}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={handleToggleArm}
                  aria-label={
                    isArmed
                      ? 'Stop acoustic monitoring'
                      : 'Start acoustic monitoring'
                  }
                  className={`relative z-10 w-28 h-28 rounded-full border-2 flex items-center justify-center transition-all duration-state-change ease-state-change active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 ${
                    isArmed
                      ? isAmber
                        ? 'bg-secondary-container border-secondary text-secondary focus-visible:outline-secondary'
                        : 'bg-primary-container border-primary text-primary focus-visible:outline-primary'
                      : 'bg-surface-container border-outline text-on-surface-variant hover:border-primary/60 focus-visible:outline-primary'
                  }`}
                >
                  {isArmed ? (
                    <Mic className="w-12 h-12" aria-hidden="true" />
                  ) : (
                    <MicOff className="w-11 h-11" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="flex flex-col items-center gap-gutter-xs text-center">
                <h1 className="font-headline text-headline-lg-mobile text-on-surface">
                  {isArmed
                    ? 'Listening for your safety'
                    : 'Monitoring is paused'}
                </h1>
                <p className="font-body text-body-md text-on-surface-variant">
                  {patternHint}
                </p>
              </div>

              {audio.micError && (
                <div className="w-full rounded-md bg-error-container border border-error px-gutter-md py-gutter-sm font-body text-mono-sm text-on-error-container text-center">
                  {audio.micError}
                </div>
              )}

              {/* Live Waveform Card with Clap Dots */}
              <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
                <Visualizer
                  waveformRef={audio.waveformRef}
                  threshold={settings.threshold}
                  phase={phase}
                  spikeCount={audio.spikeCount}
                  isListening={audio.isListening}
                />

                <div className="pt-gutter-xs border-t border-outline flex items-center justify-between">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Clap detection
                  </span>
                  <div
                    className="flex items-center gap-gutter-sm"
                    role="group"
                    aria-label={`${audio.spikeCount} of ${requiredSpikes} spikes detected`}
                  >
                    {Array.from({ length: requiredSpikes }).map((_, idx) => {
                      const active = idx < audio.spikeCount;
                      return (
                        <span
                          key={idx}
                          className={`w-3.5 h-3.5 rounded-full transition-colors duration-state-change ${
                            active
                              ? 'bg-secondary'
                              : 'bg-surface-container-high border border-outline'
                          }`}
                          aria-label={
                            active
                              ? `Clap ${idx + 1} detected`
                              : `Clap ${idx + 1} waiting`
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              </article>
            </section>

            {/* Primary Control & Contact Footer */}
            <section
              className="flex flex-col gap-gutter-md"
              aria-label="Monitoring controls and contact"
            >
              <button
                type="button"
                onClick={handleToggleArm}
                className={`w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md font-label text-label-lg transition-colors duration-state-change ease-state-change active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  isArmed
                    ? 'bg-surface-container border border-outline text-on-surface hover:bg-surface-container-high'
                    : 'bg-primary text-on-primary hover:opacity-90'
                }`}
              >
                {audio.micStatus === 'requesting'
                  ? 'Requesting Microphone…'
                  : isArmed
                  ? 'Stop Monitoring'
                  : 'Activate Monitoring'}
              </button>

              <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs">
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm text-on-surface truncate">
                    {settings.contactName.trim() || 'No emergency contact'}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {settings.contactPhone.trim() || 'Tap Settings to configure'}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-gutter-xs font-label text-label-sm shrink-0 ${
                    isArmed ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {isArmed ? (
                    <Mic className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <MicOff className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {isArmed
                      ? wakeLock.isActive
                        ? 'Mic · Awake'
                        : 'Mic Ready'
                      : 'Mic Idle'}
                  </span>
                </span>
              </div>
            </section>
          </main>
        )}

        {/* --- Screen 6: Activity Log Tab --- */}
        {activeTab === 'activity' && (
          <ActivityView entries={logEntries} onClear={handleClearLog} />
        )}

        {/* --- Screen 5: Settings & Profile Tab --- */}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            micStatus={audio.micStatus}
            geoStatus={geo.status}
            onChange={updateSettings}
            onEditProfile={() => setEditingProfile(true)}
            onOpenActivity={() => setActiveTab('activity')}
            onSimulateTrigger={handleSimulateTrigger}
          />
        )}

        {/* Bottom Navigation Bar */}
        <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* --- Screen 3: SOS Countdown Overlay --- */}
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

      {/* --- Screen 4: SOS Dispatch Result Overlay --- */}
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
