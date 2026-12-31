import { FormEvent, useEffect, useState } from 'react';
import { Fingerprint, Lock } from 'lucide-react';
import {
  isPlatformAuthAvailable,
  registerDeviceLock,
  setAppPin,
  setLockMode,
} from '../utils/securityLock';

const SECURITY_ONBOARDED_KEY = 'ping_security_onboarded';

interface SecurityOnboardingModalProps {
  onComplete: (mode: 'device' | 'pin') => void;
  onSkip: () => void;
}

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    navigator.maxTouchPoints > 1
  );
}

export default function SecurityOnboardingModal({
  onComplete,
  onSkip,
}: SecurityOnboardingModalProps) {
  const [platformAvailable, setPlatformAvailable] = useState(false);
  const [checkedPlatform, setCheckedPlatform] = useState(false);
  const [view, setView] = useState<'device' | 'pin'>('pin');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const onMobile = isMobileDevice();

  useEffect(() => {
    let active = true;
    void isPlatformAuthAvailable().then((avail) => {
      if (!active) return;
      setPlatformAvailable(avail);
      setView(onMobile && avail ? 'device' : 'pin');
      setCheckedPlatform(true);
    });
    return () => {
      active = false;
    };
  }, [onMobile]);

  async function handleEnableDeviceLock() {
    setError('');
    setBusy(true);
    const result = await registerDeviceLock();
    setBusy(false);

    if (result.ok) {
      setLockMode('device');
      try {
        window.localStorage.setItem(SECURITY_ONBOARDED_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      onComplete('device');
    } else {
      setError(result.error || 'Could not enable device lock screen.');
    }
  }

  async function handleSavePin(e: FormEvent) {
    e.preventDefault();
    setError('');

    const cleanPin = pin.replace(/[^\d]/g, '');
    const cleanConfirm = confirmPin.replace(/[^\d]/g, '');

    if (cleanPin.length !== 4) {
      setError('Enter exactly 4 digits for your PIN.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setError('PINs do not match. Please try again.');
      return;
    }

    setBusy(true);
    const ok = await setAppPin(cleanPin);
    setBusy(false);

    if (ok) {
      setLockMode('pin');
      try {
        window.localStorage.setItem(SECURITY_ONBOARDED_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      onComplete('pin');
    } else {
      setError('Could not save PIN in this browser.');
    }
  }

  function handleSkip() {
    try {
      window.localStorage.setItem(SECURITY_ONBOARDED_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    onSkip();
  }

  return (
    <div
      className="fixed inset-0 z-[60] h-[100dvh] bg-surface/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Set up Cancel Lock"
    >
      <div className="w-full max-w-[380px] rounded-2xl bg-surface-container border border-outline shadow-frame p-5 flex flex-col gap-4">
        {/* Header */}
        <header className="flex flex-col items-center text-center gap-2">
          <div className="w-16 h-16 rounded-2xl bg-[#F8F7F4] border border-sand-beige/50 flex items-center justify-center p-2 shadow-card">
            <img
              src="/ping-logo.png"
              alt="Ping logo"
              className="w-full h-full object-contain"
            />
          </div>
          <h2 className="font-headline text-[20px] font-bold tracking-tight text-sand-beige leading-tight">
            Protect your Cancel button
          </h2>
          <p className="text-[13px] text-on-surface-variant leading-snug">
            Require verification before anyone can cancel an active SOS
            countdown or stop monitoring.
          </p>
        </header>

        {!checkedPlatform ? (
          <div className="py-6 text-center text-[13px] text-on-surface-variant">
            Checking device security options...
          </div>
        ) : view === 'device' ? (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnableDeviceLock()}
              className="w-full min-h-[54px] px-4 rounded-xl ping-btn-gold disabled:opacity-60 text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Fingerprint className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight">
                {busy
                  ? 'Waiting for device...'
                  : 'Enable Phone Lock Screen (Fingerprint / Face / Pattern / PIN)'}
              </span>
            </button>

            {error && (
              <p className="text-[12px] font-medium text-on-error-container text-center">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setError('');
                setView('pin');
              }}
              className="text-[13px] font-semibold text-sand-beige hover:underline py-1"
            >
              Use a 4-digit PIN instead
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSavePin(e)} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-on-surface-variant inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Create 4-Digit Manual PIN
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => {
                  setError('');
                  setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                }}
                placeholder="Enter 4 digits"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-outline text-[15px] tracking-[0.25em] text-sand-beige tabular-nums placeholder:tracking-normal placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-on-surface-variant">
                Confirm 4-Digit PIN
              </span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => {
                  setError('');
                  setConfirmPin(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                }}
                placeholder="Re-enter 4 digits"
                className="w-full h-11 px-3.5 rounded-xl bg-surface border border-outline text-[15px] tracking-[0.25em] text-sand-beige tabular-nums placeholder:tracking-normal placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
              />
            </label>

            {error && (
              <p className="text-[12px] font-medium text-on-error-container text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-xl ping-btn-gold disabled:opacity-60 text-[14.5px] font-semibold transition-colors"
            >
              {busy ? 'Saving...' : 'Save PIN & Continue'}
            </button>

            {platformAvailable && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setView('device');
                }}
                className="text-[12.5px] font-semibold text-sand-beige hover:underline py-1 inline-flex items-center justify-center gap-1.5"
              >
                <Fingerprint className="w-4 h-4" aria-hidden="true" />
                <span>
                  {onMobile
                    ? 'Use Phone Lock Screen instead'
                    : 'Use Windows Hello / Touch ID instead'}
                </span>
              </button>
            )}
          </form>
        )}

        {/* Skip for now */}
        <button
          type="button"
          onClick={handleSkip}
          className="text-[12.5px] font-medium text-on-surface-variant hover:text-sand-beige pt-1 border-t border-outline"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
