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

  // Support laptop keyboard typing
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
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-[340px] rounded-2xl bg-[#14211C] border border-[#2D423A] text-[#F2EFE9] p-5 flex flex-col gap-4 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[#3D2E12] border border-[#C4A468]/45 flex items-center justify-center text-[#C4A468]">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[16px] font-bold leading-tight">{title}</h2>
              {subtitle && (
                <p className="text-[12px] text-[#94A39B] mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN lock"
            className="w-8 h-8 rounded-full bg-[#0A0F0D] border border-[#2D423A] hover:border-[#C4A468]/45 flex items-center justify-center text-[#94A39B] hover:text-[#F2EFE9] shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live countdown reminder during active SOS */}
        {secondsLeft !== null && (
          <div className="rounded-lg bg-[#DC2626]/20 border border-[#DC2626]/50 px-3 py-1.5 text-center text-[12px] font-semibold text-red-200 tabular-nums">
            SOS dispatching in {String(Math.max(0, secondsLeft)).padStart(2, '0')}s
          </div>
        )}

        {/* 4 PIN Dots */}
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
                    ? 'bg-[#C4A468] border-[#C4A468] scale-110'
                    : error
                    ? 'border-[#EF4444]'
                    : 'border-[#2D423A]'
                }`}
              />
            ))}
          </div>
          <span className="h-4 text-[12px] font-medium text-red-400">
            {error || 'Enter your 4-digit PIN'}
          </span>
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 rounded-xl bg-[#0A0F0D] border border-[#2D423A] hover:border-[#C4A468]/50 hover:bg-[#182923] active:scale-95 text-[18px] font-bold text-[#F2EFE9] tabular-nums transition"
            >
              {digit}
            </button>
          ))}

          <div />

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-xl bg-[#0A0F0D] border border-[#2D423A] hover:border-[#C4A468]/50 hover:bg-[#182923] active:scale-95 text-[18px] font-bold text-[#F2EFE9] tabular-nums transition"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-12 rounded-xl bg-[#0A0F0D]/70 border border-[#2D423A] hover:bg-[#182923] active:scale-95 flex items-center justify-center text-[#94A39B] hover:text-[#F2EFE9] transition"
          >
            <Delete className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {showDeviceFallback && onUseDeviceLock && (
          <button
            type="button"
            onClick={onUseDeviceLock}
            className="w-full h-10 rounded-xl bg-[#3D2E12]/65 hover:bg-[#5C4314]/80 border border-[#C4A468]/45 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 text-[#E5C787]"
          >
            <Fingerprint className="w-4 h-4" aria-hidden="true" />
            <span>Use Phone Lock Screen instead</span>
          </button>
        )}
      </div>
    </div>
  );
}
