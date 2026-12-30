interface VercelReqLike {
  method?: string;
  body?: unknown;
}

interface VercelResLike {
  status: (code: number) => VercelResLike;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface SosRequestBody {
  contactName?: string;
  contactPhone?: string;
  userName?: string;
  message?: string;
  mapsUrl?: string | null;
  accuracy?: number | null;
  timestamp?: string;
}

interface ChannelOutcome {
  ok: boolean;
  status: number;
  error?: string;
}

const REQUEST_TIMEOUT_MS = 10000;

/**
 * Strips +, spaces, dashes, and non-digits.
 * Prepends "91" for bare 10-digit Indian mobile numbers.
 */
function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

async function sendMetaWhatsApp(
  normalizedPhone: string,
  userName: string,
  mapsUrl: string | null
): Promise<ChannelOutcome> {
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

  // Using Meta's pre-approved "hello_world" template for initial testing.
  // Once your custom template (e.g. "emergency_alert") is approved in Meta Business Manager,
  // replace the `template` object below with:
  //
  // template: {
  //   name: 'emergency_alert',
  //   language: { code: 'en_US' },
  //   components: [
  //     {
  //       type: 'body',
  //       parameters: [
  //         { type: 'text', text: userName },
  //         { type: 'text', text: mapsUrl || 'Location unavailable' },
  //       ],
  //     },
  //   ],
  // }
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

    return {
      ok: true,
      status: response.status,
    };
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

async function sendTelegramAlert(text: string): Promise<ChannelOutcome> {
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
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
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
          data.description ||
          `Telegram API error (HTTP ${response.status})`,
      };
    }

    return {
      ok: true,
      status: response.status,
    };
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
    return res.status(405).json({
      ok: false,
      error: 'Method not allowed. Use POST.',
    });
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
  const contactName =
    typeof body.contactName === 'string' && body.contactName.trim()
      ? body.contactName.trim()
      : 'Not specified';
  const contactPhone =
    typeof body.contactPhone === 'string' && body.contactPhone.trim()
      ? body.contactPhone.trim()
      : '';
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

  const normalizedPhone = normalizePhoneDigits(contactPhone);

  const locationLines = mapsUrl
    ? [
        `📍 Live Location: ${mapsUrl}`,
        accuracy !== null
          ? `🎯 Accuracy: ±${accuracy}m`
          : '🎯 Accuracy: Unavailable',
      ]
    : ['📍 Live Location: Unavailable (GPS denied, timed out, or pending)'];

  const telegramText = [
    '🚨 EMERGENCY SOS ALERT — PING 🚨',
    '',
    customMessage,
    '',
    `👤 User: ${userName}`,
    `📞 Emergency Contact: ${contactName} (${contactPhone || 'Not provided'})`,
    `🕒 Time: ${formattedTime}`,
    ...locationLines,
  ].join('\n');

  // Dispatch WhatsApp Cloud API & Telegram in parallel so one failure never blocks the other.
  const [waSettled, tgSettled] = await Promise.allSettled([
    sendMetaWhatsApp(normalizedPhone, userName, mapsUrl),
    sendTelegramAlert(telegramText),
  ]);

  const whatsapp: ChannelOutcome =
    waSettled.status === 'fulfilled'
      ? waSettled.value
      : {
          ok: false,
          status: 0,
          error:
            waSettled.reason instanceof Error
              ? waSettled.reason.message
              : 'Unexpected WhatsApp error',
        };

  const telegram: ChannelOutcome =
    tgSettled.status === 'fulfilled'
      ? tgSettled.value
      : {
          ok: false,
          status: 0,
          error:
            tgSettled.reason instanceof Error
              ? tgSettled.reason.message
              : 'Unexpected Telegram error',
        };

  const anyOk = whatsapp.ok || telegram.ok;
  return res.status(anyOk ? 200 : 500).json({
    ok: anyOk,
    whatsapp,
    telegram,
  });
}
