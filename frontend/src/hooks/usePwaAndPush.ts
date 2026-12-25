import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PUSH_KEY = 'krikbuzz:wicketAlertsEnabled';
const PUSH_ENDPOINT_KEY = 'krikbuzz:pushEndpoint';

function getStoredPushEnabled(): boolean {
  try {
    return window.localStorage.getItem(PUSH_KEY) === '1';
  } catch {
    return false;
  }
}

function setStoredPushEnabled(val: boolean, endpoint?: string): void {
  try {
    window.localStorage.setItem(PUSH_KEY, val ? '1' : '0');
    if (endpoint) window.localStorage.setItem(PUSH_ENDPOINT_KEY, endpoint);
    else if (!val) window.localStorage.removeItem(PUSH_ENDPOINT_KEY);
  } catch {
    // ignore storage errors
  }
}

function getStoredEndpoint(): string {
  try {
    const existing = window.localStorage.getItem(PUSH_ENDPOINT_KEY);
    if (existing) return existing;
    const generated = `browser-local://${window.location.host}/${crypto.randomUUID()}`;
    window.localStorage.setItem(PUSH_ENDPOINT_KEY, generated);
    return generated;
  } catch {
    return `browser-local://${window.location.host}/session`;
  }
}

export function usePwaAndPush(matchId: string) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted' &&
    getStoredPushEnabled(),
  );
  const [pushDenied, setPushDenied] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'denied',
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const togglePush = useCallback(async () => {
    if (pushBusy) return;
    if (typeof Notification === 'undefined') {
      setToast({ kind: 'warn', text: 'Browser notifications are not supported on this device.' });
      return;
    }

    setPushBusy(true);
    try {
      if (pushEnabled) {
        const endpoint = getStoredEndpoint();
        await api.unsubscribePush(endpoint).catch(() => undefined);
        setStoredPushEnabled(false);
        setPushEnabled(false);
        setToast({ kind: 'ok', text: 'Wicket alerts turned off.' });
        return;
      }

      if (Notification.permission === 'denied') {
        setPushDenied(true);
        setToast({
          kind: 'warn',
          text: 'Notifications are blocked. Enable them in your browser site settings.',
        });
        return;
      }

      const permission =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();

      if (permission !== 'granted') {
        setPushDenied(permission === 'denied');
        setToast({
          kind: 'warn',
          text: 'Permission denied — wicket alerts could not be enabled.',
        });
        return;
      }

      setPushDenied(false);
      const endpoint = getStoredEndpoint();
      let keys: { p256dh?: string; auth?: string } | undefined;

      // Try real Web Push subscription if VAPID key is available via SW
      try {
        const status = await api.getPushStatus();
        if (status.vapidConfigured && status.vapidPublicKey && 'serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          const existing = await reg.pushManager.getSubscription();
          if (existing) {
            const json = existing.toJSON();
            keys = { p256dh: json.keys?.p256dh, auth: json.keys?.auth };
          }
        }
      } catch {
        // fall through to browser-notification mode
      }

      await api.subscribePush({ endpoint, keys, matchId, events: ['wicket'] });
      setStoredPushEnabled(true, endpoint);
      setPushEnabled(true);
      setToast({ kind: 'ok', text: 'Wicket alerts enabled for this match.' });
    } catch {
      setToast({ kind: 'warn', text: 'Could not update wicket alerts right now.' });
    } finally {
      setPushBusy(false);
    }
  }, [matchId, pushBusy, pushEnabled]);

  const notifyWicket = useCallback(
    (title: string, body: string) => {
      if (!pushEnabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
        return;
      }
      try {
        new Notification(title, { body, icon: '/icon.svg', tag: `wkt-${matchId}` });
      } catch {
        // ignore notification errors in restricted contexts
      }
    },
    [matchId, pushEnabled],
  );

  return {
    isOnline,
    canInstall: Boolean(installPrompt),
    promptInstall,
    pushEnabled,
    pushDenied,
    pushBusy,
    toast,
    dismissToast: () => setToast(null),
    togglePush,
    notifyWicket,
  };
}
