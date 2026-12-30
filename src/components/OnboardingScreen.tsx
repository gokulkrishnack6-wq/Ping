import { FormEvent, useState } from 'react';
import { Mic, Phone, ShieldAlert, User } from 'lucide-react';
import { normalizePhone } from '../utils/dispatch';

interface OnboardingScreenProps {
  initialUserName?: string;
  initialUserPhone?: string;
  initialContactName?: string;
  initialContactPhone?: string;
  onComplete: (profile: {
    userName: string;
    userPhone: string;
    contactName: string;
    contactPhone: string;
  }) => void;
}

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
  const cleanCode = code.trim().startsWith('+')
    ? code.trim()
    : `+${code.trim().replace(/[^\d]/g, '') || '91'}`;
  const digits = number.replace(/[^\d]/g, '');
  return digits ? `${cleanCode}${digits}` : '';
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
  onComplete,
}: OnboardingScreenProps) {
  const initialUserSplit = splitCountryCode(initialUserPhone);
  const initialContactSplit = splitCountryCode(initialContactPhone);

  const [userName, setUserName] = useState(initialUserName);
  const [userCode, setUserCode] = useState(initialUserSplit.code);
  const [userNumber, setUserNumber] = useState(initialUserSplit.number);

  const [contactName, setContactName] = useState(initialContactName);
  const [contactCode, setContactCode] = useState(initialContactSplit.code);
  const [contactNumber, setContactNumber] = useState(initialContactSplit.number);

  const [errors, setErrors] = useState<FieldErrors>({});

  function validate(): {
    ok: boolean;
    nextErrors: FieldErrors;
    fullUserPhone: string;
    fullContactPhone: string;
  } {
    const nextErrors: FieldErrors = {};
    const trimmedUserName = userName.trim();
    const trimmedContactName = contactName.trim();
    const fullUserPhone = combinePhone(userCode, userNumber);
    const fullContactPhone = combinePhone(contactCode, contactNumber);

    if (trimmedUserName.length < 2) {
      nextErrors.userName = 'Please enter your full name.';
    }

    if (!userNumber.replace(/[^\d]/g, '')) {
      nextErrors.userPhone = 'Please enter your phone number.';
    } else if (!normalizePhone(fullUserPhone).isValid) {
      nextErrors.userPhone =
        'Enter a valid phone number (e.g. 10 digits with +91).';
    }

    if (trimmedContactName.length < 2) {
      nextErrors.contactName = "Please enter your emergency contact's name.";
    }

    if (!contactNumber.replace(/[^\d]/g, '')) {
      nextErrors.contactPhone =
        "Please enter your emergency contact's phone number.";
    } else if (!normalizePhone(fullContactPhone).isValid) {
      nextErrors.contactPhone =
        'Enter a valid phone number (e.g. 10 digits with +91).';
    }

    return {
      ok: Object.keys(nextErrors).length === 0,
      nextErrors,
      fullUserPhone,
      fullContactPhone,
    };
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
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
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-center gap-gutter-lg">
        {/* Brand & Heading */}
        <header className="flex flex-col items-center text-center gap-gutter-sm">
          <div className="w-16 h-16 rounded-full bg-primary-container border-2 border-primary flex items-center justify-center text-primary">
            <Mic className="w-8 h-8" aria-hidden="true" />
          </div>
          <span className="font-mono text-mono-sm uppercase tracking-[0.2em] text-primary">
            Ping
          </span>
          <h1 className="font-headline text-headline-lg-mobile text-on-surface">
            Let&apos;s set up your emergency profile.
          </h1>
          <p className="font-body text-body-md text-on-surface-variant max-w-xs">
            Add your details and emergency contact so Ping can help you during
            an emergency.
          </p>
        </header>

        {/* Setup Form Card */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-md"
        >
          {/* User Information */}
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-2 font-label text-label-sm text-primary uppercase">
              <User className="w-4 h-4" aria-hidden="true" />
              <span>Your Information</span>
            </div>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                Your Full Name *
              </span>
              <input
                type="text"
                autoComplete="name"
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value);
                  if (errors.userName) {
                    setErrors((prev) => ({ ...prev, userName: undefined }));
                  }
                }}
                placeholder="e.g. Gokul Krishna"
                className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              {errors.userName && (
                <span className="font-body text-mono-sm text-error">
                  {errors.userName}
                </span>
              )}
            </label>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                Your Phone Number *
              </span>
              <div className="flex items-center gap-gutter-sm">
                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Your country code"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  className="w-20 min-h-[48px] px-3 py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md text-center focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <div className="relative flex-1 flex items-center">
                  <Phone
                    className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={userNumber}
                    onChange={(e) => {
                      setUserNumber(e.target.value);
                      if (errors.userPhone) {
                        setErrors((prev) => ({ ...prev, userPhone: undefined }));
                      }
                    }}
                    placeholder="98765 43210"
                    className="w-full min-h-[48px] pl-10 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
              {errors.userPhone && (
                <span className="font-body text-mono-sm text-error">
                  {errors.userPhone}
                </span>
              )}
            </label>
          </section>

          <div className="border-t border-outline" aria-hidden="true" />

          {/* Emergency Contact Information */}
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-2 font-label text-label-sm text-primary uppercase">
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              <span>Emergency Contact</span>
            </div>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                Emergency Contact&apos;s Name *
              </span>
              <input
                type="text"
                value={contactName}
                onChange={(e) => {
                  setContactName(e.target.value);
                  if (errors.contactName) {
                    setErrors((prev) => ({ ...prev, contactName: undefined }));
                  }
                }}
                placeholder="e.g. Amma / Roommate"
                className="w-full min-h-[48px] px-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-body text-body-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              {errors.contactName && (
                <span className="font-body text-mono-sm text-error">
                  {errors.contactName}
                </span>
              )}
            </label>

            <label className="w-full flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-variant">
                Emergency Contact&apos;s Phone Number *
              </span>
              <div className="flex items-center gap-gutter-sm">
                <input
                  type="text"
                  inputMode="tel"
                  aria-label="Emergency contact country code"
                  value={contactCode}
                  onChange={(e) => setContactCode(e.target.value)}
                  className="w-20 min-h-[48px] px-3 py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md text-center focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
                <div className="relative flex-1 flex items-center">
                  <Phone
                    className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="tel"
                    inputMode="tel"
                    value={contactNumber}
                    onChange={(e) => {
                      setContactNumber(e.target.value);
                      if (errors.contactPhone) {
                        setErrors((prev) => ({
                          ...prev,
                          contactPhone: undefined,
                        }));
                      }
                    }}
                    placeholder="98765 43210"
                    className="w-full min-h-[48px] pl-10 pr-gutter-md py-gutter-sm rounded-md bg-surface-container-high border border-outline text-on-surface font-mono text-mono-md placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>
              {errors.contactPhone && (
                <span className="font-body text-mono-sm text-error">
                  {errors.contactPhone}
                </span>
              )}
            </label>
          </section>

          <button
            type="submit"
            className="mt-2 w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Save &amp; Continue
          </button>

          <p className="font-body text-mono-sm text-on-surface-variant text-center">
            Stored locally on this device only. You can edit anytime in Settings.
          </p>
        </form>
      </main>
    </div>
  );
}
