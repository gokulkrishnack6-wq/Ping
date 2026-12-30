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
      className="shrink-0 h-[60px] w-full ping-bottom-nav px-4 grid grid-cols-3"
    >
      {ITEMS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              isActive
                ? 'text-white drop-shadow-[0_0_8px_rgba(184,213,223,0.45)]'
                : 'text-[#5C7C89] hover:text-[#B8D5DF]'
            }`}
          >
            <Icon
              className="w-5 h-5"
              strokeWidth={isActive ? 2.4 : 1.9}
              aria-hidden="true"
            />
            <span
              className={`text-[11px] ${
                isActive ? 'font-semibold' : 'font-medium'
              }`}
            >
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
