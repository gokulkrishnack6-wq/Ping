import { useCallback, useEffect, useRef, useState } from 'react';
import { BatteryLow, Mic, MicOff, Square, User, X } from 'lucide-react';
import ActivityView from './components/ActivityView';
import BackgroundPermissionModal from './components/BackgroundPermissionModal';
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
  isBgPermissionsOnboarded,
  isNativeAndroidApp,
  loadBackgroundProtectionEnabled,
  saveBackgroundProtectionEnabled,
  startNativeBackgroundService,
  stopNativeBackgroundService,
  subscribeNativeSosTrigger,
} from './utils/nativeBackground';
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
  const [showBgOnboarding, setShowBgOnboarding] = useState<boolean>(
    () => !isBgPermissionsOnboarded()
  );
  const [bgProtectionEnabled, setBgProtectionEnabled] = useState<boolean>(() =>
    loadBackgroundProtectionEnabled()
  );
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
    return subscribeNativeSosTrigger((source) => {
      startCountdown(source);
    });
  }, [startCountdown]);

  // Stay armed: auto-start & auto-resume mic listener on load/foreground/first gesture
  const autoArmTriedRef = useRef(false);
  useEffect(() => {
    if (
      setupStep !== 'done' ||
      editingProfile ||
      showBgOnboarding ||
      showSecurityOnboarding ||
      !bgProtectionEnabled
    ) {
      return;
    }

    let cancelled = false;
    let gestureAttached = false;

    const tryAutoArm = async () => {
      if (cancelled || phaseRef.current === 'countdown' || phaseRef.current === 'sent') {
        return;
      }
      if (audio.isListening && phaseRef.current === 'armed') {
        void wakeLock.requestWakeLock();
        return;
      }
      const ok = await audio.start();
      if (!cancelled && ok) {
        setPhase('armed');
        void wakeLock.requestWakeLock();
        geo.requestOnce();
      } else if (!cancelled && !gestureAttached) {
        // Browser blocked autoplay without a user gesture — arm silently on first tap/key
        gestureAttached = true;
        const onFirstGesture = () => {
          cleanupGesture();
          if (bgProtectionEnabled && phaseRef.current === 'idle') {
            void tryAutoArm();
          }
        };
        const cleanupGesture = () => {
          gestureAttached = false;
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('touchstart', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        };
        window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
        window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
        window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
      }
    };

    if (!autoArmTriedRef.current) {
      autoArmTriedRef.current = true;
      void tryAutoArm();
    }

    const handleResumeCheck = () => {
      if (document.visibilityState === 'visible' && bgProtectionEnabled) {
        void tryAutoArm();
      }
    };

    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
    };
  }, [
    audio,
    bgProtectionEnabled,
    editingProfile,
    geo,
    setupStep,
    showBgOnboarding,
    showSecurityOnboarding,
    wakeLock,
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
    setBgProtectionEnabled(false);
    saveBackgroundProtectionEnabled(false);
    void stopNativeBackgroundService();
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
      setBgProtectionEnabled(true);
      saveBackgroundProtectionEnabled(true);
      const wl = await wakeLock.requestWakeLock();
      geo.requestOnce();
      setPhase('armed');
      void startNativeBackgroundService({
        threshold: settings.threshold,
        userName: settings.userName,
      });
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
  const enabledContacts = contacts.filter((c) => c.enabled);
  const activeMethodLabel = getTriggerMethodLabel(activeTrigger);
  const hasTapTriggerArmed = isArmed && activeTrigger.mode === 'tap';
  const isPhraseActive = activeTrigger.mode === 'phrase';
  const isTapOnlyActive = activeTrigger.mode === 'tap';
  const speechSupported = isSpeechRecognitionSupported();
  const quickModes = [
    { id: '3-claps', label: 'Claps' },
    { id: '3-coughs', label: 'Coughs' },
    { id: '3-snaps', label: 'Snaps' },
  ] as const;

  const handleQuickMode = (id: '3-claps' | '3-coughs' | '3-snaps') => {
    const prevEnabled =
      settings.enabledTriggerIds && settings.enabledTriggerIds.length > 0
        ? settings.enabledTriggerIds
        : [settings.activeTriggerId || '3-claps'];
    const nextEnabled = prevEnabled.includes(id)
      ? prevEnabled
      : [id, ...prevEnabled];
    updateSettings({
      ...settings,
      activeTriggerId: id,
      enabledTriggerIds: nextEnabled,
      pattern: id === '3-coughs' ? 'cough-test' : '3-claps',
    });
    appendLog(`Trigger mode set to ${id}`, 'neutral');
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center lg:p-4">
      <div className="h-full w-full lg:max-w-[1280px] lg:rounded-[32px] bg-[#F8F7F6] lg:shadow-frame flex flex-col lg:flex-row overflow-hidden">
        {/* Desktop Left Sidebar (lg+) */}
        <div className="hidden lg:flex lg:shrink-0">
          <BottomNav
            activeTab={activeTab}
            onChange={setActiveTab}
            isArmed={isArmed}
          />
        </div>

        {/* Main Content Column */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Screen 2: Main Monitoring Dashboard (Home) */}
          {activeTab === 'home' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden tab-fade">
              {/* Mobile Top Header (< lg) */}
              <header className="lg:hidden shrink-0 px-5 pt-4 pb-2.5 flex items-center justify-between bg-[#F8F7F6]/90 backdrop-blur-md">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-white shadow-sm border border-black/[0.04] flex items-center justify-center p-1.5 shrink-0">
                    <img
                      src="/ping-icon.png"
                      alt="Ping"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <div className="text-[19px] font-extrabold tracking-tight leading-none text-[#111827]">
                      PING
                    </div>
                    <div className="text-[11px] font-medium text-[#6B7280] mt-0.5">
                      Emergency SOS
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  aria-label="Profile and Settings"
                  className="relative w-10 h-10 rounded-full bg-white shadow-sm border border-black/[0.04] flex items-center justify-center active:scale-95 transition shrink-0"
                >
                  <User className="w-5 h-5 text-gray-700" aria-hidden="true" />
                  <span
                    className={`absolute top-2 right-2 w-2 h-2 rounded-full ring-2 ring-white ${
                      isArmed ? 'bg-emerald-500' : 'bg-[#FF3B30]'
                    }`}
                  />
                </button>
              </header>

              {/* Desktop Top Header Bar (lg+) */}
              <header className="hidden lg:flex shrink-0 items-center justify-between px-7 pt-5 pb-3">
                <div>
                  <h1 className="text-[22px] font-extrabold tracking-tight text-[#111827] leading-tight">
                    Listening for your <span className="ping-text-gradient">safety</span>
                  </h1>
                  <p className="text-[12.5px] text-[#6B7280]">
                    {patternSubtitle} · Keep this window open for hands-free detection
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => geo.requestOnce()}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                      geo.status === 'ready'
                        ? 'bg-emerald-50 border-emerald-200/80 text-emerald-800'
                        : geo.status === 'denied'
                        ? 'bg-rose-50 border-rose-200 text-[#FF3B30]'
                        : 'bg-white border-black/[0.06] text-[#6B7280]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        geo.status === 'ready'
                          ? 'bg-emerald-500'
                          : geo.status === 'denied'
                          ? 'bg-[#FF3B30]'
                          : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {geo.status === 'ready'
                        ? `Location ON (±${Math.round(geo.location?.accuracy ?? 0)}m)`
                        : geo.status === 'denied'
                        ? 'Location denied'
                        : geo.status === 'locating'
                        ? 'Getting GPS...'
                        : 'Allow location'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    aria-label="Profile and Settings"
                    className="w-10 h-10 rounded-full bg-white shadow-sm border border-black/[0.05] flex items-center justify-center text-gray-700 hover:bg-gray-50 transition"
                  >
                    <User className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </header>

              {/* Main Body: Mobile 1-col scroll | Desktop 2-col zero-scroll */}
              <main className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden no-scrollbar px-5 lg:px-7 pb-5 pt-1 flex flex-col lg:grid lg:grid-cols-[1.05fr_0.95fr] gap-4 lg:gap-6">
                {/* Low-Battery Banner */}
                {lowBatteryBanner && (
                  <div
                    role="alert"
                    className="lg:col-span-2 shrink-0 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start justify-between gap-2 text-[12px] font-medium text-amber-900"
                  >
                    <span className="inline-flex items-start gap-2 leading-snug">
                      <BatteryLow
                        className="w-4 h-4 shrink-0 mt-0.5 text-amber-600"
                        aria-hidden="true"
                      />
                      <span>{lowBatteryBanner}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setLowBatteryBanner(null)}
                      aria-label="Dismiss low battery warning"
                      className="p-0.5 text-amber-700 hover:text-amber-950 shrink-0"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* LEFT COLUMN: Location Pill + Mode Switcher + Listening Orb + SOS CTA */}
                <section
                  className="flex flex-col items-center justify-between gap-3 lg:soft-card lg:rounded-3xl lg:p-6 lg:min-h-0"
                  aria-label="Acoustic monitor"
                >
                  {/* Mobile Location Pill */}
                  <div className="lg:hidden flex justify-center">
                    <button
                      type="button"
                      onClick={() => geo.requestOnce()}
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] font-semibold border shadow-sm active:scale-95 transition ${
                        geo.status === 'ready'
                          ? 'bg-emerald-50 border-emerald-200/70 text-emerald-800'
                          : geo.status === 'denied'
                          ? 'bg-rose-50 border-rose-200 text-[#FF3B30]'
                          : 'bg-white border-black/[0.06] text-[#6B7280]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          geo.status === 'ready'
                            ? 'bg-emerald-500'
                            : geo.status === 'denied'
                            ? 'bg-[#FF3B30]'
                            : 'bg-amber-400'
                        }`}
                      />
                      <span>
                        {geo.status === 'ready'
                          ? 'Location sharing ON'
                          : geo.status === 'denied'
                          ? 'Location denied'
                          : geo.status === 'locating'
                          ? 'Locating GPS...'
                          : 'Tap to enable location'}
                      </span>
                    </button>
                  </div>

                  {/* Mobile Headline & Mode Switcher */}
                  <div className="text-center space-y-2">
                    <h1 className="lg:hidden text-[28px] font-extrabold tracking-tight leading-[1.12] text-[#111827]">
                      Listening for
                      <br />
                      your <span className="ping-text-gradient">safety</span>
                    </h1>
                    <p className="lg:hidden text-[12.5px] font-medium text-[#6B7280]">
                      {patternSubtitle}
                    </p>

                    <div
                      className="inline-flex p-1 rounded-full bg-white border border-black/[0.06] shadow-sm"
                      role="tablist"
                      aria-label="Quick trigger mode"
                    >
                      {quickModes.map((m) => {
                        const active = activeTrigger.id === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => handleQuickMode(m.id)}
                            className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition ${
                              active
                                ? 'ping-gradient text-white shadow-sm'
                                : 'text-[#6B7280] hover:text-[#111827]'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Central Interactive Listening Orb */}
                  <div
                    className={`flex flex-col items-center justify-center my-auto ${
                      isArmed ? '' : 'listening-paused'
                    }`}
                  >
                    <div className="relative w-[184px] h-[184px] flex items-center justify-center">
                      <span
                        className="pulse-ring absolute inset-0 rounded-full bg-[#FF512F]/15"
                        aria-hidden="true"
                      />
                      <span
                        className="pulse-ring delay-1 absolute inset-2 rounded-full bg-[#FF512F]/20"
                        aria-hidden="true"
                      />
                      <span
                        className="pulse-ring delay-2 absolute inset-5 rounded-full bg-[#FF7A3D]/20"
                        aria-hidden="true"
                      />
                      <span
                        className="absolute inset-6 rounded-full bg-gradient-to-br from-[#FF3B30]/10 to-[#FF8E53]/15"
                        aria-hidden="true"
                      />

                      {/* Flanking Animated Soundwaves */}
                      <div
                        className="absolute -left-2 flex items-center gap-[3px] h-8"
                        aria-hidden="true"
                      >
                        <span
                          className="wave-bar w-[3px] h-3 rounded-full bg-[#FF512F]/50"
                          style={{ animationDelay: '0.1s' }}
                        />
                        <span
                          className="wave-bar w-[3px] h-6 rounded-full bg-[#FF512F]/80"
                          style={{ animationDelay: '0.3s' }}
                        />
                        <span
                          className="wave-bar w-[3px] h-4 rounded-full bg-[#FF512F]/60"
                          style={{ animationDelay: '0.5s' }}
                        />
                      </div>

                      <div
                        className="absolute -right-2 flex items-center gap-[3px] h-8"
                        aria-hidden="true"
                      >
                        <span
                          className="wave-bar w-[3px] h-4 rounded-full bg-[#FF6B35]/60"
                          style={{ animationDelay: '0.2s' }}
                        />
                        <span
                          className="wave-bar w-[3px] h-6 rounded-full bg-[#FF6B35]/80"
                          style={{ animationDelay: '0.4s' }}
                        />
                        <span
                          className="wave-bar w-[3px] h-3 rounded-full bg-[#FF6B35]/50"
                          style={{ animationDelay: '0.6s' }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleArm}
                        aria-label={
                          isArmed ? 'Stop monitoring' : 'Start monitoring'
                        }
                        className={`relative z-10 w-[108px] h-[108px] rounded-full ring-[6px] ring-white flex items-center justify-center active:scale-95 transition-transform ${
                          isArmed
                            ? 'ping-gradient shadow-orb text-white'
                            : 'bg-gray-200 text-gray-600 shadow-soft'
                        }`}
                      >
                        {isArmed ? (
                          <Mic className="w-10 h-10" aria-hidden="true" />
                        ) : (
                          <MicOff className="w-9 h-9" aria-hidden="true" />
                        )}
                      </button>

                      {/* Mini Live Indicator Badge */}
                      <div
                        className="absolute bottom-6 right-6 w-8 h-8 rounded-full bg-white shadow-md border border-black/[0.04] flex items-center justify-center gap-[2px]"
                        aria-hidden="true"
                      >
                        <span
                          className={`wave-bar w-[2.5px] h-2.5 rounded-full ${
                            isArmed ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                          style={{ animationDelay: '0s' }}
                        />
                        <span
                          className={`wave-bar w-[2.5px] h-4 rounded-full ${
                            isArmed ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                          style={{ animationDelay: '0.2s' }}
                        />
                        <span
                          className={`wave-bar w-[2.5px] h-3 rounded-full ${
                            isArmed ? 'bg-emerald-500' : 'bg-gray-400'
                          }`}
                          style={{ animationDelay: '0.4s' }}
                        />
                      </div>
                    </div>

                    <div className="text-center mt-2 w-full max-w-[260px] flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleToggleArm}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F7F6] border border-black/[0.05] text-[12px] font-bold text-[#111827] hover:bg-gray-100 transition"
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isArmed
                              ? 'bg-emerald-500 animate-pulse'
                              : bgProtectionEnabled
                              ? 'bg-amber-400 animate-pulse'
                              : 'bg-gray-400'
                          }`}
                        />
                        <span>
                          {audio.micStatus === 'requesting'
                            ? 'Requesting microphone...'
                            : isArmed
                            ? 'Background Protection Active'
                            : bgProtectionEnabled
                            ? 'Re-arming mic… tap anywhere'
                            : 'Paused — tap to start'}
                        </span>
                      </button>

                      {/* Subtle live mic-level meter to confirm laptop/mobile mic input */}
                      <div
                        className="w-36 h-1.5 rounded-full bg-gray-200/80 overflow-hidden"
                        aria-hidden="true"
                        title="Live microphone input level"
                      >
                        <div
                          className="h-full rounded-full ping-gradient transition-all duration-75"
                          style={{
                            width: isArmed
                              ? `${Math.min(100, Math.round(audio.peakLevel * 100))}%`
                              : '0%',
                          }}
                        />
                      </div>

                      {isArmed && audio.lastFeedback && (
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            audio.lastFeedback.includes('detected')
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {audio.lastFeedback}
                        </span>
                      )}

                      <p className="text-[11px] text-[#6B7280] leading-snug">
                        {isNativeAndroidApp()
                          ? 'Android Foreground Service protects you even when locked.'
                          : geo.status === 'denied'
                          ? 'Enable Location → Allow while using the app (or install the Ping Android APK for Allow all the time).'
                          : 'For closed-app clap detection and permanent "Allow all the time" location, install the Ping Android APK.'}
                      </p>
                    </div>
                  </div>

                  {audio.micError && (
                    <p className="w-full rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-[12px] font-medium text-[#FF3B30] text-center">
                      {audio.micError}
                    </p>
                  )}

                  {/* Full-width SOS CTA + Secondary Monitor Toggle */}
                  <div className="w-full flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audio.setPaused(true);
                        startCountdown('Triggered by: One-tap SOS');
                      }}
                      className="w-full min-h-[54px] ping-gradient text-white rounded-full px-5 flex items-center justify-between shadow-sos active:scale-[0.98] transition-transform"
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-[12px] font-extrabold">
                          !
                        </span>
                        <span className="text-[15px] font-extrabold tracking-wide">
                          SOS{' '}
                          <span className="font-medium text-white/90 text-[13px] ml-1">
                            Tap to alert now
                          </span>
                        </span>
                      </span>
                      <span className="text-white/90 text-[18px] leading-none">
                        ›
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleArm}
                      className="w-full h-10 rounded-full bg-white lg:bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.06] text-[12.5px] font-semibold text-[#374151] inline-flex items-center justify-center gap-2 transition"
                    >
                      {isArmed ? (
                        <>
                          <Square
                            className="w-3 h-3 fill-current text-[#FF4B2B]"
                            aria-hidden="true"
                          />
                          <span>Pause Listening</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          <span>Start Listening</span>
                        </>
                      )}
                    </button>
                  </div>
                </section>

                {/* RIGHT COLUMN: 3-Step Trigger Sequence + Live Waveform + Contacts Summary */}
                <div className="flex flex-col gap-4 lg:min-h-0 lg:overflow-hidden">
                  {/* Trigger Sequence & Live Waveform Card */}
                  <article className="soft-card rounded-3xl p-4 lg:p-5 shrink-0 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold text-[#6B7280] uppercase tracking-wider">
                        Trigger Sequence
                      </span>
                      <button
                        type="button"
                        onClick={handleSimulateTrigger}
                        className="text-[12px] font-bold text-[#FF4B2B] hover:opacity-80 active:scale-95 transition"
                      >
                        Test SOS ›
                      </button>
                    </div>

                    {/* Circular Step Progress Indicators */}
                    <div className="relative flex items-center justify-between px-2 py-1">
                      <div
                        className="absolute left-10 right-10 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-gray-200 z-0"
                        aria-hidden="true"
                      />
                      {Array.from({ length: requiredSpikes }).map((_, idx) => {
                        const detected = idx < audio.spikeCount;
                        return (
                          <div
                            key={idx}
                            className={`relative z-10 w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center transition-all duration-300 shadow-sm ${
                              detected
                                ? 'ping-gradient border-2 border-white text-white scale-105 shadow-md'
                                : 'bg-white border-2 border-gray-200 text-[#111827]'
                            }`}
                          >
                            <span
                              className={`text-[9.5px] font-semibold uppercase ${
                                detected ? 'text-white/85' : 'text-gray-400'
                              }`}
                            >
                              {activeTrigger.unitLabel}
                            </span>
                            <span className="text-[17px] font-extrabold leading-tight tabular-nums">
                              {idx + 1}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <p className="text-center text-[11px] font-medium text-[#6B7280]">
                      {audio.spikeCount > 0
                        ? `Waiting for ${remainingClaps} more to start countdown`
                        : isPhraseActive
                        ? `Say your phrase (${activeMethodLabel})`
                        : isTapOnlyActive
                        ? 'Tap the screen rapidly to trigger SOS'
                        : `Make ${requiredSpikes} consecutive sounds to start stealth countdown`}
                    </p>

                    <div className="pt-2 border-t border-gray-100">
                      <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase text-[#9CA3AF] mb-1">
                        <span>{isPhraseActive ? 'Spoken Word' : isTapOnlyActive ? 'Screen Tap' : 'Live Mic Level'}</span>
                        <span className={isArmed ? 'text-emerald-600' : ''}>
                          {isArmed ? 'Active' : 'Idle'}
                        </span>
                      </div>
                      {isPhraseActive ? (
                        <div className="rounded-2xl bg-[#F8F7F6] px-3 py-2 text-[11.5px] text-[#374151] tabular-nums">
                          Heard:{' '}
                          <strong className="text-[#111827]">
                            {audio.lastHeardTranscript ? `"${audio.lastHeardTranscript}"` : '—'}
                          </strong>{' '}
                          · {audio.speechMatchCount}/{requiredSpikes}
                          {!speechSupported && (
                            <span className="block text-[#FF3B30] mt-0.5">
                              Use Chrome or Edge for Spoken Word triggers.
                            </span>
                          )}
                        </div>
                      ) : isTapOnlyActive ? (
                        <button
                          type="button"
                          onClick={() => hasTapTriggerArmed && audio.registerScreenTap()}
                          className="w-full h-11 rounded-2xl bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.06] text-[12.5px] font-bold text-[#111827] transition"
                        >
                          {hasTapTriggerArmed
                            ? `Tap here (${audio.spikeCount}/${requiredSpikes})`
                            : 'Start listening to enable tap trigger'}
                        </button>
                      ) : (
                        <Visualizer
                          waveformRef={audio.waveformRef}
                          threshold={settings.threshold}
                          phase={phase}
                          spikeCount={audio.spikeCount}
                          isListening={audio.isListening}
                        />
                      )}
                    </div>
                  </article>

                  {/* Emergency Contacts Summary Card */}
                  <article className="soft-card rounded-3xl p-4 lg:p-5 flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between mb-3 shrink-0">
                      <div>
                        <h2 className="text-[14px] font-bold text-[#111827] leading-tight">
                          Emergency contacts
                        </h2>
                        <p className="text-[11px] text-[#6B7280] mt-0.5">
                          {enabledContacts.length}{' '}
                          {enabledContacts.length === 1 ? 'person' : 'people'} will
                          be alerted via WhatsApp &amp; SMS
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="text-[12px] font-semibold text-[#FF4B2B] hover:opacity-80"
                      >
                        Manage ›
                      </button>
                    </div>

                    {enabledContacts.length === 0 ? (
                      <div className="py-4 text-center text-[12.5px] text-[#6B7280]">
                        No contacts configured yet.{' '}
                        <button
                          type="button"
                          onClick={() => setActiveTab('settings')}
                          className="font-bold text-[#FF4B2B] underline"
                        >
                          Add a contact
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100 lg:flex-1 lg:min-h-0 lg:overflow-y-auto card-scroll pr-0.5">
                        {enabledContacts.map((contact) => {
                          const initials = contact.name
                            .split(' ')
                            .filter(Boolean)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()
                            .slice(0, 2);
                          return (
                            <div
                              key={contact.id}
                              className="flex items-center justify-between py-2.5 gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-10 h-10 rounded-full bg-rose-50 text-[#FF4B2B] font-bold text-[12.5px] flex items-center justify-center shrink-0">
                                  {initials || 'EC'}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[13.5px] font-bold text-[#111827] truncate">
                                    {contact.name}
                                  </div>
                                  <div className="text-[11px] text-[#6B7280] truncate tabular-nums">
                                    {contact.relation ? `${contact.relation} · ` : ''}
                                    {contact.channel === 'both'
                                      ? 'WA & SMS'
                                      : contact.channel.toUpperCase()}{' '}
                                    · {contact.phone}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="shrink-0 w-full mt-2 pt-3 border-t border-dashed border-gray-200 text-[12.5px] font-semibold text-[#FF4B2B] hover:opacity-80 transition"
                    >
                      + Add or edit contacts
                    </button>
                  </article>
                </div>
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
            bgProtectionEnabled={bgProtectionEnabled}
            micStatus={audio.micStatus}
            geoStatus={geo.status}
            onChange={updateSettings}
            onContactsChange={updateContacts}
            onLowBatteryChange={updateLowBatterySettings}
            onBgProtectionChange={(next) => {
              setBgProtectionEnabled(next);
              saveBackgroundProtectionEnabled(next);
              if (next) {
                void startNativeBackgroundService({
                  threshold: settings.threshold,
                  userName: settings.userName,
                });
                appendLog('Background protection enabled', 'emerald');
              } else {
                void stopNativeBackgroundService();
                appendLog('Background protection paused', 'neutral');
              }
            }}
            onOpenPermissions={() => setShowBgOnboarding(true)}
            onEditProfile={() => setEditingProfile(true)}
            onSimulateTrigger={handleSimulateTrigger}
          />
        )}

        </div>

        {/* Mobile / Tablet Bottom Navigation Bar (< lg) */}
        <div className="lg:hidden shrink-0">
          <BottomNav
            activeTab={activeTab}
            onChange={setActiveTab}
            isArmed={isArmed}
          />
        </div>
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

      {/* First-Time Background Permission Onboarding Modal */}
      {showBgOnboarding &&
        setupStep === 'done' &&
        !editingProfile &&
        !showSecurityOnboarding && (
          <BackgroundPermissionModal
            onComplete={({ micGranted, geoGranted, notifGranted }) => {
              setShowBgOnboarding(false);
              saveBackgroundProtectionEnabled(true);
              setBgProtectionEnabled(true);
              appendLog(
                `Permissions setup: Mic ${micGranted ? 'ON' : 'OFF'}, GPS ${
                  geoGranted ? 'ON' : 'OFF'
                }, Notif ${notifGranted ? 'ON' : 'OFF'}`,
                micGranted ? 'emerald' : 'amber'
              );
              if (micGranted) {
                void startNativeBackgroundService({
                  threshold: settings.threshold,
                  userName: settings.userName,
                });
              }
            }}
            onSkip={() => {
              setShowBgOnboarding(false);
              appendLog('Background permission setup skipped', 'neutral');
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
