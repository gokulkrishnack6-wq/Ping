import { AudioWaveform, MapPin, Mic, Shield, Timer } from 'lucide-react';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

export default function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  return (
    <div className="min-h-screen w-full bg-surface text-on-surface flex flex-col">
      <main className="min-h-screen w-full max-w-md mx-auto px-page-margin py-gutter-xl flex flex-col justify-between gap-gutter-xl">
        {/* Top Brand Header */}
        <header className="flex items-center gap-gutter-sm pt-gutter-sm">
          <div
            className="w-10 h-10 rounded-md bg-primary-container border border-primary flex items-center justify-center text-primary"
            aria-hidden="true"
          >
            <AudioWaveform className="w-6 h-6" />
          </div>
          <span className="font-headline text-headline-sm text-on-surface tracking-tight">
            PING
          </span>
        </header>

        {/* Center Hero */}
        <section
          className="flex flex-col gap-gutter-lg my-auto"
          aria-label="Introduction"
        >
          <div className="w-20 h-20 rounded-xl bg-surface-container border border-outline flex items-center justify-center text-primary">
            <Shield className="w-10 h-10" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-gutter-md">
            <h1 className="font-display text-display-lg-mobile text-on-surface text-balance">
              Your safety, one sound away.
            </h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty max-w-prose">
              PING listens quietly for three sharp claps when you cannot reach
              your phone, then sends your live GPS location to your trusted
              emergency contact via WhatsApp and SMS.
            </p>
          </div>

          {/* Concise 3-step summary */}
          <div className="flex flex-col gap-gutter-sm pt-gutter-sm">
            <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-surface-container border border-outline">
              <Mic className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                Hands-free acoustic detection on your device
              </span>
            </div>
            <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-surface-container border border-outline">
              <Timer
                className="w-5 h-5 text-secondary shrink-0"
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-on-surface">
                5-second countdown to cancel false alarms
              </span>
            </div>
            <div className="flex items-center gap-gutter-md p-gutter-md rounded-md bg-surface-container border border-outline">
              <MapPin
                className="w-5 h-5 text-primary shrink-0"
                aria-hidden="true"
              />
              <span className="font-body text-body-md text-on-surface">
                Automatic GPS dispatch via WhatsApp &amp; SMS
              </span>
            </div>
          </div>
        </section>

        {/* Primary CTA */}
        <footer className="w-full flex flex-col gap-gutter-sm pb-gutter-sm">
          <button
            type="button"
            onClick={onGetStarted}
            className="w-full inline-flex items-center justify-center min-h-[56px] px-gutter-lg py-gutter-md rounded-md bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Get Started
          </button>
          <p className="font-label text-label-sm text-on-surface-variant text-center">
            Takes less than 30 seconds to set up
          </p>
        </footer>
      </main>
    </div>
  );
}
