import type { ChannelResult } from './whatsapp.js';

export interface SmsRequest {
  toE164: string; // e.g. +919876543210
  toDigits: string; // e.g. 919876543210
  message: string;
  userName: string;
  mapsUrl: string | null;
}

const REQUEST_TIMEOUT_MS = 10000;

async function sendViaTwilio(
  req: SmsRequest,
  accountSid: string,
  authToken: string,
  fromNumber: string
): Promise<ChannelResult> {
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
    accountSid
  )}/Messages.json`;

  const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const form = new URLSearchParams({
    To: req.toE164,
    From: fromNumber,
    Body: req.message,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      sid?: string;
      status?: string;
      message?: string;
    };

    if (!res.ok) {
      return {
        status: 'failed',
        provider: 'Twilio',
        httpStatus: res.status,
        detail: data.message || `HTTP ${res.status} ${res.statusText}`.trim(),
      };
    }

    return {
      status: 'accepted',
      provider: 'Twilio',
      httpStatus: res.status,
      providerMessageId: data.sid,
      detail: `Accepted by Twilio (${data.status || 'queued'}, awaiting delivery)`,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'failed',
      provider: 'Twilio',
      detail: isTimeout
        ? 'Request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling Twilio',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaMsg91(
  req: SmsRequest,
  authKey: string,
  templateId: string,
  senderId?: string
): Promise<ChannelResult> {
  const endpoint = 'https://control.msg91.com/api/v5/flow/';

  const payload: Record<string, unknown> = {
    template_id: templateId,
    short_url: '0',
    recipients: [
      {
        mobiles: req.toDigits,
        name: req.userName || 'Ping user',
        location: req.mapsUrl || 'LOCATION UNAVAILABLE',
        message: req.message,
      },
    ],
  };

  if (senderId) {
    payload.sender = senderId;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      type?: string;
      message?: string;
      request_id?: string;
    };

    if (!res.ok || data.type === 'error') {
      return {
        status: 'failed',
        provider: 'MSG91',
        httpStatus: res.status,
        detail: data.message || `HTTP ${res.status} ${res.statusText}`.trim(),
      };
    }

    return {
      status: 'accepted',
      provider: 'MSG91',
      httpStatus: res.status,
      providerMessageId: data.request_id || data.message,
      detail: 'Accepted by MSG91 (awaiting carrier delivery)',
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: 'failed',
      provider: 'MSG91',
      detail: isTimeout
        ? 'Request timed out (10s)'
        : err instanceof Error
        ? err.message
        : 'Network error calling MSG91',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends an emergency SMS using either Twilio or MSG91 based on configured
 * server-side environment variables.
 *
 * Twilio env vars: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER
 * MSG91 env vars:  MSG91_AUTH_KEY, MSG91_TEMPLATE_ID, (optional) MSG91_SENDER_ID
 */
export async function sendSmsGatewayAlert(
  req: SmsRequest
): Promise<ChannelResult> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();

  if (twilioSid && twilioToken && twilioFrom) {
    return sendViaTwilio(req, twilioSid, twilioToken, twilioFrom);
  }

  const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
  const msg91Template = process.env.MSG91_TEMPLATE_ID?.trim();
  const msg91Sender = process.env.MSG91_SENDER_ID?.trim();

  if (msg91Key && msg91Template) {
    return sendViaMsg91(req, msg91Key, msg91Template, msg91Sender);
  }

  return {
    status: 'not_configured',
    provider: 'SMS Gateway',
    detail:
      'Missing server env vars. Configure Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) or MSG91 (MSG91_AUTH_KEY, MSG91_TEMPLATE_ID).',
  };
}
