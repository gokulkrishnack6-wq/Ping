import {
  ChannelDispatchState,
  GeoLocationData,
  PingSettings,
  SosPayload,
} from '../types';

export function createSosEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Normalizes a phone number with Indian +91 default for bare 10-digit numbers.
 */
export function normalizePhone(phone: string): {
  digitsForWa: string;
  e164ForSms: string;
  isValid: boolean;
} {
  const cleaned = phone.trim();
  if (!cleaned) {
    return { digitsForWa: '', e164ForSms: '', isValid: true };
  }
  const hasPlus = cleaned.startsWith('+');
  const digits = cleaned.replace(/[^\d]/g, '');

  if (digits.length === 10) {
    return {
      digitsForWa: `91${digits}`,
      e164ForSms: `+91${digits}`,
      isValid: true,
    };
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return {
      digitsForWa: digits,
      e164ForSms: hasPlus ? `+${digits}` : `+${digits}`,
      isValid: true,
    };
  }
  return {
    digitsForWa: digits,
    e164ForSms: cleaned.replace(/[^\d+]/g, ''),
    isValid: false,
  };
}

export function buildSosPayload(
  settings: PingSettings,
  location: GeoLocationData | null,
  eventId: string = createSosEventId()
): SosPayload {
  const baseMessage =
    settings.messageTemplate.trim() ||
    'EMERGENCY! I need immediate help.';

  const timestamp = new Date().toISOString();
  const mapsUrl = location ? location.mapsUrl : null;

  return {
    eventId,
    message: baseMessage,
    userName: settings.userName.trim(),
    userPhone: settings.userPhone.trim(),
    lat: location ? Number(location.lat.toFixed(6)) : null,
    lng: location ? Number(location.lng.toFixed(6)) : null,
    accuracy: location ? Math.round(location.accuracy) : null,
    mapsUrl,
    locationTimestamp: location
      ? new Date(location.updatedAt).toISOString()
      : null,
    timestamp,
    contactName: settings.contactName.trim(),
    contactPhone: settings.contactPhone.trim(),
    pattern: settings.pattern,
  };
}

export function formatAlertText(payload: SosPayload): string {
  const userLabel = payload.userName || 'A Ping user';
  const contactLabel = payload.contactName || 'Not specified';
  const mapsLine = payload.mapsUrl || 'LOCATION UNAVAILABLE';
  const coordsLine =
    payload.lat !== null && payload.lng !== null
      ? `${payload.lat}, ${payload.lng}`
      : 'LOCATION UNAVAILABLE';
  const accuracyLine =
    payload.accuracy !== null ? `±${payload.accuracy}m` : 'Unavailable';
  const timeLine = new Date(payload.timestamp).toLocaleString();

  const lines = [
    'EMERGENCY! I need immediate help.',
    '',
    `Alert triggered via Ping for ${userLabel}.`,
  ];

  if (payload.userPhone) {
    lines.push(`User phone: ${payload.userPhone}`);
  }

  if (
    payload.message &&
    payload.message.trim() !== 'EMERGENCY! I need immediate help.'
  ) {
    lines.push('', payload.message.trim());
  }

  lines.push(
    '',
    `Emergency contact: ${contactLabel}`,
    '',
    'LIVE LOCATION:',
    mapsLine,
    '',
    `Coordinates: ${coordsLine}`,
    `Location accuracy: ${accuracyLine}`,
    `Time: ${timeLine}`
  );

  return lines.join('\n');
}

export interface SosApiAutoDispatchResult {
  whatsapp: ChannelDispatchState;
  telegram: ChannelDispatchState;
}

/**
 * Calls the Vercel serverless endpoint (`POST /api/sos`) to automatically
 * dispatch BOTH Meta WhatsApp Cloud API (hello_world template by default) and
 * Telegram Bot API alerts using server-side credentials.
 */
export async function dispatchViaSosApi(
  payload: SosPayload
): Promise<SosApiAutoDispatchResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch('/api/sos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contactName: payload.contactName,
        contactPhone: payload.contactPhone,
        userName: payload.userName,
        message: payload.message,
        mapsUrl: payload.mapsUrl,
        accuracy: payload.accuracy,
        timestamp: payload.timestamp,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      whatsapp?: { ok: boolean; status?: number; error?: string };
      telegram?: { ok: boolean; status?: number; error?: string };
    } | null;

    if (!data || (!data.whatsapp && !data.telegram)) {
      const detail =
        data?.error || `HTTP ${res.status} ${res.statusText}`.trim();
      return {
        whatsapp: { status: 'failed', provider: 'WhatsApp Cloud API', detail },
        telegram: { status: 'failed', provider: 'Telegram', detail },
      };
    }

    const whatsapp: ChannelDispatchState = data.whatsapp?.ok
      ? {
          status: 'accepted',
          provider: 'WhatsApp Cloud API',
          detail: `Sent · Accepted (HTTP ${data.whatsapp.status || 200})`,
        }
      : {
          status: 'failed',
          provider: 'WhatsApp Cloud API',
          detail:
            data.whatsapp?.error ||
            `WhatsApp failed (HTTP ${data.whatsapp?.status || res.status})`,
        };

    const telegram: ChannelDispatchState = data.telegram?.ok
      ? {
          status: 'accepted',
          provider: 'Telegram',
          detail: `Sent · Accepted (HTTP ${data.telegram.status || 200})`,
        }
      : {
          status: 'failed',
          provider: 'Telegram',
          detail:
            data.telegram?.error ||
            `Telegram failed (HTTP ${data.telegram?.status || res.status})`,
        };

    return { whatsapp, telegram };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const detail = isTimeout
      ? 'Auto-dispatch timed out (14s)'
      : err instanceof Error
      ? err.message
      : 'Network error calling /api/sos';
    return {
      whatsapp: { status: 'failed', provider: 'WhatsApp Cloud API', detail },
      telegram: { status: 'failed', provider: 'Telegram', detail },
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface AutoDispatchApiResult {
  whatsapp: ChannelDispatchState;
  sms: ChannelDispatchState;
  dispatchedAt: string | null;
  duplicate: boolean;
}

/**
 * Calls the secure Vercel serverless backend (`/api/sos-dispatch`) which
 * dispatches official WhatsApp Cloud API and SMS Gateway alerts in parallel
 * using server-side credentials and an idempotency eventId.
 */
export async function dispatchViaBackend(
  payload: SosPayload
): Promise<AutoDispatchApiResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 16000);

  try {
    const res = await fetch('/api/sos-dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        eventId: payload.eventId,
        userName: payload.userName,
        userPhone: payload.userPhone,
        contactName: payload.contactName,
        contactPhone: payload.contactPhone,
        message: formatAlertText(payload),
        lat: payload.lat,
        lng: payload.lng,
        accuracy: payload.accuracy,
        mapsUrl: payload.mapsUrl,
        timestamp: payload.timestamp,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => null)) as {
      error?: string;
      duplicate?: boolean;
      timestamp?: string;
      whatsapp?: ChannelDispatchState;
      sms?: ChannelDispatchState;
    } | null;

    if (!res.ok || !data || !data.whatsapp || !data.sms) {
      const detail =
        data?.error || `Backend HTTP ${res.status} ${res.statusText}`.trim();
      return {
        whatsapp: { status: 'failed', detail, provider: 'WhatsApp Cloud API' },
        sms: { status: 'failed', detail, provider: 'SMS Gateway' },
        dispatchedAt: null,
        duplicate: false,
      };
    }

    return {
      whatsapp: data.whatsapp,
      sms: data.sms,
      dispatchedAt: data.timestamp || new Date().toISOString(),
      duplicate: Boolean(data.duplicate),
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    const detail = isTimeout
      ? 'Automatic dispatch timed out (16s)'
      : err instanceof Error
      ? err.message
      : 'Network error reaching /api/sos-dispatch';
    return {
      whatsapp: { status: 'failed', detail, provider: 'WhatsApp Cloud API' },
      sms: { status: 'failed', detail, provider: 'SMS Gateway' },
      dispatchedAt: null,
      duplicate: false,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function buildWhatsAppUrl(payload: SosPayload): string {
  const encoded = encodeURIComponent(formatAlertText(payload));
  const { digitsForWa } = normalizePhone(payload.contactPhone);
  if (!digitsForWa) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${digitsForWa}?text=${encoded}`;
}

export function buildSmsUrl(payload: SosPayload): string {
  const encoded = encodeURIComponent(formatAlertText(payload));
  const { e164ForSms } = normalizePhone(payload.contactPhone);
  return `sms:${e164ForSms}?body=${encoded}`;
}

/**
 * Posts the SOS JSON payload to an optional configured webhook URL.
 * Honestly reports HTTP acceptance (not guaranteed end-to-end delivery).
 * Note: Telegram/Discord endpoints may enforce CORS rules depending on browser/origin.
 */
export async function sendWebhookAlert(
  webhookUrl: string,
  payload: SosPayload
): Promise<{ ok: boolean; detail: string }> {
  const trimmed = webhookUrl.trim();
  if (!trimmed) {
    return { ok: false, detail: 'No webhook URL configured' };
  }

  try {
    const parsedUrl = new URL(trimmed);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return { ok: false, detail: 'Webhook URL must start with https://' };
    }
  } catch {
    return { ok: false, detail: 'Invalid webhook URL format' };
  }

  try {
    const text = formatAlertText(payload);
    let body: Record<string, unknown> = { ...payload, formattedText: text };

    if (/discord(app)?\.com\/api\/webhooks/i.test(trimmed)) {
      body = {
        content: text,
        username: 'Ping Emergency Monitor',
      };
    } else if (/api\.telegram\.org\/bot/i.test(trimmed)) {
      body = {
        text,
      };
    }

    const res = await fetch(trimmed, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      return { ok: false, detail: `HTTP ${res.status} ${res.statusText}` };
    }

    return { ok: true, detail: `Request accepted (HTTP ${res.status})` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network/CORS error';
    return { ok: false, detail: `${message} (check CORS or proxy)` };
  }
}
