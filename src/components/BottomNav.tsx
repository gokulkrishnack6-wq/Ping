import { History, Home, Settings } from 'lucide-react';

export type MainTab = 'home' | 'activity' | 'settings';

interface BottomNavProps {
  activeTab: MainTab;
  onChange: (tab: MainTab) => void;
}

const ITEMS: { id: MainTab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'activity', label: 'Activity', Icon: History },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="w-full bg-surface-container border-t border-outline px-page-margin py-gutter-sm grid grid-cols-3 gap-gutter-sm sticky bottom-0 z-20"
    >
      {ITEMS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-gutter-xs py-gutter-xs transition-colors duration-state-change ease-state-change ${
              isActive
                ? 'text-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Icon className="w-6 h-6" strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
            <span className="font-label text-label-sm">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
