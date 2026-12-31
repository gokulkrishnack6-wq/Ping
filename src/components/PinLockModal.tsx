import { useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock, X } from 'lucide-react';
import { verifyAppPin } from '../utils/securityLock';

interface PinLockModalProps {
  title: string;
  subtitle?: string;
  secondsLeft?: number | null;
  showDeviceFallback?: boolean;
  onUseDeviceLock?: () => void;
  onVerified: () => void;
  onClose: () => void;
}

export default function PinLockModal({
  title,
  subtitle,
  secondsLeft = null,
  showDeviceFallback = false,
  onUseDeviceLock,
  onVerified,
  onClose,
}: PinLockModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  async function checkPin(value: string) {
    const ok = await verifyAppPin(value);
    if (ok) {
      setPin('');
      setError('');
      onVerified();
      return;
    }
    setError('Incorrect PIN. Try again.');
    setShake(true);
    setPin('');
    window.setTimeout(() => setShake(false), 350);
  }

  function handleDigit(digit: string) {
    if (pin.length >= 4) return;
    const next = `${pin}${digit}`;
    setError('');
    setPin(next);
    if (next.length === 4) {
      void checkPin(next);
    }
  }

  function handleBackspace() {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#111827]/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-[350px] rounded-3xl bg-white border border-black/[0.06] text-[#111827] p-6 flex flex-col gap-4 shadow-2xl tab-fade">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#FF3B30]/10 flex items-center justify-center text-[#FF4B2B] shrink-0">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[16px] font-extrabold leading-tight">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[12px] text-[#6B7280] mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN lock"
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-600 shrink-0 transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {secondsLeft !== null && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2 text-center text-[12px] font-bold text-[#FF3B30] tabular-nums">
            SOS dispatching in {String(Math.max(0, secondsLeft)).padStart(2, '0')}s
          </div>
        )}

        <div
          className={`flex flex-col items-center gap-2 py-2 ${
            shake ? 'animate-pin-shake' : ''
          }`}
        >
          <div className="flex items-center gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all ${
                  idx < pin.length
                    ? 'bg-[#FF4B2B] border-[#FF4B2B] scale-110'
                    : error
                    ? 'border-[#FF3B30]'
                    : 'border-gray-300'
                }`}
              />
            ))}
          </div>
          <span
            className={`h-4 text-[12px] font-medium ${
              error ? 'text-[#FF3B30]' : 'text-[#6B7280]'
            }`}
          >
            {error || 'Enter your 4-digit PIN'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 rounded-2xl bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.04] active:scale-95 text-[18px] font-bold text-[#111827] tabular-nums transition"
            >
              {digit}
            </button>
          ))}

          <div />

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-2xl bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.04] active:scale-95 text-[18px] font-bold text-[#111827] tabular-nums transition"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-12 rounded-2xl bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.04] active:scale-95 flex items-center justify-center text-[#6B7280] hover:text-[#111827] transition"
          >
            <Delete className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {showDeviceFallback && onUseDeviceLock && (
          <button
            type="button"
            onClick={onUseDeviceLock}
            className="w-full min-h-[44px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 text-emerald-700 transition"
          >
            <Fingerprint className="w-4 h-4" aria-hidden="true" />
            <span>Use Phone Lock Screen instead</span>
          </button>
        )}
      </div>
    </div>
  );
}
