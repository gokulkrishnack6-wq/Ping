import { FormEvent, useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { normalizePhone } from '../utils/dispatch';

interface OnboardingScreenProps {
  initialUserName?: string;
  initialUserPhone?: string;
  initialContactName?: string;
  initialContactPhone?: string;
  mode?: 'onboarding' | 'edit';
  onBack?: () => void;
  onComplete: (profile: {
    userName: string;
    userPhone: string;
    contactName: string;
    contactPhone: string;
  }) => void;
}

const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+971', '+65'];

function splitCountryCode(raw: string): { code: string; number: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: '+91', number: '' };
  const match = trimmed.match(/^(\+\d{1,4})\s*(.*)$/);
  if (match) {
    return { code: match[1], number: match[2].trim() };
  }
  return { code: '+91', number: trimmed };
}

function combinePhone(code: string, number: string): string {
  const digits = number.replace(/[^\d]/g, '');
  return digits ? `${code}${digits}` : '';
}

interface FieldErrors {
  userName?: string;
  userPhone?: string;
  contactName?: string;
  contactPhone?: string;
}

export default function OnboardingScreen({
  initialUserName = '',
  initialUserPhone = '',
  initialContactName = '',
  initialContactPhone = '',
  mode = 'onboarding',
  onBack,
  onComplete,
}: OnboardingScreenProps) {
  const initialUserSplit = splitCountryCode(initialUserPhone);
  const initialContactSplit = splitCountryCode(initialContactPhone);

  const [userName, setUserName] = useState(initialUserName);
  const [userCode, setUserCode] = useState(
    COUNTRY_CODES.includes(initialUserSplit.code) ? initialUserSplit.code : '+91'
  );
  const [userNumber, setUserNumber] = useState(initialUserSplit.number);

  const [contactName, setContactName] = useState(initialContactName);
  const [contactCode, setContactCode] = useState(
    COUNTRY_CODES.includes(initialContactSplit.code)
      ? initialContactSplit.code
      : '+91'
  );
  const [contactNumber, setContactNumber] = useState(initialContactSplit.number);

  const [errors, setErrors] = useState<FieldErrors>({});

  const userPhoneValid =
    userNumber.replace(/[^\d]/g, '').length > 0 &&
    normalizePhone(combinePhone(userCode, userNumber)).isValid;

  function validate() {
    const nextErrors: FieldErrors = {};
    const fullUserPhone = combinePhone(userCode, userNumber);
    const fullContactPhone = combinePhone(contactCode, contactNumber);

    if (userName.trim().length < 2) {
      nextErrors.userName = 'Enter your full name.';
    }
    if (!userNumber.replace(/[^\d]/g, '')) {
      nextErrors.userPhone = 'Enter your phone number.';
    } else if (!normalizePhone(fullUserPhone).isValid) {
      nextErrors.userPhone = 'Enter a valid 10-digit number.';
    }
    if (contactName.trim().length < 2) {
      nextErrors.contactName = 'Enter emergency contact name.';
    }
    if (!contactNumber.replace(/[^\d]/g, '')) {
      nextErrors.contactPhone = 'Enter emergency contact number.';
    } else if (!normalizePhone(fullContactPhone).isValid) {
      nextErrors.contactPhone = 'Enter a valid 10-digit number.';
    }

    return {
      ok: Object.keys(nextErrors).length === 0,
      nextErrors,
      fullUserPhone,
      fullContactPhone,
    };
  }

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    const result = validate();
    setErrors(result.nextErrors);
    if (!result.ok) return;

    onComplete({
      userName: userName.trim(),
      userPhone: result.fullUserPhone,
      contactName: contactName.trim(),
      contactPhone: result.fullContactPhone,
    });
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <main className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-[#B8D5DF]/15 px-5 py-4 flex flex-col justify-between">
        {/* Header */}
        <header className="shrink-0 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={mode === 'edit' ? 'Back to Settings' : 'Back to Welcome'}
                className="w-10 h-10 rounded-full bg-[#1F4959]/55 border border-[#B8D5DF]/20 flex items-center justify-center text-white hover:bg-[#1F4959]/90 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-10 h-10" aria-hidden="true" />
            )}
            <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-ink-muted">
              {mode === 'edit' ? 'EDIT PROFILE' : 'QUICK SETUP'}
            </span>
          </div>

          <div>
            <h1 className="text-[22px] leading-tight font-bold tracking-tight text-ink">
              {mode === 'edit'
                ? 'Edit your safety profile'
                : 'Set up your safety profile'}
            </h1>
            <p className="text-[13px] text-ink-muted mt-0.5">
              Used when PING prepares your emergency alert.
            </p>
          </div>
        </header>

        {/* Compact 2-Group Form — Zero Scroll */}
        <form
          id="ping-profile-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-3 my-auto py-2"
        >
          {/* Personal Details Card */}
          <section className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#B8D5DF]">
              Personal Details
            </span>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-ink-muted">
                Full name
              </span>
              <input
                type="text"
                autoComplete="name"
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value);
                  if (errors.userName) {
                    setErrors((p) => ({ ...p, userName: undefined }));
                  }
                }}
                placeholder="e.g. Aarav Mehta"
                className="w-full h-11 px-3 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] text-white placeholder:text-[#5C7C89] focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
              />
              {errors.userName && (
                <span className="text-[11px] font-medium text-crimson-alert">
                  {errors.userName}
                </span>
              )}
            </label>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="user-phone"
                className="text-[12px] font-medium text-ink-muted"
              >
                Phone number
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Country code"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  className="h-11 px-2.5 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] font-medium text-white tabular-nums focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  id="user-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={userNumber}
                  onChange={(e) => {
                    setUserNumber(e.target.value);
                    if (errors.userPhone) {
                      setErrors((p) => ({ ...p, userPhone: undefined }));
                    }
                  }}
                  placeholder="98201 44510"
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] text-white tabular-nums placeholder:text-[#5C7C89] focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
                />
              </div>
              {errors.userPhone ? (
                <span className="text-[11px] font-medium text-crimson-alert">
                  {errors.userPhone}
                </span>
              ) : userPhoneValid ? (
                <span className="text-[11px] font-medium text-[#34D399] flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Valid mobile number
                </span>
              ) : null}
            </div>
          </section>

          {/* Emergency Contact Card */}
          <section className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#B8D5DF]">
              Emergency Contact
            </span>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-ink-muted">
                Contact name
              </span>
              <input
                type="text"
                value={contactName}
                onChange={(e) => {
                  setContactName(e.target.value);
                  if (errors.contactName) {
                    setErrors((p) => ({ ...p, contactName: undefined }));
                  }
                }}
                placeholder="e.g. Priya Sharma"
                className="w-full h-11 px-3 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] text-white placeholder:text-[#5C7C89] focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
              />
              {errors.contactName && (
                <span className="text-[11px] font-medium text-crimson-alert">
                  {errors.contactName}
                </span>
              )}
            </label>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="contact-phone"
                className="text-[12px] font-medium text-ink-muted"
              >
                Contact phone number
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Emergency contact country code"
                  value={contactCode}
                  onChange={(e) => setContactCode(e.target.value)}
                  className="h-11 px-2.5 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] font-medium text-white tabular-nums focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  id="contact-phone"
                  type="tel"
                  inputMode="tel"
                  value={contactNumber}
                  onChange={(e) => {
                    setContactNumber(e.target.value);
                    if (errors.contactPhone) {
                      setErrors((p) => ({ ...p, contactPhone: undefined }));
                    }
                  }}
                  placeholder="98765 43210"
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#011425]/55 border border-[#B8D5DF]/20 text-[14px] text-white tabular-nums placeholder:text-[#5C7C89] focus:bg-[#011425]/75 focus:border-[#B8D5DF] focus:outline-none"
                />
              </div>
              {errors.contactPhone && (
                <span className="text-[11px] font-medium text-crimson-alert">
                  {errors.contactPhone}
                </span>
              )}
            </div>
          </section>
        </form>

        {/* Bottom CTA */}
        <footer className="shrink-0 pt-1 pb-1">
          <button
            type="submit"
            form="ping-profile-form"
            className="w-full min-h-[52px] rounded-xl ping-btn-primary active:scale-[0.99] transition-all text-[15px] font-semibold"
          >
            {mode === 'edit' ? 'Save Changes' : 'Save & Continue'}
          </button>
        </footer>
      </main>
    </div>
  );
}
