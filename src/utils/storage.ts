import { ActivityLogEntry, CustomTriggerConfig, EmergencyContact, PingSettings } from '../types';
import { normalizePhone } from './dispatch';

const STORAGE_KEY = 'ping_settings_v1';
const LEGACY_STORAGE_KEY = 'echosos_settings_v1';
const CONTACTS_KEY = 'ping_contacts_v2';
const LOG_STORAGE_KEY = 'ping_activity_log_v1';
const MAX_LOG_ENTRIES = 50;

export const DEFAULT_SETTINGS: PingSettings = {
  userName: '',
  userPhone: '',
  contactName: '',
  contactPhone: '',
  onboardingCompleted: false,
  messageTemplate: 'The user may need immediate assistance.',
  pattern: '3-claps',
  threshold: 0.35,
  countdownSeconds: 5,
  webhookUrl: '',
  alarmSoundEnabled: true,
  vibrationEnabled: true,
  cancelLockEnabled: false,
  stealthCountdown: false,
  activeTriggerId: '3-claps',
  enabledTriggerIds: ['3-claps'],
  customTriggers: [],
  matchStrictness: 'high',
};

/**
 * Loads multi-contact array from `ping_contacts_v2`.
 * Automatically migrates legacy single contact from `ping_settings_v1` if present.
 */
export function loadContacts(): EmergencyContact[] {
  try {
    const rawV2 = window.localStorage.getItem(CONTACTS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (c): c is Partial<EmergencyContact> & { id: string; name: string; phone: string } =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              typeof c.name === 'string' &&
              typeof c.phone === 'string'
          )
          .map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            relation: typeof c.relation === 'string' && c.relation.trim() ? c.relation.trim() : undefined,
            channel: c.channel === 'whatsapp' || c.channel === 'sms' ? c.channel : 'both',
            enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
          }));
      }
    }

    // Automatic migration from legacy single contact
    const legacyRaw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<PingSettings>;
      const name = typeof parsed.contactName === 'string' ? parsed.contactName.trim() : '';
      const phone = typeof parsed.contactPhone === 'string' ? parsed.contactPhone.trim() : '';
      if (name && phone && normalizePhone(phone).isValid) {
        const migrated: EmergencyContact[] = [
          {
            id: `contact-migrated-${Date.now()}`,
            name,
            phone,
            channel: 'both',
            enabled: true,
          },
        ];
        saveContacts(migrated);
        return migrated;
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return [];
}

export function saveContacts(contacts: EmergencyContact[]): void {
  try {
    window.localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
  } catch {
    // Ignore storage quota errors
  }
}

export function hasValidEmergencyContact(
  settings: PingSettings,
  contacts: EmergencyContact[] = loadContacts()
): boolean {
  if (
    contacts.some(
      (c) =>
        c.enabled &&
        c.name.trim().length > 0 &&
        c.phone.trim().length > 0 &&
        normalizePhone(c.phone).isValid
    )
  ) {
    return true;
  }
  return (
    settings.contactName.trim().length > 0 &&
    settings.contactPhone.trim().length > 0 &&
    normalizePhone(settings.contactPhone).isValid
  );
}

export function shouldShowOnboarding(settings: PingSettings): boolean {
  if (settings.onboardingCompleted) return false;
  if (hasValidEmergencyContact(settings)) return false;
  return true;
}

export function loadSettings(): PingSettings {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PingSettings>;
    const merged: PingSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      userName: typeof parsed.userName === 'string' ? parsed.userName : '',
      userPhone: typeof parsed.userPhone === 'string' ? parsed.userPhone : '',
      contactName:
        typeof parsed.contactName === 'string' ? parsed.contactName : '',
      contactPhone:
        typeof parsed.contactPhone === 'string' ? parsed.contactPhone : '',
      threshold:
        typeof parsed.threshold === 'number'
          ? Math.min(0.9, Math.max(0.1, parsed.threshold))
          : DEFAULT_SETTINGS.threshold,
      countdownSeconds: parsed.countdownSeconds === 10 ? 10 : 5,
      pattern:
        parsed.pattern === '2-claps' || parsed.pattern === 'cough-test'
          ? parsed.pattern
          : '3-claps',
      alarmSoundEnabled:
        typeof parsed.alarmSoundEnabled === 'boolean'
          ? parsed.alarmSoundEnabled
          : true,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean'
          ? parsed.vibrationEnabled
          : true,
      cancelLockEnabled:
        typeof parsed.cancelLockEnabled === 'boolean'
          ? parsed.cancelLockEnabled
          : false,
      stealthCountdown:
        typeof parsed.stealthCountdown === 'boolean'
          ? parsed.stealthCountdown
          : false,
      customTriggers: Array.isArray(parsed.customTriggers)
        ? parsed.customTriggers
            .filter(
              (t): t is CustomTriggerConfig =>
                Boolean(t) &&
                typeof t.id === 'string' &&
                typeof t.name === 'string' &&
                t.name.trim().length > 0 &&
                (t.repeatCount === 1 ||
                  t.repeatCount === 2 ||
                  t.repeatCount === 3 ||
                  t.repeatCount === 4 ||
                  t.repeatCount === 5)
            )
            .map((t) => ({
              id: t.id,
              name: t.name.trim(),
              repeatCount: t.repeatCount,
              triggerType:
                t.triggerType === 'phrase' ||
                t.triggerType === 'sound' ||
                t.triggerType === 'tap'
                  ? t.triggerType
                  : undefined,
              phrase:
                typeof t.phrase === 'string' && t.phrase.trim()
                  ? t.phrase.trim()
                  : null,
              spectralFingerprint:
                Array.isArray(t.spectralFingerprint) &&
                t.spectralFingerprint.length >= 8 &&
                t.spectralFingerprint.every(
                  (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0
                )
                  ? t.spectralFingerprint
                  : null,
              calibratedThreshold:
                typeof t.calibratedThreshold === 'number'
                  ? Math.min(0.9, Math.max(0.1, t.calibratedThreshold))
                  : null,
              samplePeak: typeof t.samplePeak === 'number' ? t.samplePeak : null,
              sampleAvgIntervalMs:
                typeof t.sampleAvgIntervalMs === 'number' &&
                Number.isFinite(t.sampleAvgIntervalMs)
                  ? t.sampleAvgIntervalMs
                  : null,
              sampleDurationMs:
                typeof t.sampleDurationMs === 'number' &&
                Number.isFinite(t.sampleDurationMs)
                  ? t.sampleDurationMs
                  : null,
              sampleRecordedAt:
                typeof t.sampleRecordedAt === 'string'
                  ? t.sampleRecordedAt
                  : null,
            }))
        : [],
      activeTriggerId:
        typeof parsed.activeTriggerId === 'string' && parsed.activeTriggerId.trim()
          ? parsed.activeTriggerId.trim()
          : parsed.pattern === 'cough-test'
          ? '3-coughs'
          : '3-claps',
      enabledTriggerIds:
        Array.isArray(parsed.enabledTriggerIds) &&
        parsed.enabledTriggerIds.some((id) => typeof id === 'string' && id.trim())
          ? parsed.enabledTriggerIds.filter(
              (id): id is string => typeof id === 'string' && id.trim().length > 0
            )
          : [
              typeof parsed.activeTriggerId === 'string' && parsed.activeTriggerId.trim()
                ? parsed.activeTriggerId.trim()
                : parsed.pattern === 'cough-test'
                ? '3-coughs'
                : '3-claps',
            ],
      matchStrictness:
        parsed.matchStrictness === 'standard' ||
        parsed.matchStrictness === 'maximum'
          ? parsed.matchStrictness
          : 'high',
    };
    if (hasValidEmergencyContact(merged)) {
      merged.onboardingCompleted = true;
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PingSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadActivityLog(): ActivityLogEntry[] {
  try {
    const raw = window.localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_LOG_ENTRIES);
  } catch {
    return [];
  }
}

export function saveActivityLog(entries: ActivityLogEntry[]): void {
  try {
    window.localStorage.setItem(
      LOG_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_LOG_ENTRIES))
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearActivityLogStorage(): void {
  try {
    window.localStorage.removeItem(LOG_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
