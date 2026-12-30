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
          ? 'bg-tint-soft text-[#0E6F4E]'
          : 'bg-crimson-soft text-[#DC2626]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-tint-soft text-[#0E6F4E]'
          : 'bg-crimson-soft text-[#DC2626]',
    };
  }

  if (lower.includes('whatsapp')) {
    return {
      Icon: MessageCircle,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-tint-soft text-[#0E6F4E]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-tint-soft text-[#0E6F4E]'
          : 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  if (lower.includes('sms')) {
    return {
      Icon: MessageSquare,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-tint-soft text-[#0E6F4E]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-tint-soft text-[#0E6F4E]'
          : 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  if (lower.includes('gps') || lower.includes('location')) {
    return {
      Icon: LocateFixed,
      badge: lower.includes('retrieved') ? 'Locked' : 'GPS',
      boxCls: 'bg-tint-soft text-[#0E6F4E]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-tint-soft text-[#0E6F4E]'
          : 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  if (lower.includes('cancelled') || lower.includes('canceled')) {
    return {
      Icon: XCircle,
      badge: 'Safe',
      boxCls: 'bg-[#F1F5F3] text-ink-muted',
      pillCls: 'bg-[#F1F5F3] text-ink-muted',
    };
  }
  if (lower.includes('countdown') || lower.includes('sos dispatch')) {
    return {
      Icon: Timer,
      badge: 'SOS',
      boxCls: 'bg-crimson-soft text-[#DC2626]',
      pillCls: 'bg-crimson-soft text-[#DC2626]',
    };
  }
  if (lower.includes('spike') || lower.includes('pattern')) {
    return {
      Icon: AudioWaveform,
      badge: lower.includes('pattern') ? 'Matched' : 'Spike',
      boxCls: 'bg-[#FEF3C7] text-[#D97706]',
      pillCls: 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  if (lower.includes('deactivated') || lower.includes('denied')) {
    return {
      Icon: MicOff,
      badge: lower.includes('denied') ? 'Denied' : 'Off',
      boxCls:
        entry.tone === 'red'
          ? 'bg-crimson-soft text-[#DC2626]'
          : 'bg-[#F1F5F3] text-ink-muted',
      pillCls:
        entry.tone === 'red'
          ? 'bg-crimson-soft text-[#DC2626]'
          : 'bg-[#F1F5F3] text-ink-muted',
    };
  }
  return {
    Icon: Mic,
    badge: entry.tone === 'emerald' ? 'Active' : 'Info',
    boxCls:
      entry.tone === 'emerald'
        ? 'bg-tint-soft text-[#0E6F4E]'
        : 'bg-[#F1F5F3] text-ink-muted',
    pillCls:
      entry.tone === 'emerald'
        ? 'bg-tint-soft text-[#0E6F4E]'
        : 'bg-[#F1F5F3] text-ink-muted',
  };
}

export default function ActivityView({ entries, onClear }: ActivityViewProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="shrink-0 h-[56px] bg-surface border-b border-border px-5 flex items-center justify-between">
        <h1 className="text-[18px] font-bold tracking-tight text-ink">
          Activity Log
        </h1>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear all activity log entries?')) {
                onClear();
              }
            }}
            className="text-[13px] font-semibold text-[#DC2626] hover:underline"
          >
            Clear
          </button>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5">
        {entries.length === 0 ? (
          <div className="safety-card rounded-2xl p-6 text-center mt-4">
            <p className="text-[15px] font-semibold text-ink">No events yet</p>
            <p className="text-[13px] text-ink-muted mt-1">
              Start monitoring on Home to record detections and alerts.
            </p>
          </div>
        ) : (
          <ol className="flex flex-col gap-2" aria-label="Safety event timeline">
            {entries.map((entry) => {
              const { Icon, badge, boxCls, pillCls } = getEventMeta(entry);
              return (
                <li
                  key={entry.id}
                  className="safety-card rounded-xl px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${boxCls}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-semibold text-ink truncate">
                        {entry.message}
                      </span>
                      <span className="text-[11.5px] text-ink-muted tabular-nums">
                        {entry.timestamp}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${pillCls}`}
                  >
                    {badge}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </div>
  );
}
