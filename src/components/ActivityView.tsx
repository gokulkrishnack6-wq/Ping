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
          ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
          : 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
          : 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
    };
  }

  if (lower.includes('whatsapp')) {
    return {
      Icon: MessageCircle,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
          : 'bg-[#3D2E12] border border-[#C4A468]/45 text-[#E5C787]',
    };
  }
  if (lower.includes('sms')) {
    return {
      Icon: MessageSquare,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls: 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
          : 'bg-[#3D2E12] border border-[#C4A468]/45 text-[#E5C787]',
    };
  }
  if (lower.includes('gps') || lower.includes('location')) {
    return {
      Icon: LocateFixed,
      badge: lower.includes('retrieved') ? 'Locked' : 'GPS',
      boxCls: 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
          : 'bg-[#3D2E12] border border-[#C4A468]/45 text-[#E5C787]',
    };
  }
  if (lower.includes('cancelled') || lower.includes('canceled')) {
    return {
      Icon: XCircle,
      badge: 'Safe',
      boxCls: 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
      pillCls: 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
    };
  }
  if (lower.includes('triggered by:')) {
    return {
      Icon: Timer,
      badge: 'Triggered',
      boxCls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
      pillCls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
    };
  }
  if (lower.includes('countdown') || lower.includes('sos dispatch')) {
    return {
      Icon: Timer,
      badge: 'SOS',
      boxCls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
      pillCls: 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]',
    };
  }
  if (lower.includes('spike') || lower.includes('pattern')) {
    return {
      Icon: AudioWaveform,
      badge: lower.includes('pattern') ? 'Matched' : 'Spike',
      boxCls: 'bg-[#3D2E12] border border-[#C4A468]/50 text-[#C4A468]',
      pillCls: 'bg-[#3D2E12] border border-[#C4A468]/50 text-[#E5C787]',
    };
  }
  if (lower.includes('deactivated') || lower.includes('denied')) {
    return {
      Icon: MicOff,
      badge: lower.includes('denied') ? 'Denied' : 'Off',
      boxCls:
        entry.tone === 'red'
          ? 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]'
          : 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
      pillCls:
        entry.tone === 'red'
          ? 'bg-crimson-soft border border-crimson-border text-[#FCA5A5]'
          : 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
    };
  }
  return {
    Icon: Mic,
    badge: entry.tone === 'emerald' ? 'Active' : 'Info',
    boxCls:
      entry.tone === 'emerald'
        ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
        : 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
    pillCls:
      entry.tone === 'emerald'
        ? 'bg-[#1F5A45]/60 border border-[#34D399]/35 text-[#34D399]'
        : 'bg-[#0A0F0D] border border-[#2D423A] text-[#94A39B]',
  };
}

export default function ActivityView({ entries, onClear }: ActivityViewProps) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="shrink-0 h-[56px] ping-header px-5 flex items-center justify-between">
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
            className="text-[13px] font-semibold text-[#FCA5A5] hover:text-white hover:underline"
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
