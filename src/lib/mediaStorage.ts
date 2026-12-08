import { supabase } from './supabaseClient';

export interface StorageProviderStatus {
  r2Configured: boolean;
  r2Bucket: string;
  r2PublicBaseConfigured: boolean;
  r2PublicBaseUrl?: string | null;
  workerConfigured: boolean;
  workerUrl?: string | null;
  cloudinaryCloudName: string;
  confirmedFromServer?: boolean;
}

const DEFAULT_STORAGE_STATUS: StorageProviderStatus = {
  r2Configured: false,
  r2Bucket: 'konecta-media',
  r2PublicBaseConfigured: false,
  r2PublicBaseUrl: null,
  workerConfigured: false,
  workerUrl: null,
  cloudinaryCloudName: 'qe3ptsoj',
  confirmedFromServer: false,
};

let cachedStatus: { value: StorageProviderStatus; fetchedAt: number } | null = null;
const STATUS_CACHE_TTL_MS = 60_000;

function isRealWorkerEndpoint(rawWorkerUrl?: string | null, publicBaseUrl?: string | null): boolean {
  const clean = String(rawWorkerUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return false;
  if (publicBaseUrl && clean.toLowerCase() === String(publicBaseUrl).trim().replace(/\/+$/, '').toLowerCase()) {
    return false;
  }
  try {
    const host = new URL(clean).hostname.toLowerCase();
    return !host.endsWith('.r2.dev') && !host.endsWith('.r2.cloudflarestorage.com');
  } catch {
    return false;
  }
}

export async function getStorageProviderStatus(forceRefresh = false): Promise<StorageProviderStatus> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return DEFAULT_STORAGE_STATUS;
  }
  const now = Date.now();
  if (!forceRefresh && cachedStatus && now - cachedStatus.fetchedAt < STATUS_CACHE_TTL_MS) {
    return cachedStatus.value;
  }

  // Check for client-side environment overrides if present
  const envWorkerUrl = (import.meta as any).env?.VITE_R2_WORKER_URL;
  const envPublicBase = (import.meta as any).env?.VITE_R2_PUBLIC_BASE_URL;
  if (envWorkerUrl && isRealWorkerEndpoint(envWorkerUrl, envPublicBase)) {
    const statusFromEnv: StorageProviderStatus = {
      r2Configured: true,
      r2Bucket: 'konecta-media',
      r2PublicBaseConfigured: Boolean(envPublicBase),
      r2PublicBaseUrl: envPublicBase || null,
      workerConfigured: true,
      workerUrl: envWorkerUrl,
      cloudinaryCloudName: 'qe3ptsoj',
      confirmedFromServer: true,
    };
    cachedStatus = { value: statusFromEnv, fetchedAt: Date.now() };
    return statusFromEnv;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 3500) : null;
    try {
      const resp = await fetch('/api/storage/status', {
        method: 'GET',
        signal: controller?.signal,
      });
      // On static SPA hosts (like Netlify), unknown routes return 200 with text/html (index.html)
      const contentType = resp.headers.get('content-type') || '';
      if (resp.ok && contentType.includes('application/json')) {
        const json = await resp.json();
        const r2PublicBaseUrl = json?.r2PublicBaseUrl ? String(json.r2PublicBaseUrl) : null;
        const rawWorkerUrl = json?.workerUrl ? String(json.workerUrl) : null;
        const hasRealWorker = Boolean(json?.workerConfigured && isRealWorkerEndpoint(rawWorkerUrl, r2PublicBaseUrl));
        const normalized: StorageProviderStatus = {
          r2Configured: Boolean(json?.r2Configured ?? json?.configured),
          r2Bucket: String(json?.r2Bucket || json?.bucketName || 'konecta-media'),
          r2PublicBaseConfigured: Boolean(json?.r2PublicBaseConfigured ?? json?.publicBaseConfigured),
          r2PublicBaseUrl,
          workerConfigured: hasRealWorker,
          workerUrl: hasRealWorker ? rawWorkerUrl : null,
          cloudinaryCloudName: String(json?.cloudinaryCloudName || json?.legacyCloudinaryCloudName || 'qe3ptsoj'),
          confirmedFromServer: true,
        };
        cachedStatus = { value: normalized, fetchedAt: Date.now() };
        return normalized;
      } else {
        // Not a JSON API endpoint (e.g. Netlify static SPA index.html), don't retry
        break;
      }
    } catch {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 200));
      }
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  }

  // Keep last confirmed status on transient refresh failures rather than silently disabling R2
  if (cachedStatus?.value) {
    return cachedStatus.value;
  }
  return DEFAULT_STORAGE_STATUS;
}

export function isAllowedKonectaMediaUrl(
  rawUrl: unknown,
  options?: { r2PublicBaseUrl?: string | null; workerUrl?: string | null }
): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  let candidate = rawUrl.trim();
  if (!candidate || candidate.length > 2000) return false;

  if (candidate.startsWith('http://res.cloudinary.com/')) {
    candidate = candidate.replace('http://res.cloudinary.com/', 'https://res.cloudinary.com/');
  }

  // Same-origin proxied R2 path
  if (candidate.startsWith('/api/storage/r2/media/konecta/')) {
    return !candidate.includes('..');
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:' && host === 'res.cloudinary.com') return true;
    if (parsed.protocol === 'https:' && (host.endsWith('.r2.dev') || host.endsWith('.r2.cloudflarestorage.com'))) {
      return true;
    }

    const customBases = [
      options?.r2PublicBaseUrl,
      options?.workerUrl,
      cachedStatus?.value?.r2PublicBaseUrl,
      cachedStatus?.value?.workerUrl,
    ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

    for (const base of customBases) {
      try {
        const baseParsed = new URL(base);
        if (parsed.protocol === baseParsed.protocol && host === baseParsed.hostname.toLowerCase()) {
          return true;
        }
      } catch {}
    }

    if (parsed.pathname.startsWith('/api/storage/r2/media/konecta/')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isR2MediaUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.includes('res.cloudinary.com')) return false;
  if (trimmed.startsWith('/api/storage/r2/media/')) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith('.r2.dev') || host.endsWith('.r2.cloudflarestorage.com')) return true;
    const customBases = [
      cachedStatus?.value?.r2PublicBaseUrl,
      cachedStatus?.value?.workerUrl,
    ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    for (const base of customBases) {
      try {
        if (new URL(base).hostname.toLowerCase() === host) return true;
      } catch {}
    }
    return parsed.pathname.includes('/konecta/');
  } catch {
    return false;
  }
}

function xhrRawUploadOnce(params: {
  method: 'PUT' | 'POST';
  url: string;
  body: File;
  headers: Record<string, string>;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let lastProgressAt = Date.now();
    let stallTimer: number | null = null;

    const cleanup = () => {
      if (stallTimer !== null) {
        window.clearInterval(stallTimer);
        stallTimer = null;
      }
      if (params.signal) {
        params.signal.removeEventListener('abort', onAbort);
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try { xhr.abort(); } catch {}
      reject(new DOMException('Envio cancelado.', 'AbortError'));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException('Envio cancelado.', 'AbortError'));
        return;
      }
      params.signal.addEventListener('abort', onAbort, { once: true });
    }

    // Inactivity watchdog: tolerates slow networks as long as bytes keep moving, aborts after 45s stalled
    stallTimer = window.setInterval(() => {
      if (!settled && Date.now() - lastProgressAt > 45_000) {
        settled = true;
        cleanup();
        try { xhr.abort(); } catch {}
        const err: any = new Error('Ligação interrompida ou muito lenta durante o envio.');
        err.network = true;
        reject(err);
      }
    }, 5_000);

    xhr.open(params.method, params.url);
    Object.entries(params.headers).forEach(([k, v]) => {
      xhr.setRequestHeader(k, v);
    });

    xhr.upload.onprogress = (event) => {
      lastProgressAt = Date.now();
      if (event.lengthComputable && event.total > 0 && params.onProgress) {
        params.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ status: xhr.status, responseText: xhr.responseText || '' });
    };
    xhr.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const err: any = new Error('Falha de rede durante o envio.');
      err.network = true;
      reject(err);
    };
    xhr.ontimeout = xhr.onerror;

    xhr.send(params.body);
  });
}

async function xhrRawUploadWithRetry(params: {
  method: 'PUT' | 'POST';
  url: string;
  body: File;
  headers: Record<string, string>;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  maxAttempts?: number;
}): Promise<{ status: number; responseText: string }> {
  const maxAttempts = Math.max(1, params.maxAttempts ?? 2);
  let lastErr: any = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (params.signal?.aborted) {
      throw new DOMException('Envio cancelado.', 'AbortError');
    }
    try {
      const res = await xhrRawUploadOnce(params);
      if (res.status >= 200 && res.status < 300) {
        return res;
      }
      // Retry only on transient server/gateway errors
      if (res.status >= 500 && attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err: any) {
      lastErr = err;
      if (err?.name === 'AbortError') throw err;
      if (attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Falha de rede durante o envio.');
}

export async function uploadFileToR2ViaServer(params: {
  file: File;
  kind: string;
  resourceType: 'image' | 'video' | 'audio';
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<{
  secure_url: string;
  public_id: string;
  storageKey: string;
  resource_type: string;
  format?: string;
  bytes: number;
  storageProvider: 'r2';
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (!accessToken) {
    throw new Error('Sessão necessária para enviar ficheiros para o Cloudflare R2.');
  }

  let highestProgress = 1;
  const emitMonotonicProgress = (pct: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(pct)));
    if (clamped > highestProgress) {
      highestProgress = clamped;
      params.onProgress?.(highestProgress);
    }
  };

  const contentType = params.file.type || 'application/octet-stream';
  const status = await getStorageProviderStatus();

  // 1. If a dedicated Cloudflare Worker URL is confirmed active, authorize & upload directly to Worker -> R2
  if (status.workerConfigured && status.workerUrl && isRealWorkerEndpoint(status.workerUrl, status.r2PublicBaseUrl)) {
    try {
      const authResp = await fetch(`${status.workerUrl.replace(/\/+$/, '')}/upload/authorize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          kind: params.kind,
          filename: params.file.name,
          contentType,
          sizeBytes: params.file.size,
        }),
        signal: params.signal,
      });

      if (authResp.status === 401 || authResp.status === 403 || authResp.status === 400) {
        const errJson = await authResp.json().catch(() => null);
        throw new Error(errJson?.error || `Envio recusado pelo Worker (${authResp.status}).`);
      }

      if (authResp.ok) {
        const ticketData = await authResp.json();
        if (ticketData?.uploadUrl && ticketData?.objectKey && ticketData?.publicUrl) {
          const putRes = await xhrRawUploadWithRetry({
            method: 'PUT',
            url: ticketData.uploadUrl,
            body: params.file,
            headers: {
              'Content-Type': contentType,
            },
            onProgress: emitMonotonicProgress,
            signal: params.signal,
            maxAttempts: 2,
          });
          if (putRes.status >= 200 && putRes.status < 300) {
            emitMonotonicProgress(100);
            const extMatch = /\.([a-z0-9]+)$/i.exec(ticketData.objectKey);
            return {
              secure_url: ticketData.publicUrl,
              public_id: ticketData.objectKey,
              storageKey: ticketData.objectKey,
              resource_type: params.resourceType,
              format: extMatch ? extMatch[1].toLowerCase() : undefined,
              bytes: params.file.size,
              storageProvider: 'r2',
            };
          }
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      if (/recusado|inválid|expirad|não permitido|excede/i.test(err?.message || '')) {
        throw err;
      }
    }
  }

  // 2. Request SigV4 presigned URL from KONECTA backend -> direct PUT to R2
  try {
    const presignResp = await fetch('/api/storage/r2/presign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        kind: params.kind,
        filename: params.file.name,
        contentType,
        sizeBytes: params.file.size,
      }),
      signal: params.signal,
    });

    if (presignResp.status === 400 || presignResp.status === 401 || presignResp.status === 403) {
      const errJson = await presignResp.json().catch(() => null);
      throw new Error(errJson?.error || `Autorização de envio recusada (${presignResp.status}).`);
    }

    if (presignResp.ok) {
      const presign = await presignResp.json();
      if (presign?.uploadUrl && presign?.publicUrl && presign?.objectKey) {
        try {
          const putRes = await xhrRawUploadWithRetry({
            method: 'PUT',
            url: presign.uploadUrl,
            body: params.file,
            headers: {
              'Content-Type': contentType,
              ...(presign.headers || {}),
            },
            onProgress: emitMonotonicProgress,
            signal: params.signal,
            maxAttempts: 2,
          });
          if (putRes.status >= 200 && putRes.status < 300) {
            const verifyResp = await fetch('/api/storage/r2/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify({ objectKey: presign.objectKey }),
              signal: params.signal,
            }).catch(() => null);

            if (verifyResp && verifyResp.ok) {
              const verifyJson = await verifyResp.json().catch(() => null);
              if (verifyJson && verifyJson.exists === false) {
                throw new Error('O ficheiro não foi confirmado no Cloudflare R2.');
              }
            }

            emitMonotonicProgress(100);
            const extMatch = /\.([a-z0-9]+)$/i.exec(presign.objectKey);
            return {
              secure_url: presign.publicUrl,
              public_id: presign.objectKey,
              storageKey: presign.objectKey,
              resource_type: params.resourceType,
              format: extMatch ? extMatch[1].toLowerCase() : undefined,
              bytes: params.file.size,
              storageProvider: 'r2',
            };
          }
        } catch (err: any) {
          if (err?.name === 'AbortError') throw err;
          // Direct PUT blocked or failed -> fall through to authenticated server proxy
        }
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    if (/recusad|inválid|exced|não permitido|Sessão/i.test(err?.message || '')) {
      throw err;
    }
  }

  // 3. Authenticated backend upload proxy -> R2 (works regardless of browser R2 CORS settings)
  const proxyRes = await xhrRawUploadWithRetry({
    method: 'POST',
    url: `/api/storage/r2/upload?kind=${encodeURIComponent(params.kind)}&filename=${encodeURIComponent(params.file.name)}`,
    body: params.file,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': contentType,
      'x-konecta-kind': params.kind,
      'x-konecta-filename': encodeURIComponent(params.file.name),
    },
    onProgress: emitMonotonicProgress,
    signal: params.signal,
    maxAttempts: 2,
  });

  let parsed: any = null;
  try {
    parsed = JSON.parse(proxyRes.responseText);
  } catch {}

  if (proxyRes.status < 200 || proxyRes.status >= 300 || !parsed?.secure_url) {
    throw new Error(parsed?.error || `Falha no envio para Cloudflare R2 (${proxyRes.status}).`);
  }

  emitMonotonicProgress(100);
  const key = String(parsed.public_id || parsed.objectKey);
  return {
    secure_url: parsed.secure_url,
    public_id: key,
    storageKey: key,
    resource_type: params.resourceType,
    format: parsed.format,
    bytes: parsed.bytes || params.file.size,
    storageProvider: 'r2',
  };
}

export function resolveR2ProxyFallbackUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/storage/r2/media/')) return trimmed;
  if (trimmed.includes('/konecta/')) {
    const idx = trimmed.indexOf('/konecta/');
    if (idx !== -1) {
      return `/api/storage/r2/media${trimmed.substring(idx)}`;
    }
  }
  return null;
}

export function resolvePublicMediaUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  let trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('http://res.cloudinary.com/')) {
    trimmed = trimmed.replace('http://res.cloudinary.com/', 'https://res.cloudinary.com/');
  }

  if (trimmed.startsWith('/api/storage/r2/media/')) {
    const objectKey = trimmed.replace(/^\/api\/storage\/r2\/media\//, '').replace(/^\/+/, '');
    const envPublicBase =
      typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_R2_PUBLIC_BASE_URL : null;
    const rawBase = envPublicBase || cachedStatus?.value?.r2PublicBaseUrl || null;
    if (rawBase && typeof rawBase === 'string' && rawBase.trim()) {
      const cleanBase = rawBase.trim().replace(/\/+$/, '');
      if (/^https?:\/\//i.test(cleanBase)) {
        return `${cleanBase}/${objectKey}`;
      }
    }
  }

  return trimmed;
}

