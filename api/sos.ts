interface VercelReqLike {
  method?: string;
  body?: unknown;
}

interface VercelResLike {
  status: (code: number) => VercelResLike;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

type AlertChannel = 'whatsapp' | 'sms' | 'both';

interface IncomingContact {
  id?: string;
  name?: string;
  phone?: string;
  channel?: AlertChannel;
  enabled?: boolean;
}

interface SosRequestBody {
  contactName?: string;
  contactPhone?: string;
  contacts?: IncomingContact[];
  userName?: string;
  message?: string;
  mapsUrl?: string | null;
  accuracy?: number | null;
  timestamp?: string;
}

interface ChannelOutcome {
  ok: boolean;
  status: number;
  attempts: number;
  error?: string;
}

interface ContactOutcome {
  id: string;
  name: string;
  phone: string;
  channel: AlertChannel;
  whatsapp?: ChannelOutcome;
  sms?: ChannelOutcome;
}

const REQUEST_TIMEOUT_MS = 10000;
const RETRY_DELAY_MS = 800;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function withOneRetry(
  fn: () => Promise<Omit<ChannelOutcome, 'attempts'>>
): Promise<ChannelOutcome> {
  const first = await fn();
  if (first.ok) {
    return { ...first, attempts: 1 };
  }
  // Do not retry permanent config / validation errors
  if (
    first.error?.startsWith('Missing server env var') ||
    first.status === 400 ||
    first.status === 401 ||
    first.status === 403
  ) {
    return { ...first, attempts: 1 };
  }
  await sleep(RETRY_DELAY_MS);
  const second = await fn();
  return { ...second, attempts: 2 };
}

async function sendMetaWhatsAppOnce(
  normalizedPhone: string,
  userName: string,
  mapsUrl: string | null
): Promise<Omit<ChannelOutcome, 'attempts'>> {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();

  if (!phoneNumberId || !accessToken) {
    const missing: string[] = [];
    if (!phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
    if (!accessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
    return {
      ok: false,
      status: 0,
      error: `Missing server env var(s): ${missing.join(', ')}`,
    };
  }

  if (!normalizedPhone || normalizedPhone.length < 11) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid or missing emergency contact phone number',
    };
  }

  const endpoint = `https://graph.facebook.com/v25.0/${encodeURIComponent(
    phoneNumberId
  )}/messages`;

  void userName;
  void mapsUrl;

  const payload = {
    messaging_product: 'whatsapp',
    to: normalizedPhone,
    type: 'template',
    template: {
      name: 'hello_world',
      language: { code: 'en_US' },
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error:
          data.error?.message ||
          `WhatsApp API error (HTTP ${response.status})`,
      };
    }

    return { ok: true, status: response.status };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 0,
      error: isTimeout
        ? 'WhatsApp request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling WhatsApp Cloud API',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function sendSmsOnce(
  normalizedPhone: string,
  text: string
): Promise<Omit<ChannelOutcome, 'attempts'>> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();

  if (twilioSid && twilioToken && twilioFrom) {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      twilioSid
    )}/Messages.json`;
    const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    const form = new URLSearchParams({
      To: `+${normalizedPhone}`,
      From: twilioFrom,
      Body: text,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          error: data.message || `Twilio error (HTTP ${response.status})`,
        };
      }
      return { ok: true, status: response.status };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: isTimeout ? 504 : 0,
        error: isTimeout
          ? 'SMS request timed out (10s)'
          : err instanceof Error
          ? err.message
          : 'Network error calling Twilio',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91Template = process.env.MSG91_TEMPLATE_ID?.trim();
  if (msg91Key && msg91Template) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch('https://control.msg91.com/api/v5/flow/', {
        method: 'POST',
        headers: {
          authkey: msg91Key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          template_id: msg91Template,
          short_url: '0',
          recipients: [{ mobiles: normalizedPhone, message: text }],
        }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => ({}))) as {
        type?: string;
        message?: string;
      };
      if (!response.ok || data.type === 'error') {
        return {
          ok: false,
          status: response.status,
          error: data.message || `MSG91 error (HTTP ${response.status})`,
        };
      }
      return { ok: true, status: response.status };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: isTimeout ? 504 : 0,
        error: isTimeout
          ? 'SMS request timed out (10s)'
          : err instanceof Error
          ? err.message
          : 'Network error calling MSG91',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: 0,
    error: 'Missing server env var(s): TWILIO_* or MSG91_*',
  };
}

async function sendTelegramOnce(
  text: string
): Promise<Omit<ChannelOutcome, 'attempts'>> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    const missing: string[] = [];
    if (!botToken) missing.push('TELEGRAM_BOT_TOKEN');
    if (!chatId) missing.push('TELEGRAM_CHAT_ID');
    return {
      ok: false,
      status: 0,
      error: `Missing server env var(s): ${missing.join(', ')}`,
    };
  }

  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };
    if (!response.ok || data.ok === false) {
      return {
        ok: false,
        status: response.status,
        error:
          data.description || `Telegram API error (HTTP ${response.status})`,
      };
    }
    return { ok: true, status: response.status };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 0,
      error: isTimeout
        ? 'Telegram request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling Telegram Bot API',
    };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: VercelReqLike, res: VercelResLike) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res
      .status(405)
      .json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  let body: SosRequestBody;
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as SosRequestBody;
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as SosRequestBody;
  } else {
    return res.status(400).json({ ok: false, error: 'Missing JSON body.' });
  }

  const userName =
    typeof body.userName === 'string' && body.userName.trim()
      ? body.userName.trim()
      : 'Not specified';
  const customMessage =
    typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : 'EMERGENCY! I need immediate help.';
  const mapsUrl =
    typeof body.mapsUrl === 'string' && body.mapsUrl.trim()
      ? body.mapsUrl.trim()
      : null;
  const accuracy =
    typeof body.accuracy === 'number' && Number.isFinite(body.accuracy)
      ? Math.round(body.accuracy)
      : null;
  const timestampRaw =
    typeof body.timestamp === 'string' && body.timestamp.trim()
      ? body.timestamp.trim()
      : new Date().toISOString();

  let formattedTime = timestampRaw;
  const parsedDate = new Date(timestampRaw);
  if (!Number.isNaN(parsedDate.getTime())) {
    formattedTime =
      parsedDate.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }) + ' IST';
  }

  // Normalize incoming contacts list (fallback to legacy single contact fields)
  const rawContacts: IncomingContact[] =
    Array.isArray(body.contacts) && body.contacts.length > 0
      ? body.contacts.filter((c) => c && c.enabled !== false && c.phone?.trim())
      : body.contactPhone?.trim()
      ? [
          {
            id: 'primary',
            name: body.contactName || 'Emergency Contact',
            phone: body.contactPhone,
            channel: 'both',
            enabled: true,
          },
        ]
      : [];

  const locationLines = mapsUrl
    ? [
        `📍 Live Location: ${mapsUrl}`,
        accuracy !== null
          ? `🎯 Accuracy: ±${accuracy}m`
          : '🎯 Accuracy: Unavailable',
      ]
    : ['📍 Live Location: Unavailable (GPS denied, timed out, or pending)'];

  const contactsSummary =
    rawContacts.length > 0
      ? rawContacts
          .map(
            (c) =>
              `${c.name || 'Contact'} (${c.phone}) [${(
                c.channel || 'both'
              ).toUpperCase()}]`
          )
          .join(', ')
      : 'None configured';

  const alertText = [
    '🚨 EMERGENCY SOS ALERT — PING 🚨',
    '',
    customMessage,
    '',
    `👤 User: ${userName}`,
    `📞 Contacts: ${contactsSummary}`,
    `🕒 Time: ${formattedTime}`,
    ...locationLines,
  ].join('\n');

  // Dispatch every enabled contact strictly along its chosen channel(s) with retry
  const contactPromises = rawContacts.map(async (c): Promise<ContactOutcome> => {
    const channel: AlertChannel =
      c.channel === 'whatsapp' || c.channel === 'sms' ? c.channel : 'both';
    const normalizedPhone = normalizePhoneDigits(c.phone || '');
    const shouldWa = channel === 'whatsapp' || channel === 'both';
    const shouldSms = channel === 'sms' || channel === 'both';

    const [waRes, smsRes] = await Promise.all([
      shouldWa
        ? withOneRetry(() => sendMetaWhatsAppOnce(normalizedPhone, userName, mapsUrl))
        : Promise.resolve(undefined),
      shouldSms
        ? withOneRetry(() => sendSmsOnce(normalizedPhone, alertText))
        : Promise.resolve(undefined),
    ]);

    return {
      id: c.id || `contact-${normalizedPhone}`,
      name: c.name || 'Emergency Contact',
      phone: c.phone || '',
      channel,
      ...(waRes ? { whatsapp: waRes } : {}),
      ...(smsRes ? { sms: smsRes } : {}),
    };
  });

  const [contactResults, telegram] = await Promise.all([
    Promise.all(contactPromises),
    withOneRetry(() => sendTelegramOnce(alertText)),
  ]);

  // Aggregate backward-compatible top-level whatsapp/sms summaries
  const waOutcomes = contactResults
    .map((c) => c.whatsapp)
    .filter((v): v is ChannelOutcome => Boolean(v));
  const smsOutcomes = contactResults
    .map((c) => c.sms)
    .filter((v): v is ChannelOutcome => Boolean(v));

  const whatsapp: ChannelOutcome =
    waOutcomes.length === 0
      ? { ok: false, status: 0, attempts: 0, error: 'No contact routed to WhatsApp' }
      : waOutcomes.some((w) => w.ok)
      ? {
          ok: true,
          status: waOutcomes.find((w) => w.ok)!.status,
          attempts: Math.max(...waOutcomes.map((w) => w.attempts)),
        }
      : waOutcomes[0];

  const sms: ChannelOutcome =
    smsOutcomes.length === 0
      ? { ok: false, status: 0, attempts: 0, error: 'No contact routed to SMS' }
      : smsOutcomes.some((s) => s.ok)
      ? {
          ok: true,
          status: smsOutcomes.find((s) => s.ok)!.status,
          attempts: Math.max(...smsOutcomes.map((s) => s.attempts)),
        }
      : smsOutcomes[0];

  const anyOk = telegram.ok || whatsapp.ok || sms.ok;

  return res.status(anyOk ? 200 : 500).json({
    ok: anyOk,
    whatsapp,
    sms,
    telegram,
    contacts: contactResults,
  });
}
