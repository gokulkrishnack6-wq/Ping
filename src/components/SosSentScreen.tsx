import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  LocateFixed,
  Map,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  XCircle,
} from 'lucide-react';
import { ChannelDispatchState, DispatchState, SosPayload } from '../types';

interface SosSentScreenProps {
  payload: SosPayload;
  dispatch: DispatchState;
  hasWebhook: boolean;
  onResetToArmed: () => void;
}

function formatCoordinatePair(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

function StatusBadge({ status }: { status: ChannelDispatchState['status'] }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container border border-secondary font-mono text-mono-sm shrink-0">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        <span>Pending</span>
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container border border-primary font-mono text-mono-sm shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Delivered</span>
      </span>
    );
  }
  if (status === 'accepted') {
    return (
      <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container border border-primary font-mono text-mono-sm shrink-0">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Accepted</span>
      </span>
    );
  }
  if (status === 'not_configured') {
    return (
      <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-secondary-container text-on-secondary-container border border-secondary font-mono text-mono-sm shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Unconfigured</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full bg-error-container text-on-error-container border border-error font-mono text-mono-sm shrink-0">
      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Failed</span>
    </span>
  );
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
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const mapsShortLabel =
    payload.lat !== null && payload.lng !== null
      ? `google.com/maps?q=${payload.lat.toFixed(4)},${payload.lng.toFixed(4)}`
      : '';

  const showManualFallback =
    dispatch.whatsapp.status !== 'accepted' &&
    dispatch.whatsapp.status !== 'delivered' &&
    dispatch.sms.status !== 'accepted' &&
    dispatch.sms.status !== 'delivered';

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-surface text-on-surface"
      role="alert"
    >
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-md">
        {/* Status Header */}
        <header className="flex flex-col items-center text-center gap-gutter-sm pt-gutter-xs">
          <div className="w-16 h-16 rounded-full bg-error-container border-2 border-error flex items-center justify-center text-error">
            <AlertTriangle className="w-8 h-8" aria-hidden="true" />
          </div>

          <span
            role="status"
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-error-container border border-error text-on-error-container font-label text-label-sm"
          >
            <span className="w-2 h-2 rounded-full bg-error" aria-hidden="true" />
            <span>AUTOMATIC SOS DISPATCH</span>
          </span>

          <h1 className="font-headline text-headline-lg-mobile text-on-surface">
            SOS Alert Status
          </h1>
          <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
            {formattedTime}
          </p>
        </header>

        {/* Body Cards */}
        <section
          className="flex flex-col gap-gutter-sm"
          aria-label="Emergency dispatch status and details"
        >
          {/* Recipient Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <Phone className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Emergency Contact
                </div>
                <div className="font-title text-title-md text-on-surface truncate">
                  {payload.contactName || 'Not set'}
                </div>
                <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {payload.contactPhone || 'No phone configured'}
                </div>
              </div>
            </div>
          </article>

          {/* Per-Channel Automatic Dispatch Status */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Delivery Channels
              </span>
              {dispatch.duplicatePrevented && (
                <span className="font-mono text-[11px] text-secondary">
                  Duplicate blocked
                </span>
              )}
            </div>

            {/* WhatsApp Cloud API Status */}
            <div className="flex items-start justify-between gap-gutter-sm p-gutter-sm rounded-md bg-surface-container-high border border-outline">
              <div className="flex items-start gap-2.5 min-w-0">
                <MessageCircle
                  className="w-4 h-4 text-primary mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="font-title text-body-md font-semibold text-on-surface">
                    WhatsApp
                  </div>
                  <div className="font-body text-mono-sm text-on-surface-variant break-words">
                    {dispatch.whatsapp.detail}
                  </div>
                </div>
              </div>
              <StatusBadge status={dispatch.whatsapp.status} />
            </div>

            {/* SMS Gateway Status */}
            <div className="flex items-start justify-between gap-gutter-sm p-gutter-sm rounded-md bg-surface-container-high border border-outline">
              <div className="flex items-start gap-2.5 min-w-0">
                <MessageSquare
                  className="w-4 h-4 text-secondary mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="font-title text-body-md font-semibold text-on-surface">
                    SMS
                  </div>
                  <div className="font-body text-mono-sm text-on-surface-variant break-words">
                    {dispatch.sms.detail}
                  </div>
                </div>
              </div>
              <StatusBadge status={dispatch.sms.status} />
            </div>

            {/* Optional Webhook Status */}
            {hasWebhook && (
              <div className="flex items-start justify-between gap-gutter-sm p-gutter-sm rounded-md bg-surface-container-high border border-outline">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Send
                    className="w-4 h-4 text-on-surface-variant mt-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-title text-body-md font-semibold text-on-surface">
                      Webhook
                    </div>
                    <div className="font-body text-mono-sm text-on-surface-variant break-words">
                      {dispatch.webhookDetail}
                    </div>
                  </div>
                </div>
                <StatusBadge
                  status={
                    dispatch.webhookStatus === 'accepted'
                      ? 'accepted'
                      : dispatch.webhookStatus === 'failed'
                      ? 'failed'
                      : 'pending'
                  }
                />
              </div>
            )}

            <p className="font-body text-[11px] text-on-surface-variant leading-snug">
              &ldquo;Accepted&rdquo; means the provider accepted the API request.
              &ldquo;Delivered&rdquo; is shown only when confirmed by a provider
              delivery callback.
            </p>
          </article>

          {/* Live Coordinates Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <LocateFixed className="w-5 h-5 text-primary" aria-hidden="true" />
                <h2 className="font-title text-title-md text-on-surface">
                  Live Coordinates
                </h2>
              </div>
              {payload.accuracy !== null && (
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-mono text-mono-sm tabular-nums">
                  ±{payload.accuracy}m
                </span>
              )}
            </header>

            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <>
                <p className="font-mono text-mono-md text-on-surface tabular-nums">
                  {formatCoordinatePair(payload.lat, payload.lng)}
                </p>

                <a
                  href={payload.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full rounded-md bg-surface-container-high border border-outline p-gutter-sm flex items-center justify-between gap-gutter-sm transition-colors duration-state-change ease-state-change hover:border-primary"
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span className="w-9 h-9 rounded-md bg-primary-container border border-primary flex items-center justify-center text-primary shrink-0">
                      <Map className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-body-md font-semibold text-on-surface">
                        Google Maps Link
                      </span>
                      <span className="font-mono text-mono-sm text-primary truncate">
                        {mapsShortLabel}
                      </span>
                    </div>
                  </div>
                  <ExternalLink
                    className="w-4 h-4 text-on-surface-variant shrink-0"
                    aria-hidden="true"
                  />
                </a>
              </>
            ) : (
              <p className="font-mono text-mono-sm text-secondary">
                {dispatch.gpsFetching
                  ? 'RETRIEVING LOCATION…'
                  : 'LOCATION UNAVAILABLE'}
              </p>
            )}
          </article>

          {/* Manual Fallback (only emphasized if backend dispatch isn't configured/accepted) */}
          {showManualFallback && (dispatch.whatsappUrl || dispatch.smsUrl) && (
            <div className="grid grid-cols-2 gap-gutter-sm">
              {dispatch.whatsappUrl && (
                <a
                  href={dispatch.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-sm hover:bg-surface-container-high"
                >
                  <MessageCircle className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Manual WA</span>
                </a>
              )}
              {dispatch.smsUrl && (
                <a
                  href={dispatch.smsUrl}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-sm hover:bg-surface-container-high"
                >
                  <MessageSquare className="w-4 h-4 text-secondary" aria-hidden="true" />
                  <span>Manual SMS</span>
                </a>
              )}
            </div>
          )}

          {/* Event ID & Payload */}
          <details className="w-full rounded-xl bg-surface-container border border-outline overflow-hidden">
            <summary className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface-variant cursor-pointer hover:text-on-surface">
              Event ID &amp; Payload ({payload.eventId.slice(0, 8)}…)
            </summary>
            <pre className="px-gutter-md pb-gutter-md font-mono text-[11px] text-primary overflow-x-auto leading-relaxed">
              {JSON.stringify(payload, null, 2)}
            </pre>
          </details>
        </section>

        {/* Primary Reset Button */}
        <footer className="w-full pt-gutter-xs">
          <button
            type="button"
            onClick={onResetToArmed}
            className="w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98]"
          >
            RESET TO ARMED MODE
          </button>
        </footer>
      </main>
    </div>
  );
}
