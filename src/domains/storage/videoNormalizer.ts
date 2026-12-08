import { execFile } from 'child_process';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs/promises';
import net from 'net';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { isAllowedKonectaMediaUrl } from '../../lib/mediaStorage';
import {
  buildR2ObjectKey,
  deleteObjectFromR2,
  fetchObjectFromR2,
  getR2Config,
  isR2Configured,
  isValidR2ObjectKey,
  putObjectToR2,
  resolveR2PublicUrl,
} from './r2Server';

const execFileAsync = promisify(execFile);

const TEMP_ROOT = path.resolve(os.tmpdir(), 'konecta-video-norm');
const MAX_MEDIA_BYTES = 105 * 1024 * 1024;
const FFPROBE_TIMEOUT_MS = 20_000;
const FFMPEG_TIMEOUT_MS = 120_000;
const EXTERNAL_FETCH_TIMEOUT_MS = 45_000;

export interface VideoProbeMetadata {
  formatName: string;
  videoCodec: string | null;
  pixFmt: string | null;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  hasAudio: boolean;
  audioCodec: string | null;
  audioSampleRate: number | null;
  audioChannels: number | null;
  isFastStart: boolean | null;
}

export interface NormalizationNeedAssessment {
  needsTranscode: boolean;
  remuxOnly: boolean;
  reasons: string[];
}

export interface NormalizeMediaResult {
  normalized: boolean;
  alreadyOptimal?: boolean;
  remuxedOnly?: boolean;
  bakedMusic?: boolean;
  reasons: string[];
  objectKey: string;
  publicUrl: string;
  format: 'mp4';
  width: number;
  height: number;
  durationSeconds: number;
  bytes: number;
  thumbnailUrl?: string | null;
  thumbnailKey?: string | null;
}

let ffmpegQueueTail: Promise<void> = Promise.resolve();
let cachedFfmpegInstalled: boolean | null = null;

export function runSerializedFfmpegJob<T>(fn: () => Promise<T>): Promise<T> {
  const run = ffmpegQueueTail.then(fn, fn);
  ffmpegQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function resolveConfinedTempPath(workDir: string, filename: string): string {
  const baseDir = path.resolve(workDir);
  const safeName = path.basename(String(filename || 'media.bin')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Caminho temporário inválido.');
  }
  return resolved;
}

export function parseFpsFraction(raw?: string | null): number {
  if (!raw || typeof raw !== 'string') return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (trimmed.includes('/')) {
    const [numStr, denStr] = trimmed.split('/', 2);
    const num = Number(numStr);
    const den = Number(denStr);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 1000) / 1000;
    }
    return 0;
  }
  const direct = Number(trimmed);
  return Number.isFinite(direct) && direct > 0 ? Math.round(direct * 1000) / 1000 : 0;
}

/**
 * Inspects top-level MP4/QuickTime box headers in the leading bytes of a file
 * to determine if `moov` precedes `mdat` (faststart). Returns null for non-ISOBMFF files.
 */
export function detectMp4FastStartFromBuffer(buf: Buffer): boolean | null {
  if (!buf || buf.length < 12) return null;
  const firstType = buf.subarray(4, 8).toString('ascii');
  if (firstType !== 'ftyp') return null;

  let offset = 0;
  let seenMoov = false;
  while (offset + 8 <= buf.length) {
    const size32 = buf.readUInt32BE(offset);
    const boxType = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (boxType === 'moov') {
      seenMoov = true;
      return true;
    }
    if (boxType === 'mdat') {
      return seenMoov;
    }

    let boxSize = size32;
    if (size32 === 1) {
      if (offset + 16 > buf.length) break;
      const big = Number(buf.readBigUInt64BE(offset + 8));
      if (!Number.isFinite(big) || big < 16) break;
      boxSize = big;
    } else if (size32 === 0 || size32 < 8) {
      break;
    }

    if (!Number.isFinite(boxSize) || offset + boxSize > buf.length) {
      break;
    }
    offset += boxSize;
  }

  return null;
}

function isMp4ContainerFormat(formatName?: string | null): boolean {
  if (!formatName) return false;
  const parts = formatName
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.includes('mp4') && !parts.includes('webm') && !parts.includes('matroska');
}

export function evaluateVideoNormalizationNeed(
  probe: VideoProbeMetadata,
  opts?: { forceMixAudio?: boolean; forceNormalize?: boolean }
): NormalizationNeedAssessment {
  const reasons: string[] = [];
  if (opts?.forceNormalize) {
    reasons.push('forced');
  }
  if (opts?.forceMixAudio) {
    reasons.push('mix_companion_audio');
  }
  if (!isMp4ContainerFormat(probe.formatName)) {
    reasons.push('non_mp4_container');
  }
  if (probe.isFastStart === false) {
    reasons.push('moov_not_faststart');
  }
  if (probe.videoCodec !== 'h264') {
    reasons.push('non_h264_codec');
  }
  if (probe.pixFmt && probe.pixFmt !== 'yuv420p') {
    reasons.push('non_yuv420p');
  }
  if (probe.width <= 0 || probe.height <= 0) {
    reasons.push('missing_dimensions');
  } else {
    const shortSide = Math.min(probe.width, probe.height);
    const longSide = Math.max(probe.width, probe.height);
    if (shortSide > 720 || longSide > 1280) {
      reasons.push('exceeds_720p_target');
    }
  }
  if (!Number.isFinite(probe.fps) || probe.fps < 23 || probe.fps > 32) {
    reasons.push('non_cfr_30fps');
  }
  if (probe.hasAudio && probe.audioCodec !== 'aac') {
    reasons.push('non_aac_audio');
  }

  const remuxOnly =
    reasons.length === 1 && reasons[0] === 'moov_not_faststart';

  return {
    needsTranscode: reasons.length > 0,
    remuxOnly,
    reasons,
  };
}

const SCALE_EVEN_720P_FILTER =
  "scale=w='if(gt(iw,ih),min(1280,iw),min(720,iw))':h='if(gt(iw,ih),min(720,ih),min(1280,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2";

export function buildFfmpegNormalizeArgs(params: {
  inputPath: string;
  outputPath: string;
  hasVideoAudio: boolean;
  remuxOnly?: boolean;
  musicPath?: string | null;
  musicStartSec?: number;
  musicEndSec?: number;
  musicVolume?: number;
  originalVolume?: number;
  targetFps?: number;
}): string[] {
  const fps = Math.min(30, Math.max(24, Math.round(params.targetFps || 30)));
  const hasExternalMusic = Boolean(params.musicPath && (params.musicVolume ?? 0) > 0);

  if (params.remuxOnly && !hasExternalMusic) {
    return [
      '-y',
      '-i',
      params.inputPath,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      params.outputPath,
    ];
  }

  const clampVol = (v: number | undefined, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fb;

  const origVol = clampVol(params.originalVolume, 1);
  const musVol = clampVol(params.musicVolume, 0.85);

  const args: string[] = ['-y', '-i', params.inputPath];

  if (hasExternalMusic && params.musicPath) {
    const startSec = Math.max(0, Number(params.musicStartSec || 0));
    const endSec = Number(params.musicEndSec || 0);
    args.push('-stream_loop', '-1');
    if (startSec > 0) {
      args.push('-ss', startSec.toFixed(3));
    }
    if (endSec > startSec + 0.5) {
      args.push('-to', endSec.toFixed(3));
    }
    args.push('-i', params.musicPath);

    const filterParts = [`[0:v]${SCALE_EVEN_720P_FILTER}[vout]`];
    if (params.hasVideoAudio && origVol > 0.01) {
      filterParts.push(
        `[0:a]volume=${origVol.toFixed(3)}[orig]`,
        `[1:a]volume=${musVol.toFixed(3)}[mus]`,
        '[orig][mus]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]'
      );
    } else {
      filterParts.push(`[1:a]volume=${musVol.toFixed(3)}[aout]`);
    }

    args.push(
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-shortest',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-profile:v',
      'main',
      '-level',
      '4.0',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(fps),
      '-vsync',
      'cfr',
      '-g',
      String(fps * 2),
      '-keyint_min',
      String(fps),
      '-sc_threshold',
      '0',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      '-threads',
      '2',
      params.outputPath
    );
    return args;
  }

  args.push(
    '-vf',
    SCALE_EVEN_720P_FILTER,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-profile:v',
    'main',
    '-level',
    '4.0',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(fps),
    '-vsync',
    'cfr',
    '-g',
    String(fps * 2),
    '-keyint_min',
    String(fps),
    '-sc_threshold',
    '0'
  );

  if (params.hasVideoAudio && origVol > 0.01) {
    if (origVol < 0.99) {
      args.push('-af', `volume=${origVol.toFixed(3)}`);
    }
    args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2');
  } else {
    args.push('-an');
  }

  args.push('-movflags', '+faststart', '-threads', '2', params.outputPath);
  return args;
}

export function buildFfmpegThumbnailArgs(params: {
  inputPath: string;
  outputPath: string;
}): string[] {
  return [
    '-y',
    '-ss',
    '0.1',
    '-i',
    params.inputPath,
    '-vframes',
    '1',
    '-vf',
    'scale=540:-2',
    '-q:v',
    '3',
    params.outputPath,
  ];
}

export async function isFfmpegInstalled(): Promise<boolean> {
  if (cachedFfmpegInstalled !== null) return cachedFfmpegInstalled;
  try {
    await Promise.all([
      execFileAsync('ffmpeg', ['-version'], { timeout: 4000 }),
      execFileAsync('ffprobe', ['-version'], { timeout: 4000 }),
    ]);
    cachedFfmpegInstalled = true;
  } catch {
    cachedFfmpegInstalled = false;
  }
  return cachedFfmpegInstalled;
}

export async function probeVideoFile(filePath: string): Promise<VideoProbeMetadata> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024 }
  );

  const parsed = JSON.parse(stdout || '{}');
  const streams: any[] = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find((s) => s?.codec_type === 'video');
  const audioStream = streams.find((s) => s?.codec_type === 'audio');
  const format = parsed.format || {};

  // Read leading 64 KB to inspect ISO BMFF atom order (moov before mdat)
  let isFastStart: boolean | null = null;
  try {
    const fh = await fs.open(filePath, 'r');
    try {
      const buf = Buffer.alloc(65_536);
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      isFastStart = detectMp4FastStartFromBuffer(buf.subarray(0, bytesRead));
    } finally {
      await fh.close();
    }
  } catch {}

  const avgFps = parseFpsFraction(videoStream?.avg_frame_rate);
  const rawFps = parseFpsFraction(videoStream?.r_frame_rate);
  const fps = avgFps > 0 ? avgFps : rawFps;

  const rawDur = Number(format.duration ?? videoStream?.duration ?? 0);

  return {
    formatName: String(format.format_name || ''),
    videoCodec: videoStream?.codec_name ? String(videoStream.codec_name).toLowerCase() : null,
    pixFmt: videoStream?.pix_fmt ? String(videoStream.pix_fmt).toLowerCase() : null,
    width: Number(videoStream?.width || 0),
    height: Number(videoStream?.height || 0),
    fps,
    durationSec: Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 0,
    hasAudio: Boolean(audioStream),
    audioCodec: audioStream?.codec_name ? String(audioStream.codec_name).toLowerCase() : null,
    audioSampleRate: audioStream?.sample_rate ? Number(audioStream.sample_rate) : null,
    audioChannels: audioStream?.channels ? Number(audioStream.channels) : null,
    isFastStart,
  };
}

function isDisallowedIpAddress(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  if (!trimmed) return true;
  if (net.isIPv4(trimmed)) {
    const parts = trimmed.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(trimmed)) {
    if (trimmed === '::1' || trimmed === '::') return true;
    if (trimmed.startsWith('fc') || trimmed.startsWith('fd') || trimmed.startsWith('fe80')) return true;
    if (trimmed.startsWith('::ffff:')) {
      return isDisallowedIpAddress(trimmed.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
}

export async function assertSafeMediaFetchUrl(rawUrl: string): Promise<URL> {
  const cfg = getR2Config();
  if (
    !isAllowedKonectaMediaUrl(rawUrl, {
      r2PublicBaseUrl: cfg.publicBaseUrl || null,
      workerUrl: cfg.workerUrl || null,
    })
  ) {
    throw new Error('URL de média não permitido.');
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Apenas URLs HTTPS são permitidos para processamento de média.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Host de média não permitido.');
  }
  if (net.isIP(host)) {
    if (isDisallowedIpAddress(host)) {
      throw new Error('Endereço IP privado bloqueado.');
    }
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isDisallowedIpAddress(entry.address))) {
    throw new Error('Destino de rede bloqueado por segurança.');
  }
  return parsed;
}

async function fetchMediaToFile(params: {
  objectKey?: string | null;
  url?: string | null;
  destPath: string;
}): Promise<number> {
  if (params.objectKey && isValidR2ObjectKey(params.objectKey) && isR2Configured()) {
    const r2Resp = await fetchObjectFromR2({ objectKey: params.objectKey, method: 'GET' });
    if (!r2Resp.ok) {
      throw new Error(`Falha ao obter ficheiro no R2 (${r2Resp.status}).`);
    }
    const buf = Buffer.from(await r2Resp.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_MEDIA_BYTES) {
      throw new Error('Tamanho do ficheiro fora dos limites permitidos.');
    }
    await fs.writeFile(params.destPath, buf);
    return buf.length;
  }

  if (!params.url) {
    throw new Error('Origem de vídeo indisponível.');
  }

  const safeUrl = await assertSafeMediaFetchUrl(params.url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_FETCH_TIMEOUT_MS);
  try {
    const resp = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Falha ao transferir média (${resp.status}).`);
    }
    const contentLen = Number(resp.headers.get('content-length') || 0);
    if (contentLen > MAX_MEDIA_BYTES) {
      throw new Error('Média excede o limite de 105 MB.');
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_MEDIA_BYTES) {
      throw new Error('Tamanho da média inválido.');
    }
    await fs.writeFile(params.destPath, buf);
    return buf.length;
  } finally {
    clearTimeout(timer);
  }
}

export async function normalizeAndUploadR2Video(params: {
  userId: string;
  sourceObjectKey?: string | null;
  sourceUrl?: string | null;
  musicUrl?: string | null;
  musicObjectKey?: string | null;
  musicStartMs?: number;
  musicEndMs?: number;
  musicVolume?: number;
  originalVolume?: number;
  captureThumbnail?: boolean;
  deleteReplacedSourceKey?: boolean;
  forceNormalize?: boolean;
}): Promise<NormalizeMediaResult> {
  if (!isR2Configured()) {
    throw new Error('Cloudflare R2 não configurado no servidor.');
  }
  const hasFfmpeg = await isFfmpegInstalled();
  if (!hasFfmpeg) {
    throw new Error('FFmpeg indisponível neste servidor.');
  }

  return runSerializedFfmpegJob(async () => {
    await fs.mkdir(TEMP_ROOT, { recursive: true });
    const workDir = await fs.mkdtemp(path.join(TEMP_ROOT, `${crypto.randomUUID()}-`));

    try {
      const sourceExtMatch = /\.([a-z0-9]{2,8})(?:$|\?)/i.exec(
        params.sourceObjectKey || params.sourceUrl || 'source.mp4'
      );
      const sourceExt = sourceExtMatch ? sourceExtMatch[1].toLowerCase() : 'mp4';
      const inputPath = resolveConfinedTempPath(workDir, `input.${sourceExt}`);
      const outputPath = resolveConfinedTempPath(workDir, 'normalized.mp4');
      const thumbPath = resolveConfinedTempPath(workDir, 'thumb.jpg');

      const rawBytes = await fetchMediaToFile({
        objectKey: params.sourceObjectKey,
        url: params.sourceUrl,
        destPath: inputPath,
      });

      const probe = await probeVideoFile(inputPath);
      if (probe.width <= 0 || probe.height <= 0) {
        throw new Error('O ficheiro não contém uma faixa de vídeo válida.');
      }

      const hasExternalMusic = Boolean(
        (params.musicUrl || params.musicObjectKey) && (params.musicVolume ?? 0) > 0
      );
      const assessment = evaluateVideoNormalizationNeed(probe, {
        forceMixAudio: hasExternalMusic,
        forceNormalize: params.forceNormalize,
      });

      // Extract fallback thumbnail if requested
      const uploadThumbnailIfNeeded = async (vidPath: string) => {
        if (!params.captureThumbnail) return { thumbnailUrl: null, thumbnailKey: null };
        try {
          await execFileAsync(
            'ffmpeg',
            buildFfmpegThumbnailArgs({ inputPath: vidPath, outputPath: thumbPath }),
            { timeout: 15_000 }
          );
          const thumbBuf = await fs.readFile(thumbPath);
          if (thumbBuf.length > 256) {
            const thumbKey = buildR2ObjectKey({
              kind: 'reel_thumbnail',
              userId: params.userId,
              filename: 'reel-thumb.jpg',
              contentType: 'image/jpeg',
            });
            const putThumb = await putObjectToR2({
              objectKey: thumbKey,
              contentType: 'image/jpeg',
              body: thumbBuf,
            });
            return { thumbnailUrl: putThumb.publicUrl, thumbnailKey: putThumb.objectKey };
          }
        } catch {}
        return { thumbnailUrl: null, thumbnailKey: null };
      };

      if (!assessment.needsTranscode && params.sourceObjectKey && isValidR2ObjectKey(params.sourceObjectKey)) {
        const thumbRes = await uploadThumbnailIfNeeded(inputPath);
        const cfg = getR2Config();
        const publicUrl = resolveR2PublicUrl(params.sourceObjectKey, cfg);
        return {
          normalized: false,
          alreadyOptimal: true,
          bakedMusic: false,
          reasons: [],
          objectKey: params.sourceObjectKey,
          publicUrl,
          format: 'mp4',
          width: probe.width,
          height: probe.height,
          durationSeconds: Math.max(1, Math.round(probe.durationSec || 1)),
          bytes: rawBytes,
          ...thumbRes,
        };
      }

      let musicPath: string | null = null;
      if (hasExternalMusic) {
        const musExtMatch = /\.([a-z0-9]{2,8})(?:$|\?)/i.exec(
          params.musicObjectKey || params.musicUrl || 'track.mp3'
        );
        const musExt = musExtMatch ? musExtMatch[1].toLowerCase() : 'mp3';
        musicPath = resolveConfinedTempPath(workDir, `music.${musExt}`);
        await fetchMediaToFile({
          objectKey: params.musicObjectKey,
          url: params.musicUrl,
          destPath: musicPath,
        });
      }

      const ffmpegArgs = buildFfmpegNormalizeArgs({
        inputPath,
        outputPath,
        hasVideoAudio: probe.hasAudio,
        remuxOnly: assessment.remuxOnly,
        musicPath,
        musicStartSec: (params.musicStartMs || 0) / 1000,
        musicEndSec: (params.musicEndMs || 0) / 1000,
        musicVolume: params.musicVolume,
        originalVolume: params.originalVolume,
        targetFps: 30,
      });

      await execFileAsync('ffmpeg', ffmpegArgs, {
        timeout: FFMPEG_TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
      });

      const outBuf = await fs.readFile(outputPath);
      if (outBuf.length <= 1024) {
        throw new Error('O ficheiro normalizado resultou vazio.');
      }

      const outProbe = await probeVideoFile(outputPath);
      const targetKey = buildR2ObjectKey({
        kind: 'reel',
        userId: params.userId,
        filename: 'normalized-h264.mp4',
        contentType: 'video/mp4',
      });

      const putRes = await putObjectToR2({
        objectKey: targetKey,
        contentType: 'video/mp4',
        body: outBuf,
      });

      const thumbRes = await uploadThumbnailIfNeeded(outputPath);

      if (
        params.deleteReplacedSourceKey &&
        params.sourceObjectKey &&
        params.sourceObjectKey !== putRes.objectKey &&
        isValidR2ObjectKey(params.sourceObjectKey)
      ) {
        await deleteObjectFromR2({ objectKey: params.sourceObjectKey }).catch(() => {});
      }

      return {
        normalized: true,
        remuxedOnly: assessment.remuxOnly,
        bakedMusic: hasExternalMusic,
        reasons: assessment.reasons,
        objectKey: putRes.objectKey,
        publicUrl: putRes.publicUrl,
        format: 'mp4',
        width: outProbe.width || probe.width,
        height: outProbe.height || probe.height,
        durationSeconds: Math.max(1, Math.round(outProbe.durationSec || probe.durationSec || 1)),
        bytes: outBuf.length,
        ...thumbRes,
      };
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}
