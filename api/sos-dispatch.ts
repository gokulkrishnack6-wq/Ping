import { sendWhatsAppCloudAlert } from './_services/whatsapp.js';
import type { ChannelResult } from './_services/whatsapp.js';
import { sendSmsGatewayAlert } from './_services/sms.js';

interface VercelReqLike {
  method?: string;
  body?: unknown;
}

interface VercelResLike {
  status: (code: number) => VercelResLike;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface DispatchRequestBody {
  eventId?: string;
  userName?: string;
  userPhone?: string;
  contactName?: string;
  contactPhone?: string;
  message?: string;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  mapsUrl?: string | null;
  timestamp?: string;
}

interface CachedDispatchResponse {
  eventId: string;
  duplicate: boolean;
  timestamp: string;
  whatsapp: ChannelResult;
  sms: ChannelResult;
}

// Per-instance idempotency cache (prevents duplicate sends on retries in warm lambdas).
// For cross-region / cold-start persistence, swap this Map for Vercel KV / Upstash Redis.
const processedEvents = new Map<string, { at: number; response: CachedDispatchResponse }>();
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

function pruneCache() {
  const cutoff = Date.now() - IDEMPOTENCY_TTL_MS;
  for (const [key, entry] of processedEvents.entries()) {
    if (entry.at < cutoff) processedEvents.delete(key);
  }
}

function normalizeRecipient(raw: string): {
  digits: string;
  e164: string;
  valid: boolean;
} {
  const cleaned = raw.trim();
  const digitsOnly = cleaned.replace(/[^\d]/g, '');
  if (digitsOnly.length === 10) {
    return { digits: `91${digitsOnly}`, e164: `+91${digitsOnly}`, valid: true };
  }
  if (digitsOnly.length >= 11 && digitsOnly.length <= 15) {
    return { digits: digitsOnly, e164: `+${digitsOnly}`, valid: true };
  }
  return { digits: digitsOnly, e164: cleaned, valid: false };
}

export default async function handler(req: VercelReqLike, res: VercelResLike) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  let body: DispatchRequestBody;
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as DispatchRequestBody;
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
  } else {
    body = (req.body || {}) as DispatchRequestBody;
  }

  const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
  const contactPhone =
    typeof body.contactPhone === 'string' ? body.contactPhone.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const userName =
    typeof body.userName === 'string' ? body.userName.trim() : '';
  const mapsUrl =
    typeof body.mapsUrl === 'string' && body.mapsUrl.trim()
      ? body.mapsUrl.trim()
      : null;

  if (!eventId) {
    return res.status(400).json({ error: 'Missing required field: eventId.' });
  }
  if (!message) {
    return res.status(400).json({ error: 'Missing required field: message.' });
  }

  const recipient = normalizeRecipient(contactPhone);
  if (!recipient.valid) {
    return res.status(400).json({
      error: 'Invalid or missing emergency contact phone number.',
    });
  }

  pruneCache();
  const cached = processedEvents.get(eventId);
  if (cached) {
    return res.status(200).json({
      ...cached.response,
      duplicate: true,
    });
  }

  // Dispatch both channels independently so failure in one never blocks the other.
  const [waResult, smsResult] = await Promise.allSettled([
    sendWhatsAppCloudAlert({
      toDigits: recipient.digits,
      message,
      userName,
      mapsUrl,
    }),
    sendSmsGatewayAlert({
      toE164: recipient.e164,
      toDigits: recipient.digits,
      message,
      userName,
      mapsUrl,
    }),
  ]);

  const whatsapp: ChannelResult =
    waResult.status === 'fulfilled'
      ? waResult.value
      : {
          status: 'failed',
          provider: 'WhatsApp Cloud API',
          detail:
            waResult.reason instanceof Error
              ? waResult.reason.message
              : 'Unexpected WhatsApp dispatch error',
        };

  const sms: ChannelResult =
    smsResult.status === 'fulfilled'
      ? smsResult.value
      : {
          status: 'failed',
          provider: 'SMS Gateway',
          detail:
            smsResult.reason instanceof Error
              ? smsResult.reason.message
              : 'Unexpected SMS dispatch error',
        };

  const response: CachedDispatchResponse = {
    eventId,
    duplicate: false,
    timestamp: new Date().toISOString(),
    whatsapp,
    sms,
  };

  processedEvents.set(eventId, { at: Date.now(), response });

  return res.status(200).json(response);
}
