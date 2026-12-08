import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type AppInstallState = 'real_app_installed' | 'browser_shortcut' | 'browser';

function detectRealNativeAppRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as any;

  // Native wrappers (Capacitor, Cordova, React Native WebView, custom Android bridge)
  if (Boolean(win.Capacitor?.isNativePlatform?.())) return true;
  if (Boolean(win.AndroidBridge || win.KonectaAndroid || win.ReactNativeWebView)) return true;

  // TWA / Android Intent referrer
  if (typeof document !== 'undefined' && document.referrer?.startsWith('android-app://')) {
    return true;
  }

  // Android WebView (contains "; wv)" or custom KonectaApp user agent)
  const ua = window.navigator?.userAgent || '';
  if (/KonectaApp|KonectaAndroid/i.test(ua)) return true;
  if (/Android/i.test(ua) && /;\s*wv\)/i.test(ua)) return true;

  return false;
}

function detectStandaloneShortcut(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandaloneDisplay =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as any).standalone === true;
  return Boolean(isStandaloneDisplay);
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isRunningInRealApp, setIsRunningInRealApp] = useState(false);
  const [isNativeAppInstalled, setIsNativeAppInstalled] = useState(false);
  const [isRunningShortcut, setIsRunningShortcut] = useState(false);

  useEffect(() => {
    const checkEnvironment = async () => {
      const runningNative = detectRealNativeAppRuntime();
      const standaloneMode = detectStandaloneShortcut();

      setIsRunningInRealApp(runningNative);
      setIsInstalled(standaloneMode || runningNative);
      // A browser homescreen shortcut runs standalone without native Android app signals
      setIsRunningShortcut(standaloneMode && !runningNative);

      // Detect iOS
      const userAgent = window.navigator.userAgent.toLowerCase();
      setIsIOS(/iphone|ipad|ipod/.test(userAgent));

      // Check Chrome/Android Related Applications API to detect a real Play/Android App
      // distinct from a PWA webapp shortcut ("platform: webapp")
      let relatedNativeFound = runningNative;
      try {
        const nav = window.navigator as Navigator & {
          getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
        };
        if (typeof nav.getInstalledRelatedApps === 'function') {
          const relatedApps = await nav.getInstalledRelatedApps();
          if (Array.isArray(relatedApps)) {
            relatedNativeFound =
              runningNative ||
              relatedApps.some(
                (app) => app.platform === 'play' || app.platform === 'android'
              );
          }
        }
      } catch {
        // Silently ignore unsupported browser contexts
      }

      setIsNativeAppInstalled(relatedNativeFound);
    };

    void checkEnvironment();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsRunningShortcut(!detectRealNativeAppRuntime());
      setDeferredPrompt(null);
    };

    const displayModeQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      void checkEnvironment();
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    displayModeQuery.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      displayModeQuery.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setIsRunningShortcut(!detectRealNativeAppRuntime());
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const appInstallState: AppInstallState =
    isRunningInRealApp || isNativeAppInstalled
      ? 'real_app_installed'
      : isRunningShortcut
      ? 'browser_shortcut'
      : 'browser';

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
    isRunningInRealApp,
    isNativeAppInstalled,
    isRunningShortcut,
    appInstallState,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-online-recovered'));
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
