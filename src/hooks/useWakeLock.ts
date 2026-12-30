import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

type WakeLockCapableNavigator = Omit<Navigator, 'wakeLock'> & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export function useWakeLock() {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const shouldStayAwakeRef = useRef(false);

  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as WakeLockCapableNavigator).wakeLock?.request === 'function';

  const [isActive, setIsActive] = useState(false);

  const requestWakeLock = useCallback(async () => {
    shouldStayAwakeRef.current = true;
    if (!isSupported) return false;

    try {
      const nav = navigator as WakeLockCapableNavigator;
      const sentinel = await nav.wakeLock!.request('screen');
      sentinelRef.current = sentinel;
      setIsActive(true);

      sentinel.addEventListener?.('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setIsActive(false);
        }
      });
      return true;
    } catch {
      setIsActive(false);
      return false;
    }
  }, [isSupported]);

  const releaseWakeLock = useCallback(async () => {
    shouldStayAwakeRef.current = false;
    const sentinel = sentinelRef.current;
    sentinelRef.current = null;
    if (sentinel && !sentinel.released) {
      try {
        await sentinel.release();
      } catch {
        // Ignore release errors
      }
    }
    setIsActive(false);
  }, []);

  // Re-acquire wake lock when returning to tab while armed
  useEffect(() => {
    function handleVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        shouldStayAwakeRef.current &&
        !sentinelRef.current
      ) {
        void requestWakeLock();
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void releaseWakeLock();
    };
  }, [requestWakeLock, releaseWakeLock]);

  return {
    isSupported,
    isActive,
    requestWakeLock,
    releaseWakeLock,
  };
}
