import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  MessageSquare,
  RotateCcw,
  Send,
  XCircle,
  Loader2,
} from 'lucide-react';
import { DispatchState, SosPayload } from '../types';

interface SosSentScreenProps {
  payload: SosPayload;
  dispatch: DispatchState;
  hasWebhook: boolean;
  onResetToArmed: () => void;
}

export default function SosSentScreen({
  payload,
  dispatch,
  hasWebhook,
  onResetToArmed,
}: SosSentScreenProps) {
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0C0606] text-white animate-pulse-border"
      role="alert"
    >
      <div className="min-h-full max-w-lg mx-auto px-5 py-8 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex flex-col items-center text-center pt-2">
            <div className="w-16 h-16 rounded-full bg-red-500/20 border border-red-500/50 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-9 h-9 text-red-400" />
            </div>
            <h1 className="text-3xl font-black tracking-tight text-red-400 uppercase">
              SOS Alert Sent
            </h1>
            <p className="text-sm text-white/70 mt-1 tabular-nums">
              Triggered at {new Date(payload.timestamp).toLocaleString()}
            </p>
          </div>

          {/* Webhook Delivery Status */}
          {hasWebhook && (
            <div className="glass-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Send className="w-5 h-5 text-white/70 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wider text-white/50 font-semibold">
                    Live Webhook Dispatch
                  </div>
                  <div className="text-sm font-medium truncate">
                    {dispatch.webhookDetail}
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                  dispatch.webhookStatus === 'sent'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : dispatch.webhookStatus === 'failed'
                    ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
              >
                {dispatch.webhookStatus === 'sending' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                {dispatch.webhookStatus === 'sent' && (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                {dispatch.webhookStatus === 'failed' && (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                {dispatch.webhookStatus === 'sent'
                  ? 'Sent'
                  : dispatch.webhookStatus === 'failed'
                  ? 'Failed'
                  : 'Sending'}
              </span>
            </div>
          )}

          {/* Location Card */}
          <div className="glass-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-white/50 font-semibold">
              <MapPin className="w-4 h-4 text-red-400" />
              Live GPS Coordinates
            </div>
            {payload.mapsUrl && payload.lat !== null && payload.lng !== null ? (
              <div className="space-y-2">
                <div className="font-mono text-base font-semibold text-white tabular-nums">
                  {payload.lat}, {payload.lng}
                  {payload.accuracy !== null && (
                    <span className="ml-2 text-xs font-sans font-medium text-white/55">
                      ±{payload.accuracy}m
                    </span>
                  )}
                </div>
                <a
                  href={payload.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300 underline underline-offset-4"
                >
                  Open in Google Maps
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : (
              <p className="text-sm text-amber-300">
                Location unavailable — GPS permission was denied or fix was still pending.
              </p>
            )}
          </div>

          {/* Dispatch Buttons */}
          <div className="space-y-2.5">
            {dispatch.whatsappUrl && (
              <a
                href={dispatch.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-4 px-5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] active:scale-[0.99] transition flex items-center justify-center gap-2.5 text-base font-bold text-white"
              >
                <MessageCircle className="w-5 h-5" />
                Send via WhatsApp
                {payload.contactName ? ` to ${payload.contactName}` : ''}
              </a>
            )}
            {dispatch.smsUrl && (
              <a
                href={dispatch.smsUrl}
                className="w-full py-3.5 px-5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 active:scale-[0.99] transition flex items-center justify-center gap-2.5 text-sm font-semibold text-white"
              >
                <MessageSquare className="w-4 h-4" />
                Send via SMS
              </a>
            )}
          </div>

          {/* Payload Preview */}
          <details className="glass-card rounded-2xl overflow-hidden">
            <summary className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white/60 cursor-pointer hover:text-white">
              View Alert JSON Payload
            </summary>
            <pre className="px-4 pb-4 text-[11px] font-mono text-emerald-300/90 overflow-x-auto leading-relaxed">
              {JSON.stringify(payload, null, 2)}
            </pre>
          </details>
        </div>

        {/* Reset */}
        <button
          type="button"
          onClick={onResetToArmed}
          className="w-full py-4 px-5 rounded-2xl bg-white text-[#0A0A0C] hover:bg-neutral-200 active:scale-[0.99] transition flex items-center justify-center gap-2 text-base font-bold"
        >
          <RotateCcw className="w-5 h-5" />
          Reset to Armed Mode
        </button>
      </div>
    </div>
  );
}
