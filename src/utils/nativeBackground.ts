const BG_PREF_KEY = 'ping_bg_protection_enabled_v1';
export const BG_PERMISSIONS_ONBOARDED_KEY = 'ping_bg_permissions_onboarded_v1';

interface NativePingPlugin {
  startService?: (opts: { apiUrl: string; threshold: number; userName?: string }) => Promise<void>;
  stopService?: () => Promise<void>;
  isRunning?: () => Promise<{ running: boolean }>;
  addListener?: (
    eventName: string,
    cb: (data: { source?: string; timestamp?: string }) => void
  ) => { remove: () => void };
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      PingBackground?: NativePingPlugin;
    };
  };
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function isBgPermissionsOnboarded(): boolean {
  try {
    return window.localStorage.getItem(BG_PERMISSIONS_ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markBgPermissionsOnboarded(): void {
  try {
    window.localStorage.setItem(BG_PERMISSIONS_ONBOARDED_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export function loadBackgroundProtectionEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(BG_PREF_KEY);
    if (raw === null) return true; // Default ON once onboarded
    return raw === 'true';
  } catch {
    return true;
  }
}

export function saveBackgroundProtectionEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(BG_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export async function startNativeBackgroundService(opts: {
  threshold: number;
  userName?: string;
}): Promise<{ ok: boolean; native: boolean; detail: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, native: false, detail: 'Window unavailable' };
  }
  const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.PingBackground;
  if (isNativeAndroidApp() && plugin?.startService) {
    try {
      await plugin.startService({
        apiUrl: `${window.location.origin}/api/sos`,
        threshold: opts.threshold,
        userName: opts.userName,
      });
      return {
        ok: true,
        native: true,
        detail: 'Android Foreground Service active (works with screen off).',
      };
    } catch (err) {
      return {
        ok: false,
        native: true,
        detail:
          err instanceof Error
            ? err.message
            : 'Could not start Android Foreground Service.',
      };
    }
  }
  return {
    ok: true,
    native: false,
    detail: 'Web keep-alive active (keep tab open for locked-screen use).',
  };
}

export async function stopNativeBackgroundService(): Promise<void> {
  if (typeof window === 'undefined') return;
  const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.PingBackground;
  if (isNativeAndroidApp() && plugin?.stopService) {
    try {
      await plugin.stopService();
    } catch {
      // Ignore stop errors
    }
  }
}

export function subscribeNativeSosTrigger(
  onTrigger: (source: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.PingBackground;
  if (isNativeAndroidApp() && plugin?.addListener) {
    const sub = plugin.addListener('sosTriggered', (data) => {
      onTrigger(data?.source || 'Background 3-clap trigger');
    });
    return () => {
      sub?.remove?.();
    };
  }
  return () => {};
}
