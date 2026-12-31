import { useEffect, useState } from 'react';
import {
  BatteryLow,
  Check,
  Fingerprint,
  Mic,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  AlertChannel,
  CustomTriggerConfig,
  EmergencyContact,
  GeoStatus,
  MicStatus,
  PingSettings,
} from '../types';
import {
  BatterySnapshot,
  LowBatterySettings,
  LowBatteryThreshold,
} from '../utils/batteryMonitor';
import { normalizePhone } from '../utils/dispatch';
import {
  BUILT_IN_TRIGGERS,
  recordAudioSample,
  resolveTriggerById,
} from '../utils/triggers';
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

const REPEAT_OPTIONS: Array<1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5];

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
        checked ? 'ping-gradient' : 'bg-gray-200'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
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

  const [showCustomTriggerForm, setShowCustomTriggerForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customRepeat, setCustomRepeat] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [customCalibrated, setCustomCalibrated] = useState<number | null>(null);
  const [customSamplePeak, setCustomSamplePeak] = useState<number | null>(null);
  const [recordingSample, setRecordingSample] = useState(false);
  const [customError, setCustomError] = useState('');
  const [customSampleNote, setCustomSampleNote] = useState('');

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

  const customTriggers = settings.customTriggers || [];
  const activeTriggerId = settings.activeTriggerId || '3-claps';
  const enabledTriggerIds =
    Array.isArray(settings.enabledTriggerIds) && settings.enabledTriggerIds.length > 0
      ? settings.enabledTriggerIds
      : [activeTriggerId];

  function handleSelectTrigger(id: string) {
    const resolved = resolveTriggerById(id, customTriggers, settings.pattern);
    const nextEnabled = enabledTriggerIds.includes(id)
      ? enabledTriggerIds
      : [id, ...enabledTriggerIds.filter((tid) => tid !== id)];
    onChange({
      ...settings,
      activeTriggerId: id,
      enabledTriggerIds: nextEnabled.length > 0 ? nextEnabled : [id],
      pattern: resolved.legacyPattern,
    });
  }

  function handleToggleTriggerEnabled(id: string) {
    const isEnabled = enabledTriggerIds.includes(id);
    if (isEnabled && enabledTriggerIds.length === 1) {
      return; // Always keep at least one trigger active
    }
    const nextEnabled = isEnabled
      ? enabledTriggerIds.filter((tid) => tid !== id)
      : [...enabledTriggerIds, id];
    const nextActive = nextEnabled.includes(activeTriggerId)
      ? activeTriggerId
      : nextEnabled[0];
    const resolved = resolveTriggerById(nextActive, customTriggers, settings.pattern);
    onChange({
      ...settings,
      activeTriggerId: nextActive,
      enabledTriggerIds: nextEnabled,
      pattern: resolved.legacyPattern,
    });
  }

  async function handleRecordSample() {
    setCustomError('');
    setCustomSampleNote('Listening for 2 seconds… perform your sound now.');
    setRecordingSample(true);
    const result = await recordAudioSample(2000);
    setRecordingSample(false);
    if (result.ok) {
      setCustomSamplePeak(result.peak);
      setCustomCalibrated(result.calibratedThreshold);
      setCustomSampleNote(
        `Sample captured · peak ${result.peak.toFixed(2)}, calibrated threshold ${result.calibratedThreshold.toFixed(2)} (${thresholdToDb(result.calibratedThreshold)})`
      );
    } else {
      setCustomSampleNote('');
      setCustomError(result.error || 'Could not capture audio sample.');
    }
  }

  function handleSaveCustomTrigger() {
    setCustomError('');
    const name = customName.trim();
    if (name.length < 2) {
      setCustomError('Enter a name for your custom trigger (e.g. "2 hard knocks").');
      return;
    }
    const newTrigger: CustomTriggerConfig = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      repeatCount: customRepeat,
      calibratedThreshold: customCalibrated,
      samplePeak: customSamplePeak,
      sampleRecordedAt: customCalibrated !== null ? new Date().toISOString() : null,
    };
    const nextCustom = [...customTriggers, newTrigger];
    const nextEnabled = [...new Set([newTrigger.id, ...enabledTriggerIds])];
    onChange({
      ...settings,
      customTriggers: nextCustom,
      activeTriggerId: newTrigger.id,
      enabledTriggerIds: nextEnabled,
      pattern: customRepeat === 2 ? '2-claps' : '3-claps',
    });
    setCustomName('');
    setCustomRepeat(3);
    setCustomCalibrated(null);
    setCustomSamplePeak(null);
    setCustomSampleNote('');
    setShowCustomTriggerForm(false);
  }

  function handleDeleteCustomTrigger(id: string) {
    const nextCustom = customTriggers.filter((t) => t.id !== id);
    const nextEnabled = enabledTriggerIds.filter((tid) => tid !== id);
    const finalEnabled = nextEnabled.length > 0 ? nextEnabled : ['3-claps'];
    const finalActive =
      activeTriggerId === id ? finalEnabled[0] : activeTriggerId;
    const resolved = resolveTriggerById(finalActive, nextCustom, settings.pattern);
    onChange({
      ...settings,
      customTriggers: nextCustom,
      activeTriggerId: finalActive,
      enabledTriggerIds: finalEnabled,
      pattern: resolved.legacyPattern,
    });
  }

  const micBadge =
    micStatus === 'listening'
      ? { text: 'Granted', cls: 'bg-emerald-50 border border-emerald-200/80 text-emerald-700' }
      : micStatus === 'denied' || micStatus === 'error'
      ? { text: 'Needed', cls: 'bg-rose-50 border border-rose-200 text-[#FF3B30]' }
      : { text: 'Idle', cls: 'bg-gray-100 border border-gray-200 text-gray-600' };

  const geoBadge =
    geoStatus === 'ready'
      ? { text: 'Granted', cls: 'bg-emerald-50 border border-emerald-200/80 text-emerald-700' }
      : geoStatus === 'denied'
      ? { text: 'Denied', cls: 'bg-rose-50 border border-rose-200 text-[#FF3B30]' }
      : geoStatus === 'locating'
      ? { text: 'Locating', cls: 'bg-amber-50 border border-amber-200/80 text-amber-700' }
      : { text: 'On arm', cls: 'bg-gray-100 border border-gray-200 text-gray-600' };

  return (
    <div className="flex-1 min-h-0 flex flex-col tab-fade">
      <header className="shrink-0 px-5 lg:px-7 pt-5 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#111827]">
            Settings
          </h1>
          <p className="text-[12px] text-[#6B7280]">
            Customize triggers, contacts, stealth lock, and safety alerts
          </p>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto card-scroll px-5 lg:px-7 pb-6 grid grid-cols-1 lg:grid-cols-2 gap-4 content-start">
        {/* My Profile */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            My Profile
          </h2>
          <div className="soft-card rounded-3xl px-4 py-3 flex items-center justify-between gap-3">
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
              className="px-3 py-1 rounded-full border border-gray-200 bg-orange-50 hover:bg-orange-100 text-[13px] font-semibold text-[#111827] hover:bg-[#F8F7F6] transition-colors shrink-0"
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
              className="px-3 py-1 rounded-full border border-gray-200 bg-orange-50 hover:bg-orange-100 text-[12px] font-semibold text-[#111827] hover:bg-[#F8F7F6] transition-colors inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddContact ? 'Close' : 'Add Contact'}
            </button>
          </div>

          <div className="soft-card rounded-3xl divide-y divide-gray-100 overflow-hidden">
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
                      className="p-3.5 bg-[#F8F7F6] flex flex-col gap-2"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#FF4B2B]">
                        Edit Contact
                      </span>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Contact name (e.g. Amma)"
                        className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editRelation}
                        onChange={(e) => setEditRelation(e.target.value)}
                        placeholder="Relation (optional, e.g. Mother, Father, Friend)"
                        className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                      />
                      <input
                        type="tel"
                        inputMode="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(e.target.value)}
                        placeholder="Phone (e.g. +91 9876543210)"
                        className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] tabular-nums placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                      />
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#F8F7F6] border border-gray-200">
                        {(['whatsapp', 'sms', 'both'] as const).map((ch) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => setEditChannel(ch)}
                            className={`h-8 rounded-md text-[11px] font-semibold transition-colors ${
                              editChannel === ch
                                ? 'ping-gradient text-white shadow-sm'
                                : 'text-[#6B7280] hover:text-[#111827]'
                            }`}
                          >
                            {ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
                          </button>
                        ))}
                      </div>
                      {editError && (
                        <p className="text-[11.5px] font-medium text-[#FF3B30]">
                          {editError}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={cancelEditContact}
                          className="h-10 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#111827] border border-gray-200 text-[13px] font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditContact(contact.id)}
                          className="h-10 rounded-xl ping-gradient text-white shadow-sm text-[13px] font-semibold"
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
                          <span className="text-[14px] font-semibold text-[#111827] truncate">
                            {contact.name}
                          </span>
                          {contact.relation && (
                            <span className="px-1.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#111827] text-[10px] font-semibold shrink-0">
                              {contact.relation}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-[#6B7280] tabular-nums">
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
                          className="w-7 h-7 rounded-lg text-[#111827] hover:bg-orange-50 hover:bg-orange-100 flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveContact(contact.id)}
                          aria-label={`Delete ${contact.name}`}
                          className="w-7 h-7 rounded-lg text-[#6B7280] hover:text-[#FF3B30] hover:bg-rose-50 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Per-Contact Channel Routing */}
                    <div
                      className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#F8F7F6] border border-gray-200"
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
                                ? 'ping-gradient text-white shadow-sm'
                                : 'text-[#6B7280] hover:text-[#111827]'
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
              <div className="p-3.5 bg-[#F8F7F6] flex flex-col gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contact name (e.g. Amma)"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                />
                <input
                  type="text"
                  value={newRelation}
                  onChange={(e) => setNewRelation(e.target.value)}
                  placeholder="Relation (optional, e.g. Mother, Father, Friend)"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone (e.g. +91 9876543210)"
                  className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[13px] text-[#111827] tabular-nums placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                />
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#F8F7F6] border border-gray-200">
                  {(['whatsapp', 'sms', 'both'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setNewChannel(ch)}
                      className={`h-8 rounded-md text-[11px] font-semibold transition-colors ${
                        newChannel === ch
                          ? 'ping-gradient text-white shadow-sm'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {ch === 'whatsapp' ? 'WhatsApp' : ch.toUpperCase()}
                    </button>
                  ))}
                </div>
                {contactError && (
                  <p className="text-[11.5px] font-medium text-[#FF3B30]">
                    {contactError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="w-full h-10 rounded-xl ping-gradient text-white shadow-sm text-[13px] font-semibold"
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
          <div className="soft-card rounded-3xl divide-y divide-gray-100">
            <div className="p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#111827]">
                  Alert Trigger
                </span>
                <span className="text-[11px] font-semibold text-[#111827] tabular-nums">
                  {enabledTriggerIds.length} active
                </span>
              </div>

              <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Alert trigger">
                {BUILT_IN_TRIGGERS.map((preset) => {
                  const isActive = activeTriggerId === preset.id;
                  const isEnabled = enabledTriggerIds.includes(preset.id);
                  return (
                    <div
                      key={preset.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-orange-50 border-[#FF6B35]/60'
                          : isEnabled
                          ? 'bg-[#F8F7F6] border-gray-200'
                          : 'bg-[#F8F7F6] border-gray-200'
                      }`}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => handleSelectTrigger(preset.id)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                            isActive
                              ? 'bg-[#FF4B2B] border-[#FF4B2B] text-white'
                              : 'border-[#94A39B]/60'
                          }`}
                          aria-hidden="true"
                        >
                          {isActive && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] font-semibold text-[#111827] truncate">
                            {preset.label}
                          </span>
                          <span className="block text-[10.5px] text-[#6B7280]">
                            {preset.requiredSpikes}× {preset.mode === 'sustained' ? 'sustained' : 'impulse'}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleTriggerEnabled(preset.id)}
                        aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${preset.label}`}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 transition-colors ${
                          isEnabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                            : 'bg-[#F8F7F6] border-gray-200 text-[#6B7280]'
                        }`}
                      >
                        {isEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  );
                })}

                {/* User-created Custom Triggers */}
                {customTriggers.map((custom) => {
                  const isActive = activeTriggerId === custom.id;
                  const isEnabled = enabledTriggerIds.includes(custom.id);
                  return (
                    <div
                      key={custom.id}
                      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-orange-50 border-[#FF6B35]/55'
                          : isEnabled
                          ? 'bg-[#F8F7F6] border-gray-200'
                          : 'bg-[#F8F7F6] border-gray-200'
                      }`}
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => handleSelectTrigger(custom.id)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
                      >
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${
                            isActive
                              ? 'bg-[#FF4B2B] border-[#FF4B2B] text-white'
                              : 'border-[#94A39B]/60'
                          }`}
                          aria-hidden="true"
                        >
                          {isActive && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] font-semibold text-[#111827] truncate">
                            {custom.name}
                          </span>
                          <span className="block text-[10.5px] text-[#6B7280] tabular-nums">
                            {custom.repeatCount}× custom
                            {typeof custom.calibratedThreshold === 'number'
                              ? ` · calibrated ${custom.calibratedThreshold.toFixed(2)}`
                              : ' · impulse'}
                          </span>
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleTriggerEnabled(custom.id)}
                          aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${custom.name}`}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                            isEnabled
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                              : 'bg-[#F8F7F6] border-gray-200 text-[#6B7280]'
                          }`}
                        >
                          {isEnabled ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomTrigger(custom.id)}
                          aria-label={`Delete ${custom.name}`}
                          className="w-6 h-6 rounded-md text-[#6B7280] hover:text-[#FF3B30] hover:bg-rose-50 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Other / Custom Trigger Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setCustomError('');
                    setShowCustomTriggerForm((v) => !v);
                  }}
                  className="w-full h-9 rounded-xl bg-orange-50/60 hover:bg-orange-100 border border-dashed border-[#FF6B35]/45 text-[#FF4B2B] hover:text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showCustomTriggerForm ? 'Hide Custom Trigger Form' : 'Other / Custom Trigger'}</span>
                </button>
              </div>

              {showCustomTriggerForm && (
                <div className="rounded-xl bg-[#F8F7F6] border border-gray-200 p-3 flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="custom-trigger-name"
                      className="text-[11.5px] font-medium text-[#6B7280]"
                    >
                      Custom trigger name
                    </label>
                    <input
                      id="custom-trigger-name"
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder='e.g. "2 hard knocks", "Key jingle"'
                      className="w-full h-10 px-3 rounded-xl bg-white border border-gray-200 text-[13px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[11.5px] font-medium text-[#6B7280]">
                      Repeat count
                    </span>
                    <div className="grid grid-cols-5 gap-1 p-0.5 rounded-lg bg-white border border-gray-200">
                      {REPEAT_OPTIONS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setCustomRepeat(cnt)}
                          className={`h-8 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                            customRepeat === cnt
                              ? 'ping-gradient text-white shadow-sm'
                              : 'text-[#6B7280] hover:text-[#111827]'
                          }`}
                        >
                          {cnt}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={recordingSample}
                      onClick={() => void handleRecordSample()}
                      className="w-full h-9 rounded-xl bg-[#F8F7F6] hover:bg-gray-100 border border-orange-200 text-[#FF4B2B] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {recordingSample
                          ? 'Recording Sample (2s)…'
                          : customCalibrated !== null
                          ? 'Re-record Sample'
                          : 'Record Sample (Optional)'}
                      </span>
                    </button>
                    {customSampleNote ? (
                      <p className="text-[11px] text-emerald-600 leading-snug">
                        {customSampleNote}
                      </p>
                    ) : (
                      <p className="text-[10.5px] text-[#6B7280] leading-snug">
                        Optional — leave unrecorded to use standard impulse detection with your Sensitivity slider.
                      </p>
                    )}
                  </div>

                  {customError && (
                    <p className="text-[11.5px] font-medium text-[#FF3B30]">
                      {customError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveCustomTrigger}
                    className="w-full h-10 rounded-xl ping-gradient text-white shadow-sm text-[13px] font-semibold"
                  >
                    Save Custom Trigger
                  </button>
                </div>
              )}
            </div>

            <div className="p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between text-[13px]">
                <label htmlFor="settings-sensitivity" className="font-medium text-ink">
                  Sensitivity
                </label>
                <span className="text-[12px] font-semibold text-[#FF4B2B] tabular-nums">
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
                  background: `linear-gradient(to right, #FF3B30 0%, #FF6B35 ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, #E5E7EB ${Math.round(((settings.threshold - 0.1) / 0.8) * 100)}%, #E5E7EB 100%)`,
                }}
                className="w-full ping-slider cursor-pointer"
              />
            </div>

            <div className="px-3.5 py-3 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">
                Countdown duration
              </span>
              <div className="inline-flex p-0.5 rounded-lg bg-[#F8F7F6] border border-gray-200">
                {([5, 10] as const).map((sec) => {
                  const active = settings.countdownSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => update('countdownSeconds', sec)}
                      className={`min-w-[44px] h-8 px-2.5 rounded-md text-[12px] font-semibold tabular-nums transition-colors ${
                        active ? 'ping-gradient text-white shadow-sm' : 'text-[#6B7280] hover:text-[#111827]'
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
          <div className="soft-card rounded-3xl divide-y divide-gray-100">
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
                className="w-full h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[12.5px] text-[#111827] placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Low-Battery Alert */}
        <section className="flex flex-col gap-1.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted px-1">
            Low-Battery Alert
          </h2>
          <div className="soft-card rounded-3xl divide-y divide-gray-100">
            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13.5px] font-medium text-ink inline-flex items-center gap-1.5">
                  <BatteryLow className="w-4 h-4 text-[#FF4B2B] shrink-0" aria-hidden="true" />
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
              <div className="inline-flex p-0.5 rounded-lg bg-[#F8F7F6] border border-gray-200">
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
                        active ? 'ping-gradient text-white shadow-sm' : 'text-[#6B7280] hover:text-[#111827]'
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
          <div className="soft-card rounded-3xl divide-y divide-gray-100">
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
                      ? 'bg-emerald-50 border-emerald-200 text-[#111827]'
                      : 'bg-[#F8F7F6] border-gray-200 text-[#111827] hover:border-[#FF6B35]/50'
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
                  <span className="text-[11px] font-semibold text-emerald-600">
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
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F8F7F6] border border-gray-200 text-[14px] tracking-[0.25em] text-[#111827] tabular-nums placeholder:tracking-normal placeholder:text-gray-400 focus:border-[#FF4B2B] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSavePin()}
                  className="h-10 px-4 rounded-xl ping-gradient text-white shadow-sm text-[13px] font-semibold shrink-0"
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
                    ? 'text-[#111827] bg-emerald-50'
                    : 'text-[#FF3B30] bg-rose-50'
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
          <div className="soft-card rounded-3xl divide-y divide-gray-100">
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
            className="mt-2 w-full h-11 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#111827] border border-gray-200 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Zap className="w-4 h-4 text-[#FF4B2B]" aria-hidden="true" />
            <span>Test SOS Trigger</span>
          </button>
        </section>
      </main>
    </div>
  );
}
