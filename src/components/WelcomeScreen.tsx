import { MapPin, Mic, Timer } from 'lucide-react';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export default function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <div className="min-h-[100dvh] lg:h-screen lg:overflow-hidden w-full ping-backdrop flex items-center justify-center sm:p-6">
      <main className="w-full min-h-[100dvh] sm:min-h-0 sm:max-w-[460px] lg:max-w-[820px] sm:rounded-[36px] bg-[#F8F7F6] sm:shadow-frame px-6 py-7 sm:p-9 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] lg:items-center gap-7 lg:gap-10">
        {/* Left: Brand & Hero */}
        <section className="flex flex-col gap-5">
          <header className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white shadow-sm border border-black/[0.04] flex items-center justify-center p-1.5">
              <img
                src="/ping-icon.png"
                alt=""
                className="w-full h-full object-contain"
                aria-hidden="true"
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
          </header>

          <div className="w-24 h-24 rounded-3xl bg-white soft-card flex items-center justify-center p-3">
            <img
              src="/ping-logo.png"
              alt="Ping logo"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-[30px] sm:text-[34px] leading-[1.1] font-extrabold tracking-tight text-[#111827]">
              Your safety, one sound <span className="ping-text-gradient">away.</span>
            </h1>
            <p className="text-[14px] leading-relaxed text-[#6B7280]">
              Hands-free sound detection that triggers a silent cancel countdown
              and dispatches your live GPS location via WhatsApp and SMS.
            </p>
          </div>
        </section>

        {/* Right: Highlights & Primary CTA */}
        <section className="flex flex-col gap-3">
          <div className="soft-card rounded-2xl px-4 py-3.5 flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-2xl bg-[#FF3B30]/10 text-[#FF4B2B] flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#111827]">
                Hands-free detection
              </div>
              <div className="text-[12px] text-[#6B7280]">
                Claps, coughs, snaps, or custom sound cues
              </div>
            </div>
          </div>

          <div className="soft-card rounded-2xl px-4 py-3.5 flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#111827]">
                Stealth cancel countdown
              </div>
              <div className="text-[12px] text-[#6B7280]">
                Protected by your device lock or 4-digit PIN
              </div>
            </div>
          </div>

          <div className="soft-card rounded-2xl px-4 py-3.5 flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[14px] font-bold text-[#111827]">
                WhatsApp &amp; SMS GPS alert
              </div>
              <div className="text-[12px] text-[#6B7280]">
                Alerts all enabled contacts automatically
              </div>
            </div>
          </div>

          <div className="pt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={onGetStarted}
              className="w-full min-h-[52px] rounded-full ping-gradient text-white shadow-sos active:scale-[0.98] transition-transform text-[15px] font-bold"
            >
              Get Started
            </button>
            <p className="text-[11.5px] text-[#6B7280] text-center">
              Takes less than 30 seconds · Stored locally on your device
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
