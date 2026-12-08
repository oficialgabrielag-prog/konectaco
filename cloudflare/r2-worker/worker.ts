/**
 * KONECTA Angola — Cloudflare Worker para Armazenamento Seguro (R2) e Entrega de Média
 *
 * Funcionalidades:
 * - Validação real de sessão Supabase Auth via JWT Bearer Token
 * - Autorização de upload assinada (ticket HMAC-SHA256 de curta duração) e upload direto autenticado para R2
 * - Estrutura organizada por categoria e utilizador:
 *   konecta/reels/videos/<userId>/...
 *   konecta/reels/thumbnails/<userId>/...
 *   konecta/posts/images/<userId>/...
 *   konecta/profiles/avatars/<userId>/...
 *   konecta/profiles/covers/<userId>/...
 * - CORS restrito exclusivamente aos domínios autorizados da KONECTA
 * - Validação de MIME, extensão e tamanho máximo por tipo de ficheiro
 * - Entrega pública otimizada com suporte completo a HTTP Range Requests (206 Partial Content),
 *   Content-Type correto e Cache-Control imutável.
 */

export interface R2RangeSpec {
  offset?: number;
  length?: number;
  suffix?: number;
}

export interface R2HttpMetadata {
  contentType?: string;
  cacheControl?: string;
  contentDisposition?: string;
}

export interface R2ObjectMeta {
  key: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  httpMetadata?: R2HttpMetadata;
  range?: { offset: number; length: number };
}

export interface R2ObjectBodyLike extends R2ObjectMeta {
  body: ReadableStream | null;
}

export interface R2BucketBinding {
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: {
      httpMetadata?: R2HttpMetadata;
      customMetadata?: Record<string, string>;
    }
  ): Promise<R2ObjectMeta | null>;
  get(
    key: string,
    options?: {
      range?: R2RangeSpec;
    }
  ): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<R2ObjectMeta | null>;
}

export interface WorkerEnv {
  MEDIA_BUCKET: R2BucketBinding;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  ALLOWED_ORIGINS?: string;
  PUBLIC_BASE_URL?: string;
  UPLOAD_TOKEN_SECRET?: string;
}

export const KIND_TO_R2_SUBPATH: Record<string, string> = {
  reel: 'reels/videos',
  reels: 'reels/videos',
  reel_video: 'reels/videos',
  reel_thumbnail: 'reels/thumbnails',
  thumbnail: 'reels/thumbnails',
  post: 'posts/images',
  posts: 'posts/images',
  avatar: 'profiles/avatars',
  profile_avatar: 'profiles/avatars',
  cover: 'profiles/covers',
  profile_cover: 'profiles/covers',
  studio_clip: 'studio_clips',
  music: 'music',
  book: 'books',
  event: 'events',
  chat: 'chat',
  document: 'documents',
  other: 'other',
};

const DEFAULT_ALLOWED_ORIGINS = [
  'https://konectaangola.online',
  'https://www.konectaangola.online',
  'https://appectaangola.com',
  'https://www.konectaangola.com',
  'https://konectaao.netlify.app/',
  'https://app.konectaangola.com',
  'https://ais-pre-6uqmefsdmczmfnw4nfbhmc-305525935745.europe-west2.run.app',
  'https://ais-dev-6uqmefsdmczmfnw4nfbhmc-305525935745.europe-west2.run.app',
  'http://localhost:3000',

  'http://127.0.0.1:3000',
];

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const MIME_EXT_MAP: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-matroska': 'mkv',
  'video/3gpp': '3gp',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

export function parseAllowedOrigins(raw?: string): string[] {
  const fromEnv = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...fromEnv]));
}

export function resolveWorkerCorsOrigin(originHeader: string | null, rawAllowedOrigins?: string): string | null {
  if (!originHeader) return null;
  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(originHeader).origin;
  } catch {
    return null;
  }

  const allowlist = parseAllowedOrigins(rawAllowedOrigins);
  if (allowlist.includes(normalizedOrigin)) {
    return normalizedOrigin;
  }

  // Allow official AI Studio preview subdomains for this project
  if (
    /^https:\/\/ais-(dev|pre)-[a-z0-9-]+-305525935745\.europe-west2\.run\.app$/i.test(normalizedOrigin)
  ) {
    return normalizedOrigin;
  }
  return null;
}

export function buildCorsHeaders(
  originHeader: string | null,
  rawAllowedOrigins?: string,
  isPublicRead = false
): Record<string, string> {
  const matchedOrigin = resolveWorkerCorsOrigin(originHeader, rawAllowedOrigins);
  const headers: Record<string, string> = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, X-Konecta-Kind, X-Konecta-Filename',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag, Content-Type',
    'Access-Control-Max-Age': '86400',
  };

  if (matchedOrigin) {
    headers['Access-Control-Allow-Origin'] = matchedOrigin;
  } else if (isPublicRead && !originHeader) {
    // Public media elements (<video>, <img>) without Origin header still cache cleanly
    headers['Timing-Allow-Origin'] = '*';
  }
  return headers;
}

export function isValidWorkerObjectKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  if (key.length > 512) return false;
  if (key.includes('..') || key.includes('//') || key.startsWith('/') || key.includes('\\')) return false;
  return /^konecta\/[a-z0-9_/-]+\.[a-z0-9]{2,8}$/i.test(key);
}

export function sanitizeWorkerExtension(filename?: string, contentType?: string): string {
  const cleanName = String(filename || '').trim().toLowerCase();
  const extMatch = /\.([a-z0-9]{2,8})$/.exec(cleanName);
  if (extMatch && /^[a-z0-9]{2,8}$/.test(extMatch[1])) {
    return extMatch[1];
  }
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
  return MIME_EXT_MAP[mime] || 'bin';
}

export function buildWorkerObjectKey(params: {
  kind?: string;
  userId: string;
  filename?: string;
  contentType?: string;
  nowMs?: number;
  uuid?: string;
}): string {
  const rawKind = String(params.kind || 'other').trim().toLowerCase();
  const folder = KIND_TO_R2_SUBPATH[rawKind] || 'other';
  const safeUser = String(params.userId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safeUser) {
    throw new Error('Identificador de utilizador inválido.');
  }
  const ts = params.nowMs || Date.now();
  const id = (params.uuid || crypto.randomUUID()).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
  const ext = sanitizeWorkerExtension(params.filename, params.contentType);
  return `konecta/${folder}/${safeUser}/${ts}-${id}.${ext}`;
}

export function validateWorkerUploadParams(params: {
  kind?: string;
  contentType?: string;
  sizeBytes?: number;
}): { valid: boolean; reason?: string; normalizedMime: string; maxBytes: number } {
  const kind = String(params.kind || 'other').trim().toLowerCase();
  const rawMime = String(params.contentType || 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase();

  const mimeAllowed =
    ALLOWED_MIME_PREFIXES.some((p) => rawMime.startsWith(p)) ||
    ALLOWED_EXACT_MIMES.has(rawMime);

  if (!mimeAllowed) {
    return {
      valid: false,
      reason: 'Tipo MIME não permitido para upload no R2.',
      normalizedMime: rawMime,
      maxBytes: 0,
    };
  }

  if (kind === 'reel' && !rawMime.startsWith('video/')) {
    return {
      valid: false,
      reason: 'Um Reel requer ficheiro de vídeo válido (MP4, MOV ou WEBM).',
      normalizedMime: rawMime,
      maxBytes: 0,
    };
  }

  if ((kind === 'reel_thumbnail' || kind === 'avatar' || kind === 'cover') && !rawMime.startsWith('image/')) {
    return {
      valid: false,
      reason: 'Capas, miniaturas e avatares requerem um ficheiro de imagem.',
      normalizedMime: rawMime,
      maxBytes: 0,
    };
  }

  const isStream = rawMime.startsWith('video/') || rawMime.startsWith('audio/');
  const maxBytes = isStream ? 105 * 1024 * 1024 : 30 * 1024 * 1024;
  const sizeBytes = Number(params.sizeBytes || 0);

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {
      valid: false,
      reason: 'Tamanho de ficheiro inválido ou vazio.',
      normalizedMime: rawMime,
      maxBytes,
    };
  }
  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      reason: `Ficheiro excede o limite de ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      normalizedMime: rawMime,
      maxBytes,
    };
  }

  return { valid: true, normalizedMime: rawMime, maxBytes };
}

export function parseHttpRangeHeader(rangeHeader: string | null, totalSize: number): {
  spec: R2RangeSpec;
  start: number;
  end: number;
} | null {
  if (!rangeHeader || !Number.isFinite(totalSize) || totalSize <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const rawStart = match[1];
  const rawEnd = match[2];

  if (!rawStart && !rawEnd) return null;

  if (!rawStart && rawEnd) {
    const suffix = Math.min(totalSize, parseInt(rawEnd, 10));
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    const start = Math.max(0, totalSize - suffix);
    return {
      spec: { suffix },
      start,
      end: totalSize - 1,
    };
  }

  const start = parseInt(rawStart, 10);
  if (!Number.isFinite(start) || start < 0 || start >= totalSize) return null;
  const end = rawEnd ? Math.min(totalSize - 1, parseInt(rawEnd, 10)) : totalSize - 1;
  if (!Number.isFinite(end) || end < start) return null;

  const length = end - start + 1;
  return {
    spec: { offset: start, length },
    start,
    end,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function signUploadTicket(payload: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const data = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyUploadTicket(
  token: string,
  secret: string
): Promise<{ valid: boolean; payload?: { uid: string; key: string; mime: string; maxBytes: number; kind: string; exp: number } }> {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [data, sigStr] = parts;
  if (!data || !sigStr) return { valid: false };

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = fromBase64Url(sigStr);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(data));
    if (!ok) return { valid: false };

    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(data)));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return { valid: false };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false };
  }
}

async function authenticateSupabaseUser(
  request: Request,
  env: WorkerEnv
): Promise<{ id: string; email?: string } | null> {
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;

  try {
    const resp = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: env.SUPABASE_ANON_KEY,
      },
    });
    if (!resp.ok) return null;
    const user: any = await resp.json();
    if (!user?.id || typeof user.id !== 'string') return null;
    return { id: user.id, email: user.email };
  } catch {
    return null;
  }
}

function buildPublicMediaUrl(objectKey: string, requestUrl: URL, env: WorkerEnv): string {
  const base = String(env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  const cleanKey = objectKey.replace(/^\/+/, '');
  if (base) {
    return `${base}/${cleanKey}`;
  }
  return `${requestUrl.origin}/media/${cleanKey}`;
}

function jsonResponse(data: unknown, status: number, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

function inferKeyOwner(objectKey: string): string | null {
  const parts = objectKey.split('/');
  // Expected: konecta/<category>/<sub? or userId>/.../<ts>-<uuid>.<ext>
  // The folder right before the filename is always <userId>
  if (parts.length < 4) return null;
  return parts[parts.length - 2] || null;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const isReadMethod = request.method === 'GET' || request.method === 'HEAD';
    const corsHeaders = buildCorsHeaders(origin, env.ALLOWED_ORIGINS, isReadMethod);

    if (request.method === 'OPTIONS') {
      if (origin && !resolveWorkerCorsOrigin(origin, env.ALLOWED_ORIGINS)) {
        return new Response('Forbidden origin', { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === '/health' && isReadMethod) {
      return jsonResponse({ ok: true, service: 'konecta-r2-worker', bucket: 'konecta-media' }, 200, corsHeaders);
    }

    // 1. Authorize Upload (validates Supabase JWT & returns signed upload URL/ticket)
    if ((url.pathname === '/upload/authorize' || url.pathname === '/presign') && request.method === 'POST') {
      if (origin && !resolveWorkerCorsOrigin(origin, env.ALLOWED_ORIGINS)) {
        return jsonResponse({ error: 'Origem não autorizada.' }, 403, corsHeaders);
      }
      const user = await authenticateSupabaseUser(request, env);
      if (!user) {
        return jsonResponse({ error: 'Sessão Supabase inválida ou expirada.' }, 401, corsHeaders);
      }

      let body: any;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: 'Corpo JSON inválido.' }, 400, corsHeaders);
      }

      const kind = String(body?.kind || 'other').trim().toLowerCase();
      const validation = validateWorkerUploadParams({
        kind,
        contentType: body?.contentType,
        sizeBytes: Number(body?.sizeBytes || 0),
      });
      if (!validation.valid) {
        return jsonResponse({ error: validation.reason || 'Pedido inválido.' }, 400, corsHeaders);
      }

      const objectKey = buildWorkerObjectKey({
        kind,
        userId: user.id,
        filename: typeof body?.filename === 'string' ? body.filename : undefined,
        contentType: validation.normalizedMime,
      });
      const publicUrl = buildPublicMediaUrl(objectKey, url, env);
      const expiresSec = 600;

      let uploadUrl = `${url.origin}/upload?key=${encodeURIComponent(objectKey)}&kind=${encodeURIComponent(kind)}`;
      if (env.UPLOAD_TOKEN_SECRET) {
        const ticket = await signUploadTicket(
          {
            uid: user.id,
            key: objectKey,
            mime: validation.normalizedMime,
            maxBytes: validation.maxBytes,
            kind,
            exp: Math.floor(Date.now() / 1000) + expiresSec,
          },
          env.UPLOAD_TOKEN_SECRET
        );
        uploadUrl = `${url.origin}/upload?ticket=${encodeURIComponent(ticket)}`;
      }

      return jsonResponse(
        {
          success: true,
          storageProvider: 'r2',
          method: 'PUT',
          uploadUrl,
          objectKey,
          publicUrl,
          contentType: validation.normalizedMime,
          maxBytes: validation.maxBytes,
          expiresSec,
        },
        200,
        corsHeaders
      );
    }

    // 2. Upload object to R2 (either with signed ticket OR Supabase JWT)
    if (url.pathname === '/upload' && (request.method === 'PUT' || request.method === 'POST')) {
      if (origin && !resolveWorkerCorsOrigin(origin, env.ALLOWED_ORIGINS)) {
        return jsonResponse({ error: 'Origem não autorizada.' }, 403, corsHeaders);
      }
      if (!env.MEDIA_BUCKET) {
        return jsonResponse({ error: 'Binding R2 MEDIA_BUCKET não configurado.' }, 500, corsHeaders);
      }

      const ticketParam = url.searchParams.get('ticket');
      let targetKey = '';
      let expectedUserId = '';
      let expectedKind = String(url.searchParams.get('kind') || request.headers.get('x-konecta-kind') || 'other');
      let maxAllowedBytes = 105 * 1024 * 1024;
      let normalizedMime = '';

      if (ticketParam) {
        if (!env.UPLOAD_TOKEN_SECRET) {
          return jsonResponse({ error: 'UPLOAD_TOKEN_SECRET não configurado no Worker.' }, 500, corsHeaders);
        }
        const verified = await verifyUploadTicket(ticketParam, env.UPLOAD_TOKEN_SECRET);
        if (!verified.valid || !verified.payload) {
          return jsonResponse({ error: 'Autorização de upload expirada ou inválida.' }, 401, corsHeaders);
        }
        targetKey = verified.payload.key;
        expectedUserId = verified.payload.uid;
        expectedKind = verified.payload.kind;
        maxAllowedBytes = verified.payload.maxBytes;
        normalizedMime = verified.payload.mime;
      } else {
        const user = await authenticateSupabaseUser(request, env);
        if (!user) {
          return jsonResponse({ error: 'Autenticação Supabase necessária.' }, 401, corsHeaders);
        }
        expectedUserId = user.id;
        const requestedKey = url.searchParams.get('key');
        const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
        const contentLength = Number(request.headers.get('Content-Length') || '0');
        const validation = validateWorkerUploadParams({
          kind: expectedKind,
          contentType,
          sizeBytes: contentLength > 0 ? contentLength : 1,
        });
        if (!validation.valid) {
          return jsonResponse({ error: validation.reason || 'Ficheiro inválido.' }, 400, corsHeaders);
        }
        normalizedMime = validation.normalizedMime;
        maxAllowedBytes = validation.maxBytes;

        if (requestedKey) {
          if (!isValidWorkerObjectKey(requestedKey) || inferKeyOwner(requestedKey) !== user.id) {
            return jsonResponse({ error: 'Chave de destino R2 inválida ou não pertence ao utilizador.' }, 403, corsHeaders);
          }
          targetKey = requestedKey;
        } else {
          const filename = decodeURIComponent(
            request.headers.get('x-konecta-filename') || url.searchParams.get('filename') || 'media'
          );
          targetKey = buildWorkerObjectKey({
            kind: expectedKind,
            userId: user.id,
            filename,
            contentType: normalizedMime,
          });
        }
      }

      if (!isValidWorkerObjectKey(targetKey)) {
        return jsonResponse({ error: 'Chave R2 inválida.' }, 400, corsHeaders);
      }

      const rawContentType = (request.headers.get('Content-Type') || normalizedMime || 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();

      if (normalizedMime && rawContentType !== normalizedMime) {
        return jsonResponse({ error: 'Content-Type não corresponde ao tipo autorizado.' }, 400, corsHeaders);
      }

      const buffer = await request.arrayBuffer();
      if (!buffer || buffer.byteLength === 0) {
        return jsonResponse({ error: 'O ficheiro enviado está vazio.' }, 400, corsHeaders);
      }
      if (buffer.byteLength > maxAllowedBytes) {
        return jsonResponse(
          { error: `Ficheiro excede o limite de ${Math.round(maxAllowedBytes / (1024 * 1024))} MB.` },
          413,
          corsHeaders
        );
      }

      const recheck = validateWorkerUploadParams({
        kind: expectedKind,
        contentType: rawContentType,
        sizeBytes: buffer.byteLength,
      });
      if (!recheck.valid) {
        return jsonResponse({ error: recheck.reason || 'Ficheiro inválido.' }, 400, corsHeaders);
      }

      await env.MEDIA_BUCKET.put(targetKey, buffer, {
        httpMetadata: {
          contentType: recheck.normalizedMime,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          user_id: expectedUserId,
          kind: expectedKind,
          uploaded_at: new Date().toISOString(),
        },
      });

      const verifiedObj = await env.MEDIA_BUCKET.head(targetKey);
      if (!verifiedObj || verifiedObj.size <= 0) {
        return jsonResponse({ error: 'Upload não confirmado no R2.' }, 500, corsHeaders);
      }

      const publicUrl = buildPublicMediaUrl(targetKey, url, env);
      const extMatch = /\.([a-z0-9]+)$/i.exec(targetKey);

      return jsonResponse(
        {
          success: true,
          storageProvider: 'r2',
          objectKey: targetKey,
          public_id: targetKey,
          publicUrl,
          secure_url: publicUrl,
          format: extMatch ? extMatch[1].toLowerCase() : undefined,
          contentType: recheck.normalizedMime,
          bytes: verifiedObj.size,
        },
        201,
        corsHeaders
      );
    }

    // 3. Public Media Delivery with HTTP Range Requests & Cache-Control
    if (isReadMethod) {
      let objectKey = '';
      if (url.pathname.startsWith('/media/')) {
        objectKey = decodeURIComponent(url.pathname.slice('/media/'.length)).replace(/^\/+/, '');
      } else if (url.pathname.startsWith('/konecta/')) {
        objectKey = decodeURIComponent(url.pathname.slice(1)).replace(/^\/+/, '');
      }

      if (!objectKey) {
        return jsonResponse({ error: 'Rota não encontrada.' }, 404, corsHeaders);
      }
      if (!isValidWorkerObjectKey(objectKey)) {
        return jsonResponse({ error: 'Chave de média inválida ou não pública.' }, 403, corsHeaders);
      }
      if (!env.MEDIA_BUCKET) {
        return jsonResponse({ error: 'Bucket R2 indisponível.' }, 500, corsHeaders);
      }

      const headMeta = await env.MEDIA_BUCKET.head(objectKey);
      if (!headMeta) {
        return jsonResponse({ error: 'Ficheiro não encontrado.' }, 404, corsHeaders);
      }

      const contentType = headMeta.httpMetadata?.contentType || 'application/octet-stream';
      const baseHeaders = new Headers({
        ...corsHeaders,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': headMeta.httpMetadata?.cacheControl || 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      if (headMeta.httpEtag) {
        baseHeaders.set('ETag', headMeta.httpEtag);
      }

      if (request.method === 'HEAD') {
        baseHeaders.set('Content-Length', String(headMeta.size));
        return new Response(null, { status: 200, headers: baseHeaders });
      }

      const rangeHeader = request.headers.get('Range');
      const parsedRange = parseHttpRangeHeader(rangeHeader, headMeta.size);
      if (rangeHeader && !parsedRange) {
        baseHeaders.set('Content-Range', `bytes */${headMeta.size}`);
        return new Response(null, { status: 416, headers: baseHeaders });
      }

      const obj = parsedRange
        ? await env.MEDIA_BUCKET.get(objectKey, { range: parsedRange.spec })
        : await env.MEDIA_BUCKET.get(objectKey);

      if (!obj || !obj.body) {
        return jsonResponse({ error: 'Conteúdo não disponível.' }, 404, corsHeaders);
      }

      if (parsedRange) {
        const partLength = parsedRange.end - parsedRange.start + 1;
        baseHeaders.set('Content-Range', `bytes ${parsedRange.start}-${parsedRange.end}/${headMeta.size}`);
        baseHeaders.set('Content-Length', String(partLength));
        return new Response(obj.body, { status: 206, headers: baseHeaders });
      }

      baseHeaders.set('Content-Length', String(headMeta.size));
      return new Response(obj.body, { status: 200, headers: baseHeaders });
    }

    return jsonResponse({ error: 'Método ou rota não suportada.' }, 405, corsHeaders);
  },
};
