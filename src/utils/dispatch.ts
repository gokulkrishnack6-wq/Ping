import { EchoSOSSettings, GeoLocationData, SosPayload } from '../types';

export function buildSosPayload(
  settings: EchoSOSSettings,
  location: GeoLocationData | null
): SosPayload {
  const baseMessage =
    settings.messageTemplate.trim() ||
    'EMERGENCY! I triggered EchoSOS and need help immediately.';

  const timestamp = new Date().toISOString();
  const mapsUrl = location ? location.mapsUrl : null;

  return {
    message: baseMessage,
    lat: location ? Number(location.lat.toFixed(6)) : null,
    lng: location ? Number(location.lng.toFixed(6)) : null,
    accuracy: location ? Math.round(location.accuracy) : null,
    mapsUrl,
    timestamp,
    contactName: settings.contactName.trim(),
    contactPhone: settings.contactPhone.trim(),
    pattern: settings.pattern,
  };
}

export function formatAlertText(payload: SosPayload): string {
  const lines = [payload.message];
  if (payload.mapsUrl && payload.lat !== null && payload.lng !== null) {
    const acc = payload.accuracy !== null ? ` (±${payload.accuracy}m)` : '';
    lines.push(`Location: ${payload.lat}, ${payload.lng}${acc}`);
    lines.push(`Maps: ${payload.mapsUrl}`);
  } else {
    lines.push('Location: Unavailable (GPS permission denied or pending)');
  }
  lines.push(`Time: ${new Date(payload.timestamp).toLocaleString()}`);
  return lines.join('\n');
}

function sanitizePhoneForWhatsApp(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function buildWhatsAppUrl(payload: SosPayload): string | null {
  const encoded = encodeURIComponent(formatAlertText(payload));
  const digits = sanitizePhoneForWhatsApp(payload.contactPhone);
  if (!digits) {
    return `https://wa.me/?text=${encoded}`;
  }
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function buildSmsUrl(payload: SosPayload): string {
  const encoded = encodeURIComponent(formatAlertText(payload));
  const phone = payload.contactPhone.replace(/[^\d+]/g, '');
  return `sms:${phone}?body=${encoded}`;
}

/**
 * Posts the SOS JSON payload to a configured webhook URL.
 * Supports:
 *  - Discord Webhooks (auto-formats with `content`)
 *  - Telegram Bot API `sendMessage` URL (if `?chat_id=` is present)
 *  - Generic JSON webhooks (POSTs raw payload)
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
    const text = formatAlertText(payload);
    let body: Record<string, unknown> = { ...payload };

    if (/discord(app)?\.com\/api\/webhooks/i.test(trimmed)) {
      body = {
        content: `🚨 **EchoSOS ALERT**\n${text}`,
        username: 'EchoSOS',
      };
    } else if (/api\.telegram\.org\/bot/i.test(trimmed)) {
      body = {
        text: `🚨 EchoSOS ALERT\n${text}`,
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

    return { ok: true, detail: `Delivered (HTTP ${res.status})` };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error';
    return { ok: false, detail: message };
  }
}
