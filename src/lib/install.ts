import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const IOS_KEY = 'ts.iosHintDismissed';
const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* mode privat: abaikan */
    }
  },
};

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

/** Tombol "Install" untuk Android/desktop, petunjuk manual untuk iPhone. */
export function useInstallPrompt() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(() => isIos() && !isStandalone() && store.get(IOS_KEY) !== '1');

  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    const done = () => setEvt(null);
    addEventListener('beforeinstallprompt', on);
    addEventListener('appinstalled', done);
    return () => {
      removeEventListener('beforeinstallprompt', on);
      removeEventListener('appinstalled', done);
    };
  }, []);

  return {
    canInstall: !!evt,
    prompt: async () => {
      if (!evt) return;
      await evt.prompt();
      await evt.userChoice;
      setEvt(null);
    },
    iosHint,
    dismissIos: () => {
      store.set(IOS_KEY, '1');
      setIosHint(false);
    },
  };
}
