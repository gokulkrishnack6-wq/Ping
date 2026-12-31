import { Activity, Home, Settings, ShieldCheck } from 'lucide-react';

export type MainTab = 'home' | 'activity' | 'settings';

interface BottomNavProps {
  activeTab: MainTab;
  onChange: (tab: MainTab) => void;
  isArmed?: boolean;
}

const ITEMS: { id: MainTab; label: string; Icon: typeof Home }[] = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'activity', label: 'Activity', Icon: Activity },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function BottomNav({
  activeTab,
  onChange,
  isArmed = false,
}: BottomNavProps) {
  return (
    <>
      {/* Desktop / Laptop Compact Left Sidebar (lg+) */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:w-[216px] lg:shrink-0 bg-white border-r border-black/[0.06] px-4 py-5"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2.5 px-1.5">
            <div className="w-10 h-10 rounded-2xl bg-[#F8F7F6] border border-black/[0.05] flex items-center justify-center p-1.5 shrink-0">
              <img
                src="/ping-icon.png"
                alt="Ping"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="text-[19px] font-extrabold tracking-tight leading-none text-[#111827]">
                PING
              </div>
              <div className="text-[11px] font-medium text-[#6B7280] mt-0.5">
                Emergency SOS
              </div>
            </div>
          </div>

          <nav className="flex flex-col gap-1.5">
            {ITEMS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-11 px-3.5 rounded-2xl flex items-center gap-3 text-[13.5px] transition-all ${
                    isActive
                      ? 'ping-gradient text-white font-semibold shadow-sm'
                      : 'text-[#6B7280] font-medium hover:bg-[#F8F7F6] hover:text-[#111827]'
                  }`}
                >
                  <Icon
                    className="w-[18px] h-[18px] shrink-0"
                    strokeWidth={isActive ? 2.3 : 1.9}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="rounded-2xl bg-[#F8F7F6] border border-black/[0.05] p-3.5 flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                isArmed ? 'text-emerald-600' : 'text-[#6B7280]'
              }`}
              aria-hidden="true"
            />
            <span className="text-[12px] font-bold text-[#111827]">
              {isArmed ? 'Monitor Active' : 'Monitor Paused'}
            </span>
          </div>
          <p className="text-[11px] text-[#6B7280] leading-snug">
            Keep this tab open and allow mic &amp; location for hands-free SOS.
          </p>
        </div>
      </aside>

      {/* Mobile / Tablet Bottom Tab Bar (< lg) */}
      <nav
        aria-label="Primary navigation"
        style={{ paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))' }}
        className="lg:hidden shrink-0 w-full bg-white/95 backdrop-blur-md border-t border-gray-100 px-6 pt-2.5 flex items-center justify-around z-20"
      >
        {ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-w-[64px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#FF4B2B]' : 'text-gray-400 hover:text-gray-700'
              }`}
            >
              <Icon
                className="w-5 h-5"
                strokeWidth={isActive ? 2.3 : 1.9}
                aria-hidden="true"
              />
              <span
                className={`text-[11px] ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
              <span
                className={`w-1 h-1 rounded-full ${
                  isActive ? 'bg-[#FF4B2B]' : 'bg-transparent'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </nav>
    </>
  );
}
