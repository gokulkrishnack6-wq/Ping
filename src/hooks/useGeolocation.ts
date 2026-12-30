import { useCallback, useEffect, useRef, useState } from 'react';
import { GeoLocationData, GeoStatus } from '../types';

export function formatMapsUrl(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function useGeolocation(active: boolean) {
  const [location, setLocation] = useState<GeoLocationData | null>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const handleSuccess = useCallback((pos: GeolocationPosition) => {
    const { latitude, longitude, accuracy } = pos.coords;
    setLocation({
      lat: latitude,
      lng: longitude,
      accuracy,
      mapsUrl: formatMapsUrl(latitude, longitude),
      updatedAt: pos.timestamp || Date.now(),
    });
    setStatus('ready');
    setErrorMessage(null);
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      setStatus('denied');
      setErrorMessage('Location permission denied. Enable GPS in browser settings.');
    } else {
      setStatus('unavailable');
      setErrorMessage(err.message || 'Unable to acquire GPS fix.');
    }
  }, []);

  const requestOnce = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMessage('Geolocation is not supported in this browser.');
      return;
    }
    setStatus((prev) => (prev === 'ready' ? 'ready' : 'locating'));
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 10000,
    });
  }, [handleError, handleSuccess]);

  useEffect(() => {
    if (!active) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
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
  };
}
