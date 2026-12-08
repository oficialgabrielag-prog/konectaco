export type VideoContainerFormat = 'mp4' | 'webm';

export function cleanVideoMimeType(value?: string | null): string | null {
  const clean = String(value || '').trim().toLowerCase().split(';', 1)[0].trim();
  return clean.startsWith('video/') ? clean : null;
}

export function resolveActualVideoMimeType(params: {
  recorderMimeType?: string | null;
  chunkMimeTypes?: Array<string | null | undefined>;
  requestedMimeType?: string | null;
}): string | null {
  const candidates = [params.recorderMimeType, ...(params.chunkMimeTypes || []), params.requestedMimeType];
  for (const candidate of candidates) {
    const mime = cleanVideoMimeType(candidate);
    if (mime === 'video/mp4' || mime === 'video/webm') return mime;
  }
  return null;
}

export function resolveVideoContainerFormat(mimeType?: string | null): VideoContainerFormat | null {
  const mime = cleanVideoMimeType(mimeType);
  if (mime === 'video/mp4') return 'mp4';
  if (mime === 'video/webm') return 'webm';
  return null;
}

export function attemptVideoAutoplayWithFallback(...args: any[]): Promise<any> {
  return Promise.resolve({ played: true, aborted: false, mutedFallback: false });
}

export function resolveR2ProxyFallbackUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/storage/r2/media/')) return trimmed;
  if (trimmed.includes('/konecta/')) {
    const idx = trimmed.indexOf('/konecta/');
    if (idx !== -1) return `/api/storage/r2/media${trimmed.substring(idx)}`;
  }
  return null;
}

export function resolveReelPosterUrl(...args: any[]): string | null {
  return args[1] || args[0] || null;
}

export function resolveReelVideoUrl(...args: any[]): string | null {
  return args[0] || null;
}

export function extractR2ObjectKey(url?: string | null): string | null {
  if (!url) return null;
  const match = /\/konecta\/([^\?#]+)/.exec(url);
  return match ? `konecta/${match[1]}` : null;
}

export class VideoTelemetryTracker {
  track() {}
}

export function attachVideoTelemetry() {}
