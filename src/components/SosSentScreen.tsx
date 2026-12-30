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
        cls: 'bg-[#1F4959]/80 text-[#34D399] border border-[#34D399]/35',
      };
    case 'accepted':
      return {
        label: 'Accepted',
        cls: 'bg-[#1F4959]/80 text-[#34D399] border border-[#34D399]/35',
      };
    case 'pending':
      return {
        label: 'Sending',
        cls: 'bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-crimson-soft text-[#FCA5A5] border border-crimson-border',
      };
    case 'not_configured':
    default:
      return {
        label: 'Prepared',
        cls: 'bg-[#011425]/55 text-[#B8D5DF] border border-[#5C7C89]/40',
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
          cls: 'bg-[#1F4959]/80 text-[#34D399] border border-[#34D399]/35',
        }
      : dispatch.telegram.status === 'pending'
      ? {
          label: 'Sending...',
          cls: 'bg-[#F59E0B]/20 text-[#FCD34D] border border-[#F59E0B]/40',
        }
      : {
          label: 'Failed',
          cls: 'bg-crimson-soft text-[#FCA5A5] border border-crimson-border',
        };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center"
      role="alert"
    >
      <main className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-[#B8D5DF]/15 px-5 py-5 flex flex-col justify-between gap-3">
        {/* Top Crimson Left-Accent Header Card */}
        <header className="safety-card rounded-2xl border-l-4 border-l-[#EF4444] px-4 py-3.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink leading-tight">
                SOS Alert
              </h1>
              <p className="text-[12px] font-medium text-ink-muted tabular-nums mt-0.5">
                {formattedTime}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-crimson-soft border border-crimson-border text-[#FCA5A5] text-[11px] font-bold uppercase tracking-wide shrink-0">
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
                <MapPin className="w-3.5 h-3.5 text-[#B8D5DF]" aria-hidden="true" />
                Location
              </span>
              {payload.accuracy !== null && (
                <span className="px-2 py-0.5 rounded-full bg-[#1F4959]/80 border border-[#34D399]/30 text-[#34D399] text-[11px] font-semibold tabular-nums">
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
                  className="w-full h-11 rounded-xl bg-[#1F4959]/75 hover:bg-[#5C7C89]/65 border border-[#B8D5DF]/30 text-[#FFFFFF] text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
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
                  className="w-4 h-4 text-[#B8D5DF] shrink-0"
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

          {/* WhatsApp Auto-Dispatch Card */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageCircle
                  className="w-4 h-4 text-[#B8D5DF] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[14px] font-semibold text-ink truncate">
                  Auto-Dispatch (WhatsApp)
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${waPill.cls}`}
              >
                {waPill.label}
              </span>
            </div>
            <p className="text-[11.5px] text-ink-muted leading-snug line-clamp-2">
              {dispatch.whatsapp.detail}
            </p>
            {dispatch.whatsappUrl && (
              <a
                href={dispatch.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-11 rounded-xl ping-btn-primary text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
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
                  className="w-4 h-4 text-[#B8D5DF] shrink-0"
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
                className="w-full h-11 rounded-xl bg-[#1F4959]/60 hover:bg-[#1F4959]/90 border border-[#B8D5DF]/40 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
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
            className="w-full min-h-[50px] rounded-xl bg-[#011425]/55 hover:bg-[#1F4959]/60 border border-[#B8D5DF]/20 text-white text-[14.5px] font-semibold transition-colors"
          >
            Back to Dashboard
          </button>
        </footer>
      </main>
    </div>
  );
}
