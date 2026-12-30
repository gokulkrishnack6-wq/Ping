import {
  ArrowUpRight,
  MapPin,
  MessageCircle,
  MessageSquare,
  Send,
} from 'lucide-react';
import { ChannelDispatchState, DispatchState, SosPayload } from '../types';

interface SosSentScreenProps {
  payload: SosPayload;
  dispatch: DispatchState;
  hasWebhook: boolean;
  onResetToArmed: () => void;
}

function getStatusPill(status: ChannelDispatchState['status']) {
  switch (status) {
    case 'delivered':
      return {
        label: 'Delivered',
        cls: 'bg-tint-soft text-[#0E6F4E] border border-[#C6E6D7]',
      };
    case 'accepted':
      return {
        label: 'Accepted',
        cls: 'bg-tint-soft text-[#0E6F4E] border border-[#C6E6D7]',
      };
    case 'pending':
      return {
        label: 'Sending',
        cls: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-crimson-soft text-[#DC2626] border border-crimson-border',
      };
    case 'not_configured':
    default:
      return {
        label: 'Prepared',
        cls: 'bg-[#F1F5F3] text-ink-muted border border-border',
      };
  }
}

export default function SosSentScreen({
  payload,
  dispatch,
  hasWebhook,
  onResetToArmed,
}: SosSentScreenProps) {
  const formattedTime = new Date(
    dispatch.dispatchedAt || payload.timestamp
  ).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const waPill = getStatusPill(dispatch.whatsapp.status);
  const smsPill = getStatusPill(dispatch.sms.status);
  const tgPill =
    dispatch.telegram.status === 'accepted'
      ? {
          label: 'Sent',
          cls: 'bg-tint-soft text-[#0E6F4E] border border-[#C6E6D7]',
        }
      : dispatch.telegram.status === 'pending'
      ? {
          label: 'Sending...',
          cls: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]',
        }
      : {
          label: 'Failed',
          cls: 'bg-crimson-soft text-[#DC2626] border border-crimson-border',
        };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] max-h-[100dvh] overflow-hidden w-full bg-backdrop flex items-center justify-center"
      role="alert"
    >
      <main className="h-full w-full max-w-[420px] mx-auto bg-canvas sm:shadow-frame sm:border-x sm:border-border px-5 py-5 flex flex-col justify-between gap-3">
        {/* Top Crimson Left-Accent Header Card */}
        <header className="safety-card rounded-2xl border-l-4 border-l-[#DC2626] px-4 py-3.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink leading-tight">
                SOS Alert
              </h1>
              <p className="text-[12px] font-medium text-ink-muted tabular-nums mt-0.5">
                {formattedTime}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-crimson-soft border border-crimson-border text-[#DC2626] text-[11px] font-bold uppercase tracking-wide shrink-0">
              Active
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-border flex items-center justify-between gap-2 text-[13px]">
            <span className="font-semibold text-ink truncate">
              {payload.contactName || 'Emergency Contact'}
            </span>
            <span className="text-ink-muted tabular-nums shrink-0">
              {payload.contactPhone || 'No number set'}
            </span>
          </div>
        </header>

        {/* Middle Cards */}
        <section className="flex flex-col gap-3 my-auto">
          {/* Location Card */}
          <article className="safety-card rounded-2xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-muted">
                <MapPin className="w-3.5 h-3.5 text-[#0E6F4E]" aria-hidden="true" />
                Location
              </span>
              {payload.accuracy !== null && (
                <span className="px-2 py-0.5 rounded-full bg-tint-soft text-[#0E6F4E] text-[11px] font-semibold tabular-nums">
                  ±{payload.accuracy}m
                </span>
              )}
            </div>

            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <>
                <p className="text-[15px] font-semibold text-ink tabular-nums">
                  {payload.lat.toFixed(5)}, {payload.lng.toFixed(5)}
                </p>
                <a
                  href={payload.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-xl bg-tint-soft hover:bg-[#DCEEE5] border border-[#CBE6D9] text-[#0E6F4E] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>Open in Google Maps</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </>
            ) : (
              <p className="text-[13.5px] font-medium text-ink-muted">
                {dispatch.gpsFetching
                  ? 'Retrieving live GPS coordinates...'
                  : 'Location Unavailable'}
              </p>
            )}
          </article>

          {/* Auto-Dispatch (Telegram) Status Row */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Send
                  className="w-4 h-4 text-[#0E6F4E] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[14px] font-semibold text-ink truncate">
                  Auto-Dispatch (Telegram)
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${tgPill.cls}`}
              >
                {tgPill.label}
              </span>
            </div>
            <p className="text-[12px] text-ink-muted leading-snug tabular-nums">
              {dispatch.telegram.detail}
            </p>
          </article>

          {/* WhatsApp Dispatch Card */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageCircle
                  className="w-4 h-4 text-[#0E6F4E] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[14px] font-semibold text-ink">
                  WhatsApp
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${waPill.cls}`}
              >
                {waPill.label}
              </span>
            </div>
            <p className="text-[11.5px] text-ink-muted leading-snug line-clamp-2">
              {dispatch.whatsapp.status === 'not_configured'
                ? 'Backend API not configured — message prepared for manual send.'
                : dispatch.whatsapp.detail}
            </p>
            {dispatch.whatsappUrl && (
              <a
                href={dispatch.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 rounded-xl bg-[#0E6F4E] hover:bg-[#0B5A3F] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Send WhatsApp</span>
              </a>
            )}
          </article>

          {/* SMS Dispatch Card */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare
                  className="w-4 h-4 text-[#0E6F4E] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[14px] font-semibold text-ink">SMS</span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${smsPill.cls}`}
              >
                {smsPill.label}
              </span>
            </div>
            <p className="text-[11.5px] text-ink-muted leading-snug line-clamp-2">
              {dispatch.sms.status === 'not_configured'
                ? 'Backend SMS gateway not configured — message prepared for manual send.'
                : dispatch.sms.detail}
            </p>
            {dispatch.smsUrl && (
              <a
                href={dispatch.smsUrl}
                className="w-full h-11 rounded-xl bg-white hover:bg-tint-soft border border-[#0E6F4E] text-[#0E6F4E] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Send SMS</span>
              </a>
            )}
          </article>

          {/* Compact Webhook status row if configured */}
          {hasWebhook && (
            <div className="safety-card rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-ink-muted">Webhook</span>
              <span className="font-semibold text-ink truncate">
                {dispatch.webhookStatus === 'accepted'
                  ? 'Accepted'
                  : dispatch.webhookStatus === 'failed'
                  ? 'Failed'
                  : 'Sending...'}
              </span>
            </div>
          )}
        </section>

        {/* Bottom Reset Action */}
        <footer className="shrink-0 pt-1">
          <button
            type="button"
            onClick={onResetToArmed}
            className="w-full min-h-[50px] rounded-xl bg-white hover:bg-[#F1F5F3] border border-border text-ink text-[14.5px] font-semibold transition-colors"
          >
            Back to Dashboard
          </button>
        </footer>
      </main>
    </div>
  );
}
