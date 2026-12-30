import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  LocateFixed,
  Map,
  MessageCircle,
  MessageSquare,
  Send,
  XCircle,
} from 'lucide-react';
import { DispatchState, SosPayload } from '../types';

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

export default function SosSentScreen({
  payload,
  dispatch,
  hasWebhook,
  onResetToArmed,
}: SosSentScreenProps) {
  const formattedTime = new Date(payload.timestamp).toLocaleString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const mapsShortLabel =
    payload.lat !== null && payload.lng !== null
      ? `maps.google.com/?q=${payload.lat.toFixed(4)},${payload.lng.toFixed(4)}`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-surface text-on-surface"
      role="alert"
    >
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-lg">
        {/* Status Header */}
        <header className="flex flex-col items-center text-center gap-gutter-md pt-gutter-md">
          <div className="w-16 h-16 rounded-full bg-error-container border-2 border-error flex items-center justify-center text-error">
            <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
          </div>

          <div className="flex flex-col items-center gap-gutter-xs">
            <span
              role="status"
              className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-error-container border border-error text-on-error-container font-label text-label-sm"
            >
              <span className="w-2 h-2 rounded-full bg-error" aria-hidden="true" />
              <span>EMERGENCY ALERT ACTIVE</span>
            </span>
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              SOS Dispatched
            </h1>
            <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
              {formattedTime}
            </p>
          </div>
        </header>

        {/* Dispatched Location & Actions */}
        <section
          className="flex flex-col gap-gutter-md"
          aria-label="Dispatched location details"
        >
          {/* Optional Webhook Status */}
          {hasWebhook && (
            <div className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <Send className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-label text-label-sm text-on-surface-variant">
                    Live Webhook Dispatch
                  </div>
                  <div className="font-mono text-mono-sm text-on-surface truncate">
                    {dispatch.webhookDetail}
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-gutter-sm py-gutter-xs rounded-full font-mono text-mono-sm shrink-0 ${
                  dispatch.webhookStatus === 'accepted'
                    ? 'bg-primary-container text-on-primary-container border border-primary'
                    : dispatch.webhookStatus === 'failed'
                    ? 'bg-error-container text-on-error-container border border-error'
                    : 'bg-secondary-container text-on-secondary-container border border-secondary'
                }`}
              >
                {dispatch.webhookStatus === 'sending' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {dispatch.webhookStatus === 'accepted' && (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {dispatch.webhookStatus === 'failed' && (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>
                  {dispatch.webhookStatus === 'accepted'
                    ? 'Accepted'
                    : dispatch.webhookStatus === 'failed'
                    ? 'Failed'
                    : 'Sending'}
                </span>
              </span>
            </div>
          )}

          {/* Live Coordinates Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-md">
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
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-mono text-mono-md text-on-surface tabular-nums">
                    {formatCoordinatePair(payload.lat, payload.lng)}
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant">
                    GPS Lock Verified
                    {payload.contactName ? ` • Ready for ${payload.contactName}` : ''}
                  </p>
                </div>

                {/* Clickable Google Maps Preview Link */}
                <a
                  href={payload.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full rounded-md bg-surface-container-high border border-outline p-gutter-md flex items-center justify-between gap-gutter-md transition-colors duration-state-change ease-state-change hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <div className="flex items-center gap-gutter-md min-w-0">
                    <span className="w-10 h-10 rounded-md bg-primary-container border border-primary flex items-center justify-center text-primary shrink-0">
                      <Map className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-md text-on-surface">
                        Google Maps Preview
                      </span>
                      <span className="font-mono text-mono-sm text-primary truncate">
                        {mapsShortLabel}
                      </span>
                    </div>
                  </div>
                  <ExternalLink
                    className="w-5 h-5 text-on-surface-variant shrink-0"
                    aria-hidden="true"
                  />
                </a>
              </>
            ) : (
              <p className="font-mono text-mono-sm text-secondary">
                {dispatch.gpsFetching
                  ? 'RETRIEVING LOCATION…'
                  : 'LOCATION UNAVAILABLE — GPS denied, timed out, or pending.'}
              </p>
            )}
          </article>

          {/* Quick Action Buttons: WhatsApp & SMS */}
          <div className="grid grid-cols-1 gap-gutter-sm">
            {dispatch.whatsappUrl && (
              <a
                href={dispatch.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-surface-container-high active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                <MessageCircle className="w-5 h-5 text-primary" aria-hidden="true" />
                <span>
                  Open WhatsApp Alert
                  {payload.contactName ? ` (${payload.contactName})` : ''}
                </span>
              </a>
            )}

            {dispatch.smsUrl && (
              <a
                href={dispatch.smsUrl}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[56px] px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-surface-container-high active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-on-surface"
              >
                <MessageSquare className="w-5 h-5 text-secondary" aria-hidden="true" />
                <span>Open SMS Alert</span>
              </a>
            )}
            <p className="font-body text-mono-sm text-on-surface-variant text-center">
              Message prepared — tap above to open your messaging app and confirm send.
            </p>
          </div>

          {/* Collapsible JSON Payload Preview */}
          <details className="w-full rounded-xl bg-surface-container border border-outline overflow-hidden">
            <summary className="px-gutter-md py-gutter-sm font-label text-label-sm text-on-surface-variant cursor-pointer hover:text-on-surface">
              View Alert JSON Payload
            </summary>
            <pre className="px-gutter-md pb-gutter-md font-mono text-mono-sm text-primary overflow-x-auto leading-relaxed">
              {JSON.stringify(payload, null, 2)}
            </pre>
          </details>
        </section>

        {/* Primary Reset Button */}
        <footer className="w-full pt-gutter-sm">
          <button
            type="button"
            onClick={onResetToArmed}
            className="w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Reset to Armed Mode
          </button>
        </footer>
      </main>
    </div>
  );
}
