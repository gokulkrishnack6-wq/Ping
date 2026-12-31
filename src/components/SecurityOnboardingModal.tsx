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
      className="fixed inset-0 z-[60] h-[100dvh] bg-[#111827]/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Set up Cancel Lock"
    >
      <div className="w-full max-w-[390px] rounded-3xl bg-white border border-black/[0.06] shadow-2xl p-6 flex flex-col gap-4 tab-fade">
        <header className="flex flex-col items-center text-center gap-2.5">
          <div className="w-16 h-16 rounded-2xl bg-[#F8F7F6] border border-black/[0.05] flex items-center justify-center p-2 shadow-sm">
            <img
              src="/ping-logo.png"
              alt="Ping logo"
              className="w-full h-full object-contain"
            />
          </div>
          <h2 className="text-[20px] font-extrabold tracking-tight text-[#111827] leading-tight">
            Protect your Cancel button
          </h2>
          <p className="text-[13px] text-[#6B7280] leading-snug">
            Require verification before anyone can cancel an active SOS
            countdown or pause monitoring.
          </p>
        </header>

        {!checkedPlatform ? (
          <div className="py-6 text-center text-[13px] text-[#6B7280]">
            Checking device security options...
          </div>
        ) : view === 'device' ? (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnableDeviceLock()}
              className="w-full min-h-[52px] px-4 rounded-full ping-gradient disabled:opacity-60 text-white shadow-sos text-[14px] font-bold inline-flex items-center justify-center gap-2 transition"
            >
              <Fingerprint className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="leading-tight">
                {busy
                  ? 'Waiting for device...'
                  : 'Enable Phone Lock Screen'}
              </span>
            </button>
            <p className="text-[11px] text-[#6B7280] text-center">
              Uses Fingerprint, Face ID, Pattern, or your device PIN.
            </p>

            {error && (
              <p className="text-[12px] font-medium text-[#FF3B30] text-center">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setError('');
                setView('pin');
              }}
              className="text-[13px] font-semibold text-[#FF4B2B] hover:opacity-80 py-1"
            >
              Use a 4-digit PIN instead
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSavePin(e)} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#6B7280] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Create 4-Digit PIN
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
                className="w-full h-11 px-3.5 rounded-2xl bg-[#F8F7F6] border border-gray-200 text-[15px] tracking-[0.25em] text-[#111827] tabular-nums placeholder:tracking-normal placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-semibold text-[#6B7280]">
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
                className="w-full h-11 px-3.5 rounded-2xl bg-[#F8F7F6] border border-gray-200 text-[15px] tracking-[0.25em] text-[#111827] tabular-nums placeholder:tracking-normal placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
              />
            </label>

            <p className="text-[11px] text-[#6B7280]">
              Stored locally as a SHA-256 hash — never sent to any server.
            </p>

            {error && (
              <p className="text-[12px] font-medium text-[#FF3B30] text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-full ping-gradient disabled:opacity-60 text-white shadow-sos text-[14.5px] font-bold transition"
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
                className="text-[12.5px] font-semibold text-[#FF4B2B] hover:opacity-80 py-1 inline-flex items-center justify-center gap-1.5"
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

        <button
          type="button"
          onClick={handleSkip}
          className="text-[12.5px] font-medium text-[#6B7280] hover:text-[#111827] pt-2 border-t border-gray-100"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}
