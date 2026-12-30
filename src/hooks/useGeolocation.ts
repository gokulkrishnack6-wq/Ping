import { useCallback, useEffect, useRef, useState } from 'react';
import { GeoLocationData, GeoStatus } from '../types';

export function formatMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

interface UseGeolocationOptions {
  onFix?: (loc: GeoLocationData) => void;
  onError?: (reason: string) => void;
}

export function useGeolocation(active: boolean, options?: UseGeolocationOptions) {
  const [location, setLocation] = useState<GeoLocationData | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const locationRef = useRef<GeoLocationData | null>(null);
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
        ? 'Location permission denied. Enable GPS in browser settings.'
        : err.code === err.TIMEOUT
        ? 'GPS request timed out.'
        : err.message || 'Unable to acquire GPS fix.';
    setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
    setErrorMessage(message);
    onErrorRef.current?.(message);
  }, []);

  const requestOnce = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'Geolocation is not supported in this browser.';
      setStatus('unavailable');
      setErrorMessage(msg);
      onErrorRef.current?.(msg);
      return;
    }
    setStatus((prev) => (prev === 'ready' ? 'ready' : 'locating'));
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 10000,
    });
  }, [handleError, handleSuccess]);

  /**
   * Attempts a fresh bounded GPS fetch on SOS trigger without ever blocking indefinitely.
   * Falls back to last cached location if available, or null if unavailable.
   */
  const getFreshLocation = useCallback(
    (timeoutMs = 3500): Promise<GeoLocationData | null> => {
      return new Promise((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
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
            maximumAge: 10000,
          }
        );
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

    requestOnce();

    watchIdRef.current = navigator.geolocation.watchPosition(
      handleSuccess,
      handleError,
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [active, handleError, handleSuccess, requestOnce]);

  return {
    location,
    status,
    errorMessage,
    requestOnce,
    getFreshLocation,
  };
}
