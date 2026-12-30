interface VercelReqLike {
  method?: string;
  body?: unknown;
}

interface VercelResLike {
  status: (code: number) => VercelResLike;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface SosTelegramBody {
  contactName?: string;
  contactPhone?: string;
  userName?: string;
  message?: string;
  mapsUrl?: string | null;
  accuracy?: number | null;
  timestamp?: string;
}

const REQUEST_TIMEOUT_MS = 10000;

export default async function handler(req: VercelReqLike, res: VercelResLike) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    const missing: string[] = [];
    if (!botToken) missing.push('TELEGRAM_BOT_TOKEN');
    if (!chatId) missing.push('TELEGRAM_CHAT_ID');
    return res.status(500).json({
      ok: false,
      error: `Missing server env var(s): ${missing.join(', ')}`,
    });
  }

  let body: SosTelegramBody;
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as SosTelegramBody;
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as SosTelegramBody;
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
      : 'Not provided';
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
    formattedTime = parsedDate.toLocaleString('en-IN', {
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

  const locationLines = mapsUrl
    ? [
        `📍 Live Location: ${mapsUrl}`,
        accuracy !== null
          ? `🎯 Accuracy: ±${accuracy}m`
          : '🎯 Accuracy: Unavailable',
      ]
    : ['📍 Live Location: Unavailable (GPS denied, timed out, or pending)'];

  const text = [
    '🚨 EMERGENCY SOS ALERT — PING 🚨',
    '',
    customMessage,
    '',
    `👤 User: ${userName}`,
    `📞 Emergency Contact: ${contactName} (${contactPhone})`,
    `🕒 Time: ${formattedTime}`,
    ...locationLines,
  ].join('\n');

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
      return res.status(response.ok ? 502 : response.status).json({
        ok: false,
        provider: 'telegram',
        status: response.status,
        error:
          data.description ||
          `Telegram API error (HTTP ${response.status})`,
      });
    }

    return res.status(200).json({
      ok: true,
      provider: 'telegram',
      status: response.status,
      message: 'Alert accepted by Telegram',
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return res.status(504).json({
      ok: false,
      provider: 'telegram',
      error: isTimeout
        ? 'Telegram request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling Telegram Bot API',
    });
  } finally {
    clearTimeout(timer);
  }
}
