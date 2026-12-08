import { supabase } from './supabaseClient';
import { isAllowedKonectaMediaUrl } from './mediaStorage';

export interface ModerateContentOptions {
  contentType: string;
  text?: string;
  imageUrls?: string[];
  videoFrameUrls?: string[];
  contentId?: string;
}

export interface ModerationResult {
  decision: 'allow' | 'review' | 'block';
  contentId: string;
  message: string;
  unavailable?: boolean;
  flaggedCategories?: string[];
  categoryScores?: Record<string, number>;
}

function sanitizeCloudinaryMediaUrls(urls: string[] = []): string[] {
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const raw of urls) {
    if (typeof raw !== 'string') continue;
    let candidate = raw.trim();
    if (!candidate) continue;
    if (candidate.startsWith('http://res.cloudinary.com/')) {
      candidate = candidate.replace('http://res.cloudinary.com/', 'https://res.cloudinary.com/');
    }
    if (isAllowedKonectaMediaUrl(candidate) && !seen.has(candidate)) {
      seen.add(candidate);
      cleaned.push(candidate);
    }
    if (cleaned.length >= 4) break;
  }
  return cleaned;
}

function normalizeModerationPayload(data: any, fallbackId: string, contentType?: string): ModerationResult {
  const rawDecision: 'allow' | 'review' | 'block' = data?.decision || data?.action || 'allow';
  const isReel = contentType === 'reel';
  const decision: 'allow' | 'review' | 'block' = isReel && rawDecision === 'allow' ? 'review' : rawDecision;
  const finalContentId: string = data?.content_id || fallbackId;
  const unavailable = Boolean(data?.unavailable);
  const message: string =
    (isReel && rawDecision === 'allow'
      ? 'Reel submetido e encaminhado para aprovação na fila de moderação.'
      : data?.message) ||
    (decision === 'block'
      ? 'Este conteúdo parece violar as regras da comunidade e não pode ser publicado.'
      : decision === 'review'
      ? 'O conteúdo será revisto antes de ficar visível.'
      : 'Conteúdo aprovado.');

  return {
    decision,
    contentId: finalContentId,
    message,
    unavailable,
    flaggedCategories: data?.flagged_categories || [],
    categoryScores: data?.category_scores || {},
  };
}

async function fallbackServerModeration(
  payload: {
    content_id: string;
    content_type: string;
    text: string;
    image_urls: string[];
    video_frame_urls: string[];
  },
  accessToken?: string
): Promise<ModerationResult | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const resp = await fetch('/api/moderation/analyze', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data || typeof data !== 'object') return null;
    return normalizeModerationPayload(data, payload.content_id, payload.content_type);
  } catch {
    return null;
  }
}

export async function moderateContent(options: ModerateContentOptions): Promise<ModerationResult> {
  const { contentType, text = '', imageUrls = [], videoFrameUrls = [], contentId } = options;
  const targetContentId = contentId || crypto.randomUUID();
  const safeImageUrls = sanitizeCloudinaryMediaUrls(imageUrls);
  const safeVideoFrameUrls = sanitizeCloudinaryMediaUrls(videoFrameUrls);

  const requestPayload = {
    content_id: targetContentId,
    content_type: contentType,
    text,
    image_urls: safeImageUrls,
    video_frame_urls: safeVideoFrameUrls,
  };

  let accessToken: string | undefined;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    accessToken = sessionData?.session?.access_token;
  } catch {
    accessToken = undefined;
  }

  try {
    if (accessToken) {
      const { data, error } = await supabase.functions.invoke('moderate-content', {
        body: requestPayload,
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (!error && data) {
        return normalizeModerationPayload(data, targetContentId, contentType);
      }

      const fallbackRes = await fallbackServerModeration(requestPayload, accessToken);
      if (fallbackRes) {
        return fallbackRes;
      }

      console.warn('Moderação Edge Function indisponível, aplicado fallback seguro:', error?.message || 'Sem resposta');
      return {
        decision: 'review',
        contentId: targetContentId,
        message: 'A moderação está indisponível de momento. O teu conteúdo será revisto antes de aparecer.',
        unavailable: true,
      };
    }

    const fallbackRes = await fallbackServerModeration(requestPayload);
    if (fallbackRes) {
      return fallbackRes;
    }

    return {
      decision: 'review',
      contentId: targetContentId,
      message: 'A moderação está indisponível de momento. O teu conteúdo será revisto antes de aparecer.',
      unavailable: true,
    };
  } catch (err: any) {
    const fallbackRes = await fallbackServerModeration(requestPayload, accessToken);
    if (fallbackRes) {
      return fallbackRes;
    }

    console.warn('Fallback seguro ativado na moderação:', err?.message || err);
    return {
      decision: 'review',
      contentId: targetContentId,
      message: 'A moderação está indisponível de momento. O teu conteúdo será revisto antes de aparecer.',
      unavailable: true,
    };
  }
}
