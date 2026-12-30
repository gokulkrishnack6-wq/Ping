import { ChevronDown, ChevronUp, History, Trash2 } from 'lucide-react';
import { ActivityLogEntry } from '../types';

interface ActivityLogProps {
  entries: ActivityLogEntry[];
  isOpen: boolean;
  onToggle: () => void;
  onClear: () => void;
}

const DOT_CLASS: Record<ActivityLogEntry['tone'], string> = {
  neutral: 'bg-white/40',
  emerald: 'bg-emerald-400',
  amber: 'bg-amber-400',
  red: 'bg-red-500',
};

export default function ActivityLog({
  entries,
  isOpen,
  onToggle,
  onClear,
}: ActivityLogProps) {
  return (
    <section className="glass-card rounded-2xl overflow-hidden">
      <div className="w-full flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          className="flex-1 flex items-center gap-2 text-left"
        >
          <History className="w-4 h-4 text-white/60" />
          <span className="text-xs font-semibold uppercase tracking-wider text-white/75">
            Activity Log
          </span>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/60 tabular-nums">
            {entries.length}
          </span>
        </button>

        <div className="flex items-center gap-2">
          {isOpen && entries.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="p-1 text-white/40 hover:text-red-400 transition"
              aria-label="Clear activity log"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            className="p-1 text-white/60 hover:text-white transition"
            aria-label={isOpen ? 'Collapse activity log' : 'Expand activity log'}
          >
            {isOpen ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-white/[0.07] max-h-48 overflow-y-auto px-4 py-2.5 space-y-2">
          {entries.length === 0 ? (
            <p className="text-xs text-white/40 py-2 text-center">
              Session events will appear here.
            </p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${DOT_CLASS[entry.tone]}`}
                  />
                  <span className="text-white/85 truncate">{entry.message}</span>
                </div>
                <span className="font-mono text-[11px] text-white/40 shrink-0 tabular-nums">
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
