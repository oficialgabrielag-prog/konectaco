import { getCanonicalShareUrl } from './share';

export interface ShareContentPayload {
  title?: string;
  text?: string;
  url?: string;
}

export async function shareContent(
  payload: ShareContentPayload
): Promise<{ shared: boolean; method: 'web_share' | 'clipboard' | 'unsupported' }> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { shared: false, method: 'unsupported' };
  }

  const shareUrl = payload.url || getCanonicalShareUrl();
  const shareText = payload.text || payload.title || '';

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title || 'KONECTA Angola',
        text: shareText,
        url: shareUrl
      });
      return { shared: true, method: 'web_share' };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { shared: false, method: 'web_share' };
      }
    }
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(shareUrl);
      return { shared: true, method: 'clipboard' };
    } catch {
      return { shared: false, method: 'unsupported' };
    }
  }

  return { shared: false, method: 'unsupported' };
}

export function triggerHaptic(pattern: number | number[] = 12): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

export async function requestMediaStreamSafe(
  constraints: MediaStreamConstraints = { video: true, audio: false }
): Promise<{ stream: MediaStream | null; error?: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      error: 'A câmara ou microfone não estão disponíveis neste dispositivo ou navegador.'
    };
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    return { stream };
  } catch (err: any) {
    const name = err?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        error: 'Permissão de acesso à câmara/microfone recusada. Ativa a permissão nas definições do navegador.'
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return {
        stream: null,
        error: 'Nenhuma câmara ou microfone foi encontrado neste dispositivo.'
      };
    }
    return {
      stream: null,
      error: err?.message || 'Não foi possível aceder à câmara/microfone.'
    };
  }
}
