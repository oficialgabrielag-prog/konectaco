/**
 * Helper utility for Web Share API with clipboard fallback and official platform link resolver
 */
export const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-6uqmefsdmczmfnw4nfbhmc-305525935745.europe-west2.run.app';

export const isPublicAppOrigin = (url?: string | null): boolean => {
  if (typeof url !== 'string') return false;
  const clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) return false;
  return (
    !clean.includes('localhost') &&
    !clean.includes('127.0.0.1') &&
    !clean.includes('ais-dev-') &&
    !clean.includes('verify.didit.me')
  );
};

let resolvedOfficialAppUrl: string | null = null;

export const setResolvedPublicAppUrl = (url?: string | null): void => {
  if (isPublicAppOrigin(url)) {
    const clean = String(url).trim().replace(/\/+$/, '');
    if (resolvedOfficialAppUrl !== clean) {
      resolvedOfficialAppUrl = clean;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-platform-link-updated', { detail: clean }));
      }
    }
  }
};

export const getPublicAppUrl = (): string => {
  if (resolvedOfficialAppUrl) {
    return resolvedOfficialAppUrl;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    if (isPublicAppOrigin(origin)) {
      return origin;
    }
  }
  return DEFAULT_PUBLIC_APP_URL;
};

export const getCanonicalShareUrl = (pathOverride?: string): string => {
  const base = getPublicAppUrl();
  if (typeof pathOverride === 'string' && pathOverride.trim()) {
    const cleanPath = pathOverride.trim();
    if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
    return `${base}${cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`}`;
  }
  if (typeof window !== 'undefined' && window.location) {
    const pathname = window.location.pathname || '/';
    const search = window.location.search || '';
    return pathname === '/' && !search ? base : `${base}${pathname}${search}`;
  }
  return base;
};

export interface ShareOptions {
  title: string;
  text?: string;
  url?: string;
}

export const shareContent = async (
  options: ShareOptions
): Promise<{ shared: boolean; copied: boolean; message: string }> => {
  const shareUrl = options.url || getCanonicalShareUrl();
  const shareData = {
    title: options.title || 'KONECTA Angola',
    text: options.text || 'Confira no KONECTA — Plataforma Colaborativa de Inovação em Angola',
    url: shareUrl
  };

  if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
    try {
      await navigator.share(shareData);
      return { shared: true, copied: false, message: 'Conteúdo partilhado com sucesso!' };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { shared: false, copied: false, message: 'Partilha cancelada.' };
      }
    }
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      return { shared: false, copied: true, message: 'Link copiado para a área de transferência!' };
    }
  } catch (err: any) {
    console.warn('Erro ao copiar para clipboard:', err);
  }

  return { shared: false, copied: false, message: 'Não foi possível partilhar o link.' };
};
