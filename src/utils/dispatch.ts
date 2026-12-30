import { GeoLocationData, PingSettings, SosPayload } from '../types';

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
  location: GeoLocationData | null
): SosPayload {
  const baseMessage =
    settings.messageTemplate.trim() ||
    'The user may need immediate assistance.';

  const timestamp = new Date().toISOString();
  const mapsUrl = location ? location.mapsUrl : null;

  return {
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
    '🚨 EMERGENCY SOS ALERT 🚨',
    '',
    `An emergency has been detected by Ping for ${userLabel}.`,
  ];

  if (payload.userPhone) {
    lines.push(`User phone: ${payload.userPhone}`);
  }

  lines.push(
    '',
    payload.message,
    '',
    'Please check on them immediately.',
    '',
    `Emergency contact: ${contactLabel}`,
    '',
    '📍 LIVE LOCATION:',
    mapsLine,
    '',
    `Coordinates: ${coordsLine}`,
    '',
    `Location accuracy: ${accuracyLine}`,
    '',
    `Time: ${timeLine}`,
    '',
    'Sent via Ping Emergency Monitor.'
  );

  return lines.join('\n');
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
