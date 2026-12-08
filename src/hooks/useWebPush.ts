import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { unlockNotificationAudio } from '../lib/notificationSound';

function emitPushToast(message: string, type: 'info' | 'success' | 'error' = 'info') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('konecta-toast', { detail: { message, type } }));
  }
}

export function useWebPush(user: any) {
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator) {
      setIsSupported(true);
      setPermission(Notification.permission);
      checkExistingSubscription();
    }
  }, [user]);

  const persistPushSubscription = async (sub: PushSubscription, targetUser: any) => {
    if (!targetUser?.id || !sub) return false;
    const deviceToken = JSON.stringify(sub);
    const { error } = await supabase.from('push_devices').upsert({
      user_id: targetUser.id,
      device_token: deviceToken,
      platform: 'web',
      enabled: true,
      last_seen_at: new Date().toISOString(),
    }, { onConflict: 'user_id,device_token' });
    if (error) {
      console.error('Erro ao sincronizar dispositivo push:', error);
      return false;
    }
    return true;
  };

  const checkExistingSubscription = async () => {
    if (!user?.id) {
      setIsSubscribed(false);
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setIsSubscribed(Boolean(sub));
      // Browser subscription can outlive the database row (e.g. after account/session changes).
      if (sub) await persistPushSubscription(sub, user);
    } catch (err) {
      console.warn('Aviso ao verificar subscrição push:', err);
    }
  };

  const enablePushNotifications = async (): Promise<boolean> => {
    unlockNotificationAudio();
    if (!user?.id) {
      emitPushToast('Inicia sessão para associar as notificações push à tua conta.', 'info');
      return false;
    }
    if (!vapidKey) {
      emitPushToast('Notificações push indisponíveis neste momento.', 'info');
      return false;
    }

    if (!isSupported) {
      emitPushToast('O teu navegador ou dispositivo não suporta notificações Web Push. As notificações internas da KONECTA continuarão a funcionar.', 'info');
      return false;
    }

    setLoading(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);

      if (result === 'granted') {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();

        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey)
          });
        }

        if (sub && user) {
          const saved = await persistPushSubscription(sub, user);
          if (!saved) {
            emitPushToast('Não foi possível associar este dispositivo à tua conta. Tenta novamente.', 'error');
            return false;
          }

          setIsSubscribed(true);
          return true;
        }

        return false;
      } else {
        emitPushToast('Permissão de notificações recusada no navegador.', 'error');
        return false;
      }
    } catch (err: any) {
      console.error('Erro ao ativar notificações push:', err);
      emitPushToast(err?.message || 'Erro ao ativar subscrição Web Push.', 'error');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const disablePushNotifications = async (): Promise<boolean> => {
    setLoading(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          if (user) {
            const deviceToken = JSON.stringify(sub);
            await supabase.from('push_devices').update({
              enabled: false,
              last_seen_at: new Date().toISOString()
            }).match({ user_id: user.id, device_token: deviceToken });
          }

          await sub.unsubscribe();
        }
      }

      setIsSubscribed(false);
      return true;
    } catch (err: any) {
      console.error('Erro ao desativar notificações push:', err);
      return false;
    } finally {
      setLoading(false);
    }
  };

  return {
    isSupported,
    permission,
    isSubscribed,
    loading,
    enablePushNotifications,
    disablePushNotifications,
    isPushAvailable: Boolean(vapidKey)
  };
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
