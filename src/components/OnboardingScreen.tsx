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
      nextErrors.userName = 'Please enter your full name.';
    }
    if (!userNumber.replace(/[^\d]/g, '')) {
      nextErrors.userPhone = 'Please enter your phone number.';
    } else if (!normalizePhone(fullUserPhone).isValid) {
      nextErrors.userPhone = 'Enter a valid 10-digit mobile number.';
    }
    if (contactName.trim().length < 2) {
      nextErrors.contactName = "Please enter your emergency contact's name.";
    }
    if (!contactNumber.replace(/[^\d]/g, '')) {
      nextErrors.contactPhone =
        "Please enter your emergency contact's phone number.";
    } else if (!normalizePhone(fullContactPhone).isValid) {
      nextErrors.contactPhone = 'Enter a valid 10-digit mobile number.';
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
    <div className="min-h-screen w-full bg-surface text-on-surface flex flex-col">
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        {/* Header */}
        <header className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <div className="flex items-center justify-between">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={mode === 'edit' ? 'Back to Settings' : 'Back to Welcome'}
                className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-surface-container border border-outline text-on-surface transition-colors duration-state-change ease-state-change hover:bg-surface-container-high"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-10 h-10" aria-hidden="true" />
            )}
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              {mode === 'edit' ? 'EDIT PROFILE' : 'QUICK SETUP'}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs pt-gutter-sm">
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              {mode === 'edit'
                ? 'Edit your safety profile'
                : 'Set up your safety profile'}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Add your details and one trusted emergency contact.
            </p>
          </div>
        </header>

        {/* 4-Field Form */}
        <form
          id="ping-profile-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-gutter-lg my-auto"
        >
          {/* Personal Details */}
          <section
            className="flex flex-col gap-gutter-md"
            aria-label="Personal details"
          >
            <h2 className="font-label text-label-sm text-primary uppercase tracking-wider">
              Personal Details
            </h2>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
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
                className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              {errors.userName && (
                <span className="font-label text-label-sm text-error">
                  {errors.userName}
                </span>
              )}
            </label>

            <div className="w-full flex flex-col gap-gutter-xs">
              <label
                htmlFor="user-phone"
                className="font-label text-label-sm text-on-surface-variant"
              >
                Phone number
              </label>
              <div className="flex items-center gap-gutter-sm">
                <select
                  aria-label="Country code"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  className="min-h-[48px] px-gutter-sm py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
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
                  className="flex-1 min-w-0 min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-mono text-mono-md tabular-nums placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
              {errors.userPhone ? (
                <span className="font-label text-label-sm text-error">
                  {errors.userPhone}
                </span>
              ) : userPhoneValid ? (
                <span className="font-label text-label-sm text-primary flex items-center gap-gutter-xs">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Valid mobile number
                </span>
              ) : null}
            </div>
          </section>

          {/* Emergency Contact */}
          <section
            className="flex flex-col gap-gutter-md pt-gutter-sm border-t border-outline"
            aria-label="Emergency contact"
          >
            <h2 className="font-label text-label-sm text-primary uppercase tracking-wider">
              Emergency Contact
            </h2>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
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
                className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              {errors.contactName && (
                <span className="font-label text-label-sm text-error">
                  {errors.contactName}
                </span>
              )}
            </label>

            <div className="w-full flex flex-col gap-gutter-xs">
              <label
                htmlFor="contact-phone"
                className="font-label text-label-sm text-on-surface-variant"
              >
                Contact phone number
              </label>
              <div className="flex items-center gap-gutter-sm">
                <select
                  aria-label="Emergency contact country code"
                  value={contactCode}
                  onChange={(e) => setContactCode(e.target.value)}
                  className="min-h-[48px] px-gutter-sm py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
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
                  className="flex-1 min-w-0 min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-mono text-mono-md tabular-nums placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
              {errors.contactPhone ? (
                <span className="font-label text-label-sm text-error">
                  {errors.contactPhone}
                </span>
              ) : (
                <span className="font-label text-label-sm text-on-surface-variant">
                  Receives WhatsApp &amp; SMS alerts with your GPS location
                </span>
              )}
            </div>
          </section>
        </form>

        {/* Save & Continue */}
        <footer className="w-full pt-gutter-sm pb-gutter-xs">
          <button
            type="submit"
            form="ping-profile-form"
            className="w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {mode === 'edit' ? 'Save Changes' : 'Save & Continue'}
          </button>
        </footer>
      </main>
    </div>
  );
}
