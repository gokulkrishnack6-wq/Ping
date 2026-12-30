import { ChevronDown, ChevronUp, History, Trash2 } from 'lucide-react';
import { ActivityLogEntry } from '../types';

interface ActivityLogProps {
  entries: ActivityLogEntry[];
  isOpen: boolean;
  onToggle: () => void;
  onClear: () => void;
}

const DOT_CLASS: Record<ActivityLogEntry['tone'], string> = {
  neutral: 'bg-on-surface-variant',
  emerald: 'bg-primary',
  amber: 'bg-secondary',
  red: 'bg-error',
};

export default function ActivityLog({
  entries,
  isOpen,
  onToggle,
  onClear,
}: ActivityLogProps) {
  return (
    <section className="rounded-xl bg-surface-container border border-outline overflow-hidden">
      <div className="w-full flex items-center justify-between px-gutter-md py-3">
        <button
          type="button"
          onClick={onToggle}
          className="flex-1 flex items-center gap-2 text-left"
        >
          <History className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
          <span className="font-label text-label-sm text-on-surface-variant uppercase">
            Activity Log
          </span>
          <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-surface-container-high border border-outline text-on-surface-variant tabular-nums">
            {entries.length}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {isOpen && entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Clear all activity log entries?')) {
                  onClear();
                }
              }}
              className="p-1 text-on-surface-variant hover:text-error transition-colors duration-state-change"
              aria-label="Clear activity log"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            className="p-1 text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            aria-label={isOpen ? 'Collapse activity log' : 'Expand activity log'}
          >
            {isOpen ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-outline max-h-44 overflow-y-auto px-gutter-md py-gutter-sm space-y-2">
          {entries.length === 0 ? (
            <p className="font-body text-mono-sm text-on-surface-variant py-2 text-center">
              Session events will appear here.
            </p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 font-body text-mono-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${DOT_CLASS[entry.tone]}`}
                    aria-hidden="true"
                  />
                  <span className="text-on-surface truncate">{entry.message}</span>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-variant shrink-0 tabular-nums">
                  {entry.timestamp}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
