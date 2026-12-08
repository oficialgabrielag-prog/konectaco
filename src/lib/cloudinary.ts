/**
 * Cloudinary para o KONECTA Angola: envio com progresso real e entrega otimizada.
 *
 * Variáveis de ambiente (Vite):
 *  VITE_CLOUDINARY_CLOUD_NAME
 *  VITE_CLOUDINARY_UPLOAD_PRESET           (por defeito, para tudo)
 *  VITE_CLOUDINARY_UPLOAD_PRESET_IMAGE     (opcional)
 *  VITE_CLOUDINARY_UPLOAD_PRESET_VIDEO     (opcional)
 *  VITE_CLOUDINARY_UPLOAD_PRESET_AUDIO     (opcional)
 */

const ENV = (typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined) || {};
const CLOUD_NAME = ENV.VITE_CLOUDINARY_CLOUD_NAME || 'qe3ptsoj';
const PRESET_IMAGE = ENV.VITE_CLOUDINARY_UPLOAD_PRESET_IMAGE || 'konecta_imagens';
const PRESET_VIDEO = ENV.VITE_CLOUDINARY_UPLOAD_PRESET_VIDEO || 'konecta_videos';
const PRESET_AUDIO = ENV.VITE_CLOUDINARY_UPLOAD_PRESET_AUDIO || 'konecta_musicas';

/** Limites do plano do Cloudinary (imagem 10 MB, vídeo 100 MB). */
export const UPLOAD_LIMITS = {
  imageBytes: 10 * 1024 * 1024,
  videoBytes: 100 * 1024 * 1024,
  audioBytes: 100 * 1024 * 1024,
  reelSeconds: 90,
  imageMaxSide: 2560,
};

export type UploadKind =
  | 'avatar' | 'cover' | 'post' | 'reel' | 'reel_thumbnail' | 'studio_clip' | 'music' | 'book'
  | 'event' | 'chat' | 'document' | 'other';

const KIND_FOLDER: Record<UploadKind, string> = {
  avatar: 'konecta/avatars',
  cover: 'konecta/covers',
  post: 'konecta/posts',
  reel: 'konecta/reels',
  reel_thumbnail: 'konecta/reels/thumbnails',
  studio_clip: 'konecta/studio_clips',
  music: 'konecta/music',
  book: 'konecta/books',
  event: 'konecta/events',
  chat: 'konecta/chat',
  document: 'konecta/documents',
  other: 'konecta/other',
};

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  resource_type: string;
  format?: string;
  duration?: number;
  width?: number;
  height?: number;
  bytes?: number;
  storageProvider?: 'r2' | 'cloudinary';
  storageKey?: string;
}

export interface UploadOptions {
  kind?: UploadKind;
  /** Id de quem envia (fica numa etiqueta, útil para limpezas). */
  userId?: string;
  /** Texto alternativo guardado como contexto do ficheiro. */
  alt?: string;
  signal?: AbortSignal;
}

/* ------------------------------------------------------------------ */
/* Envio                                                               */
/* ------------------------------------------------------------------ */

function detectType(file: File): 'image' | 'video' | 'audio' {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('video/')) return 'video';
  if (/\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(file.name)) return 'audio';
  if (/\.(mp4|webm|mov|m4v|mkv|3gp|3g2)$/i.test(file.name)) return 'video';
  return 'image';
}

function megabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(0);
}

function probeVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    let settled = false;
    const finish = (seconds: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = window.setTimeout(() => finish(null), 2500);
    video.onloadedmetadata = () => {
      finish(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null);
    };
    video.onerror = () => finish(null);
    video.src = url;
  });
}

/** Reduz fotos grandes no telemóvel antes de enviar (poupa dados e armazenamento). */
async function downscaleImage(file: File): Promise<File> {
  const type = file.type;
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') return file;
  if (typeof createImageBitmap !== 'function') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const longest = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(1, UPLOAD_LIMITS.imageMaxSide / longest);
  if (scale === 1 && file.size <= 3 * 1024 * 1024) {
    bitmap.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const outType = type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob: Blob | null = await new Promise((resolve) =>
    canvas.toBlob(resolve, outType, 0.86)
  );
  if (!blob || blob.size >= file.size) return file;
  const ext = outType === 'image/png' ? 'png' : 'jpg';
  const base = file.name.replace(/\.[^.]+$/, '') || 'imagem';
  return new File([blob], `${base}.${ext}`, { type: outType });
}

function xhrUpload(
  url: string,
  form: FormData,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      let json: any = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* resposta sem JSON */
      }
      if (xhr.status >= 200 && xhr.status < 300 && json?.secure_url) {
        resolve(json);
      } else {
        const err: any = new Error(json?.error?.message || `Falha no envio (${xhr.status}).`);
        err.status = xhr.status;
        reject(err);
      }
    };
    xhr.onerror = () => {
      const err: any = new Error('Sem ligação à internet. Verifica a rede e tenta de novo.');
      err.network = true;
      reject(err);
    };
    xhr.ontimeout = xhr.onerror;
    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Envio cancelado.', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', () => {
        xhr.abort();
        reject(new DOMException('Envio cancelado.', 'AbortError'));
      });
    }
    xhr.send(form);
  });
}

export async function uploadMedia(
  originalFile: File,
  onProgress?: (percent: number) => void,
  options: UploadOptions = {}
): Promise<CloudinaryUploadResult> {
  const kind: UploadKind = options.kind ?? 'other';
  const type = detectType(originalFile);

  // Validações antes de gastar dados
  if (type === 'image' && originalFile.size > UPLOAD_LIMITS.imageBytes * 3) {
    throw new Error(`A imagem é demasiado grande (${megabytes(originalFile.size)} MB).`);
  }
  if (type === 'video') {
    if (originalFile.size > UPLOAD_LIMITS.videoBytes) {
      throw new Error(
        `O vídeo tem ${megabytes(originalFile.size)} MB. O máximo é ${megabytes(UPLOAD_LIMITS.videoBytes)} MB.`
      );
    }
    if (kind === 'reel') {
      const seconds = await probeVideoDuration(originalFile);
      if (seconds && seconds > UPLOAD_LIMITS.reelSeconds) {
        throw new Error(`O reel pode ter no máximo ${UPLOAD_LIMITS.reelSeconds} segundos.`);
      }
    }
  }
  if (type === 'audio' && originalFile.size > UPLOAD_LIMITS.audioBytes) {
    throw new Error(`O áudio é demasiado grande (${megabytes(originalFile.size)} MB).`);
  }

  const file = type === 'image' ? await downscaleImage(originalFile) : originalFile;
  if (type === 'image' && file.size > UPLOAD_LIMITS.imageBytes) {
    throw new Error(
      `A imagem tem ${megabytes(file.size)} MB. O máximo é ${megabytes(UPLOAD_LIMITS.imageBytes)} MB.`
    );
  }

  const resourceType = type === 'image' ? 'image' : type === 'audio' ? 'audio' : 'video';
  onProgress?.(1);

  // Cloudinary é o destino principal dos novos uploads de imagens, vídeos e áudio.
  // O Supabase continua a guardar os metadados e os URLs nas tabelas existentes.
  const cloudinaryResourceType = type === 'image' ? 'image' : 'video';
  const preset = type === 'image' ? PRESET_IMAGE : type === 'video' ? PRESET_VIDEO : PRESET_AUDIO;

  const tags = ['konecta', kind];
  if (options.userId) tags.push(`user_${options.userId}`);

  const buildForm = () => {
    const form = new FormData();
    form.append('file', file);
    form.append('upload_preset', preset);
    form.append('folder', KIND_FOLDER[kind]);
    form.append('tags', tags.join(','));
    if (options.alt) {
      form.append('context', `alt=${options.alt.replace(/[|=]/g, ' ').slice(0, 200)}`);
    }
    return form;
  };

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${cloudinaryResourceType}/upload`;

  let lastError: any;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const json = await xhrUpload(endpoint, buildForm(), onProgress, options.signal);
      onProgress?.(100);
      if (type === 'video' && kind === 'reel' && typeof window !== 'undefined' && typeof fetch === 'function') {
        const playbackUrl = cldVideo(json.secure_url, 720);
        const posterUrl = cldVideoPoster(json.secure_url);
        if (playbackUrl) {
          void fetch(playbackUrl, { method: 'HEAD', mode: 'cors' }).catch(() => {});
        }
        if (posterUrl) {
          void fetch(posterUrl, { method: 'HEAD', mode: 'cors' }).catch(() => {});
        }
      }
      return {
        secure_url: json.secure_url,
        public_id: json.public_id,
        storageKey: json.public_id,
        storageProvider: 'cloudinary',
        resource_type: json.resource_type || resourceType,
        format: json.format,
        duration: json.duration,
        width: json.width,
        height: json.height,
        bytes: json.bytes,
      };
    } catch (err: any) {
      lastError = err;
      if (err?.name === 'AbortError') throw err;
      if (!err?.network) break;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  console.error('Erro de envio:', lastError);
  throw new Error(lastError?.message || 'Falha ao enviar ficheiro de média.');
}

export const uploadMediaToCloudinary = uploadMedia;

export async function uploadToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
  options: UploadOptions = {}
): Promise<string> {
  const result = await uploadMedia(file, onProgress, options);
  return result.secure_url;
}

/* ------------------------------------------------------------------ */
/* Entrega otimizada (URLs)                                            */
/* ------------------------------------------------------------------ */

const UPLOAD_MARK = '/upload/';
const KNOWN_MEDIA_EXT_RE = /\.(mp4|mov|m4v|mkv|webm|3gp|3g2|avi|flv|wmv|ogv|ogg|m3u8|jpg|jpeg|png|webp|gif)$/i;
const CLD_TRANSFORM_TOKEN_RE = /^(?:c|w|h|g|f|q|t|e|l|u|o|x|y|z|r|a|b|p|ar|ac|af|bo|br|co|cs|dl|dn|du|ef|eo|fl|fn|if|ki|pg|ps|so|sp|vc|vs|dpr|fps)_[^/]+$/i;

function normalizeUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('http://res.cloudinary.com/')) {
    return trimmed.replace('http://res.cloudinary.com/', 'https://res.cloudinary.com/');
  }
  return trimmed;
}

function isCloudinaryUrl(url?: string | null): url is string {
  const normalized = normalizeUrl(url);
  return !!normalized && /^https:\/\/res\.cloudinary\.com\//.test(normalized) && normalized.includes(UPLOAD_MARK);
}

function isCloudinaryImageUrl(url?: string | null): url is string {
  if (!isCloudinaryUrl(url)) return false;
  if (url.includes('/raw/upload/') || url.includes('/video/upload/')) return false;
  return true;
}

function isCloudinaryVideoUrl(url?: string | null): url is string {
  return isCloudinaryUrl(url) && url.includes('/video/upload/');
}

function isCloudinaryTransformSegment(segment: string): boolean {
  if (!segment || /^v\d+$/.test(segment)) return false;
  return segment.split(',').every((token) => CLD_TRANSFORM_TOKEN_RE.test(token));
}

function splitCloudinaryAsset(url: string): {
  head: string;
  transforms: string[];
  assetPath: string;
  suffix: string;
} | null {
  const clean = normalizeUrl(url);
  if (!clean || !clean.includes(UPLOAD_MARK)) return null;
  const idx = clean.indexOf(UPLOAD_MARK);
  const head = clean.slice(0, idx);
  const tail = clean.slice(idx + UPLOAD_MARK.length);
  if (!tail) return null;

  const queryHashMatch = tail.match(/^([^?#]+)([?#].*)?$/);
  const tailPath = queryHashMatch ? queryHashMatch[1] : tail;
  const suffix = queryHashMatch && queryHashMatch[2] ? queryHashMatch[2] : '';

  const parts = tailPath.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  const transforms: string[] = [];
  let i = 0;
  while (i < parts.length - 1) {
    if (/^v\d+$/.test(parts[i])) break;
    if (isCloudinaryTransformSegment(parts[i])) {
      transforms.push(parts[i]);
      i++;
    } else {
      break;
    }
  }

  const assetPath = parts.slice(i).join('/');
  if (!assetPath) return null;

  return { head, transforms, assetPath, suffix };
}

function replaceExtensionSafe(assetPath: string, newExtWithDot: string): string {
  if (KNOWN_MEDIA_EXT_RE.test(assetPath)) {
    return assetPath.replace(KNOWN_MEDIA_EXT_RE, newExtWithDot);
  }
  return `${assetPath}${newExtWithDot}`;
}

/** Já tem transformações reais do Cloudinary? */
function hasTransformation(url: string): boolean {
  const split = splitCloudinaryAsset(url);
  return !!split && split.transforms.length > 0;
}

function inject(url: string, transformation: string): string {
  const [head, tail] = url.split(UPLOAD_MARK);
  return `${head}${UPLOAD_MARK}${transformation}/${tail}`;
}

export interface ImageOptions {
  /** Largura máxima em píxeis CSS (o pedido sai a 2x, até ao limite). */
  w: number;
  h?: number;
  crop?: 'limit' | 'fill';
  gravity?: 'auto' | 'face';
}

/** Imagem otimizada: formato e qualidade automáticos, sem ampliar. */
export function cldImage(url: string | null | undefined, opts: ImageOptions): string | undefined {
  const clean = normalizeUrl(url);
  if (!clean) return undefined;
  if (!isCloudinaryImageUrl(clean) || hasTransformation(clean)) return clean;
  const width = Math.min(Math.round(opts.w * 2), 2560);
  let t: string;
  if (opts.crop === 'fill' && opts.h) {
    const height = Math.round(opts.h * 2);
    t = `c_fill,g_${opts.gravity || 'auto'},h_${height},w_${width}`;
  } else {
    t = `c_limit,w_${width}`;
  }
  return inject(clean, `${t}/f_auto/q_auto`);
}

/** Lista de tamanhos para <img srcSet>. */
export function cldSrcSet(
  url: string | null | undefined,
  widths: number[] = [320, 480, 640, 828, 1080, 1440]
): string {
  const clean = normalizeUrl(url);
  if (!clean || !isCloudinaryImageUrl(clean) || hasTransformation(clean)) return '';
  return widths
    .map((w) => `${inject(clean, `c_limit,w_${w}/f_auto/q_auto`)} ${w}w`)
    .join(', ');
}

/** Foto de perfil redonda (o recorte acompanha o rosto). */
export function cldAvatar(url: string | null | undefined, size = 48): string | undefined {
  const clean = normalizeUrl(url);
  if (!clean) return undefined;
  if (!isCloudinaryImageUrl(clean) || hasTransformation(clean)) return clean;
  const px = Math.min(size * 2, 512);
  return inject(clean, `c_fill,g_face,h_${px},w_${px}/f_auto/q_auto`);
}

/** Capa com proporção fixa. */
export function cldCover(
  url: string | null | undefined,
  w: number,
  ratio: '16:9' | '4:3' | '1:1' | '3:4' = '16:9'
): string | undefined {
  const clean = normalizeUrl(url);
  if (!clean) return undefined;
  if (!isCloudinaryImageUrl(clean) || hasTransformation(clean)) return clean;
  return inject(clean, `ar_${ratio},c_fill,g_auto,w_${Math.min(w * 2, 2560)}/f_auto/q_auto`);
}

/** Miniatura minúscula e desfocada para mostrar enquanto a imagem carrega. */
export function cldBlurPlaceholder(url: string | null | undefined): string {
  const clean = normalizeUrl(url);
  if (!clean || !isCloudinaryImageUrl(clean) || hasTransformation(clean)) return '';
  return inject(clean, 'c_limit,w_24/e_blur:800/q_auto:low');
}

function buildCloudinaryVideoDeliveryUrl(
  url: string | null | undefined,
  requestedWidth: number,
  maxAllowedWidth: number
): string {
  const clean = normalizeUrl(url);
  if (!clean) return '';
  if (!isCloudinaryVideoUrl(clean)) return clean;

  const split = splitCloudinaryAsset(clean);
  if (!split) return clean;

  if (split.transforms.some((seg) => seg.includes('fl_attachment'))) {
    return clean;
  }

  const safeWidth = Math.min(Math.max(360, Math.round(requestedWidth)), maxAllowedWidth);
  const desiredTransforms = [
    `c_limit,w_${safeWidth}`,
    'f_mp4,vc_h264,ac_aac',
    'q_auto:good',
  ];
  const mp4AssetPath = replaceExtensionSafe(split.assetPath, '.mp4');

  return `${split.head}${UPLOAD_MARK}${desiredTransforms.join('/')}/${mp4AssetPath}${split.suffix}`;
}

/**
 * Vídeo para reprodução de Reels e Feed:
 * Entrega MP4 com H.264 + AAC, q_auto:good e resolução máxima 720p,
 * compatível com URLs originais ou já transformadas sem duplicar parâmetros.
 */
export function cldVideo(url: string | null | undefined, width = 720): string {
  return buildCloudinaryVideoDeliveryUrl(url, width, 720);
}

/**
 * Vídeo normalizado para o Video Studio & Exportação:
 * Transcodifica MOV/MKV/3GP/HEVC na CDN do Cloudinary para H.264 + AAC (.mp4)
 * garantindo reprodução fluida em qualquer Android WebView, iOS e Desktop.
 */
export function cldStudioPlaybackVideo(url: string | null | undefined, width = 720): string {
  return buildCloudinaryVideoDeliveryUrl(url, width, 1080);
}

/**
 * Fallback seguro para o ficheiro original sem transformações injetadas,
 * útil quando a transformação sob demanda ainda está a ser processada ou falha.
 */
export function cldVideoOriginalFallback(url: string | null | undefined): string {
  const clean = normalizeUrl(url);
  if (!clean) return '';
  if (!isCloudinaryUrl(clean)) return clean;
  const split = splitCloudinaryAsset(clean);
  if (!split) return clean;
  return `${split.head}${UPLOAD_MARK}${split.assetPath}${split.suffix}`;
}

/** Imagem de capa (poster) tirada do primeiro segundo do vídeo (inclusive em URLs já otimizadas). */
export function cldVideoPoster(url: string | null | undefined, width = 540): string {
  const clean = normalizeUrl(url);
  if (!clean) return '';
  if (isCloudinaryImageUrl(clean)) {
    return cldImage(clean, { w: Math.min(Math.max(120, Math.round(width)), 1080) }) || clean;
  }
  if (!isCloudinaryVideoUrl(clean)) return '';
  const split = splitCloudinaryAsset(clean);
  if (!split) return '';
  const safeWidth = Math.min(Math.max(120, Math.round(width)), 1080);
  const posterPath = replaceExtensionSafe(split.assetPath, '.jpg');
  return `${split.head}${UPLOAD_MARK}so_0,c_limit,w_${safeWidth}/q_auto/${posterPath}${split.suffix}`;
}

/** Pré-visualização curta em MP4 H.264 sem som e leve, para feed e Explorar. */
export function cldVideoPreview(
  url: string | null | undefined,
  seconds = 5,
  width = 360
): string {
  const clean = normalizeUrl(url);
  if (!clean) return '';
  if (!isCloudinaryVideoUrl(clean)) return clean;
  const split = splitCloudinaryAsset(clean);
  if (!split) return clean;
  const safeSeconds = Math.min(Math.max(2, Math.round(seconds)), 15);
  const safeWidth = Math.min(Math.max(180, Math.round(width)), 720);
  const mp4Path = replaceExtensionSafe(split.assetPath, '.mp4');
  return `${split.head}${UPLOAD_MARK}du_${safeSeconds},so_0/c_limit,w_${safeWidth}/f_mp4,vc_h264,ac_none/q_auto:good/${mp4Path}${split.suffix}`;
}

function safeHandle(value: string): string {
  return value.replace(/[^A-Za-z0-9_.]/g, '').slice(0, 30);
}

/**
 * Versão para guardar/partilhar com marca de água KONECTA e @utilizador
 * (queimada no vídeo). Só deve ser pedida quando a pessoa guarda ou partilha
 * o ficheiro, nunca na reprodução normal.
 */
export function cldReelDownload(
  url: string | null | undefined,
  username: string,
  fileName = 'konecta-reel'
): string {
  const clean = normalizeUrl(url);
  if (!clean || !isCloudinaryVideoUrl(clean)) return clean || '';
  const split = splitCloudinaryAsset(clean);
  if (!split) return clean;
  if (split.transforms.some((seg) => seg.includes('fl_attachment'))) return clean;
  const handle = encodeURIComponent(safeHandle(username) || 'konecta');
  const safeName = fileName.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40) || 'konecta-reel';
  const t = [
    'c_limit,w_720',
    'co_white,l_text:Arial_34_bold:KONECTA,o_75',
    'fl_layer_apply,g_south_east,x_28,y_100',
    `co_white,l_text:Arial_26:%40${handle},o_75`,
    'fl_layer_apply,g_south_east,x_28,y_60',
    'f_mp4,vc_h264,ac_aac',
    'q_auto:good',
    `fl_attachment:${safeName}`,
  ].join('/');
  const mp4Path = replaceExtensionSafe(split.assetPath, '.mp4');
  return `${split.head}${UPLOAD_MARK}${t}/${mp4Path}${split.suffix}`;
}

/* Compatibilidade com o código antigo */
export function getOptimizedImageUrl(url?: string | null, width = 800): string | undefined {
  return cldImage(url, { w: Math.max(1, Math.round(width / 2)) });
}

export function getThumbnailUrl(url?: string | null): string | undefined {
  return cldImage(url, { w: 100 });
}

/** Fotogramas espalhados pelo vídeo para moderação da OpenAI. */
export function cldVideoFrames(
  url: string | null | undefined,
  durationSeconds?: number,
  count = 4
): string[] {
  const clean = normalizeUrl(url);
  if (!clean || !isCloudinaryUrl(clean)) return [];
  const split = splitCloudinaryAsset(clean);
  if (!split) return [];

  const validDuration =
    typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : 0;
  const times: number[] = [];

  if (!validDuration || validDuration <= 2 || count <= 1) {
    // Quando a duração não é conhecida ou o vídeo é curto, so_0 garante 1 frame sempre válido no Cloudinary
    times.push(0);
  } else {
    const safeMax = Math.max(0, Math.floor(validDuration - 1));
    if (count === 2) {
      times.push(0, Math.max(0, Math.floor(safeMax * 0.5)));
    } else if (count === 3) {
      times.push(0, Math.max(0, Math.round(safeMax * 0.5)), safeMax);
    } else {
      times.push(
        0,
        Math.max(0, Math.round(safeMax * 0.33)),
        Math.max(0, Math.round(safeMax * 0.66)),
        safeMax
      );
    }
  }

  const uniqueTimes = Array.from(new Set(times));
  const jpgPath = replaceExtensionSafe(split.assetPath, '.jpg');

  return uniqueTimes.map((sec) => {
    return `${split.head}${UPLOAD_MARK}so_${sec},c_limit,w_640/q_auto/${jpgPath}${split.suffix}`;
  });
}

