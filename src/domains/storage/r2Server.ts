import crypto from 'crypto';

export const DEFAULT_R2_ACCOUNT_ID = '08421a35d6856d59ffd7a3a13041e637';
export const DEFAULT_R2_BUCKET_NAME = 'konecta-media';
export const DEFAULT_R2_BUCKET_ID = '1254e1eb3a2d4f5c862358bd53521486';
export const DEFAULT_R2_REGION_HINT = 'WEUR';

const KIND_R2_SUBPATH: Record<string, string> = {
  avatar: 'profiles/avatars',
  profile_avatar: 'profiles/avatars',
  cover: 'profiles/covers',
  profile_cover: 'profiles/covers',
  post: 'posts/images',
  posts: 'posts/images',
  reel: 'reels/videos',
  reels: 'reels/videos',
  reel_video: 'reels/videos',
  reel_thumbnail: 'reels/thumbnails',
  thumbnail: 'reels/thumbnails',
  studio_clip: 'studio_clips',
  music: 'music',
  book: 'books',
  event: 'events',
  chat: 'chat',
  document: 'documents',
  other: 'other',
};

const ALLOWED_KINDS = new Set(Object.keys(KIND_R2_SUBPATH));

const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'application/octet-stream',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export interface R2ServerConfig {
  accountId: string;
  bucketName: string;
  bucketId: string;
  endpoint: string;
  publicBaseUrl: string;
  workerUrl: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  configured: boolean;
}

function stripWrappingQuotes(val: string | undefined): string {
  const trimmed = String(val || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function isDedicatedR2WorkerUrl(rawUrl?: string, publicBaseUrl?: string): boolean {
  const candidate = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!candidate) return false;
  const cleanPub = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (cleanPub && candidate.toLowerCase() === cleanPub.toLowerCase()) {
    return false;
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    // Public R2 bucket (.r2.dev) and S3 API (.r2.cloudflarestorage.com) are NOT Worker endpoints
    if (host.endsWith('.r2.dev') || host.endsWith('.r2.cloudflarestorage.com')) {
      return false;
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getR2Config(env: NodeJS.ProcessEnv = process.env): R2ServerConfig {
  const accountId = stripWrappingQuotes(env.R2_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID) || DEFAULT_R2_ACCOUNT_ID;
  const bucketName = stripWrappingQuotes(env.R2_BUCKET_NAME) || DEFAULT_R2_BUCKET_NAME;
  const bucketId = stripWrappingQuotes(env.R2_BUCKET_ID) || DEFAULT_R2_BUCKET_ID;
  const rawEndpointInput =
    stripWrappingQuotes(env.R2_ENDPOINT) || `https://${accountId}.r2.cloudflarestorage.com`;
  let endpoint = rawEndpointInput.replace(/\/+$/, '');
  try {
    const parsedEndpoint = new URL(endpoint);
    // Cloudflare R2 S3 API path-style expects origin only (no /bucketName suffix in endpoint)
    if (
      parsedEndpoint.hostname.toLowerCase().startsWith(`${bucketName.toLowerCase()}.`) &&
      parsedEndpoint.hostname.toLowerCase().endsWith('.r2.cloudflarestorage.com')
    ) {
      endpoint = `https://${parsedEndpoint.hostname.slice(bucketName.length + 1)}`;
    } else {
      endpoint = parsedEndpoint.origin;
    }
  } catch {
    // Keep sanitized fallback if URL parsing fails
  }
  const publicBaseUrl = stripWrappingQuotes(env.R2_PUBLIC_BASE_URL).replace(/\/+$/, '');
  const rawWorkerUrl = stripWrappingQuotes(env.R2_WORKER_URL).replace(/\/+$/, '');
  const workerUrl = isDedicatedR2WorkerUrl(rawWorkerUrl, publicBaseUrl) ? rawWorkerUrl : '';
  const accessKeyId = stripWrappingQuotes(env.R2_ACCESS_KEY_ID);
  const secretAccessKey = stripWrappingQuotes(env.R2_SECRET_ACCESS_KEY);
  const rawRegion = stripWrappingQuotes(env.R2_REGION).toLowerCase();
  const r2LocationHints = new Set(['weur', 'eeur', 'wnam', 'enam', 'apac', 'oc']);
  const region = !rawRegion || r2LocationHints.has(rawRegion) ? 'auto' : rawRegion;

  return {
    accountId,
    bucketName,
    bucketId,
    endpoint,
    publicBaseUrl,
    workerUrl,
    accessKeyId,
    secretAccessKey,
    region,
    configured: Boolean(accessKeyId && secretAccessKey && endpoint && bucketName),
  };
}

export function isR2Configured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getR2Config(env).configured;
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encodeKeyPath(objectKey: string): string {
  return objectKey
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeRfc3986(seg))
    .join('/');
}

function deriveSigningKey(secretAccessKey: string, dateStamp: string, region: string, service = 's3'): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

export function sanitizeExtension(filename?: string, contentType?: string): string {
  const cleanName = String(filename || '').trim().toLowerCase();
  const extMatch = /\.([a-z0-9]{2,8})$/.exec(cleanName);
  if (extMatch && /^[a-z0-9]{2,8}$/.test(extMatch[1])) {
    return extMatch[1];
  }
  const mime = String(contentType || '').split(';')[0].trim().toLowerCase();
  const mimeMap: Record<string, string> = {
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
  return mimeMap[mime] || 'bin';
}

export function isValidR2ObjectKey(objectKey: string): boolean {
  if (!objectKey || typeof objectKey !== 'string') return false;
  if (objectKey.length > 512) return false;
  if (objectKey.includes('..') || objectKey.includes('//') || objectKey.startsWith('/') || objectKey.includes('\\')) return false;
  return /^konecta\/[a-z0-9_/-]+\.[a-z0-9]{2,8}$/i.test(objectKey);
}

export function buildR2ObjectKey(params: {
  kind?: string;
  userId: string;
  filename?: string;
  contentType?: string;
  nowMs?: number;
  id?: string;
}): string {
  const rawKind = String(params.kind || 'other').trim().toLowerCase();
  const kind = ALLOWED_KINDS.has(rawKind) ? rawKind : 'other';
  const subpath = KIND_R2_SUBPATH[kind] || 'other';
  const safeUser = String(params.userId || 'anon')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64) || 'anon';
  const ts = params.nowMs || Date.now();
  const uuid = (params.id || crypto.randomUUID()).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 36);
  const ext = sanitizeExtension(params.filename, params.contentType);
  return `konecta/${subpath}/${safeUser}/${ts}-${uuid}.${ext}`;
}

export function validateR2UploadRequest(params: {
  kind?: string;
  contentType?: string;
  sizeBytes?: number;
}): { valid: boolean; reason?: string; normalizedMime: string } {
  const kind = String(params.kind || 'other').trim().toLowerCase();
  const rawMime = String(params.contentType || 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const mimeAllowed =
    ALLOWED_MIME_PREFIXES.some((prefix) => rawMime.startsWith(prefix)) ||
    ALLOWED_EXACT_MIMES.has(rawMime);

  if (!mimeAllowed) {
    return { valid: false, reason: 'Tipo de ficheiro não permitido para envio.', normalizedMime: rawMime };
  }

  if ((kind === 'reel' || kind === 'reel_video') && !rawMime.startsWith('video/')) {
    return { valid: false, reason: 'Os Reels aceitam apenas ficheiros de vídeo (MP4, MOV, WEBM).', normalizedMime: rawMime };
  }

  if ((kind === 'reel_thumbnail' || kind === 'thumbnail' || kind === 'avatar' || kind === 'profile_avatar' || kind === 'cover' || kind === 'profile_cover') && !rawMime.startsWith('image/')) {
    return { valid: false, reason: 'Miniaturas, avatares e capas aceitam apenas ficheiros de imagem.', normalizedMime: rawMime };
  }

  const sizeBytes = Number(params.sizeBytes || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, reason: 'O ficheiro está vazio ou inválido.', normalizedMime: rawMime };
  }

  const isMediaStream = rawMime.startsWith('video/') || rawMime.startsWith('audio/');
  const maxBytes = isMediaStream ? 105 * 1024 * 1024 : 30 * 1024 * 1024;
  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      reason: `Tamanho máximo excedido (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      normalizedMime: rawMime,
    };
  }

  return { valid: true, normalizedMime: rawMime };
}

export function resolveR2PublicUrl(objectKey: string, cfg: R2ServerConfig = getR2Config()): string {
  const cleanKey = objectKey.replace(/^\/+/, '');
  if (cfg.publicBaseUrl) {
    return `${cfg.publicBaseUrl}/${encodeKeyPath(cleanKey)}`;
  }
  if (cfg.workerUrl) {
    return `${cfg.workerUrl}/media/${encodeKeyPath(cleanKey)}`;
  }
  return `/api/storage/r2/media/${encodeKeyPath(cleanKey)}`;
}

export function createR2PresignedUrl(params: {
  method: 'PUT' | 'GET' | 'HEAD';
  objectKey: string;
  contentType?: string;
  expiresSec?: number;
  now?: Date;
  config?: R2ServerConfig;
}): { url: string; headers: Record<string, string>; expiresSec: number } {
  const cfg = params.config || getR2Config();
  if (!cfg.configured) {
    throw new Error('Credenciais do Cloudflare R2 (R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY) não configuradas.');
  }
  if (!isValidR2ObjectKey(params.objectKey)) {
    throw new Error('Chave de objeto R2 inválida.');
  }

  const expiresSec = Math.min(3600, Math.max(60, Math.round(params.expiresSec || 300)));
  const endpointUrl = new URL(cfg.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${encodeKeyPath(params.objectKey)}`;

  const { amzDate, dateStamp } = formatAmzDate(params.now || new Date());
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;

  const signedHeadersList = ['host'];
  const canonicalHeadersLines = [`host:${host}\n`];
  const responseHeaders: Record<string, string> = {};

  if (params.method === 'PUT' && params.contentType) {
    signedHeadersList.unshift('content-type');
    // Sort alphabetically: content-type < host
    canonicalHeadersLines.unshift(`content-type:${params.contentType}\n`);
    responseHeaders['Content-Type'] = params.contentType;
  }

  const signedHeaders = signedHeadersList.join(';');
  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresSec)],
    ['X-Amz-SignedHeaders', signedHeaders],
  ];
  queryParams.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const canonicalQuery = queryParams
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeadersLines.join(''),
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  return {
    url: `${cfg.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`,
    headers: responseHeaders,
    expiresSec,
  };
}

export async function putObjectToR2(params: {
  objectKey: string;
  body: Buffer;
  contentType: string;
  cacheControl?: string;
  config?: R2ServerConfig;
}): Promise<{
  objectKey: string;
  publicUrl: string;
  bucket: string;
  bytes: number;
  contentType: string;
}> {
  const cfg = params.config || getR2Config();
  if (!cfg.configured) {
    throw new Error('Credenciais do Cloudflare R2 (R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY) não configuradas.');
  }
  if (!isValidR2ObjectKey(params.objectKey)) {
    throw new Error('Chave de objeto R2 inválida.');
  }

  const endpointUrl = new URL(cfg.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${encodeKeyPath(params.objectKey)}`;
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const payloadHash = sha256Hex(params.body);
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const cacheControl = params.cacheControl || 'public, max-age=31536000, immutable';

  const headerEntries: Array<[string, string]> = [
    ['cache-control', cacheControl],
    ['content-type', params.contentType],
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];

  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerEntries.map(([k]) => k).join(';');

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const resp = await fetch(`${cfg.endpoint}${canonicalUri}`, {
    method: 'PUT',
    headers: {
      'Cache-Control': cacheControl,
      'Content-Type': params.contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(params.body),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Falha ao gravar no Cloudflare R2 (${resp.status}): ${errText.slice(0, 200) || resp.statusText}`);
  }

  return {
    objectKey: params.objectKey,
    publicUrl: resolveR2PublicUrl(params.objectKey, cfg),
    bucket: cfg.bucketName,
    bytes: params.body.byteLength,
    contentType: params.contentType,
  };
}

export async function fetchObjectFromR2(params: {
  objectKey: string;
  rangeHeader?: string;
  method?: 'GET' | 'HEAD';
  config?: R2ServerConfig;
}): Promise<Response> {
  const cfg = params.config || getR2Config();
  const method = params.method === 'HEAD' ? 'HEAD' : 'GET';
  const signed = createR2PresignedUrl({
    method,
    objectKey: params.objectKey,
    expiresSec: 120,
    config: cfg,
  });

  const headers: Record<string, string> = {};
  if (params.rangeHeader && method === 'GET') {
    headers.Range = params.rangeHeader;
  }
  return fetch(signed.url, { method, headers });
}

export async function headObjectInR2(params: {
  objectKey: string;
  config?: R2ServerConfig;
}): Promise<{ exists: boolean; status: number; contentLength: number; contentType: string | null }> {
  const resp = await fetchObjectFromR2({
    objectKey: params.objectKey,
    method: 'HEAD',
    config: params.config,
  });
  const contentLength = Number(resp.headers.get('content-length') || '0');
  const contentType = resp.headers.get('content-type');
  return {
    exists: resp.ok && contentLength > 0,
    status: resp.status,
    contentLength: Number.isFinite(contentLength) ? contentLength : 0,
    contentType,
  };
}

export async function listObjectsInR2(params?: {
  prefix?: string;
  maxKeys?: number;
  config?: R2ServerConfig;
}): Promise<{ ok: boolean; status: number; keyCount: number; sampleKeys: string[]; error?: string }> {
  const cfg = params?.config || getR2Config();
  if (!cfg.configured) {
    return { ok: false, status: 503, keyCount: 0, sampleKeys: [], error: 'R2 não configurado.' };
  }

  const endpointUrl = new URL(cfg.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}`;
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const maxKeys = Math.min(20, Math.max(1, Math.round(params?.maxKeys || 5)));

  const qp: Array<[string, string]> = [
    ['list-type', '2'],
    ['max-keys', String(maxKeys)],
  ];
  if (params?.prefix) {
    qp.push(['prefix', params.prefix]);
  }
  qp.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const canonicalQuery = qp.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join('&');

  const payloadHash = sha256Hex('');
  const headerEntries: Array<[string, string]> = [
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerEntries.map(([k]) => k).join(';');

  const canonicalRequest = [
    'GET',
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const resp = await fetch(`${cfg.endpoint}${canonicalUri}?${canonicalQuery}`, {
    method: 'GET',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });

  const bodyText = await resp.text().catch(() => '');
  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      keyCount: 0,
      sampleKeys: [],
      error: bodyText.slice(0, 240) || resp.statusText,
    };
  }

  const keys: string[] = [];
  const keyMatches = bodyText.matchAll(/<Key>([^<]+)<\/Key>/g);
  for (const m of keyMatches) {
    if (m[1]) keys.push(m[1]);
  }
  return {
    ok: true,
    status: resp.status,
    keyCount: keys.length,
    sampleKeys: keys,
  };
}

export async function deleteObjectFromR2(params: {
  objectKey: string;
  config?: R2ServerConfig;
}): Promise<{ ok: boolean; status: number }> {
  const cfg = params.config || getR2Config();
  if (!cfg.configured) {
    return { ok: false, status: 503 };
  }
  if (!isValidR2ObjectKey(params.objectKey)) {
    throw new Error('Chave R2 inválida para eliminação.');
  }

  const endpointUrl = new URL(cfg.endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeRfc3986(cfg.bucketName)}/${encodeKeyPath(params.objectKey)}`;
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
  const payloadHash = sha256Hex('');

  const headerEntries: Array<[string, string]> = [
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerEntries.map(([k]) => k).join(';');

  const canonicalRequest = [
    'DELETE',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, cfg.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const resp = await fetch(`${cfg.endpoint}${canonicalUri}`, {
    method: 'DELETE',
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
  });
  return { ok: resp.ok || resp.status === 204, status: resp.status };
}

export async function deleteHealthcheckObjectFromR2(params: {
  objectKey: string;
  config?: R2ServerConfig;
}): Promise<{ ok: boolean; status: number }> {
  if (!params.objectKey.startsWith('konecta/_healthcheck/') || !isValidR2ObjectKey(params.objectKey)) {
    throw new Error('Eliminação automática restrita apenas a chaves temporárias konecta/_healthcheck/.');
  }
  return deleteObjectFromR2(params);
}

