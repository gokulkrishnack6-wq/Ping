import {
  AlertTriangle,
  ExternalLink,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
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

function channelBadge(status: ChannelDispatchState['status']) {
  if (status === 'delivered') {
    return {
      text: 'Delivered',
      cls: 'bg-primary-container border border-primary text-on-primary-container',
    };
  }
  if (status === 'accepted') {
    return {
      text: 'Accepted by provider',
      cls: 'bg-secondary-container border border-secondary text-on-secondary-container',
    };
  }
  if (status === 'pending') {
    return {
      text: 'Sending…',
      cls: 'bg-secondary-container border border-secondary text-on-secondary-container',
    };
  }
  if (status === 'not_configured') {
    return {
      text: 'Not configured',
      cls: 'bg-secondary-container border border-secondary text-on-secondary-container',
    };
  }
  return {
    text: 'Failed',
    cls: 'bg-error-container border border-error text-on-error-container',
  };
}

function ChannelStepper({
  status,
}: {
  status: ChannelDispatchState['status'];
}) {
  const steps: {
    key: 'sending' | 'accepted' | 'delivered' | 'failed';
    label: string;
  }[] = [
    { key: 'sending', label: 'Sending' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'delivered', label: 'Delivered' },
    { key: 'failed', label: 'Failed' },
  ];

  return (
    <div className="grid grid-cols-4 gap-gutter-xs pt-gutter-xs text-center">
      {steps.map((step) => {
        let cls = 'bg-surface-container-high text-on-surface-variant';

        if (status === 'pending' && step.key === 'sending') {
          cls = 'bg-secondary-container border border-secondary text-on-secondary-container';
        } else if (status === 'accepted') {
          if (step.key === 'sending') {
            cls = 'bg-primary-container text-on-primary-container';
          } else if (step.key === 'accepted') {
            cls = 'bg-secondary-container border border-secondary text-on-secondary-container';
          }
        } else if (status === 'delivered') {
          if (step.key === 'sending' || step.key === 'accepted') {
            cls = 'bg-primary-container text-on-primary-container';
          } else if (step.key === 'delivered') {
            cls = 'bg-primary text-on-primary';
          }
        } else if (status === 'failed' || status === 'not_configured') {
          if (step.key === 'sending') {
            cls = 'bg-primary-container text-on-primary-container';
          } else if (step.key === 'failed') {
            cls = 'bg-error-container border border-error text-on-error-container';
          }
        }

        return (
          <div
            key={step.key}
            className={`py-gutter-xs rounded-sm font-label text-label-sm ${cls}`}
          >
            {step.label}
          </div>
        );
      })}
    </div>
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

  const waBadge = channelBadge(dispatch.whatsapp.status);
  const smsBadge = channelBadge(dispatch.sms.status);

  const anySent =
    dispatch.whatsapp.status === 'accepted' ||
    dispatch.whatsapp.status === 'delivered' ||
    dispatch.sms.status === 'accepted' ||
    dispatch.sms.status === 'delivered';

  const anyPending =
    dispatch.whatsapp.status === 'pending' ||
    dispatch.sms.status === 'pending';

  const topPillLabel = anyPending ? 'SENDING' : anySent ? 'SENT' : 'ACTION NEEDED';

  const showManualFallback = !anyPending && !anySent;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-surface text-on-surface"
      role="alert"
    >
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-lg flex flex-col justify-between gap-gutter-md">
        {/* Header */}
        <header className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h1 className="font-headline text-headline-lg-mobile text-on-surface">
              SOS Alert
            </h1>
            <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums truncate">
              {anyPending ? 'Dispatching' : 'Triggered'} • {formattedTime}
            </p>
          </div>
          <span
            role="status"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-error-container border border-error text-on-error-container font-label text-label-sm shrink-0"
          >
            <span className="w-2 h-2 rounded-full bg-error" aria-hidden="true" />
            <span>{topPillLabel}</span>
          </span>
        </header>

        {/* Recipient & Location Cards */}
        <section
          className="flex flex-col gap-gutter-md"
          aria-label="Recipient and location"
        >
          {/* Emergency Contact Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-label text-label-sm text-on-surface-variant">
                Emergency Contact
              </span>
              <span className="font-title text-title-md text-on-surface truncate">
                {payload.contactName || 'Not set'}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {payload.contactPhone || 'No phone configured'}
              </span>
            </div>
            <Phone className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
          </article>

          {/* Current Location Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <header className="flex items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-md text-on-surface">
                Current Location
              </span>
              {payload.accuracy !== null && (
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-mono text-mono-sm tabular-nums">
                  GPS ±{payload.accuracy}m
                </span>
              )}
            </header>

            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <>
                <div className="flex flex-col gap-gutter-xs">
                  <p className="font-body text-body-md text-on-surface">
                    Live GPS lock captured
                  </p>
                  <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {formatCoordinatePair(payload.lat, payload.lng)}
                  </p>
                </div>
                <footer className="pt-gutter-sm border-t border-outline">
                  <a
                    href={payload.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between text-primary hover:underline"
                  >
                    <span className="font-label text-label-sm">
                      Open Google Maps location preview
                    </span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>
                </footer>
              </>
            ) : (
              <div className="flex items-center gap-2 font-mono text-mono-sm text-secondary py-1">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {dispatch.gpsFetching
                    ? 'RETRIEVING LOCATION…'
                    : 'LOCATION UNAVAILABLE'}
                </span>
              </div>
            )}
          </article>
        </section>

        {/* Separate Dispatch Status Cards: WhatsApp & SMS */}
        <section
          className="flex flex-col gap-gutter-sm"
          aria-label="Channel dispatch status"
        >
          {/* WhatsApp Status Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-gutter-sm">
                <MessageCircle
                  className="w-5 h-5 text-primary shrink-0"
                  aria-hidden="true"
                />
                <h2 className="font-title text-title-md text-on-surface">
                  WhatsApp
                </h2>
              </div>
              <span
                className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${waBadge.cls}`}
              >
                {waBadge.text}
              </span>
            </div>
            <p className="font-body text-mono-sm text-on-surface-variant break-words">
              {dispatch.whatsapp.detail}
            </p>
            <ChannelStepper status={dispatch.whatsapp.status} />
          </article>

          {/* SMS Status Card */}
          <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-gutter-sm">
                <MessageSquare
                  className="w-5 h-5 text-primary shrink-0"
                  aria-hidden="true"
                />
                <h2 className="font-title text-title-md text-on-surface">
                  SMS
                </h2>
              </div>
              <span
                className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${smsBadge.cls}`}
              >
                {smsBadge.text}
              </span>
            </div>
            <p className="font-body text-mono-sm text-on-surface-variant break-words">
              {dispatch.sms.detail}
            </p>
            <ChannelStepper status={dispatch.sms.status} />
          </article>

          {/* Optional Webhook */}
          {hasWebhook && (
            <article className="w-full rounded-xl bg-surface-container border border-outline p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <Send
                  className="w-4 h-4 text-on-surface-variant shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="font-title text-body-md font-semibold text-on-surface">
                    Webhook
                  </div>
                  <div className="font-body text-mono-sm text-on-surface-variant truncate">
                    {dispatch.webhookDetail}
                  </div>
                </div>
              </div>
              <span
                className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${
                  dispatch.webhookStatus === 'accepted'
                    ? 'bg-primary-container border border-primary text-on-primary-container'
                    : dispatch.webhookStatus === 'failed'
                    ? 'bg-error-container border border-error text-on-error-container'
                    : 'bg-secondary-container border border-secondary text-on-secondary-container'
                }`}
              >
                {dispatch.webhookStatus === 'accepted'
                  ? 'Accepted'
                  : dispatch.webhookStatus === 'failed'
                  ? 'Failed'
                  : 'Sending'}
              </span>
            </article>
          )}

          {/* Manual emergency backup only when automatic channels aren't configured/accepted */}
          {showManualFallback && (dispatch.whatsappUrl || dispatch.smsUrl) && (
            <div className="grid grid-cols-2 gap-gutter-sm pt-1">
              {dispatch.whatsappUrl && (
                <a
                  href={dispatch.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-sm hover:bg-surface-container-high"
                >
                  <MessageCircle
                    className="w-4 h-4 text-primary"
                    aria-hidden="true"
                  />
                  <span>Open WhatsApp</span>
                </a>
              )}
              {dispatch.smsUrl && (
                <a
                  href={dispatch.smsUrl}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-sm hover:bg-surface-container-high"
                >
                  <MessageSquare
                    className="w-4 h-4 text-secondary"
                    aria-hidden="true"
                  />
                  <span>Open SMS</span>
                </a>
              )}
            </div>
          )}
        </section>

        {/* Back to Dashboard */}
        <footer className="w-full pt-gutter-xs">
          <button
            type="button"
            onClick={onResetToArmed}
            className="w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-surface-container border border-outline text-on-surface font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            Back to Dashboard
          </button>
        </footer>
      </main>
    </div>
  );
}
