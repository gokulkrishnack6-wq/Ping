import { ActivityLogEntry, PingSettings } from '../types';

const STORAGE_KEY = 'ping_settings_v1';
const LEGACY_STORAGE_KEY = 'echosos_settings_v1';
const LOG_STORAGE_KEY = 'ping_activity_log_v1';
const MAX_LOG_ENTRIES = 50;

export const DEFAULT_SETTINGS: PingSettings = {
  contactName: '',
  contactPhone: '',
  messageTemplate:
    'An emergency has been detected by Ping. The user may need immediate assistance.',
  pattern: '3-claps',
  threshold: 0.35,
  countdownSeconds: 5,
  webhookUrl: '',
  alarmSoundEnabled: true,
};

export function loadSettings(): PingSettings {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PingSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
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
    };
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
