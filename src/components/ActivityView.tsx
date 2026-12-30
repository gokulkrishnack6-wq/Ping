import {
  AudioWaveform,
  LocateFixed,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Timer,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ActivityLogEntry } from '../types';

interface ActivityViewProps {
  entries: ActivityLogEntry[];
  onClear: () => void;
}

function getEventStyle(entry: ActivityLogEntry) {
  const lower = entry.message.toLowerCase();

  if (lower.includes('whatsapp')) {
    return {
      Icon: MessageCircle,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-primary'
          : 'bg-secondary-container text-secondary',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-secondary-container text-on-secondary-container',
    };
  }
  if (lower.includes('sms')) {
    return {
      Icon: MessageSquare,
      badge: lower.includes('accepted') ? 'Accepted' : 'Result',
      boxCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-primary'
          : 'bg-secondary-container text-secondary',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-secondary-container text-on-secondary-container',
    };
  }
  if (lower.includes('gps') || lower.includes('location')) {
    return {
      Icon: LocateFixed,
      badge: lower.includes('retrieved') ? 'Locked' : 'GPS',
      boxCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-primary'
          : 'bg-secondary-container text-secondary',
      pillCls:
        entry.tone === 'emerald'
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-secondary-container text-on-secondary-container',
    };
  }
  if (lower.includes('cancelled') || lower.includes('canceled')) {
    return {
      Icon: XCircle,
      badge: 'Safe',
      boxCls: 'bg-surface-container-high text-on-surface-variant',
      pillCls: 'bg-surface-container-high text-on-surface-variant',
    };
  }
  if (lower.includes('countdown') || lower.includes('sos dispatch')) {
    return {
      Icon: Timer,
      badge: 'Triggered',
      boxCls: 'bg-error-container text-error',
      pillCls: 'bg-error-container text-on-error-container',
    };
  }
  if (lower.includes('spike') || lower.includes('pattern')) {
    return {
      Icon: AudioWaveform,
      badge: lower.includes('pattern') ? 'Matched' : 'Spike',
      boxCls: 'bg-secondary-container text-secondary',
      pillCls: 'bg-secondary-container text-on-secondary-container',
    };
  }
  if (lower.includes('disarmed') || lower.includes('denied')) {
    return {
      Icon: MicOff,
      badge: lower.includes('denied') ? 'Denied' : 'Off',
      boxCls:
        entry.tone === 'red'
          ? 'bg-error-container text-error'
          : 'bg-surface-container-high text-on-surface-variant',
      pillCls:
        entry.tone === 'red'
          ? 'bg-error-container text-on-error-container'
          : 'bg-surface-container-high text-on-surface-variant',
    };
  }
  return {
    Icon: Mic,
    badge: entry.tone === 'emerald' ? 'Active' : 'Info',
    boxCls:
      entry.tone === 'emerald'
        ? 'bg-primary-container text-primary'
        : 'bg-surface-container-high text-on-surface-variant',
    pillCls:
      entry.tone === 'emerald'
        ? 'bg-primary-container text-on-primary-container'
        : 'bg-surface-container-high text-on-surface-variant',
  };
}

export default function ActivityView({ entries, onClear }: ActivityViewProps) {
  return (
    <main className="flex-1 px-page-margin pt-gutter-lg pb-gutter-lg flex flex-col gap-gutter-lg">
      <header className="flex items-start justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile text-on-surface">
            Activity Log
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Chronological safety and dispatch events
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
            aria-label="Clear activity log"
            className="inline-flex items-center justify-center w-10 h-10 rounded-md bg-surface-container border border-outline text-on-surface-variant hover:text-error hover:bg-surface-container-high transition-colors"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </header>

      {entries.length === 0 ? (
        <div className="rounded-xl bg-surface-container border border-outline p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
          <p className="font-title text-title-md text-on-surface">
            No events yet
          </p>
          <p className="font-body text-body-md text-on-surface-variant">
            Arm PING on the Home tab to start logging detections, GPS locks, and
            dispatch results.
          </p>
        </div>
      ) : (
        <ol
          className="flex flex-col gap-gutter-sm"
          aria-label="Safety event timeline"
        >
          {entries.map((entry) => {
            const { Icon, badge, boxCls, pillCls } = getEventStyle(entry);
            return (
              <li
                key={entry.id}
                className="rounded-xl bg-surface-container border border-outline p-gutter-md flex items-start justify-between gap-gutter-md"
              >
                <div className="flex items-start gap-gutter-md min-w-0">
                  <span
                    className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${boxCls}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-title text-body-md font-semibold text-on-surface break-words">
                      {entry.message}
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {entry.timestamp}
                    </span>
                  </div>
                </div>
                <span
                  className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${pillCls}`}
                >
                  {badge}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
