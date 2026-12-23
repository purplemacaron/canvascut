import { useEffect, useState } from 'react';

export const REPO_URL = 'https://github.com/purplemacaron/canvascut';
export const REPO_ZIP_URL = 'https://github.com/purplemacaron/canvascut/archive/refs/heads/main.zip';
export const REPO_RELEASES_URL = 'https://github.com/purplemacaron/canvascut/releases';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

export function usePwaInstall() {
  const [canInstall, setCanInstall] = useState(() => Boolean(deferredPrompt));
  const [isStandalone, setIsStandalone] = useState(() => checkStandalone());

  useEffect(() => {
    const sync = () => {
      setCanInstall(Boolean(deferredPrompt));
      setIsStandalone(checkStandalone());
    };
    listeners.add(sync);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', sync);
    sync();
    return () => {
      listeners.delete(sync);
      mq?.removeEventListener?.('change', sync);
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    const ev = deferredPrompt;
    deferredPrompt = null;
    notify();
    await ev.prompt();
    const choice = await ev.userChoice;
    return choice.outcome;
  };

  return { canInstall, isStandalone, promptInstall };
}
