import { FormEvent, useState } from 'react';
import { ArrowLeft, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { EmergencyContact } from '../types';
import { normalizePhone } from '../utils/dispatch';

interface OnboardingScreenProps {
  initialUserName?: string;
  initialUserPhone?: string;
  initialContactName?: string;
  initialContactPhone?: string;
  initialContacts?: EmergencyContact[];
  mode?: 'onboarding' | 'edit';
  onBack?: () => void;
  onComplete: (profile: {
    userName: string;
    userPhone: string;
    contactName: string;
    contactPhone: string;
    contacts: EmergencyContact[];
  }) => void;
}

interface DraftContact {
  id: string;
  name: string;
  relation: string;
  code: string;
  number: string;
  channel: EmergencyContact['channel'];
  enabled: boolean;
}

interface ContactFieldError {
  name?: string;
  phone?: string;
}

const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+971', '+65'];

function splitCountryCode(raw: string): { code: string; number: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: '+91', number: '' };
  const match = trimmed.match(/^(\+\d{1,4})\s*(.*)$/);
  if (match) {
    return {
      code: COUNTRY_CODES.includes(match[1]) ? match[1] : '+91',
      number: match[2].trim(),
    };
  }
  return { code: '+91', number: trimmed };
}

function combinePhone(code: string, number: string): string {
  const digits = number.replace(/[^\d]/g, '');
  return digits ? `${code}${digits}` : '';
}

function createDraftContact(
  partial?: Partial<Pick<EmergencyContact, 'id' | 'name' | 'relation' | 'phone' | 'channel' | 'enabled'>>
): DraftContact {
  const split = splitCountryCode(partial?.phone || '');
  return {
    id:
      partial?.id ||
      `contact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: partial?.name || '',
    relation: partial?.relation || '',
    code: split.code,
    number: split.number,
    channel: partial?.channel || 'both',
    enabled: partial?.enabled ?? true,
  };
}

interface FieldErrors {
  userName?: string;
  userPhone?: string;
  contacts: Record<string, ContactFieldError>;
  contactsGeneral?: string;
}

export default function OnboardingScreen({
  initialUserName = '',
  initialUserPhone = '',
  initialContactName = '',
  initialContactPhone = '',
  initialContacts = [],
  mode = 'onboarding',
  onBack,
  onComplete,
}: OnboardingScreenProps) {
  const initialUserSplit = splitCountryCode(initialUserPhone);

  const [userName, setUserName] = useState(initialUserName);
  const [userCode, setUserCode] = useState(initialUserSplit.code);
  const [userNumber, setUserNumber] = useState(initialUserSplit.number);

  const [draftContacts, setDraftContacts] = useState<DraftContact[]>(() => {
    if (initialContacts.length > 0) {
      return initialContacts.map((c) => createDraftContact(c));
    }
    if (initialContactName.trim() || initialContactPhone.trim()) {
      return [
        createDraftContact({
          name: initialContactName,
          phone: initialContactPhone,
          channel: 'both',
          enabled: true,
        }),
      ];
    }
    return [createDraftContact()];
  });

  const [errors, setErrors] = useState<FieldErrors>({ contacts: {} });

  const userPhoneValid =
    userNumber.replace(/[^\d]/g, '').length > 0 &&
    normalizePhone(combinePhone(userCode, userNumber)).isValid;

  function updateDraft(id: string, patch: Partial<DraftContact>) {
    setDraftContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
    if (errors.contacts[id] || errors.contactsGeneral) {
      setErrors((prev) => {
        const nextContacts = { ...prev.contacts };
        if (nextContacts[id]) {
          nextContacts[id] = {
            ...nextContacts[id],
            ...(patch.name !== undefined ? { name: undefined } : {}),
            ...(patch.number !== undefined || patch.code !== undefined
              ? { phone: undefined }
              : {}),
          };
        }
        return { ...prev, contacts: nextContacts, contactsGeneral: undefined };
      });
    }
  }

  function handleAddContact() {
    setDraftContacts((prev) => [...prev, createDraftContact()]);
    setErrors((prev) => ({ ...prev, contactsGeneral: undefined }));
  }

  function handleRemoveContact(id: string) {
    setDraftContacts((prev) =>
      prev.length > 1 ? prev.filter((c) => c.id !== id) : prev
    );
    setErrors((prev) => {
      const nextContacts = { ...prev.contacts };
      delete nextContacts[id];
      return { ...prev, contacts: nextContacts, contactsGeneral: undefined };
    });
  }

  function validate() {
    const nextErrors: FieldErrors = { contacts: {} };
    const fullUserPhone = combinePhone(userCode, userNumber);

    if (userName.trim().length < 2) {
      nextErrors.userName = 'Enter your full name.';
    }
    if (!userNumber.replace(/[^\d]/g, '')) {
      nextErrors.userPhone = 'Enter your phone number.';
    } else if (!normalizePhone(fullUserPhone).isValid) {
      nextErrors.userPhone = 'Enter a valid 10-digit number.';
    }

    const validContacts: EmergencyContact[] = [];

    draftContacts.forEach((draft) => {
      const hasAnyInput =
        draft.name.trim().length > 0 ||
        draft.number.replace(/[^\d]/g, '').length > 0 ||
        draft.relation.trim().length > 0;

      // Always validate the first row, or any row the user started filling out
      if (draftContacts.length === 1 || hasAnyInput) {
        const rowErr: ContactFieldError = {};
        const fullPhone = combinePhone(draft.code, draft.number);

        if (draft.name.trim().length < 2) {
          rowErr.name = 'Enter emergency contact name.';
        }
        if (!draft.number.replace(/[^\d]/g, '')) {
          rowErr.phone = 'Enter emergency contact number.';
        } else if (!normalizePhone(fullPhone).isValid) {
          rowErr.phone = 'Enter a valid 10-digit number.';
        }

        if (Object.keys(rowErr).length > 0) {
          nextErrors.contacts[draft.id] = rowErr;
        } else {
          validContacts.push({
            id: draft.id,
            name: draft.name.trim(),
            phone: fullPhone,
            relation: draft.relation.trim() || undefined,
            channel: draft.channel,
            enabled: draft.enabled,
          });
        }
      }
    });

    if (
      validContacts.length === 0 &&
      Object.keys(nextErrors.contacts).length === 0
    ) {
      nextErrors.contactsGeneral = 'Add at least one emergency contact.';
    }

    const ok =
      !nextErrors.userName &&
      !nextErrors.userPhone &&
      !nextErrors.contactsGeneral &&
      Object.keys(nextErrors.contacts).length === 0 &&
      validContacts.length > 0;

    return {
      ok,
      nextErrors,
      fullUserPhone,
      validContacts,
    };
  }

  function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    const result = validate();
    setErrors(result.nextErrors);
    if (!result.ok) return;

    const primary =
      result.validContacts.find((c) => c.enabled) || result.validContacts[0];

    onComplete({
      userName: userName.trim(),
      userPhone: result.fullUserPhone,
      contactName: primary.name,
      contactPhone: primary.phone,
      contacts: result.validContacts,
    });
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <main className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-outline px-5 py-4 flex flex-col gap-3">
        {/* Header */}
        <header className="shrink-0 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={mode === 'edit' ? 'Back to Settings' : 'Back to Welcome'}
                className="w-10 h-10 rounded-xl bg-surface-container border border-outline flex items-center justify-center text-sand-beige hover:bg-surface-container-high transition-colors"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="w-10 h-10" aria-hidden="true" />
            )}
            <span className="text-[11px] font-bold tracking-[0.12em] uppercase text-on-surface-variant">
              {mode === 'edit' ? 'EDIT PROFILE' : 'QUICK SETUP'}
            </span>
          </div>

          <div>
            <h1 className="font-headline text-[22px] leading-tight font-bold tracking-tight text-sand-beige">
              {mode === 'edit'
                ? 'Edit your safety profile'
                : 'Set up your safety profile'}
            </h1>
            <p className="text-[13px] text-on-surface-variant mt-0.5">
              Used when PING prepares your emergency alert.
            </p>
          </div>
        </header>

        {/* Scrollable Form supporting multiple emergency contacts */}
        <form
          id="ping-profile-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-0.5 py-1"
        >
          {/* Personal Details Card */}
          <section className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5 shrink-0">
            <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-sand-beige">
              Personal Details
            </span>

            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-on-surface-variant">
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
                className="w-full h-11 px-3 rounded-xl bg-surface border border-outline text-[14px] text-sand-beige placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
              />
              {errors.userName && (
                <span className="text-[11px] font-medium text-error">
                  {errors.userName}
                </span>
              )}
            </label>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="user-phone"
                className="text-[12px] font-medium text-on-surface-variant"
              >
                Phone number
              </label>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Country code"
                  value={userCode}
                  onChange={(e) => setUserCode(e.target.value)}
                  className="h-11 px-2.5 rounded-xl bg-surface border border-outline text-[14px] font-medium text-sand-beige tabular-nums focus:border-sand-beige focus:outline-none"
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
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-surface border border-outline text-[14px] text-sand-beige tabular-nums placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
                />
              </div>
              {errors.userPhone ? (
                <span className="text-[11px] font-medium text-error">
                  {errors.userPhone}
                </span>
              ) : userPhoneValid ? (
                <span className="text-[11px] font-medium text-sand-beige flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-olive-green" aria-hidden="true" />
                  Valid mobile number
                </span>
              ) : null}
            </div>
          </section>

          {/* Emergency Contacts List */}
          <div className="flex flex-col gap-2.5 shrink-0">
            {draftContacts.map((contact, idx) => {
              const rowErr = errors.contacts[contact.id];
              return (
                <section
                  key={contact.id}
                  className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-[0.08em] uppercase text-sand-beige">
                      Emergency Contact {draftContacts.length > 1 ? `#${idx + 1}` : ''}
                    </span>
                    {draftContacts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveContact(contact.id)}
                        aria-label={`Remove contact ${idx + 1}`}
                        className="w-7 h-7 rounded-lg text-on-surface-variant hover:text-on-error-container hover:bg-error-container flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-medium text-on-surface-variant">
                        Contact name
                      </span>
                      <input
                        type="text"
                        value={contact.name}
                        onChange={(e) =>
                          updateDraft(contact.id, { name: e.target.value })
                        }
                        placeholder="e.g. Priya Sharma"
                        className="w-full h-11 px-3 rounded-xl bg-surface border border-outline text-[14px] text-sand-beige placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
                      />
                      {rowErr?.name && (
                        <span className="text-[11px] font-medium text-error">
                          {rowErr.name}
                        </span>
                      )}
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[12px] font-medium text-on-surface-variant">
                        Relation (optional)
                      </span>
                      <input
                        type="text"
                        value={contact.relation}
                        onChange={(e) =>
                          updateDraft(contact.id, { relation: e.target.value })
                        }
                        placeholder="e.g. Father, Mother, Uncle, Friend"
                        className="w-full h-10 px-3 rounded-xl bg-surface border border-outline text-[13.5px] text-sand-beige placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={`contact-phone-${contact.id}`}
                      className="text-[12px] font-medium text-on-surface-variant"
                    >
                      Contact phone number
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Emergency contact ${idx + 1} country code`}
                        value={contact.code}
                        onChange={(e) =>
                          updateDraft(contact.id, { code: e.target.value })
                        }
                        className="h-11 px-2.5 rounded-xl bg-surface border border-outline text-[14px] font-medium text-sand-beige tabular-nums focus:border-sand-beige focus:outline-none"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        id={`contact-phone-${contact.id}`}
                        type="tel"
                        inputMode="tel"
                        value={contact.number}
                        onChange={(e) =>
                          updateDraft(contact.id, { number: e.target.value })
                        }
                        placeholder="98765 43210"
                        className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-surface border border-outline text-[14px] text-sand-beige tabular-nums placeholder:text-on-surface-variant/60 focus:border-sand-beige focus:outline-none"
                      />
                    </div>
                    {rowErr?.phone && (
                      <span className="text-[11px] font-medium text-error">
                        {rowErr.phone}
                      </span>
                    )}
                  </div>
                </section>
              );
            })}

            {errors.contactsGeneral && (
              <p className="text-[12px] font-medium text-error px-1">
                {errors.contactsGeneral}
              </p>
            )}

            <button
              type="button"
              onClick={handleAddContact}
              className="w-full h-11 rounded-xl bg-primary-container/60 hover:bg-primary-container border border-dashed border-sand-beige/45 text-sand-beige text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Another Contact</span>
            </button>
          </div>
        </form>

        {/* Bottom CTA */}
        <footer className="shrink-0 pt-1 pb-1">
          <button
            type="submit"
            form="ping-profile-form"
            className="w-full min-h-[52px] rounded-xl ping-btn-gold active:scale-[0.99] transition-all text-[15px] font-semibold"
          >
            {mode === 'edit' ? 'Save Changes' : 'Save & Continue'}
          </button>
        </footer>
      </main>
    </div>
  );
}
