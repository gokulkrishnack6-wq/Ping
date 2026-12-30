export interface ChannelResult {
  status: 'accepted' | 'failed' | 'not_configured';
  detail: string;
  provider?: string;
  providerMessageId?: string;
  httpStatus?: number;
}

export interface WhatsAppRequest {
  toDigits: string; // E.164 digits without '+'
  message: string;
  userName: string;
  mapsUrl: string | null;
}

const REQUEST_TIMEOUT_MS = 10000;

/**
 * Sends an emergency WhatsApp alert using the official WhatsApp Business
 * Platform Cloud API.
 *
 * Required server-side environment variables:
 *   - WHATSAPP_ACCESS_TOKEN
 *   - WHATSAPP_PHONE_NUMBER_ID
 * Optional:
 *   - WHATSAPP_TEMPLATE_NAME (approved template required for business-initiated messages)
 *   - WHATSAPP_TEMPLATE_LANG (defaults to "en_US")
 *
 * NOTE: A 2xx response means Meta *accepted* the message for dispatch, NOT that
 * it was delivered. Delivery confirmation requires a Meta status webhook.
 */
export async function sendWhatsAppCloudAlert(
  req: WhatsAppRequest
): Promise<ChannelResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim();
  const templateLang = process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en_US';

  const missing: string[] = [];
  if (!token) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');

  if (missing.length > 0) {
    return {
      status: 'not_configured',
      provider: 'WhatsApp Cloud API',
      detail: `Missing server env var(s): ${missing.join(', ')}`,
    };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(
    phoneNumberId!
  )}/messages`;

  const body = templateName
    ? {
        messaging_product: 'whatsapp',
        to: req.toDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: req.userName || 'A Ping user' },
                { type: 'text', text: req.mapsUrl || 'LOCATION UNAVAILABLE' },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: req.toDigits,
        type: 'text',
        text: {
          preview_url: true,
          body: req.message,
        },
      };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number };
    };

    if (!res.ok) {
      return {
        status: 'failed',
        provider: 'WhatsApp Cloud API',
        httpStatus: res.status,
        detail:
          data.error?.message || `HTTP ${res.status} ${res.statusText}`.trim(),
      };
    }

    const messageId = data.messages?.[0]?.id;
    return {
      status: 'accepted',
      provider: 'WhatsApp Cloud API',
      httpStatus: res.status,
      providerMessageId: messageId,
      detail: messageId
        ? `Accepted by Meta Cloud API (awaiting delivery webhook)`
        : 'Accepted by Meta Cloud API',
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'failed',
      provider: 'WhatsApp Cloud API',
      detail: isTimeout
        ? 'Request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling WhatsApp Cloud API',
    };
  } finally {
    clearTimeout(timer);
  }
}
