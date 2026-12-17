import { useEffect, useState } from 'react';

export const ONLINE_REQUIRED_MESSAGE = 'Connect to the internet to run this process';

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function ensureOnline(): { online: boolean; message: string } {
  const online = isBrowserOnline();
  return {
    online,
    message: online ? '' : ONLINE_REQUIRED_MESSAGE,
  };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(true);

  useEffect(() => {
    setOnline(isBrowserOnline());

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return online;
}
