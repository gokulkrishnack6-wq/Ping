import { ActivityLogEntry, PingSettings } from '../types';
import { normalizePhone } from './dispatch';

const STORAGE_KEY = 'ping_settings_v1';
const LEGACY_STORAGE_KEY = 'echosos_settings_v1';
const LOG_STORAGE_KEY = 'ping_activity_log_v1';
const MAX_LOG_ENTRIES = 50;

export const DEFAULT_SETTINGS: PingSettings = {
  userName: '',
  userPhone: '',
  contactName: '',
  contactPhone: '',
  onboardingCompleted: false,
  messageTemplate:
    'The user may need immediate assistance.',
  pattern: '3-claps',
  threshold: 0.35,
  countdownSeconds: 5,
  webhookUrl: '',
  alarmSoundEnabled: true,
  vibrationEnabled: true,
  cancelLockEnabled: false,
  stealthCountdown: false,
};

/**
 * Existing users who already saved a valid emergency contact skip onboarding.
 * New users (or those missing a valid emergency contact) see the setup screen.
 */
export function hasValidEmergencyContact(settings: PingSettings): boolean {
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
