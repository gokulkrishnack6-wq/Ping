# EchoSOS

Open-screen, hands-free acoustic SOS trigger designed for someone who cannot speak or reach their phone screen. Detects a customizable clap pattern (default: **3 sharp claps within 2.5 seconds**), displays a high-contrast false-alarm cancel countdown, and dispatches an SOS alert with live GPS coordinates.

## Core Features

- **Real-Time Audio Pattern Engine (`useAudioDetector.ts`)** — Web Audio API `AudioContext` + `AnalyserNode` with configurable threshold (`0.10–0.90`, default `0.35`), `250ms` debounce, `2.5s` rolling window, and pattern selector (`3 Claps`, `2 Claps`, and `Long Spike / Cough Test` placeholder hook for Teachable Machine ML).
- **Live Canvas Waveform Visualizer (`Visualizer.tsx`)** — Real-time bar visualizer with a dashed horizontal threshold line and state-aware colors (emerald armed, amber spike, crimson alert).
- **Screen Wake Lock (`useWakeLock.ts`)** — Requests `navigator.wakeLock.request('screen')` when armed and automatically re-acquires when returning to the tab.
- **False-Alarm Cancel Countdown (`CountdownOverlay.tsx`)** — Full-screen pulsing red alert overlay, Web Audio `OscillatorNode` alarm + vibration, mute toggle, `5s`/`10s` circular timer, and a large lower-half **"I AM SAFE — CANCEL SOS"** button.
- **Live Geolocation & Dispatch (`useGeolocation.ts`, `dispatch.ts`)** — Continuous GPS tracking with Google Maps link, accuracy readout (`±12m`), one-tap **WhatsApp** and **SMS** deep links, plus optional automatic **Discord / Telegram / JSON Webhook** POST with real delivery status.
- **Settings Drawer & Activity Log** — Persists contacts, template, sensitivity, pattern, countdown duration, alarm sound, and webhook URL in `localStorage`. Includes a **Simulate Trigger** button for noisy-room demos.

## Run Locally

```bash
cd echo-sos
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Verification Checklist (Before Demo)

- [ ] **Deploy over HTTPS (e.g., Vercel)** — Browsers block `getUserMedia` (microphone) and `geolocation` (GPS) on insecure `http://` LAN IPs. Always test on `localhost` or your deployed `https://` Vercel URL.
- [ ] **Test on your primary phone** — Confirm mic permission prompt, GPS fix accuracy (`±m`), and Wake Lock badge state.
- [ ] **Tune sensitivity threshold** — Clap once near the phone and adjust the slider so background chatter stays below the dashed amber line while sharp claps cross it cleanly.
- [ ] **Check venue audio rules** — Toggle **Audible Alarm Beep** off in Settings (or hit Mute on the countdown screen) if the demo hall requires quiet.
- [ ] **Verify dispatch** — Add an emergency contact phone with country code (e.g. `+91...`) and optionally paste a Discord/Telegram webhook URL for instant live delivery confirmation.
- [ ] **Noisy-room backup** — Use **Simulate Trigger** inside Settings to trigger the full countdown and dispatch flow reliably even in a loud crowd.

> **Prototype Note:** EchoSOS is an open-screen active monitor prototype. Keep the browser tab open on screen so the Wake Lock API and microphone stream remain active.
