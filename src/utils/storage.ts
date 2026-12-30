import { EchoSOSSettings } from '../types';

const STORAGE_KEY = 'echosos_settings_v1';

export const DEFAULT_SETTINGS: EchoSOSSettings = {
  contactName: '',
  contactPhone: '',
  messageTemplate: 'EMERGENCY! I triggered EchoSOS and need help immediately.',
  pattern: '3-claps',
  threshold: 0.35,
  countdownSeconds: 5,
  webhookUrl: '',
  alarmSoundEnabled: true,
};

export function loadSettings(): EchoSOSSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<EchoSOSSettings>;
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

export function saveSettings(settings: EchoSOSSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
