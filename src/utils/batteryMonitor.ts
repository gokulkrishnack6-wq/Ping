export type LowBatteryThreshold = 15 | 10 | 5;

export interface LowBatterySettings {
  enabled: boolean;
  threshold: LowBatteryThreshold;
}

export interface BatterySnapshot {
  supported: boolean;
  percent: number | null;
  charging: boolean;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

type NavigatorWithBattery = Navigator & {
  getBattery?: () => Promise<BatteryManagerLike>;
};

const SETTINGS_KEY = 'ping_low_battery_settings';
const SENT_AT_KEY = 'ping_low_battery_sent_at';

export const DEFAULT_LOW_BATTERY_SETTINGS: LowBatterySettings = {
  enabled: false,
  threshold: 10,
};

let cachedBattery: BatteryManagerLike | null = null;
let cachedSnapshot: BatterySnapshot = {
  supported: false,
  percent: null,
  charging: false,
};

function isBatteryApiAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'getBattery' in navigator &&
    typeof (navigator as NavigatorWithBattery).getBattery === 'function'
  );
}

function readFromManager(manager: BatteryManagerLike): BatterySnapshot {
  const pct = Math.round(Math.min(1, Math.max(0, manager.level)) * 100);
  cachedSnapshot = {
    supported: true,
    percent: Number.isFinite(pct) ? pct : null,
    charging: Boolean(manager.charging),
  };
  return cachedSnapshot;
}

export async function getBatterySnapshot(): Promise<BatterySnapshot> {
  if (!isBatteryApiAvailable()) {
    cachedSnapshot = { supported: false, percent: null, charging: false };
    return cachedSnapshot;
  }

  try {
    if (!cachedBattery) {
      cachedBattery = await (navigator as NavigatorWithBattery).getBattery!();
    }
    return readFromManager(cachedBattery);
  } catch {
    return { supported: false, percent: null, charging: false };
  }
}

export function subscribeBattery(
  onUpdate: (snapshot: BatterySnapshot) => void
): () => void {
  if (!isBatteryApiAvailable()) {
    onUpdate({ supported: false, percent: null, charging: false });
    return () => {};
  }

  let disposed = false;
  let manager: BatteryManagerLike | null = null;

  const handleChange = () => {
    if (disposed || !manager) return;
    onUpdate(readFromManager(manager));
  };

  void (navigator as NavigatorWithBattery)
    .getBattery!()
    .then((b) => {
      if (disposed) return;
      manager = b;
      cachedBattery = b;
      onUpdate(readFromManager(b));
      b.addEventListener('levelchange', handleChange);
      b.addEventListener('chargingchange', handleChange);
    })
    .catch(() => {
      if (!disposed) {
        onUpdate({ supported: false, percent: null, charging: false });
      }
    });

  return () => {
    disposed = true;
    if (manager) {
      manager.removeEventListener('levelchange', handleChange);
      manager.removeEventListener('chargingchange', handleChange);
    }
  };
}

export function loadLowBatterySettings(): LowBatterySettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_LOW_BATTERY_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LowBatterySettings>;
    const threshold: LowBatteryThreshold =
      parsed.threshold === 15 || parsed.threshold === 5 ? parsed.threshold : 10;
    return {
      enabled: Boolean(parsed.enabled),
      threshold,
    };
  } catch {
    return DEFAULT_LOW_BATTERY_SETTINGS;
  }
}

export function saveLowBatterySettings(settings: LowBatterySettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function hasSentLowBatteryAlert(): boolean {
  try {
    return Boolean(window.localStorage.getItem(SENT_AT_KEY));
  } catch {
    return false;
  }
}

export function markLowBatteryAlertSent(): void {
  try {
    window.localStorage.setItem(SENT_AT_KEY, new Date().toISOString());
  } catch {
    // Ignore storage errors
  }
}

export function resetLowBatteryAlertCooldown(): void {
  try {
    window.localStorage.removeItem(SENT_AT_KEY);
  } catch {
    // Ignore storage errors
  }
}
