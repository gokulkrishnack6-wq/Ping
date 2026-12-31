import {
  AudioWaveform,
  LocateFixed,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Timer,
  XCircle,
} from 'lucide-react';
import { ActivityLogEntry } from '../types';

interface ActivityViewProps {
  entries: ActivityLogEntry[];
  onClear: () => void;
}

function getEventMeta(entry: ActivityLogEntry) {
  const lower = entry.message.toLowerCase();

  if (lower.includes('telegram')) {
    return {
      Icon: Send,
      badge: lower.includes('accepted') ? 'Sent' : 'Failed',
      boxCls:
        entry.tone === 'emerald'
          ? 'bg-emerald-50 text-emerald-600'
          : 'bg-rose-50 text-[#FF3B30]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-rose-50 text-[#FF3B30]',
    };
  }
  if (lower.includes('whatsapp')) {
    return {
      Icon: MessageCircle,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-emerald-50 text-emerald-600',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-amber-50 text-amber-700',
    };
  }
  if (lower.includes('sms')) {
    return {
      Icon: MessageSquare,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-orange-50 text-[#FF4B2B]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-amber-50 text-amber-700',
    };
  }
  if (lower.includes('gps') || lower.includes('location')) {
    return {
      Icon: LocateFixed,
      badge: lower.includes('retrieved') ? 'Locked' : 'GPS',
      boxCls: 'bg-sky-50 text-sky-600',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-amber-50 text-amber-700',
    };
  }
  if (lower.includes('cancelled') || lower.includes('canceled')) {
    return {
      Icon: XCircle,
      badge: 'Safe',
      boxCls: 'bg-gray-100 text-gray-600',
      pillCls: 'bg-gray-100 text-gray-600',
    };
  }
  if (lower.includes('countdown') || lower.includes('sos dispatch')) {
    return {
      Icon: Timer,
      badge: 'SOS',
      boxCls: 'bg-rose-50 text-[#FF3B30]',
      pillCls: 'bg-rose-50 text-[#FF3B30]',
    };
  }
  if (lower.includes('spike') || lower.includes('pattern')) {
    return {
      Icon: AudioWaveform,
      badge: lower.includes('pattern') ? 'Matched' : 'Spike',
      boxCls: 'bg-orange-50 text-[#FF4B2B]',
      pillCls: 'bg-orange-50 text-[#FF4B2B]',
    };
  }
  if (lower.includes('deactivated') || lower.includes('denied')) {
    return {
      Icon: MicOff,
      badge: lower.includes('denied') ? 'Denied' : 'Off',
      boxCls:
        entry.tone === 'red'
          ? 'bg-rose-50 text-[#FF3B30]'
          : 'bg-gray-100 text-gray-600',
      pillCls:
        entry.tone === 'red'
          ? 'bg-rose-50 text-[#FF3B30]'
          : 'bg-gray-100 text-gray-600',
    };
  }
  return {
    Icon: Mic,
    badge: entry.tone === 'emerald' ? 'Active' : 'Info',
    boxCls:
      entry.tone === 'emerald'
        ? 'bg-emerald-50 text-emerald-600'
        : 'bg-gray-100 text-gray-600',
    pillCls:
      entry.tone === 'emerald'
        ? 'bg-emerald-50 text-emerald-700'
        : 'bg-gray-100 text-gray-600',
  };
}

export default function ActivityView({ entries, onClear }: ActivityViewProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col tab-fade">
      {/* Header */}
      <header className="shrink-0 px-5 lg:px-7 pt-5 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-tight text-[#111827]">
            Activity
          </h1>
          <p className="text-[12px] text-[#6B7280]">
            Recent SOS alerts, tests, and gateway delivery status
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear all activity log entries?')) {
                onClear();
              }
            }}
            className="px-3.5 py-1.5 rounded-full bg-white border border-gray-200 hover:bg-rose-50 hover:border-rose-200 text-[12px] font-semibold text-[#FF3B30] transition"
          >
            Clear log
          </button>
        )}
      </header>

      {/* Content Grid — Zero-scroll desktop: timeline scrolls inside its card */}
      <main className="flex-1 min-h-0 px-5 lg:px-7 pb-5 flex flex-col lg:grid lg:grid-cols-[280px_1fr] gap-4 overflow-y-auto lg:overflow-hidden">
        {/* Gateway Health Column */}
        <section className="grid grid-cols-2 lg:grid-cols-1 gap-3 shrink-0 h-fit">
          <div className="soft-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider">
                WhatsApp
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>
            <div className="text-[14.5px] font-bold text-[#111827]">
              Render Gateway
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1 leading-snug">
              Dispatched automatically via <code className="text-[10.5px]">/api/sos</code> when armed alerts fire.
            </div>
          </div>

          <div className="soft-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider">
                SMS
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>
            <div className="text-[14.5px] font-bold text-[#111827]">
              TextBee SIM
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1 leading-snug">
              Tip: keep TextBee battery usage set to Unrestricted on your Android phone.
            </div>
          </div>

          <div className="hidden lg:block soft-card rounded-2xl p-4">
            <div className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-wider mb-1">
              Total Events
            </div>
            <div className="text-[28px] font-extrabold text-[#111827] tabular-nums leading-none">
              {entries.length}
            </div>
            <p className="text-[11px] text-[#6B7280] mt-1.5 leading-snug">
              Latest 50 events are stored locally on this device.
            </p>
          </div>
        </section>

        {/* Scrollable Timeline Card */}
        <section className="soft-card rounded-3xl p-4 flex flex-col min-h-[260px] lg:min-h-0 lg:h-full overflow-hidden">
          <div className="flex items-center justify-between mb-3 shrink-0">
            <h2 className="text-[12px] font-semibold text-[#6B7280] uppercase tracking-wider">
              Alert History
            </h2>
            <span className="text-[11px] text-[#9CA3AF] tabular-nums">
              {entries.length} {entries.length === 1 ? 'event' : 'events'}
            </span>
          </div>

          {entries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <span className="w-12 h-12 rounded-2xl bg-[#F8F7F6] text-[#9CA3AF] flex items-center justify-center mb-3">
                <AudioWaveform className="w-6 h-6" aria-hidden="true" />
              </span>
              <p className="text-[14.5px] font-bold text-[#111827]">
                No activity yet
              </p>
              <p className="text-[12.5px] text-[#6B7280] mt-1 max-w-[260px]">
                Start listening on Home to track sound triggers, cancellations,
                and alert dispatches.
              </p>
            </div>
          ) : (
            <ol
              className="flex-1 min-h-0 overflow-y-auto card-scroll pr-1 space-y-2.5"
              aria-label="Safety event timeline"
            >
              {entries.map((entry) => {
                const { Icon, badge, boxCls, pillCls } = getEventMeta(entry);
                return (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-gray-50 last:border-b-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${boxCls}`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[#111827] truncate">
                          {entry.message}
                        </div>
                        <div className="text-[11px] text-[#6B7280] tabular-nums">
                          {entry.timestamp}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${pillCls}`}
                    >
                      {badge}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
