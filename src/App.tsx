import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioWaveform, Mic, MicOff, Square, User } from 'lucide-react';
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
  dispatchViaSosApi,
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
    telegram: { status: 'pending', detail: 'Waiting for SOS trigger' },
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
      telegram: { status: 'pending', detail: 'Sending…' },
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
      telegram: { status: 'pending', detail: 'Sending…' },
      whatsapp: { status: 'pending', detail: 'Sending…' },
      sms: { status: 'pending', detail: 'Sending via SMS Gateway…' },
      whatsappUrl,
      smsUrl,
      gpsFetching: false,
    }));

    const sosApiPromise = dispatchViaSosApi(finalPayload);
    const backendPromise = dispatchViaBackend(finalPayload);
    const webhookPromise = settings.webhookUrl.trim()
      ? sendWebhookAlert(settings.webhookUrl, finalPayload)
      : Promise.resolve(null);

    const [sosApiResult, backendResult, webhookResult] = await Promise.all([
      sosApiPromise,
      backendPromise,
      webhookPromise,
    ]);
    if (cancelledRef.current) return;

    setDispatchState({
      telegram: sosApiResult.telegram,
      whatsapp: sosApiResult.whatsapp,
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
      `WhatsApp auto-dispatch: ${sosApiResult.whatsapp.detail}`,
      sosApiResult.whatsapp.status === 'accepted' ? 'emerald' : 'red'
    );
    appendLog(
      `Telegram auto-dispatch: ${sosApiResult.telegram.detail}`,
      sosApiResult.telegram.status === 'accepted' ? 'emerald' : 'red'
    );
    appendLog(
      `SMS: ${backendResult.sms.status}`,
      backendResult.sms.status === 'accepted' ? 'emerald' : 'amber'
    );

    if (webhookResult) {
      appendLog(
        webhookResult.ok ? 'Webhook accepted' : 'Webhook failed',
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
        appendLog(detail || 'Microphone error', 'red');
      }
    },
    [appendLog]
  );

  const audio = useAudioDetector({
    threshold: settings.threshold,
    pattern: settings.pattern,
    onSpike: (count, required) => {
      appendLog(`Sound spike ${count}/${required} detected`, 'amber');
    },
    onPatternTriggered: (matchedPattern) => {
      const label =
        matchedPattern === '2-claps'
          ? '2-clap pattern matched'
          : matchedPattern === 'cough-test'
          ? 'Sustained spike matched'
          : '3 sharp claps detected';
      startCountdown(label);
    },
    onPermissionChange: handleMicPermission,
  });

  useEffect(() => {
    if (phase === 'countdown') {
      startAlarm(settings.alarmSoundEnabled, settings.vibrationEnabled);
      return () => stopAlarm();
    }
    stopAlarm();
  }, [phase, settings.alarmSoundEnabled, settings.vibrationEnabled]);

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
        wl ? 'Monitoring activated (awake)' : 'Monitoring activated',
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
    appendLog('SOS cancelled', 'neutral');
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
      appendLog('Returned to listening', 'emerald');
    } else {
      setPhase('idle');
      appendLog('Emergency reset', 'neutral');
    }
    setActiveTab('home');
  };

  const handleSimulateTrigger = () => {
    audio.setPaused(true);
    startCountdown('Test SOS trigger');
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
    appendLog(`Profile saved (${profile.contactName})`, 'emerald');
  };

  // Screen 1a: Welcome
  if (setupStep === 'welcome') {
    return <WelcomeScreen onGetStarted={() => setSetupStep('profile')} />;
  }

  // Screen 1b: Profile Setup / Edit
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
  const isArmed = phase === 'armed';
  const remainingClaps = Math.max(0, requiredSpikes - audio.spikeCount);
  const patternSubtitle =
    settings.pattern === '2-claps'
      ? '2 sharp claps to trigger SOS'
      : settings.pattern === 'cough-test'
      ? 'Experimental sustained-spike trigger'
      : '3 sharp claps to trigger SOS';

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <div className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-[#B8D5DF]/15 flex flex-col overflow-hidden">
        {/* Screen 2: Main Monitoring Dashboard (Home) */}
        {activeTab === 'home' && (
          <div className="flex-1 min-h-0 flex flex-col justify-between">
            {/* 1. Top Bar (56px, midnight-navy to deep-teal glass, subtle bottom border) */}
            <header className="shrink-0 h-[56px] ping-header px-4 flex items-center justify-between gap-2 relative z-10">
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="w-8 h-8 rounded-full bg-gradient-to-br from-[#1F4959] to-[#062B3A] border border-[#B8D5DF]/30 text-white flex items-center justify-center shadow-[0_0_14px_rgba(184,213,223,0.18)]"
                  aria-hidden="true"
                >
                  <AudioWaveform className="w-4 h-4" />
                </span>
                <span className="text-[17px] font-extrabold tracking-tight text-white">
                  PING
                </span>
              </div>

              <span
                role="status"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold ${
                  isArmed
                    ? 'bg-[#1F4959]/75 border border-[#34D399]/35 text-white shadow-[0_0_14px_rgba(52,211,153,0.16)]'
                    : 'bg-[#011425]/55 border border-[#5C7C89]/40 text-[#B8D5DF]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isArmed ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]' : 'bg-[#5C7C89]'
                  }`}
                  aria-hidden="true"
                />
                {isArmed ? 'Listening' : 'Monitoring OFF'}
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-label="Profile and Settings"
                className="w-9 h-9 rounded-full bg-[#1F4959]/45 border border-[#B8D5DF]/20 flex items-center justify-center text-[#B8D5DF] hover:text-white hover:bg-[#1F4959]/80 transition-colors shrink-0"
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            {/* Inner Content: Zero-Scroll Compact Rhythm */}
            <main className="flex-1 min-h-0 px-4 py-3 flex flex-col justify-between gap-2.5">
              {/* 2. Hero Listening Zone */}
              <section
                className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-3 ping-arch-backdrop"
                aria-label="Acoustic monitor"
              >
                <div className="relative z-10 flex items-center justify-center">
                  {/* Subtle flanking waveform ticks */}
                  <div
                    className="hidden sm:flex items-center gap-1 mr-4"
                    aria-hidden="true"
                  >
                    <span
                      className={`w-1 h-3 rounded-full ${
                        isArmed ? 'bg-[#34D399]/55' : 'bg-[#5C7C89]/40'
                      }`}
                    />
                    <span
                      className={`w-1 h-5 rounded-full ${
                        isArmed ? 'bg-[#34D399]/80 shadow-[0_0_6px_rgba(52,211,153,0.45)]' : 'bg-[#5C7C89]/55'
                      }`}
                    />
                    <span
                      className={`w-1 h-3.5 rounded-full ${
                        isArmed ? 'bg-[#34D399]/55' : 'bg-[#5C7C89]/40'
                      }`}
                    />
                  </div>

                  {/* 3 Concentric Ocean-Teal Rings + Luminous Ice-Blue Hero Button */}
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <span
                      className={`absolute inset-0 rounded-full border ${
                        isArmed
                          ? 'ping-sos-ring-outer animate-ring-pulse-light'
                          : 'border-[#5C7C89]/35 bg-[#1F4959]/10'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`absolute inset-3.5 rounded-full border ${
                        isArmed
                          ? 'ping-sos-ring-mid animate-ring-pulse-light'
                          : 'border-[#5C7C89]/35 bg-[#1F4959]/10'
                      }`}
                      style={{ animationDelay: '0.4s' }}
                      aria-hidden="true"
                    />
                    <span
                      className={`absolute inset-7 rounded-full border ${
                        isArmed
                          ? 'ping-sos-ring-inner'
                          : 'border-[#B8D5DF]/28 bg-[#1F4959]/25'
                      }`}
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      onClick={handleToggleArm}
                      aria-label={
                        isArmed ? 'Stop monitoring' : 'Start monitoring'
                      }
                      className={`relative z-10 w-[84px] h-[84px] rounded-full flex items-center justify-center transition-all active:scale-95 ${
                        isArmed
                          ? 'ping-sos-btn-armed text-[#011425]'
                          : 'ping-sos-btn-idle text-[#062B3A]'
                      }`}
                    >
                      {isArmed ? (
                        <Mic className="w-9 h-9" aria-hidden="true" />
                      ) : (
                        <MicOff className="w-8 h-8" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div
                    className="hidden sm:flex items-center gap-1 ml-4"
                    aria-hidden="true"
                  >
                    <span
                      className={`w-1 h-3.5 rounded-full ${
                        isArmed ? 'bg-[#34D399]/55' : 'bg-[#5C7C89]/40'
                      }`}
                    />
                    <span
                      className={`w-1 h-5 rounded-full ${
                        isArmed ? 'bg-[#34D399]/80 shadow-[0_0_6px_rgba(52,211,153,0.45)]' : 'bg-[#5C7C89]/55'
                      }`}
                    />
                    <span
                      className={`w-1 h-3 rounded-full ${
                        isArmed ? 'bg-[#34D399]/55' : 'bg-[#5C7C89]/40'
                      }`}
                    />
                  </div>
                </div>

                <div className="relative z-10 flex flex-col gap-0.5">
                  <h1 className="text-[20px] font-bold tracking-tight text-white leading-tight drop-shadow-[0_2px_8px_rgba(1,20,37,0.65)]">
                    {isArmed
                      ? 'Listening for your safety'
                      : 'Tap to start monitoring'}
                  </h1>
                  <p className="text-[13px] text-[#B8D5DF]/80">{patternSubtitle}</p>
                </div>

                {audio.micError && (
                  <p className="relative z-10 w-full rounded-xl bg-crimson-soft border border-crimson-border px-3 py-2 text-[12px] font-medium text-[#FCA5A5]">
                    {audio.micError}
                  </p>
                )}
              </section>

              {/* 3. Compact Audio & Clap Card */}
              <article className="shrink-0 safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[10.5px] font-bold tracking-[0.08em] uppercase">
                  <span className="text-ink-muted">AMBIENT SOUND</span>
                  <span
                    className={isArmed ? 'text-[#34D399]' : 'text-[#5C7C89]'}
                  >
                    {isArmed ? 'AUDIO ACTIVE' : 'AUDIO IDLE'}
                  </span>
                </div>

                <Visualizer
                  waveformRef={audio.waveformRef}
                  threshold={settings.threshold}
                  phase={phase}
                  spikeCount={audio.spikeCount}
                  isListening={audio.isListening}
                />

                <div className="pt-2 border-t border-border flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-ink-muted">
                      CLAP DETECTION
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">
                      {audio.spikeCount > 0
                        ? `Waiting for ${remainingClaps} more within 2.5s`
                        : 'Ready'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: requiredSpikes }).map((_, idx) => {
                      const detected = idx < audio.spikeCount;
                      return (
                        <div
                          key={idx}
                          className={`h-8 rounded-full flex items-center justify-center text-[10.5px] font-bold tracking-wide transition-colors ${
                            detected
                              ? 'bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                              : 'bg-[#011425]/45 border border-[#5C7C89]/40 text-[#B8D5DF]/75'
                          }`}
                        >
                          {detected ? `CLAP ${idx + 1} ✓` : `CLAP ${idx + 1}`}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>

              {/* 4. Primary Action Button */}
              <button
                type="button"
                onClick={handleToggleArm}
                className={`shrink-0 w-full h-12 rounded-xl active:scale-[0.99] transition-all text-[15px] font-semibold inline-flex items-center justify-center gap-2 ${
                  isArmed ? 'ping-btn-stop' : 'ping-btn-primary'
                }`}
              >
                {audio.micStatus === 'requesting' ? (
                  <span>Requesting Microphone...</span>
                ) : isArmed ? (
                  <>
                    <Square
                      className="w-3.5 h-3.5 fill-current"
                      aria-hidden="true"
                    />
                    <span>Stop Monitoring</span>
                  </>
                ) : (
                  <span>Start Monitoring</span>
                )}
              </button>

              {/* 5. Emergency Contact Strip */}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="shrink-0 w-full rounded-xl ping-contact-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-[0.08em] uppercase text-[#B8D5DF]">
                    EMERGENCY CONTACT
                  </div>
                  <div className="text-[13.5px] font-bold text-ink truncate leading-tight mt-0.5">
                    {settings.contactName.trim() || 'Not configured'}
                  </div>
                  <div className="text-[11.5px] text-ink-muted tabular-nums truncate">
                    {settings.contactPhone.trim() || 'Tap to add number'}
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                    audio.micStatus === 'denied' || audio.micStatus === 'error'
                      ? 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]'
                      : 'bg-[#B8D5DF] border border-white/40 text-[#011425] shadow-sm'
                  }`}
                >
                  {audio.micStatus === 'denied' || audio.micStatus === 'error'
                    ? 'Mic Needed'
                    : 'Mic Ready'}
                </span>
              </button>
            </main>
          </div>
        )}

        {/* Screen 6: Activity Log */}
        {activeTab === 'activity' && (
          <ActivityView entries={logEntries} onClear={handleClearLog} />
        )}

        {/* Screen 5: Settings & Profile */}
        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            micStatus={audio.micStatus}
            geoStatus={geo.status}
            onChange={updateSettings}
            onEditProfile={() => setEditingProfile(true)}
            onSimulateTrigger={handleSimulateTrigger}
          />
        )}

        {/* 6. Bottom Navigation Bar */}
        <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* Screen 3: SOS Countdown Overlay */}
      {phase === 'countdown' && (
        <CountdownOverlay
          secondsLeft={secondsLeft}
          totalSeconds={settings.countdownSeconds}
          soundEnabled={settings.alarmSoundEnabled}
          vibrationEnabled={settings.vibrationEnabled}
          onToggleSound={() =>
            updateSettings({
              ...settings,
              alarmSoundEnabled: !settings.alarmSoundEnabled,
            })
          }
          onCancel={handleCancelCountdown}
        />
      )}

      {/* Screen 4: SOS Dispatch Result */}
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
