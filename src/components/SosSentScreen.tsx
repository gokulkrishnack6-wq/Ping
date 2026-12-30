import { useState } from 'react';
import {
  ArrowUpRight,
  Flashlight,
  FlashlightOff,
  MapPin,
  MessageCircle,
  MessageSquare,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChannelDispatchState, DispatchState, SosPayload } from '../types';
import { startSiren, stopSiren } from '../utils/alarm';
import {
  startFlashlightStrobe,
  stopFlashlightStrobe,
} from '../utils/flashlight';

interface SosSentScreenProps {
  payload: SosPayload;
  dispatch: DispatchState;
  hasWebhook: boolean;
  onResetToArmed: () => void;
}

function getStatusPill(status: ChannelDispatchState['status']) {
  switch (status) {
    case 'delivered':
    case 'accepted':
      return {
        label: status === 'delivered' ? 'Delivered' : 'Accepted',
        cls: 'bg-[#1F4959]/80 text-[#34D399] border border-[#34D399]/35',
      };
    case 'pending':
      return {
        label: 'Sending',
        cls: 'bg-[#F59E0B]/15 text-[#FCD34D] border border-[#F59E0B]/35',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-[#DC2626]/20 text-[#FCA5A5] border border-[#F87171]/40',
      };
    case 'not_configured':
    default:
      return {
        label: 'Prepared',
        cls: 'bg-[#011425]/55 text-[#B8D5DF] border border-[#B8D5DF]/20',
      };
  }
}

export default function SosSentScreen({
  payload,
  dispatch,
  hasWebhook,
  onResetToArmed,
}: SosSentScreenProps) {
  const [sirenOn, setSirenOn] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchNote, setTorchNote] = useState('');

  const formattedTime = new Date(
    dispatch.dispatchedAt || payload.timestamp
  ).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  function handleToggleSiren() {
    if (sirenOn) {
      stopSiren();
      setSirenOn(false);
    } else {
      const ok = startSiren();
      setSirenOn(ok);
    }
  }

  async function handleToggleTorch() {
    setTorchNote('');
    if (torchOn) {
      stopFlashlightStrobe();
      setTorchOn(false);
    } else {
      const ok = await startFlashlightStrobe();
      setTorchOn(ok);
      if (!ok) {
        setTorchNote('Flashlight torch unsupported on this device/browser.');
      }
    }
  }

  function handleBack() {
    stopSiren();
    stopFlashlightStrobe();
    onResetToArmed();
  }

  const tgPill =
    dispatch.telegram.status === 'accepted'
      ? {
          label: 'Sent',
          cls: 'bg-[#1F4959]/80 text-[#34D399] border border-[#34D399]/35',
        }
      : dispatch.telegram.status === 'pending'
      ? {
          label: 'Sending...',
          cls: 'bg-[#F59E0B]/15 text-[#FCD34D] border border-[#F59E0B]/35',
        }
      : {
          label: 'Failed',
          cls: 'bg-[#DC2626]/20 text-[#FCA5A5] border border-[#F87171]/40',
        };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] max-h-[100dvh] overflow-hidden w-full bg-backdrop flex items-center justify-center"
      role="alert"
    >
      <main className="h-full w-full max-w-[420px] mx-auto ping-shell sm:shadow-frame sm:border-x sm:border-[#B8D5DF]/15 flex flex-col overflow-hidden">
        {/* Distinct High-Visibility Emergency Header */}
        <header className="shrink-0 bg-[#DC2626] text-white px-5 py-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-[22px] font-extrabold tracking-tight leading-tight">
                SOS EMERGENCY ACTIVE
              </h1>
              <p className="text-[12px] text-white/85 tabular-nums mt-0.5">
                {formattedTime}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white text-[#DC2626] text-[10.5px] font-extrabold uppercase tracking-wide shrink-0">
              LIVE
            </span>
          </div>

          {/* Loud Siren & Flashlight Strobe Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleToggleSiren}
              className={`h-10 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                sirenOn
                  ? 'bg-white text-[#DC2626]'
                  : 'bg-white/15 hover:bg-white/25 border border-white/30 text-white'
              }`}
            >
              {sirenOn ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{sirenOn ? 'Siren ON' : 'Loud Siren'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              className={`h-10 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                torchOn
                  ? 'bg-white text-[#DC2626]'
                  : 'bg-white/15 hover:bg-white/25 border border-white/30 text-white'
              }`}
            >
              {torchOn ? (
                <Flashlight className="w-4 h-4" aria-hidden="true" />
              ) : (
                <FlashlightOff className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{torchOn ? 'Strobe ON' : 'Flashlight'}</span>
            </button>
          </div>
          {torchNote && (
            <p className="text-[11px] text-white/90 text-center">{torchNote}</p>
          )}
        </header>

        {/* Scrollable Status Body */}
        <section className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col gap-3">
          {/* Location Card */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#B8D5DF]">
                <MapPin className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                Location
              </span>
              {payload.accuracy !== null && (
                <span className="px-2 py-0.5 rounded-full bg-[#1F4959]/80 text-[#34D399] text-[11px] font-semibold tabular-nums">
                  ±{payload.accuracy}m
                </span>
              )}
            </div>
            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <>
                <p className="text-[14px] font-semibold text-white tabular-nums">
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
              <p className="text-[13px] font-medium text-ink-muted">
                {dispatch.gpsFetching
                  ? 'Retrieving live GPS coordinates...'
                  : 'Location Unavailable'}
              </p>
            )}
          </article>

          {/* Auto-Dispatch (Telegram) */}
          <article className="safety-card rounded-2xl p-3.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Send
                  className="w-4 h-4 text-[#B8D5DF] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-[13.5px] font-semibold text-white truncate">
                  Auto-Dispatch (Telegram)
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${tgPill.cls}`}
              >
                {tgPill.label}
              </span>
            </div>
            <p className="text-[11.5px] text-ink-muted tabular-nums">
              {dispatch.telegram.detail}
            </p>
          </article>

          {/* Per-Contact Delivery Status Cards */}
          {dispatch.contacts.length > 0 ? (
            dispatch.contacts.map((c) => (
              <article
                key={c.id}
                className="safety-card rounded-2xl p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-white truncate">
                      {c.name}
                    </div>
                    <div className="text-[11.5px] text-ink-muted tabular-nums">
                      {c.phone}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#011425]/55 border border-[#B8D5DF]/20 text-[#B8D5DF] text-[10.5px] font-bold uppercase shrink-0">
                    {c.channel}
                  </span>
                </div>

                {c.whatsapp && (
                  <div className="flex items-center justify-between gap-2 text-[12px] pt-1 border-t border-border">
                    <span className="inline-flex items-center gap-1.5 text-white font-medium">
                      <MessageCircle className="w-3.5 h-3.5 text-[#34D399]" />
                      WhatsApp
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                        getStatusPill(c.whatsapp.status).cls
                      }`}
                    >
                      {getStatusPill(c.whatsapp.status).label}
                      {c.whatsapp.attempts && c.whatsapp.attempts > 1
                        ? ' (retried)'
                        : ''}
                    </span>
                  </div>
                )}

                {c.sms && (
                  <div className="flex items-center justify-between gap-2 text-[12px] pt-1 border-t border-border">
                    <span className="inline-flex items-center gap-1.5 text-white font-medium">
                      <MessageSquare className="w-3.5 h-3.5 text-[#B8D5DF]" />
                      SMS
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                        getStatusPill(c.sms.status).cls
                      }`}
                    >
                      {getStatusPill(c.sms.status).label}
                      {c.sms.attempts && c.sms.attempts > 1 ? ' (retried)' : ''}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {c.whatsappUrl &&
                    (c.channel === 'whatsapp' || c.channel === 'both') && (
                      <a
                        href={c.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 rounded-lg bg-[#1F4959] hover:bg-[#5C7C89]/80 border border-[#B8D5DF]/25 text-white text-[12px] font-semibold inline-flex items-center justify-center"
                      >
                        Send WA
                      </a>
                    )}
                  {c.smsUrl &&
                    (c.channel === 'sms' || c.channel === 'both') && (
                      <a
                        href={c.smsUrl}
                        className="h-9 rounded-lg bg-[#011425]/60 hover:bg-[#1F4959]/60 border border-[#B8D5DF]/25 text-[#B8D5DF] text-[12px] font-semibold inline-flex items-center justify-center"
                      >
                        Send SMS
                      </a>
                    )}
                </div>
              </article>
            ))
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {dispatch.whatsappUrl && (
                <a
                  href={dispatch.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-xl bg-[#1F4959] border border-[#B8D5DF]/25 text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 text-[#34D399]" />
                  Send WA
                </a>
              )}
              {dispatch.smsUrl && (
                <a
                  href={dispatch.smsUrl}
                  className="h-11 rounded-xl bg-[#011425]/60 border border-[#B8D5DF]/25 text-[#B8D5DF] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4" />
                  Send SMS
                </a>
              )}
            </div>
          )}

          {hasWebhook && (
            <div className="safety-card rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-ink-muted">Webhook</span>
              <span className="font-semibold text-white truncate">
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
        <footer className="shrink-0 bg-[#011425]/70 border-t border-[#B8D5DF]/15 px-4 py-3">
          <button
            type="button"
            onClick={handleBack}
            className="w-full min-h-[50px] rounded-xl bg-[#011425]/55 hover:bg-[#1F4959]/60 border border-[#B8D5DF]/20 text-white text-[14.5px] font-semibold transition-colors"
          >
            Back to Dashboard
          </button>
        </footer>
      </main>
    </div>
  );
}
