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
        cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
      };
    case 'pending':
      return {
        label: 'Sending',
        cls: 'bg-amber-50 text-amber-700 border border-amber-200/80',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-rose-50 text-[#FF3B30] border border-rose-200',
      };
    case 'not_configured':
    default:
      return {
        label: 'Prepared',
        cls: 'bg-gray-100 text-gray-600 border border-gray-200',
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
        setTorchNote('Flashlight torch is not supported on this device/browser.');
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
          cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
        }
      : dispatch.telegram.status === 'pending'
      ? {
          label: 'Sending...',
          cls: 'bg-amber-50 text-amber-700 border border-amber-200/80',
        }
      : {
          label: 'Failed',
          cls: 'bg-rose-50 text-[#FF3B30] border border-rose-200',
        };

  return (
    <div
      className="fixed inset-0 z-50 h-[100dvh] w-full ping-backdrop flex items-center justify-center sm:p-6"
      role="alert"
    >
      <main className="h-full sm:h-auto sm:max-h-[90vh] w-full max-w-[460px] lg:max-w-[760px] sm:rounded-[32px] bg-[#F8F7F6] sm:shadow-frame flex flex-col overflow-hidden">
        {/* Emergency Active Header */}
        <header className="shrink-0 ping-gradient text-white px-5 py-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-[20px] font-extrabold tracking-tight leading-tight">
                SOS Emergency Active
              </h1>
              <p className="text-[12px] text-white/90 tabular-nums mt-0.5">
                {formattedTime}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-white text-[10.5px] font-extrabold uppercase tracking-wide shrink-0">
              Live
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleToggleSiren}
              className={`h-10 rounded-full text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition ${
                sirenOn
                  ? 'bg-white text-[#FF3B30]'
                  : 'bg-white/20 hover:bg-white/30 text-white'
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
              className={`h-10 rounded-full text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition ${
                torchOn
                  ? 'bg-white text-[#FF3B30]'
                  : 'bg-white/20 hover:bg-white/30 text-white'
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
            <p className="text-[11px] text-white/95 text-center">{torchNote}</p>
          )}
        </header>

        {/* Scrollable Status Body */}
        <section className="flex-1 min-h-0 overflow-y-auto card-scroll p-4 grid grid-cols-1 lg:grid-cols-2 gap-3 content-start">
          {/* Location Card */}
          <article className="soft-card rounded-3xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                <MapPin className="w-3.5 h-3.5 text-[#FF4B2B]" aria-hidden="true" />
                Live Location
              </span>
              {payload.accuracy !== null && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[11px] font-semibold tabular-nums">
                  ±{payload.accuracy}m
                </span>
              )}
            </div>
            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <>
                <p className="text-[14px] font-bold text-[#111827] tabular-nums">
                  {payload.lat.toFixed(5)}, {payload.lng.toFixed(5)}
                </p>
                <a
                  href={payload.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-full bg-[#F8F7F6] hover:bg-gray-100 border border-black/[0.06] text-[#111827] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <span>Open in Google Maps</span>
                  <ArrowUpRight className="w-4 h-4 text-[#FF4B2B]" aria-hidden="true" />
                </a>
              </>
            ) : (
              <p className="text-[13px] font-medium text-[#6B7280]">
                {dispatch.gpsFetching
                  ? 'Retrieving live GPS coordinates...'
                  : 'Location unavailable'}
              </p>
            )}
          </article>

          {/* Auto-Dispatch (Telegram) */}
          <article className="soft-card rounded-3xl p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <Send className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-[13.5px] font-bold text-[#111827] truncate">
                  Telegram Dispatch
                </span>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${tgPill.cls}`}
              >
                {tgPill.label}
              </span>
            </div>
            <p className="text-[11.5px] text-[#6B7280] tabular-nums">
              {dispatch.telegram.detail}
            </p>
          </article>

          {/* Per-Contact Delivery Status Cards */}
          {dispatch.contacts.length > 0 ? (
            dispatch.contacts.map((c) => (
              <article
                key={c.id}
                className="soft-card rounded-3xl p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[14px] font-bold text-[#111827] truncate">
                        {c.name}
                      </span>
                      {c.relation && (
                        <span className="px-1.5 py-0.5 rounded-full bg-orange-50 text-[#FF4B2B] text-[10px] font-semibold shrink-0">
                          {c.relation}
                        </span>
                      )}
                    </div>
                    <div className="text-[11.5px] text-[#6B7280] tabular-nums">
                      {c.phone}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#F8F7F6] border border-gray-200 text-[#6B7280] text-[10px] font-bold uppercase shrink-0">
                    {c.channel}
                  </span>
                </div>

                {c.whatsapp && (
                  <div className="flex items-center justify-between gap-2 text-[12px] pt-2 border-t border-gray-100">
                    <span className="inline-flex items-center gap-1.5 text-[#111827] font-medium">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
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
                  <div className="flex items-center justify-between gap-2 text-[12px] pt-2 border-t border-gray-100">
                    <span className="inline-flex items-center gap-1.5 text-[#111827] font-medium">
                      <MessageSquare className="w-3.5 h-3.5 text-[#FF4B2B]" />
                      SMS (TextBee)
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

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {c.whatsappUrl &&
                    (c.channel === 'whatsapp' || c.channel === 'both') && (
                      <a
                        href={c.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 rounded-full ping-gradient text-white text-[12px] font-semibold inline-flex items-center justify-center shadow-sm"
                      >
                        Send WA
                      </a>
                    )}
                  {c.smsUrl &&
                    (c.channel === 'sms' || c.channel === 'both') && (
                      <a
                        href={c.smsUrl}
                        className="h-9 rounded-full bg-[#F8F7F6] hover:bg-gray-100 border border-gray-200 text-[#111827] text-[12px] font-semibold inline-flex items-center justify-center"
                      >
                        Send SMS
                      </a>
                    )}
                </div>
              </article>
            ))
          ) : (
            <div className="lg:col-span-2 grid grid-cols-2 gap-2">
              {dispatch.whatsappUrl && (
                <a
                  href={dispatch.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 rounded-full ping-gradient text-white text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  Send WA
                </a>
              )}
              {dispatch.smsUrl && (
                <a
                  href={dispatch.smsUrl}
                  className="h-11 rounded-full bg-white hover:bg-gray-50 border border-gray-200 text-[#111827] text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4 text-[#FF4B2B]" />
                  Send SMS
                </a>
              )}
            </div>
          )}

          {hasWebhook && (
            <div className="lg:col-span-2 soft-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
              <span className="font-medium text-[#6B7280]">Custom Webhook</span>
              <span className="font-bold text-[#111827] truncate">
                {dispatch.webhookStatus === 'accepted'
                  ? 'Accepted'
                  : dispatch.webhookStatus === 'failed'
                  ? 'Failed'
                  : 'Sending...'}
              </span>
            </div>
          )}
        </section>

        {/* Bottom Action */}
        <footer className="shrink-0 bg-white border-t border-gray-100 px-4 py-3">
          <button
            type="button"
            onClick={handleBack}
            className="w-full min-h-[48px] rounded-full bg-[#111827] hover:bg-gray-800 text-white text-[14.5px] font-bold transition"
          >
            Back to Dashboard
          </button>
        </footer>
      </main>
    </div>
  );
}
