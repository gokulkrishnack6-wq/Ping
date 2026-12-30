/**
 * Best-effort camera LED torch strobe for mobile browsers that support
 * MediaTrackConstraints `torch` (mainly Android Chrome over HTTPS).
 * Gracefully returns false on desktops / iOS Safari without crashing.
 */

let torchStream: MediaStream | null = null;
let torchTrack: MediaStreamTrack | null = null;
let strobeTimer: number | null = null;
let torchOn = false;

export async function startFlashlightStrobe(): Promise<boolean> {
  stopFlashlightStrobe();

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return false;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    const track = stream.getVideoTracks()[0];
    if (!track) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }

    const caps = (track.getCapabilities?.() || {}) as { torch?: boolean };
    if (!caps.torch) {
      stream.getTracks().forEach((t) => t.stop());
      return false;
    }

    torchStream = stream;
    torchTrack = track;
    torchOn = true;

    await track.applyConstraints({
      advanced: [{ torch: true } as MediaTrackConstraintSet],
    });

    strobeTimer = window.setInterval(() => {
      if (!torchTrack) return;
      torchOn = !torchOn;
      void torchTrack
        .applyConstraints({
          advanced: [{ torch: torchOn } as MediaTrackConstraintSet],
        })
        .catch(() => {});
    }, 350);

    return true;
  } catch {
    stopFlashlightStrobe();
    return false;
  }
}

export function stopFlashlightStrobe(): void {
  if (strobeTimer !== null) {
    window.clearInterval(strobeTimer);
    strobeTimer = null;
  }
  if (torchTrack) {
    void torchTrack
      .applyConstraints({
        advanced: [{ torch: false } as MediaTrackConstraintSet],
      })
      .catch(() => {});
    torchTrack = null;
  }
  if (torchStream) {
    torchStream.getTracks().forEach((t) => t.stop());
    torchStream = null;
  }
  torchOn = false;
}
