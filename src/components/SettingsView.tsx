import { useEffect, useState } from 'react';
import {
  BatteryLow,
  Fingerprint,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  AlertChannel,
  EmergencyContact,
  GeoStatus,
  MicStatus,
  PatternMode,
  PingSettings,
} from '../types';
import {
  BatterySnapshot,
  LowBatterySettings,
  LowBatteryThreshold,
} from '../utils/batteryMonitor';
import { normalizePhone } from '../utils/dispatch';
import {
  getLockMode,
  hasAppPin,
  hasDeviceLockCredential,
  isPlatformAuthAvailable,
  registerDeviceLock,
  setAppPin,
  setLockMode,
} from '../utils/securityLock';

interface SettingsViewProps {
  settings: PingSettings;
  contacts: EmergencyContact[];
  battery: BatterySnapshot;
  lowBatterySettings: LowBatterySettings;
  micStatus: MicStatus;
  geoStatus: GeoStatus;
  onChange: (next: PingSettings) => void;
  onContactsChange: (next: EmergencyContact[]) => void;
  onLowBatteryChange: (next: LowBatterySettings) => void;
  onEditProfile: () => void;
  onSimulateTrigger: () => void;
}

const PATTERN_OPTIONS: { value: PatternMode; label: string }[] = [
  { value: '3-claps', label: '3 Claps' },
  { value: '2-claps', label: '2 Claps' },
  { value: 'cough-test', label: 'Cough (Exp.)' },
];

export function thresholdToDb(value: number): string {
  const db = Math.round(20 * Math.log10(Math.max(0.01, value)));
  return `${db} dB`;
}

function Toggle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
        checked
          ? 'bg-gradient-to-r from-[#C4A468] to-[#B5945A] border border-[#E5C787]/40'
          : 'bg-[#0A0F0D] border border-[#2D423A]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-5 bg-[#0A0F0D] shadow-sm' : 'translate-x-0 bg-[#94A39B]'
        }`}
      />
    </button>
  );
}

export default function SettingsView({
  settings,
  contacts,
  battery,
  lowBatterySettings,
  micStatus,
  geoStatus,
  onChange,
  onContactsChange,
  onLowBatteryChange,
  onEditProfile,
  onSimulateTrigger,
}: SettingsViewProps) {
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newChannel, setNewChannel] = useState<AlertChannel>('both');
  const [contactError, setContactError] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRelation, setEditRelation] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editChannel, setEditChannel] = useState<AlertChannel>('both');
  const [editError, setEditError] = useState('');

  const [platformSupported, setPlatformSupported] = useState(false);
  const [deviceRegistered, setDeviceRegistered] = useState(() =>
    hasDeviceLockCredential()
  );
  const [pinConfigured, setPinConfigured] = useState(() => hasAppPin());
  const [activeLockMode, setActiveLockMode] = useState<'device' | 'pin'>(() =>
    getLockMode()
  );
  const [pinInput, setPinInput] = useState('');
  const [lockMessage, setLockMessage] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    void isPlatformAuthAvailable().then(setPlatformSupported);
  }, []);

  function update<K extends keyof PingSettings>(
    key: K,
    value: PingSettings[K]
  ) {
    onChange({ ...settings, [key]: value });
  }

  async function handleEnableDeviceLock() {
    setLockMessage(null);
    const result = await registerDeviceLock();
    if (result.ok) {
      setDeviceRegistered(true);
      setActiveLockMode('device');
      update('cancelLockEnabled', true);
      setLockMessage({
        tone: 'ok',
        text: 'Phone lock screen enabled (Fingerprint / Face / Pattern / PIN).',
      });
    } else {
      setLockMessage({
        tone: 'err',
        text: result.error || 'Could not enable device lock screen.',
      });
    }
  }

  async function handleSavePin() {
    setLockMessage(null);
    const digits = pinInput.replace(/[^\d]/g, '');
    if (digits.length !== 4) {
      setLockMessage({
        tone: 'err',
        text: 'Enter exactly 4 digits for your manual PIN.',
      });
      return;
    }
    const ok = await setAppPin(digits);
    if (ok) {
      setPinConfigured(true);
      setPinInput('');
      if (!deviceRegistered) {
        setLockMode('pin');
        setActiveLockMode('pin');
      }
      update('cancelLockEnabled', true);
      setLockMessage({
        tone: 'ok',
        text: '4-digit manual PIN saved (SHA-256 hashed).',
      });
    } else {
      setLockMessage({
        tone: 'err',
        text: 'Could not save PIN in this browser.',
      });
    }
  }

  function handleAddContact() {
    setContactError('');
    const name = newName.trim();
    const relation = newRelation.trim();
    const rawPhone = newPhone.trim();
    if (name.length < 2) {
      setContactError('Enter a contact name.');
      return;
    }
    const norm = normalizePhone(rawPhone);
    if (!rawPhone || !norm.isValid) {
      setContactError('Enter a valid 10-digit number (e.g. 9876543210).');
      return;
    }
    const added: EmergencyContact = {
      id: `contact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      phone: norm.e164ForSms,
      ...(relation ? { relation } : {}),
      channel: newChannel,
      enabled: true,
    };
    onContactsChange([...contacts, added]);
    setNewName('');
    setNewRelation('');
    setNewPhone('');
    setNewChannel('both');
    setShowAddContact(false);
  }

  function startEditContact(contact: EmergencyContact) {
    setShowAddContact(false);
    setEditError('');
    setEditingId(contact.id);
    setEditName(contact.name);
    setEditRelation(contact.relation || '');
    setEditPhone(contact.phone);
    setEditChannel(contact.channel);
  }

  function cancelEditContact() {
    setEditingId(null);
    setEditError('');
  }

  function handleSaveEditContact(id: string) {
    setEditError('');
    const name = editName.trim();
    const relation = editRelation.trim();
    const rawPhone = editPhone.trim();
    if (name.length < 2) {
      setEditError('Enter a contact name.');
      return;
    }
    const norm = normalizePhone(rawPhone);
    if (!rawPhone || !norm.isValid) {
      setEditError('Enter a valid 10-digit number (e.g. 9876543210).');
      return;
    }
    onContactsChange(
      contacts.map((c) =>
        c.id === id
          ? {
              ...c,
              name,
              phone: norm.e164ForSms,
              relation: relation || undefined,
              channel: editChannel,
            }
          : c
      )
    );
    setEditingId(null);
  }

  function handleUpdateContact(
    id: string,
    patch: Partial<EmergencyContact>
  ) {
    onContactsChange(
      contacts.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  }

  function handleRemoveContact(id: string) {
    if (editingId === id) setEditingId(null);
    onContactsChange(contacts.filter((c) => c.id !== id));
  }

  const micBadge =
    micStatus === 'listening'
      ? { text: 'Granted', cls: 'bg-[#1F5A45]/75 border border-[#34D399]/35 text-[#34D399]' }
      : micStatus === 'denied' || micStatus === 'error'
      ? { text: 'Needed', cls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]' }
      : { text: 'Idle', cls: 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]' };

  const geoBadge =
    geoStatus === 'ready'
      ? { text: 'Granted', cls: 'bg-[#1F5A45]/75 border border-[#34D399]/35 text-[#34D399]' }
      : geoStatus === 'denied'
      ? { text: 'Denied', cls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]' }
      : geoStatus === 'locating'
      ? { text: 'Locating', cls: 'bg-[#3D2E12] border border-[#C4A468]/45 text-[#E5C787]' }
      : { text: 'On arm', cls: 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]' };

  return (
    <div className="flex-1 min-h-0 flex flex-col ping-forest-bg">
      <header className="shrink-0 h-[56px] ping-header px-5 flex items-center justify-between">
        <h1 className="text-[18px] font-bold tracking-tight text-ink">
          Settings
        </h1>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col gap-3.5">
        {/* My Profile */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            My Profile
          </h2>
          <div className="safety-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-ink truncate">
                {settings.userName.trim() || 'Not set'}
              </div>
              <div className="text-[12.5px] text-ink-muted tabular-nums">
                {settings.userPhone.trim() || 'No phone number'}
              </div>
            </div>
            <button
              type="button"
              onClick={onEditProfile}
              className="px-3 py-1 rounded-full border border-[#C4A468]/40 bg-[#3D2E12]/45 text-[13px] font-semibold text-[#C4A468] hover:text-[#F2EFE9] hover:bg-[#5C4314]/60 transition-colors shrink-0"
            >
              Edit
            </button>
          </div>
        </section>

        {/* Emergency Contacts (Multi-Contact Routing) */}
        <section className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted">
              Emergency Contacts ({contacts.filter((c) => c.enabled).length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setContactError('');
                setShowAddContact((v) => !v);
              }}
              className="px-3 py-1 rounded-full border border-[#C4A468]/40 bg-[#3D2E12]/45 text-[12px] font-semibold text-[#C4A468] hover:text-[#F2EFE9] hover:bg-[#5C4314]/60 transition-colors inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddContact ? 'Close' : 'Add Contact'}
            </button>
          </div>

          <div className="safety-card rounded-2xl divide-y divide-border overflow-hidden">
            {contacts.length === 0 ? (
              <div className="px-4 py-3 text-[13px] text-ink-muted">
                No emergency contacts saved. Tap Add Contact to configure one.
              </div>
            ) : (
              contacts.map((contact) => {
                const isEditing = editingId === contact.id;
                if (isEditing) {
                  return (
                    <div
                      key={contact.id}
                      className="p-3.5 bg-[#0A0F0D]/55 flex flex-col gap-2"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#C4A468]">
                        Edit Contact
                      </span>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Contact name (e.g. Amma)"
                        className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editRelation}
                        onChange={(e) => setEditRelation(e.target.value)}
                        placeholder="Relation (optional, e.g. Mother, Father, Friend)"
                        className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                      />
                      <input
                        type="tel"
                        inputMode="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="Phone (e.g. +91 9876543210)"
                        className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] tabular-nums placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                      />
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0A0F0D] border border-[#2D423A]">
                        {(['whatsapp', 'sms', 'both'] as const).map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => setEditChannel(ch)}
                            className={`h-8 rounded-md text-[11px] font-semibold transition-colors ${
                              editChannel === ch
                                ? 'ping-btn-gold'
                                : 'text-[#94A39B] hover:text-[#F2EFE9]'
                            }`}
                          >
                            {ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      {editError && (
                        <p className="text-[11.5px] font-medium text-[#FCA5A5]">
                          {editError}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={cancelEditContact}
                          className="h-10 rounded-xl ping-btn-dark text-[13px] font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditContact(contact.id)}
                          className="h-10 rounded-xl ping-btn-gold text-[13px] font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={contact.id} className="p-3.5 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[14px] font-semibold text-ink truncate">
                            {contact.name}
                          </span>
                          {contact.relation && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#3D2E12] border border-[#C4A468]/40 text-[#E5C787] text-[10px] font-semibold shrink-0">
                              {contact.relation}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-ink-muted tabular-nums">
                          {contact.phone}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Toggle
                          checked={contact.enabled}
                          label={`Enable ${contact.name}`}
                          onToggle={() =>
                            handleUpdateContact(contact.id, {
                              enabled: !contact.enabled,
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() => startEditContact(contact)}
                          aria-label={`Edit ${contact.name}`}
                          className="w-7 h-7 rounded-lg text-[#C4A468] hover:text-[#F2EFE9] hover:bg-[#3D2E12]/60 flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveContact(contact.id)}
                          aria-label={`Delete ${contact.name}`}
                          className="w-7 h-7 rounded-lg text-[#94A39B] hover:text-[#FCA5A5] hover:bg-crimson-soft flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Per-Contact Channel Routing */}
                    <div
                      className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0A0F0D] border border-[#2D423A]"
                      role="radiogroup"
                      aria-label={`Channel for ${contact.name}`}
                    >
                      {(['whatsapp', 'sms', 'both'] as const).map((ch) => {
                        const active = contact.channel === ch;
                        return (
                          <button
                            key={ch}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() =>
                              handleUpdateContact(contact.id, { channel: ch })
                            }
                            className={`h-7 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                              active
                                ? 'ping-btn-gold'
                                : 'text-[#94A39B] hover:text-[#F2EFE9]'
                            }`}
                          >
                            {ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}

            {showAddContact && (
              <div className="p-3.5 bg-[#0A0F0D]/55 flex flex-col gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contact name (e.g. Amma)"
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                />
                <input
                  type="text"
                  value={newRelation}
                  onChange={(e) => setNewRelation(e.target.value)}
                  placeholder="Relation (optional, e.g. Mother, Father, Friend)"
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone (e.g. +91 9876543210)"
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[13px] text-[#F2EFE9] tabular-nums placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                />
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0A0F0D] border border-[#2D423A]">
                  {(['whatsapp', 'sms', 'both'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setNewChannel(ch)}
                      className={`h-8 rounded-md text-[11px] font-semibold transition-colors ${
                        newChannel === ch
                          ? 'ping-btn-gold'
                          : 'text-[#94A39B] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
                    </button>
                  ))}
                </div>
                {contactError && (
                  <p className="text-[11.5px] font-medium text-[#FCA5A5]">
                    {contactError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="w-full h-10 rounded-xl ping-btn-gold text-[13px] font-semibold"
                >
                  Save Contact
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Sound Detection */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Sound Detection
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="p-3.5 flex flex-col gap-2">
              <span className="text-[13px] font-medium text-ink">
                Trigger pattern
              </span>
              <div
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0A0F0D] border border-[#2D423A]"
                role="radiogroup"
                aria-label="Trigger pattern"
              >
                {PATTERN_OPTIONS.map((opt) => {
                  const active = settings.pattern === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => update('pattern', opt.value)}
                      className={`h-9 rounded-lg text-[12px] font-semibold transition-colors ${
                        active
                          ? 'ping-btn-gold'
                          : 'text-[#94A39B] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="settings-sensitivity" className="font-medium text-ink">
                  Sensitivity
                </label>
                <span className="text-[12px] font-semibold text-[#C4A468] tabular-nums">
                  {settings.threshold.toFixed(2)} ({thresholdToDb(settings.threshold)})
                </span>
              </div>
              <input
                id="settings-sensitivity"
                type="range"
                min="0.1"
                max="0.9"
                step="0.01"
                value={settings.threshold}
                onChange={(e) =>
                  update('threshold', parseFloat(e.target.value))
                }
                style={{
                  background: `linear-gradient(to right, #C4A468 0%, #B5945A ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, #2D423A ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, #2D423A 100%)`,
                }}
                className="w-full ping-slider cursor-pointer"
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">
                Countdown duration
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#0A0F0D] border border-[#2D423A]">
                {([5, 10] as const).map((sec) => {
                  const active = settings.countdownSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update('countdownSeconds', sec)}
                      className={`min-w-[44px] h-8 px-2.5 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                        active ? 'ping-btn-gold' : 'text-[#94A39B] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Alerts */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Alerts
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Audible Alarm
              </span>
              <Toggle
                checked={settings.alarmSoundEnabled}
                label="Audible Alarm"
                onToggle={() =>
                  update('alarmSoundEnabled', !settings.alarmSoundEnabled)
                }
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Vibration
              </span>
              <Toggle
                checked={settings.vibrationEnabled}
                label="Vibration"
                onToggle={() =>
                  update('vibrationEnabled', !settings.vibrationEnabled)
                }
              />
            </div>

            <div className="p-3.5 flex flex-col gap-1.5">
              <label
                htmlFor="webhook-input"
                className="text-[13px] font-medium text-ink"
              >
                Webhook URL (optional)
              </label>
              <input
                id="webhook-input"
                type="url"
                value={settings.webhookUrl}
                onChange={(e) => update('webhookUrl', e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[12.5px] text-[#F2EFE9] placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Low-Battery Alert */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Low-Battery Alert
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-ink inline-flex items-center gap-1.5">
                  <BatteryLow className="w-4 h-4 text-[#C4A468] shrink-0" aria-hidden="true" />
                  <span>Auto-send last location</span>
                </div>
                <div className="text-[11.5px] text-ink-muted">
                  Send when battery is low
                </div>
              </div>
              <Toggle
                checked={lowBatterySettings.enabled}
                label="Auto-send last location when battery is low"
                onToggle={() =>
                  onLowBatteryChange({
                    ...lowBatterySettings,
                    enabled: !lowBatterySettings.enabled,
                  })
                }
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink">
                Threshold
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#0A0F0D] border border-[#2D423A]">
                {([15, 10, 5] as LowBatteryThreshold[]).map((pct) => {
                  const active = lowBatterySettings.threshold === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() =>
                        onLowBatteryChange({
                          ...lowBatterySettings,
                          threshold: pct,
                        })
                      }
                      className={`min-w-[44px] h-8 px-2.5 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                        active ? 'ping-btn-gold' : 'text-[#94A39B] hover:text-[#F2EFE9]'
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-3.5 py-2.5 text-[12px] text-ink-muted flex items-center justify-between gap-2">
              {battery.supported && battery.percent !== null ? (
                <>
                  <span>Current battery</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {battery.percent}%{battery.charging ? ' · Charging' : ''}
                  </span>
                </>
              ) : (
                <span className="text-[11.5px]">
                  Not supported on this browser (use Chrome on Android)
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Security Lock */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Security Lock
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-ink">
                  Require Lock to Cancel SOS
                </div>
                <div className="text-[11.5px] text-ink-muted">
                  Protects Cancel SOS &amp; Stop Monitoring
                </div>
              </div>
              <Toggle
                checked={settings.cancelLockEnabled}
                label="Require Lock to Cancel SOS"
                onToggle={() =>
                  update('cancelLockEnabled', !settings.cancelLockEnabled)
                }
              />
            </div>

            {platformSupported && (
              <div className="p-3.5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleEnableDeviceLock()}
                  className={`w-full h-11 px-3 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors border ${
                    deviceRegistered && activeLockMode === 'device'
                      ? 'bg-[#3D2E12] border-[#C4A468] text-[#E5C787]'
                      : 'bg-[#0A0F0D] border-[#2D423A] text-[#F2EFE9] hover:border-[#C4A468]/45'
                  }`}
                >
                  <Fingerprint className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {deviceRegistered && activeLockMode === 'device'
                      ? 'Phone Lock Screen Active'
                      : 'Use Phone Lock Screen (Bio / Pattern / PIN)'}
                  </span>
                </button>
              </div>
            )}

            <div className="p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-ink inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                  Set 4-Digit Manual PIN
                </span>
                {pinConfigured && (
                  <span className="text-[11px] font-semibold text-[#34D399]">
                    PIN saved
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(e.target.value.replace(/[^\d]/g, '').slice(0, 4))
                  }
                  placeholder="4-digit PIN"
                  aria-label="4-digit manual PIN"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#0A0F0D] border border-[#2D423A] text-[14px] tracking-[0.25em] text-[#F2EFE9] tabular-nums placeholder:tracking-normal placeholder:text-[#94A39B]/60 focus:border-[#C4A468] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSavePin()}
                  className="h-10 px-4 rounded-xl ping-btn-gold text-[13px] font-semibold shrink-0"
                >
                  Save PIN
                </button>
              </div>
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-ink">
                  Stealth Countdown
                </div>
                <div className="text-[11.5px] text-ink-muted">
                  No sound or vibration until alert is sent
                </div>
              </div>
              <Toggle
                checked={settings.stealthCountdown}
                label="Stealth Countdown"
                onToggle={() =>
                  update('stealthCountdown', !settings.stealthCountdown)
                }
              />
            </div>

            {lockMessage && (
              <div
                className={`px-3.5 py-2 text-[11.5px] font-medium ${
                  lockMessage.tone === 'ok'
                    ? 'text-[#34D399] bg-[#1F5A45]/35'
                    : 'text-[#FCA5A5] bg-crimson-soft'
                }`}
              >
                {lockMessage.text}
              </div>
            )}
          </div>
        </section>

        {/* Permissions & Test Trigger */}
        <section className="flex flex-col gap-1.5 pb-2">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Permissions
          </h2>
          <div className="safety-card rounded-2xl divide-y divide-border">
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Microphone
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${micBadge.cls}`}
              >
                {micBadge.text}
              </span>
            </div>
            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13.5px] font-medium text-ink">
                Location
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${geoBadge.cls}`}
              >
                {geoBadge.text}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSimulateTrigger}
            className="mt-2 w-full h-11 rounded-xl ping-btn-dark text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Zap className="w-4 h-4 text-[#C4A468]" aria-hidden="true" />
            <span>Test SOS Trigger</span>
          </button>
        </section>
      </main>
    </div>
  );
}
