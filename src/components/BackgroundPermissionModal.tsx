import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  CheckCircle2,
  MapPin,
  Mic,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { markBgPermissionsOnboarded } from '../utils/nativeBackground';

type PermState = 'pending' | 'granted' | 'denied';

interface BackgroundPermissionModalProps {
  onComplete: (results: {
    micGranted: boolean;
    geoGranted: boolean;
    notifGranted: boolean;
  }) => void;
  onSkip: () => void;
}

export default function BackgroundPermissionModal({
  onComplete,
  onSkip,
}: BackgroundPermissionModalProps) {
  const [micState, setMicState] = useState<PermState>('pending');
  const [geoState, setGeoState] = useState<PermState>('pending');
  const [notifState, setNotifState] = useState<PermState>(() => {
    if (typeof Notification === 'undefined') return 'pending';
    return Notification.permission === 'granted'
      ? 'granted'
      : Notification.permission === 'denied'
      ? 'denied'
      : 'pending';
  });
  const [busy, setBusy] = useState(false);

  // Sync existing granted/denied states silently so we never re-prompt unnecessarily
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    void navigator.permissions
      .query({ name: 'geolocation' })
      .then((res) => {
        if (res.state === 'granted') setGeoState('granted');
        else if (res.state === 'denied') setGeoState('denied');
      })
      .catch(() => {});
  }, []);

  async function requestMic() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('denied');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicState('granted');
      return true;
    } catch {
      setMicState('denied');
      return false;
    }
  }

  async function requestLocation() {
    if (!navigator.geolocation) {
      setGeoState('denied');
      return false;
    }
    return new Promise<boolean>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => {
          setGeoState('granted');
          resolve(true);
        },
        () => {
          setGeoState('denied');
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
      );
    });
  }

  async function requestNotifications() {
    if (typeof Notification === 'undefined') {
      setNotifState('denied');
      return false;
    }
    try {
      const result = await Notification.requestPermission();
      const ok = result === 'granted';
      setNotifState(ok ? 'granted' : 'denied');
      return ok;
    } catch {
      setNotifState('denied');
      return false;
    }
  }

  async function handleAllowAll() {
    setBusy(true);
    const micOk = micState === 'granted' ? true : await requestMic();
    const geoOk = geoState === 'granted' ? true : await requestLocation();
    const notifOk = notifState === 'granted' ? true : await requestNotifications();
    setBusy(false);

    markBgPermissionsOnboarded();
    onComplete({
      micGranted: micOk,
      geoGranted: geoOk,
      notifGranted: notifOk,
    });
  }

  function handleContinue() {
    markBgPermissionsOnboarded();
    onComplete({
      micGranted: micState === 'granted',
      geoGranted: geoState === 'granted',
      notifGranted: notifState === 'granted',
    });
  }

  function handleSkip() {
    markBgPermissionsOnboarded();
    onSkip();
  }

  function renderBadge(state: PermState, onTap: () => void) {
    if (state === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Allowed
        </span>
      );
    }
    if (state === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#FF3B30] text-[11px] font-semibold shrink-0">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          Denied
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={onTap}
        className="px-2.5 py-1 rounded-full bg-[#F8F7F6] hover:bg-orange-50 border border-gray-200 text-[#FF4B2B] text-[11px] font-semibold shrink-0 transition"
      >
        Allow
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[65] h-[100dvh] bg-[#111827]/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enable always-on background protection"
    >
      <div className="w-full max-w-[420px] rounded-3xl bg-white border border-black/[0.06] shadow-2xl p-6 flex flex-col gap-4 tab-fade max-h-[92vh] overflow-y-auto card-scroll">
        <header className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-[#FF3B30]/10 text-[#FF4B2B] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-[20px] font-extrabold tracking-tight text-[#111827] leading-tight">
            Set up background protection
          </h2>
          <p className="text-[12.5px] text-[#6B7280] leading-snug">
            Grant these permissions once so Ping can detect emergencies and send
            alerts without delay.
          </p>
        </header>

        <div className="flex flex-col gap-2.5">
          <div className="rounded-2xl bg-[#F8F7F6] border border-black/[0.04] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white text-[#FF4B2B] shadow-sm flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-[#111827]">
                  Microphone
                </div>
                <div className="text-[11px] text-[#6B7280] leading-snug">
                  Listens locally for 3 claps or your sound trigger.
                </div>
              </div>
            </div>
            {renderBadge(micState, () => void requestMic())}
          </div>

          <div className="rounded-2xl bg-[#F8F7F6] border border-black/[0.04] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white text-emerald-600 shadow-sm flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-[#111827]">
                  Exact Location
                </div>
                <div className="text-[11px] text-[#6B7280] leading-snug">
                  Shares your live Google Maps pin in SOS alerts.
                </div>
              </div>
            </div>
            {renderBadge(geoState, () => void requestLocation())}
          </div>

          <div className="rounded-2xl bg-[#F8F7F6] border border-black/[0.04] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white text-sky-600 shadow-sm flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-[#111827]">
                  Notifications
                </div>
                <div className="text-[11px] text-[#6B7280] leading-snug">
                  Keeps a quiet status bar indicator while protecting you.
                </div>
              </div>
            </div>
            {renderBadge(notifState, () => void requestNotifications())}
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200/80 p-3.5 flex items-start gap-3">
            <BatteryCharging
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-[11.5px] text-amber-900 leading-snug">
              <strong>Battery Optimization tip (Android):</strong> Set battery
              usage for Ping (and TextBee) to <strong>Unrestricted</strong> so
              Android never pauses detection when the screen is off.
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[#6B7280] text-center leading-snug">
          Note: Web browsers require keeping this tab open. Use the Android APK
          for true closed-app / locked-screen listening.
        </p>

        <div className="flex flex-col gap-2">
          {micState === 'granted' && geoState === 'granted' ? (
            <button
              type="button"
              onClick={handleContinue}
              className="w-full min-h-[48px] rounded-full ping-gradient text-white shadow-sos text-[14.5px] font-bold transition"
            >
              Start Active Protection
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAllowAll()}
              className="w-full min-h-[48px] rounded-full ping-gradient disabled:opacity-60 text-white shadow-sos text-[14.5px] font-bold transition"
            >
              {busy ? 'Requesting Permissions...' : 'Allow All & Continue'}
            </button>
          )}

          <button
            type="button"
            onClick={handleSkip}
            className="text-[12.5px] font-medium text-[#6B7280] hover:text-[#111827] py-1"
          >
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
