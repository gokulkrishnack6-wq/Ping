import { AudioWaveform, MapPin, Mic, Shield, Timer } from 'lucide-react';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export default function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden w-full ping-backdrop flex items-center justify-center">
      <main className="h-full w-full max-w-[420px] mx-auto ping-app-bg sm:shadow-frame sm:border-x sm:border-[#B8D5DF]/15 px-5 py-6 flex flex-col justify-between">
        {/* Top Brand Mark */}
        <header className="flex items-center gap-2.5 shrink-0">
          <span
            className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1F4959] to-[#062B3A] border border-[#B8D5DF]/30 text-white flex items-center justify-center shadow-[0_0_16px_rgba(184,213,223,0.2)]"
            aria-hidden="true"
          >
            <AudioWaveform className="w-5 h-5" />
          </span>
          <span className="text-[19px] font-extrabold tracking-tight text-ink">
            PING
          </span>
        </header>

        {/* Center Hero */}
        <section className="flex flex-col gap-5 my-auto py-4" aria-label="Introduction">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#5C7C89]/55 via-[#1F4959]/80 to-[#062B3A]/90 border border-[#B8D5DF]/35 flex items-center justify-center text-[#FFFFFF] shadow-[0_0_32px_rgba(184,213,223,0.22),inset_0_1px_0_rgba(255,255,255,0.25)]">
            <Shield className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-[30px] leading-[1.12] font-extrabold tracking-tight text-ink">
              Your safety, one sound away.
            </h1>
            <p className="text-[14.5px] leading-relaxed text-ink-muted">
              Hands-free 3-clap detection that triggers a cancel countdown and
              prepares your live GPS alert for a trusted contact.
            </p>
          </div>

          {/* 3 Compact Single-Line Benefit Rows */}
          <div className="flex flex-col gap-2.5 pt-1">
            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#1F4959]/80 border border-[#B8D5DF]/25 text-[#B8D5DF] flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-ink">
                Hands-free detection
              </span>
            </div>

            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#F59E0B]/20 border border-[#F59E0B]/35 text-[#FCD34D] flex items-center justify-center shrink-0">
                <Timer className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-ink">
                5s cancel countdown
              </span>
            </div>

            <div className="safety-card rounded-xl px-3.5 py-3 flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-[#1F4959]/80 border border-[#B8D5DF]/25 text-[#B8D5DF] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-[14px] font-medium text-ink">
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
            className="w-full h-13 min-h-[52px] rounded-xl ping-btn-primary active:scale-[0.99] transition-all text-[15px] font-semibold"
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
