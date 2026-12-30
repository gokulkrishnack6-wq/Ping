const CRED_ID_KEY = 'ping_webauthn_cred_id';
const PIN_HASH_KEY = 'ping_cancel_pin_hash';
const LOCK_MODE_KEY = 'ping_lock_mode';

export type LockMode = 'device' | 'pin';

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64Url: string): Uint8Array {
  const padded = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return arr;
}

async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function isPlatformAuthAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      typeof window.PublicKeyCredential === 'undefined' ||
      typeof window.PublicKeyCredential
        .isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function hasDeviceLockCredential(): boolean {
  try {
    return Boolean(window.localStorage.getItem(CRED_ID_KEY));
  } catch {
    return false;
  }
}

export function getLockMode(): LockMode {
  try {
    return window.localStorage.getItem(LOCK_MODE_KEY) === 'device'
      ? 'device'
      : 'pin';
  } catch {
    return 'pin';
  }
}

export function setLockMode(mode: LockMode): void {
  try {
    window.localStorage.setItem(LOCK_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export async function registerDeviceLock(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const available = await isPlatformAuthAvailable();
    if (!available) {
      return {
        ok: false,
        error: 'Device lock screen (WebAuthn) is not available on this device.',
      };
    }

    const challenge = randomBytes(32);
    const userId = randomBytes(16);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as BufferSource,
        rp: { name: 'Ping SOS' },
        user: {
          id: userId as BufferSource,
          name: 'ping-sos-user',
          displayName: 'Ping SOS Owner',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Device lock registration was cancelled.' };
    }

    const encodedId = bufferToBase64Url(credential.rawId);
    window.localStorage.setItem(CRED_ID_KEY, encodedId);
    setLockMode('device');
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Could not register device lock screen.',
    };
  }
}

export async function verifyDeviceLock(): Promise<boolean> {
  try {
    const savedId = window.localStorage.getItem(CRED_ID_KEY);
    if (!savedId || !navigator.credentials) return false;

    const rawIdBytes = base64UrlToBuffer(savedId);
    const challenge = randomBytes(32);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge as BufferSource,
        allowCredentials: [
          {
            id: rawIdBytes as BufferSource,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 45000,
      },
    });

    return Boolean(assertion);
  } catch {
    return false;
  }
}

export function hasAppPin(): boolean {
  try {
    return Boolean(window.localStorage.getItem(PIN_HASH_KEY));
  } catch {
    return false;
  }
}

export async function setAppPin(pin: string): Promise<boolean> {
  const cleaned = pin.replace(/[^\d]/g, '');
  if (cleaned.length !== 4) return false;

  try {
    const hash = await sha256Hex(`ping-sos:${cleaned}`);
    window.localStorage.setItem(PIN_HASH_KEY, hash);
    return true;
  } catch {
    return false;
  }
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const cleaned = pin.replace(/[^\d]/g, '');
  if (cleaned.length !== 4) return false;

  try {
    const storedHash = window.localStorage.getItem(PIN_HASH_KEY);
    if (!storedHash) return false;
    const candidateHash = await sha256Hex(`ping-sos:${cleaned}`);
    return candidateHash === storedHash;
  } catch {
    return false;
  }
}
