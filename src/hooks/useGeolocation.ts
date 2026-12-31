import { useCallback, useEffect, useRef, useState } from 'react';
import { GeoLocationData, GeoStatus } from '../types';

const LAST_GPS_KEY = 'ping_last_gps_v1';

export function formatMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

function loadCachedLocation(): GeoLocationData | null {
  try {
    const raw = window.localStorage.getItem(LAST_GPS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoLocationData>;
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : 0,
        mapsUrl: formatMapsUrl(parsed.lat, parsed.lng),
        updatedAt:
          typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedLocation(data: GeoLocationData): void {
  try {
    window.localStorage.setItem(LAST_GPS_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

async function queryGeoPermission(): Promise<PermissionState | 'unknown'> {
  if (
    typeof navigator === 'undefined' ||
    !('permissions' in navigator) ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return 'unknown';
  }
  try {
    const res = await navigator.permissions.query({ name: 'geolocation' });
    return res.state;
  } catch {
    return 'unknown';
  }
}

interface UseGeolocationOptions {
  onFix?: (loc: GeoLocationData) => void;
  onError?: (reason: string) => void;
}

export function useGeolocation(active: boolean, options?: UseGeolocationOptions) {
  const cached = typeof window !== 'undefined' ? loadCachedLocation() : null;
  const [location, setLocation] = useState<GeoLocationData | null>(cached);
  const [status, setStatus] = useState<GeoStatus>(cached ? 'ready' : 'idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const locationRef = useRef<GeoLocationData | null>(cached);
  const hasLoggedFixRef = useRef(false);
  const onFixRef = useRef(options?.onFix);
  const onErrorRef = useRef(options?.onError);

  onFixRef.current = options?.onFix;
  onErrorRef.current = options?.onError;

  const handleSuccess = useCallback((pos: GeolocationPosition) => {
    const { latitude, longitude, accuracy } = pos.coords;
    const data: GeoLocationData = {
      lat: latitude,
      lng: longitude,
      accuracy,
      mapsUrl: formatMapsUrl(latitude, longitude),
      updatedAt: pos.timestamp || Date.now(),
    };
    locationRef.current = data;
    saveCachedLocation(data);
    setLocation(data);
    setStatus('ready');
    setErrorMessage(null);
    if (!hasLoggedFixRef.current) {
      hasLoggedFixRef.current = true;
      onFixRef.current?.(data);
    }
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    const message =
      err.code === err.PERMISSION_DENIED
        ? 'Enable Location → Allow while using the app (or Allow all the time on Android APK).'
        : err.code === err.TIMEOUT
        ? 'GPS request timed out.'
        : err.message || 'Unable to acquire GPS fix.';
    setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
    setErrorMessage(message);
    onErrorRef.current?.(message);
  }, []);

  const requestOnce = useCallback(
    (allowPrompt = true) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const msg = 'Geolocation is not supported in this browser.';
        setStatus('unavailable');
        setErrorMessage(msg);
        onErrorRef.current?.(msg);
        return;
      }

      void (async () => {
        const perm = await queryGeoPermission();
        if (perm === 'denied') {
          setStatus('denied');
          setErrorMessage(
            'Enable Location → Allow while using the app (or Allow all the time on Android APK).'
          );
          return;
        }
        if (perm === 'prompt' && !allowPrompt) {
          return;
        }

        setStatus((prev) => (prev === 'ready' ? 'ready' : 'locating'));
        navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 15000,
        });
      })();
    },
    [handleError, handleSuccess]
  );

  /**
   * Attempts a bounded fresh GPS fetch on SOS trigger without ever blocking indefinitely.
   * Immediately falls back to the persisted last-known location if unavailable or denied.
   */
  const getFreshLocation = useCallback(
    (timeoutMs = 3500): Promise<GeoLocationData | null> => {
      return new Promise((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          resolve(locationRef.current);
          return;
        }

        void (async () => {
          const perm = await queryGeoPermission();
          if (perm === 'denied') {
            setStatus('denied');
            resolve(locationRef.current);
            return;
          }

          let settled = false;
          const finish = (loc: GeoLocationData | null) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(loc);
          };

          const timer = window.setTimeout(() => {
            finish(locationRef.current);
          }, timeoutMs);

          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const { latitude, longitude, accuracy } = pos.coords;
              const fresh: GeoLocationData = {
                lat: latitude,
                lng: longitude,
                accuracy,
                mapsUrl: formatMapsUrl(latitude, longitude),
                updatedAt: pos.timestamp || Date.now(),
              };
              locationRef.current = fresh;
              saveCachedLocation(fresh);
              setLocation(fresh);
              setStatus('ready');
              setErrorMessage(null);
              finish(fresh);
            },
            () => {
              finish(locationRef.current);
            },
            {
              enableHighAccuracy: true,
              timeout: timeoutMs,
              maximumAge: 15000,
            }
          );
        })();
      });
    },
    []
  );

  useEffect(() => {
    if (!active) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      hasLoggedFixRef.current = false;
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMessage('Geolocation is not supported in this browser.');
      return;
    }

    let cancelled = false;
    void (async () => {
      const perm = await queryGeoPermission();
      if (cancelled) return;
      if (perm === 'denied') {
        setStatus('denied');
        setErrorMessage(
          'Enable Location → Allow while using the app (or Allow all the time on Android APK).'
        );
        return;
      }
      // Only start watching silently if already granted (or unknown browser support)
      // Avoid re-prompting every time the app opens
      if (perm === 'granted') {
        navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 15000,
        });
        watchIdRef.current = navigator.geolocation.watchPosition(
          handleSuccess,
          handleError,
          {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 10000,
          }
        );
      }
    })();

    return () => {
      cancelled = true;
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [active, handleError, handleSuccess]);

  return {
    location,
    status,
    errorMessage,
    requestOnce,
    getFreshLocation,
  };
}
