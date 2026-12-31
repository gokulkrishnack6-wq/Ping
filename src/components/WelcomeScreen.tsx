import { MapPin, Mic, Timer } from 'lucide-react';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export default function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <main className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-outline px-5 py-6 flex flex-col justify-between">
        {/* Top Brand Mark */}
        <header className="flex items-center gap-2.5 shrink-0">
          <img
            src="/ping-icon.png"
            alt=""
            className="w-8 h-8 object-contain shrink-0"
            aria-hidden="true"
          />
          <span className="font-display text-[19px] font-extrabold tracking-tight text-sand-beige">
            PING
          </span>
        </header>

        {/* Center Hero */}
        <section className="flex flex-col gap-5 my-auto py-4" aria-label="Introduction">
          <div className="w-24 h-24 rounded-2xl bg-[#F8F7F4] border border-sand-beige/50 flex items-center justify-center p-2.5 shadow-card">
            <img
              src="/ping-logo.png"
              alt="Ping logo"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-[30px] leading-[1.12] font-extrabold tracking-tight text-sand-beige">
              Your safety, one sound away.
            </h1>
            <p className="text-[14.5px] leading-relaxed text-on-surface-variant">
              Hands-free 3-clap detection that triggers a cancel countdown and
              prepares your live GPS alert for a trusted contact.
            </p>
          </div>

          {/* 3 Compact Single-Line Benefit Rows */}
          <div className="flex flex-col gap-2.5 pt-1">
            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-primary-container border border-outline text-sand-beige flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-sand-beige">
                Hands-free detection
              </span>
            </div>

            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-status-active-container border border-olive-green/60 text-sand-beige flex items-center justify-center shrink-0">
                <Timer className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-sand-beige">
                5s cancel countdown
              </span>
            </div>

            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-secondary-container border border-terracotta-clay/50 text-terracotta-clay flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-sand-beige">
                WhatsApp &amp; SMS GPS alert
              </span>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <footer className="flex flex-col gap-2 shrink-0 pt-2">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full h-13 min-h-[52px] rounded-xl ping-btn-gold active:scale-[0.99] transition-all text-[15px] font-semibold"
          >
            Get Started
          </button>
          <p className="text-[12px] text-ink-muted text-center">
            Takes less than 30 seconds to set up
          </p>
        </footer>
      </main>
    </div>
  );
}
