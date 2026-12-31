import { useCallback, useEffect, useRef, useState } from 'react';
import { BatteryLow, Mic, MicOff, Square, User, X } from 'lucide-react';
import ActivityView from './components/ActivityView';
import BottomNav, { MainTab } from './components/BottomNav';
import CountdownOverlay from './components/CountdownOverlay';
import OnboardingScreen from './components/OnboardingScreen';
import PinLockModal from './components/PinLockModal';
import SecurityOnboardingModal from './components/SecurityOnboardingModal';
import SettingsView from './components/SettingsView';
import SosSentScreen from './components/SosSentScreen';
import Visualizer from './components/Visualizer';
import WelcomeScreen from './components/WelcomeScreen';
import { useAudioDetector } from './hooks/useAudioDetector';
import {
  getEnabledTriggers,
  getHomeTriggerSubtitle,
  getTriggerMethodLabel,
  isSpeechRecognitionSupported,
  resolveActiveTrigger,
} from './utils/triggers';
import { useGeolocation } from './hooks/useGeolocation';
import { useWakeLock } from './hooks/useWakeLock';
import {
  getLockMode,
  hasAppPin,
  hasDeviceLockCredential,
  verifyDeviceLock,
} from './utils/securityLock';
import {
  ActivityLogEntry,
  AppPhase,
  DispatchState,
  EmergencyContact,
  LogTone,
  MicStatus,
  PingSettings,
  SosPayload,
} from './types';
import { startAlarm, stopAlarm } from './utils/alarm';
import {
  buildSmsUrl,
  buildSmsUrlForPhone,
  buildSosPayload,
  buildWhatsAppUrl,
  buildWhatsAppUrlForPhone,
  createSosEventId,
  dispatchViaSosApi,
  sendWebhookAlert,
} from './utils/dispatch';
import {
  clearActivityLogStorage,
  loadActivityLog,
  loadContacts,
  loadSettings,
  saveActivityLog,
  saveContacts,
  saveSettings,
  shouldShowOnboarding,
} from './utils/storage';
import {
  BatterySnapshot,
  getBatterySnapshot,
  hasSentLowBatteryAlert,
  loadLowBatterySettings,
  LowBatterySettings,
  markLowBatteryAlertSent,
  resetLowBatteryAlertCooldown,
  saveLowBatterySettings,
  subscribeBattery,
} from './utils/batteryMonitor';

type SetupStep = 'welcome' | 'profile' | 'done';

export default function App() {
  const [settings, setSettings] = useState<PingSettings>(() => loadSettings());
  const [contacts, setContacts] = useState<EmergencyContact[]>(() =>
    loadContacts()
  );
  const [lowBatterySettings, setLowBatterySettings] =
    useState<LowBatterySettings>(() => loadLowBatterySettings());
  const [battery, setBattery] = useState<BatterySnapshot>({
    supported: false,
    percent: null,
    charging: false,
  });
  const [lowBatteryBanner, setLowBatteryBanner] = useState<string | null>(null);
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
  const [pinModalAction, setPinModalAction] = useState<
    'cancel-sos' | 'disarm' | null
  >(null);
  const [showSecurityOnboarding, setShowSecurityOnboarding] = useState<boolean>(
    () => {
      try {
        const onboarded =
          window.localStorage.getItem('ping_security_onboarded') === 'true';
        return !onboarded && !hasDeviceLockCredential() && !hasAppPin();
      } catch {
        return false;
      }
    }
  );
  const [sentPayload, setSentPayload] = useState<SosPayload | null>(null);
  const [dispatchState, setDispatchState] = useState<DispatchState>({
    telegram: { status: 'pending', detail: 'Waiting for SOS trigger' },
    whatsapp: { status: 'pending', detail: 'Waiting for SOS trigger' },
    sms: { status: 'pending', detail: 'Waiting for SOS trigger' },
    contacts: [],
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

  const updateContacts = useCallback(
    (next: EmergencyContact[]) => {
      setContacts(next);
      saveContacts(next);
      const firstEnabled = next.find((c) => c.enabled) || next[0];
      updateSettings({
        ...settings,
        contactName: firstEnabled?.name || '',
        contactPhone: firstEnabled?.phone || '',
      });
    },
    [settings, updateSettings]
  );

  const updateLowBatterySettings = useCallback((next: LowBatterySettings) => {
    setLowBatterySettings(next);
    saveLowBatterySettings(next);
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
    setPinModalAction(null);

    const eventId = createSosEventId();
    const batterySnap = await getBatterySnapshot();
    const initialPayload = buildSosPayload(
      settings,
      geo.location,
      eventId,
      contacts,
      batterySnap.percent
    );
    const initialWa = buildWhatsAppUrl(initialPayload);
    const initialSms = buildSmsUrl(initialPayload);

    setSentPayload(initialPayload);
    setPhase('sent');
    setDispatchState({
      telegram: { status: 'pending', detail: 'Sending…' },
      whatsapp: { status: 'pending', detail: 'Preparing automatic dispatch…' },
      sms: { status: 'pending', detail: 'Preparing automatic dispatch…' },
      contacts: initialPayload.contacts.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        relation: c.relation,
        channel: c.channel,
        ...(c.channel === 'whatsapp' || c.channel === 'both'
          ? { whatsapp: { status: 'pending' as const, detail: 'Sending…' } }
          : {}),
        ...(c.channel === 'sms' || c.channel === 'both'
          ? { sms: { status: 'pending' as const, detail: 'Sending…' } }
          : {}),
        whatsappUrl: buildWhatsAppUrlForPhone(initialPayload, c.phone),
        smsUrl: buildSmsUrlForPhone(initialPayload, c.phone),
      })),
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
    const notifiedLabels = initialPayload.contacts.map((c) =>
      c.relation ? `${c.name} (${c.relation})` : c.name
    );
    appendLog(
      notifiedLabels.length > 0
        ? `SOS dispatch initiated to ${notifiedLabels.join(', ')}`
        : `SOS dispatch initiated (${eventId.slice(0, 8)})`,
      'red'
    );

    const freshLoc = await geo.getFreshLocation(3500);
    if (cancelledRef.current) return;

    const finalPayload = buildSosPayload(
      settings,
      freshLoc,
      eventId,
      contacts,
      batterySnap.percent
    );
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
    const webhookPromise = settings.webhookUrl.trim()
      ? sendWebhookAlert(settings.webhookUrl, finalPayload)
      : Promise.resolve(null);

    const [sosApiResult, webhookResult] = await Promise.all([
      sosApiPromise,
      webhookPromise,
    ]);
    if (cancelledRef.current) return;

    const resolvedContacts =
      sosApiResult.contacts.length > 0
        ? sosApiResult.contacts.map((c) => {
            const matched = finalPayload.contacts.find((fc) => fc.id === c.id);
            return matched?.relation && !c.relation
              ? { ...c, relation: matched.relation }
              : c;
          })
        : finalPayload.contacts.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            relation: c.relation,
            channel: c.channel,
            ...(c.channel === 'whatsapp' || c.channel === 'both'
              ? { whatsapp: sosApiResult.whatsapp }
              : {}),
            ...(c.channel === 'sms' || c.channel === 'both'
              ? { sms: sosApiResult.sms }
              : {}),
            whatsappUrl: buildWhatsAppUrlForPhone(finalPayload, c.phone),
            smsUrl: buildSmsUrlForPhone(finalPayload, c.phone),
          }));

    setDispatchState({
      telegram: sosApiResult.telegram,
      whatsapp: sosApiResult.whatsapp,
      sms: sosApiResult.sms,
      contacts: resolvedContacts,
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
      dispatchedAt: new Date().toISOString(),
      duplicatePrevented: false,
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
      `SMS auto-dispatch: ${sosApiResult.sms.detail}`,
      sosApiResult.sms.status === 'accepted' ? 'emerald' : 'amber'
    );

    if (resolvedContacts.length > 0) {
      const contactList = resolvedContacts
        .map((c) => {
          const waOk = c.whatsapp?.status === 'accepted' || c.whatsapp?.status === 'delivered';
          const smsOk = c.sms?.status === 'accepted' || c.sms?.status === 'delivered';
          const label = c.relation ? `${c.name} (${c.relation})` : c.name;
          return `${label}${waOk || smsOk ? ' ✓' : ''}`;
        })
        .join(', ');
      const anyDelivered = resolvedContacts.some(
        (c) =>
          c.whatsapp?.status === 'accepted' ||
          c.whatsapp?.status === 'delivered' ||
          c.sms?.status === 'accepted' ||
          c.sms?.status === 'delivered'
      );
      appendLog(
        `Notified ${resolvedContacts.length} contact${resolvedContacts.length > 1 ? 's' : ''}: ${contactList}`,
        anyDelivered ? 'emerald' : 'amber'
      );
    }

    if (webhookResult) {
      appendLog(
        webhookResult.ok ? 'Webhook accepted' : 'Webhook failed',
        webhookResult.ok ? 'emerald' : 'red'
      );
    }
  }, [appendLog, clearCountdownTimer, contacts, geo, settings]);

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

  const activeTrigger = resolveActiveTrigger(settings);
  const enabledTriggers = getEnabledTriggers(settings);

  const audio = useAudioDetector({
    threshold: settings.threshold,
    pattern: settings.pattern,
    activeTrigger,
    enabledTriggers,
    onSpike: (count, required, _peak, spikeTrigger) => {
      appendLog(
        `${spikeTrigger?.label || activeTrigger.label} match ${count}/${required} detected`,
        'amber'
      );
    },
    onPatternTriggered: (matchedPattern, firedTrigger) => {
      const triggerName =
        firedTrigger?.label ||
        (matchedPattern === '2-claps'
          ? '2 Sharp Claps'
          : matchedPattern === 'cough-test'
          ? '3 Rapid Coughs'
          : '3 Sharp Claps');
      startCountdown(`Triggered by: ${triggerName}`);
    },
    onPermissionChange: handleMicPermission,
  });

  useEffect(() => {
    if (phase === 'countdown') {
      if (settings.stealthCountdown) {
        stopAlarm();
        return;
      }
      startAlarm(settings.alarmSoundEnabled, settings.vibrationEnabled);
      return () => stopAlarm();
    }
    stopAlarm();
  }, [
    phase,
    settings.alarmSoundEnabled,
    settings.vibrationEnabled,
    settings.stealthCountdown,
  ]);

  useEffect(() => {
    return subscribeBattery((snapshot) => {
      setBattery(snapshot);
    });
  }, []);

  useEffect(() => {
    if (!battery.supported || battery.percent === null) return;

    // Reset cooldown when plugged in or charged comfortably above threshold
    if (battery.charging || battery.percent > lowBatterySettings.threshold + 5) {
      if (hasSentLowBatteryAlert()) {
        resetLowBatteryAlertCooldown();
      }
      return;
    }

    if (
      lowBatterySettings.enabled &&
      !battery.charging &&
      battery.percent <= lowBatterySettings.threshold &&
      !hasSentLowBatteryAlert()
    ) {
      markLowBatteryAlertSent();
      const pct = battery.percent;
      setLowBatteryBanner(
        `Battery at ${pct}% — sending last-known location to your emergency contacts`
      );
      appendLog(`Low-battery auto-alert triggered (${pct}%)`, 'amber');

      void (async () => {
        const loc = await geo.getFreshLocation(3500);
        const mapsLine = loc?.mapsUrl || 'LOCATION UNAVAILABLE';
        const userLabel = settings.userName.trim() || 'Ping user';
        const message = `⚠️ LOW BATTERY ALERT (${pct}%) — ${userLabel}'s phone is about to turn off. Last known location: ${mapsLine}`;

        const payload = buildSosPayload(
          { ...settings, messageTemplate: message },
          loc,
          createSosEventId(),
          contacts,
          pct
        );
        await dispatchViaSosApi(payload);
        const lowBatRecipients = payload.contacts
          .map((c) => (c.relation ? `${c.name} (${c.relation})` : c.name))
          .join(', ');
        appendLog(
          lowBatRecipients
            ? `Low-battery alert sent (${pct}%) to ${lowBatRecipients}`
            : `Low-battery alert sent (${pct}%)`,
          'amber'
        );
      })();
    }
  }, [
    appendLog,
    battery,
    contacts,
    geo,
    lowBatterySettings.enabled,
    lowBatterySettings.threshold,
    settings,
  ]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      stopAlarm();
      clearCountdownTimer();
    };
  }, [clearCountdownTimer]);

  const performDisarm = useCallback(async () => {
    audio.stop();
    await wakeLock.releaseWakeLock();
    setPhase('idle');
    setPinModalAction(null);
    appendLog('Monitoring deactivated', 'neutral');
  }, [appendLog, audio, wakeLock]);

  const performCancelCountdown = useCallback(() => {
    cancelledRef.current = true;
    dispatchLockRef.current = false;
    stopAlarm();
    clearCountdownTimer();
    setPinModalAction(null);
    audio.setPaused(false);
    audio.resetSpikes();
    setPhase(audio.isListening ? 'armed' : 'idle');
    appendLog('SOS cancelled', 'neutral');
  }, [appendLog, audio, clearCountdownTimer]);

  const requestProtectedAction = useCallback(
    async (action: 'cancel-sos' | 'disarm') => {
      const hasDevice = hasDeviceLockCredential();
      const hasPin = hasAppPin();
      const lockActive = settings.cancelLockEnabled && (hasDevice || hasPin);

      if (!lockActive) {
        if (action === 'cancel-sos') performCancelCountdown();
        else await performDisarm();
        return;
      }

      if (getLockMode() === 'device' && hasDevice) {
        const verified = await verifyDeviceLock();
        if (verified && !dispatchLockRef.current) {
          if (action === 'cancel-sos') performCancelCountdown();
          else await performDisarm();
          return;
        }
        if (hasPin && !dispatchLockRef.current) {
          appendLog('Device lock cancelled — enter 4-digit PIN', 'amber');
          setPinModalAction(action);
        } else {
          appendLog('Unlock failed — action blocked', 'amber');
        }
        return;
      }

      if (hasPin) {
        setPinModalAction(action);
      } else {
        if (action === 'cancel-sos') performCancelCountdown();
        else await performDisarm();
      }
    },
    [appendLog, performCancelCountdown, performDisarm, settings.cancelLockEnabled]
  );

  const handleToggleArm = async () => {
    if (phase === 'armed') {
      // Stop Monitoring stops immediately with zero PIN friction
      await performDisarm();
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
    void requestProtectedAction('cancel-sos');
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
    startCountdown('Triggered by: Test SOS Trigger');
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
    contacts: EmergencyContact[];
  }) => {
    const next: PingSettings = {
      ...settings,
      userName: profile.userName,
      userPhone: profile.userPhone,
      contactName: profile.contactName,
      contactPhone: profile.contactPhone,
      onboardingCompleted: true,
    };
    updateSettings(next);

    const updatedContacts = profile.contacts.length > 0 ? profile.contacts : contacts;
    setContacts(updatedContacts);
    saveContacts(updatedContacts);

    setSetupStep('done');
    setEditingProfile(false);
    const savedNames = updatedContacts
      .map((c) => (c.relation ? `${c.name} (${c.relation})` : c.name))
      .join(', ');
    appendLog(
      savedNames ? `Profile saved (${savedNames})` : `Profile saved (${profile.contactName})`,
      'emerald'
    );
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
        initialContacts={contacts}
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

  const requiredSpikes = activeTrigger.requiredSpikes;
  const isArmed = phase === 'armed';
  const remainingClaps = Math.max(0, requiredSpikes - audio.spikeCount);
  const patternSubtitle = getHomeTriggerSubtitle(settings);
  const activeMethodLabel = getTriggerMethodLabel(activeTrigger);
  const hasTapTriggerArmed = isArmed && activeTrigger.mode === 'tap';
  const isPhraseActive = activeTrigger.mode === 'phrase';
  const isTapOnlyActive = activeTrigger.mode === 'tap';
  const speechSupported = isSpeechRecognitionSupported();

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <div className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-outline flex flex-col overflow-hidden">
        {/* Screen 2: Main Monitoring Dashboard (Home) */}
        {activeTab === 'home' && (
          <div className="flex-1 min-h-0 flex flex-col justify-between">
            {/* 1. Top Bar (56px, surface, subtle bottom border) */}
            <header className="shrink-0 h-[56px] ping-header px-4 flex items-center justify-between gap-2 relative z-10">
              <div className="flex items-center gap-2 shrink-0">
                <img
                  src="/ping-icon.png"
                  alt="Ping"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <span className="font-display text-[17px] font-extrabold tracking-tight text-sand-beige">
                  PING
                </span>
              </div>

              <span
                role="status"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold ${
                  isArmed
                    ? 'bg-gradient-to-r from-olive-green/50 via-deep-teal to-surface-container border border-olive-green text-sand-beige'
                    : 'bg-surface-container border border-outline text-on-surface-variant'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isArmed ? 'bg-terracotta-clay' : 'bg-on-surface-variant/60'
                  }`}
                  aria-hidden="true"
                />
                {isArmed ? 'Listening' : 'Monitoring OFF'}
              </span>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                aria-label="Profile and Settings"
                className="w-9 h-9 rounded-full bg-surface-container border border-outline flex items-center justify-center text-sand-beige hover:bg-surface-container-high transition-colors shrink-0"
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            {/* Inner Content: Zero-Scroll Compact Rhythm */}
            <main className="flex-1 min-h-0 px-4 py-3 flex flex-col justify-between gap-2.5">
              {lowBatteryBanner && (
                <div
                  role="alert"
                  className="shrink-0 rounded-xl bg-secondary-container border border-terracotta-clay/60 px-3 py-2 flex items-start justify-between gap-2 text-[11.5px] font-medium text-sand-beige"
                >
                  <span className="inline-flex items-start gap-1.5 leading-snug">
                    <BatteryLow
                      className="w-4 h-4 shrink-0 mt-0.5 text-terracotta-clay"
                      aria-hidden="true"
                    />
                    <span>{lowBatteryBanner}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLowBatteryBanner(null)}
                    aria-label="Dismiss low battery warning"
                    className="p-0.5 text-on-surface-variant hover:text-sand-beige shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* 2. Hero Listening Zone */}
              <section
                onClick={
                  hasTapTriggerArmed
                    ? () => {
                        audio.registerScreenTap();
                      }
                    : undefined
                }
                className={`flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-3 ${
                  hasTapTriggerArmed ? 'cursor-pointer select-none' : ''
                }`}
                aria-label="Monitoring trigger area"
              >
                <div className="relative z-10 flex items-center justify-center">
                  {/* Subtle flanking waveform ticks */}
                  <div
                    className="hidden sm:flex items-center gap-1 mr-4"
                    aria-hidden="true"
                  >
                    <span
                      className={`w-1 h-3 rounded-full ${
                        isArmed ? 'bg-olive-green' : 'bg-outline'
                      }`}
                    />
                    <span
                      className={`w-1 h-5 rounded-full ${
                        isArmed ? 'bg-sand-beige/85' : 'bg-outline'
                      }`}
                    />
                    <span
                      className={`w-1 h-3.5 rounded-full ${
                        isArmed ? 'bg-terracotta-clay/80' : 'bg-outline'
                      }`}
                    />
                  </div>

                  {/* 3 Concentric Stitch Rings + Central Mic Button */}
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <span
                      className={`absolute inset-0 rounded-full border ${
                        isArmed
                          ? 'ping-gold-ring-outer animate-ring-pulse-light'
                          : 'border-outline bg-surface-container/35'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`absolute inset-3.5 rounded-full border ${
                        isArmed
                          ? 'ping-gold-ring-mid animate-ring-pulse-light'
                          : 'border-outline bg-surface-container/35'
                      }`}
                      style={{ animationDelay: '0.4s' }}
                      aria-hidden="true"
                    />
                    <span
                      className={`absolute inset-7 rounded-full border ${
                        isArmed
                          ? 'ping-gold-ring-inner'
                          : 'border-outline/70 bg-surface-container/55'
                      }`}
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      onClick={(e) => {
                        if (hasTapTriggerArmed) {
                          e.stopPropagation();
                          audio.registerScreenTap();
                          return;
                        }
                        void handleToggleArm();
                      }}
                      aria-label={
                        hasTapTriggerArmed
                          ? 'Tap for Screen Tap Pattern'
                          : isArmed
                          ? 'Stop monitoring'
                          : 'Start monitoring'
                      }
                      className={`relative z-10 w-[84px] h-[84px] rounded-full flex items-center justify-center transition-all active:scale-95 ${
                        isArmed
                          ? 'ping-mic-btn-armed'
                          : 'ping-mic-btn-idle'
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
                        isArmed ? 'bg-terracotta-clay/80' : 'bg-outline'
                      }`}
                    />
                    <span
                      className={`w-1 h-5 rounded-full ${
                        isArmed ? 'bg-sand-beige/85' : 'bg-outline'
                      }`}
                    />
                    <span
                      className={`w-1 h-3 rounded-full ${
                        isArmed ? 'bg-olive-green' : 'bg-outline'
                      }`}
                    />
                  </div>
                </div>

                <div className="relative z-10 flex flex-col items-center gap-1">
                  <h1 className="font-headline text-[20px] font-bold tracking-tight text-sand-beige leading-tight">
                    {isArmed
                      ? isTapOnlyActive
                        ? 'Tap screen to trigger SOS'
                        : 'Listening for your safety'
                      : 'Tap to start monitoring'}
                  </h1>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container border border-outline text-[10.5px] font-semibold text-sand-beige">
                    {activeMethodLabel}
                  </span>
                  <p className="text-[13px] text-on-surface-variant">{patternSubtitle}</p>
                </div>

                {audio.micError && (
                  <p className="relative z-10 w-full rounded-xl bg-error-container border border-error/50 px-3 py-2 text-[12px] font-medium text-on-error-container">
                    {audio.micError}
                  </p>
                )}
              </section>

              {/* 3. Compact Trigger Monitor Card */}
              <article className="shrink-0 ping-wave-card rounded-2xl p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[10.5px] font-bold tracking-[0.08em] uppercase">
                  <span className="text-on-surface-variant">
                    {isTapOnlyActive
                      ? 'SCREEN TAP PATTERN'
                      : isPhraseActive
                      ? 'SPOKEN WORD TRIGGER'
                      : 'SOUND DETECTION'}
                  </span>
                  <span
                    className={isArmed ? 'text-sand-beige' : 'text-on-surface-variant'}
                  >
                    {isArmed
                      ? isTapOnlyActive
                        ? 'TAP READY'
                        : isPhraseActive
                        ? 'SPEECH ACTIVE'
                        : 'AUDIO ACTIVE'
                      : isTapOnlyActive
                      ? 'IDLE'
                      : isPhraseActive
                      ? 'SPEECH IDLE'
                      : 'AUDIO IDLE'}
                  </span>
                </div>

                {isPhraseActive ? (
                  <div className="rounded-xl bg-surface/75 border border-outline px-3 py-2 flex flex-col gap-1 text-left">
                    <p className="text-[11.5px] font-semibold text-sand-beige tabular-nums truncate">
                      Heard:{' '}
                      <span className="font-medium text-on-surface-variant">
                        {audio.lastHeardTranscript
                          ? `"${audio.lastHeardTranscript}"`
                          : '—'}
                      </span>{' '}
                      | Matches: {audio.speechMatchCount} / {requiredSpikes}
                    </p>
                    {!speechSupported ? (
                      <p className="text-[11px] font-medium text-on-error-container leading-snug">
                        Web Speech API is not supported in this browser. Open Ping in Chrome or Edge for Spoken Word triggers.
                      </p>
                    ) : (
                      <p className="text-[10.5px] text-on-surface-variant">
                        Volume/impulse detector OFF while Spoken Word is active.
                      </p>
                    )}
                  </div>
                ) : isTapOnlyActive ? (
                  <div className="rounded-xl bg-surface/75 border border-outline px-3 py-2.5 flex flex-col items-center gap-1 text-center">
                    <span className="text-[12.5px] font-bold text-sand-beige tabular-nums">
                      Taps: {audio.spikeCount} / {requiredSpikes}
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      {isArmed
                        ? 'Tap rapidly anywhere in the monitoring area above (microphone off).'
                        : 'Works silently without the microphone once started.'}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <Visualizer
                      waveformRef={audio.waveformRef}
                      threshold={settings.threshold}
                      phase={phase}
                      spikeCount={audio.spikeCount}
                      isListening={audio.isListening}
                    />
                    <div className="flex items-center justify-between gap-2 text-[11px] text-on-surface-variant tabular-nums">
                      <span className="truncate font-medium text-sand-beige">
                        {audio.isModelLoading
                          ? 'Loading AI sound model...'
                          : audio.liveStatusText
                          ? audio.liveStatusText
                          : `Detected: ${audio.spikeCount} / ${requiredSpikes}`}
                      </span>
                      {!audio.isModelLoading && (
                        <span className="shrink-0">
                          {activeTrigger.isCustom
                            ? '3.5s · 250ms'
                            : '4s · 300ms'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-outline flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold tracking-[0.08em] uppercase text-on-surface-variant">
                      {activeTrigger.unitLabel} DETECTION
                    </span>
                    <span className="text-[11px] text-on-surface-variant tabular-nums">
                      {audio.spikeCount > 0
                        ? `Waiting for ${remainingClaps} more`
                        : 'Ready'}
                    </span>
                  </div>

                  <div
                    className={`grid gap-1.5 ${
                      requiredSpikes === 1
                        ? 'grid-cols-1'
                        : requiredSpikes === 2
                        ? 'grid-cols-2'
                        : requiredSpikes === 4
                        ? 'grid-cols-4'
                        : requiredSpikes === 5
                        ? 'grid-cols-5'
                        : 'grid-cols-3'
                    }`}
                  >
                    {Array.from({ length: requiredSpikes }).map((_, idx) => {
                      const detected = idx < audio.spikeCount;
                      return (
                        <div
                          key={idx}
                          className={`h-8 rounded-full flex items-center justify-center text-[10.5px] font-bold tracking-wide transition-colors ${
                            detected
                              ? 'bg-gradient-to-br from-sand-beige to-terracotta-clay text-on-primary border border-sand-beige/60'
                              : 'bg-surface/75 border border-outline text-on-surface-variant'
                          }`}
                        >
                          {detected
                            ? `${activeTrigger.unitLabel} ${idx + 1} ✓`
                            : `${activeTrigger.unitLabel} ${idx + 1}`}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>

              {/* 4. Primary Action Row: Monitor Toggle + One-Tap SOS */}
              <div className="shrink-0 grid grid-cols-[1fr_auto] gap-2">
                <button
                  type="button"
                  onClick={handleToggleArm}
                  className={`h-12 rounded-xl active:scale-[0.99] transition-all text-[14.5px] font-semibold inline-flex items-center justify-center gap-2 ${
                    isArmed ? 'ping-btn-dark' : 'ping-btn-gold'
                  }`}
                >
                  {audio.isModelLoading ? (
                    <span>Loading AI sound model...</span>
                  ) : audio.micStatus === 'requesting' ? (
                    <span>Requesting Mic...</span>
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

                <button
                  type="button"
                  onClick={() => {
                    audio.setPaused(true);
                    startCountdown('Triggered by: One-tap SOS');
                  }}
                  className="h-12 px-4 rounded-xl bg-error-deep hover:bg-error border border-error active:scale-[0.98] transition-all text-white text-[13.5px] font-extrabold tracking-wide shrink-0"
                >
                  SOS
                </button>
              </div>

              {/* 5. Emergency Contact Strip */}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="shrink-0 w-full rounded-xl ping-contact-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-[0.08em] uppercase text-sand-beige">
                    EMERGENCY CONTACTS ({contacts.filter((c) => c.enabled).length || (settings.contactPhone ? 1 : 0)})
                  </div>
                  <div className="text-[13.5px] font-bold text-sand-beige truncate leading-tight mt-0.5">
                    {(() => {
                      const enabledList = contacts.filter((c) => c.enabled);
                      const primary = enabledList[0];
                      const primaryLabel = primary
                        ? primary.relation
                          ? `${primary.relation} (${primary.name})`
                          : primary.name
                        : settings.contactName.trim() || 'Not configured';
                      const extra = enabledList.length - 1;
                      return extra > 0 ? `${primaryLabel} + ${extra} more` : primaryLabel;
                    })()}
                  </div>
                  <div className="text-[11.5px] text-on-surface-variant tabular-nums truncate">
                    {contacts.find((c) => c.enabled)?.phone ||
                      settings.contactPhone.trim() ||
                      'Tap to add number'}
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                    audio.micStatus === 'denied' || audio.micStatus === 'error'
                      ? 'bg-error-container border border-error/50 text-on-error-container'
                      : 'bg-status-active-container border border-olive-green text-sand-beige'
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
            contacts={contacts}
            battery={battery}
            lowBatterySettings={lowBatterySettings}
            micStatus={audio.micStatus}
            geoStatus={geo.status}
            onChange={updateSettings}
            onContactsChange={updateContacts}
            onLowBatteryChange={updateLowBatterySettings}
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
          stealthMode={settings.stealthCountdown}
          cancelLocked={
            settings.cancelLockEnabled &&
            (hasDeviceLockCredential() || hasAppPin())
          }
          showPinFallbackLink={
            settings.cancelLockEnabled &&
            getLockMode() === 'device' &&
            hasDeviceLockCredential() &&
            hasAppPin()
          }
          onToggleSound={() =>
            updateSettings({
              ...settings,
              alarmSoundEnabled: !settings.alarmSoundEnabled,
            })
          }
          onCancel={handleCancelCountdown}
          onUsePinFallback={() => setPinModalAction('cancel-sos')}
        />
      )}

      {/* First-Time Security Lock Onboarding Modal */}
      {showSecurityOnboarding && setupStep === 'done' && !editingProfile && (
        <SecurityOnboardingModal
          onComplete={(mode) => {
            updateSettings({
              ...settings,
              cancelLockEnabled: true,
            });
            setShowSecurityOnboarding(false);
            appendLog(
              mode === 'device'
                ? 'Device lock screen enabled'
                : '4-digit Cancel Lock PIN set',
              'emerald'
            );
          }}
          onSkip={() => {
            setShowSecurityOnboarding(false);
            appendLog('Security lock setup skipped', 'neutral');
          }}
        />
      )}

      {/* 4-Digit Manual PIN Lock Modal */}
      {pinModalAction && (
        <PinLockModal
          title={
            pinModalAction === 'cancel-sos'
              ? 'Unlock to Cancel SOS'
              : 'Unlock to Stop Monitoring'
          }
          subtitle="Verify your identity to proceed."
          secondsLeft={pinModalAction === 'cancel-sos' ? secondsLeft : null}
          showDeviceFallback={hasDeviceLockCredential()}
          onUseDeviceLock={() => {
            const action = pinModalAction;
            setPinModalAction(null);
            void (async () => {
              const verified = await verifyDeviceLock();
              if (verified && !dispatchLockRef.current) {
                if (action === 'cancel-sos') performCancelCountdown();
                else await performDisarm();
              }
            })();
          }}
          onVerified={() => {
            if (pinModalAction === 'cancel-sos') performCancelCountdown();
            else void performDisarm();
          }}
          onClose={() => setPinModalAction(null)}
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
