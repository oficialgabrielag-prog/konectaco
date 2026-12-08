import type { SupabaseClient } from '@supabase/supabase-js';

export type PromotionTargetType = 'post' | 'video' | 'organization' | 'writer' | 'book';

export async function ensurePromotionBackingPost(
  supabase: SupabaseClient,
  params: {
    targetType: PromotionTargetType;
    targetId: string;
    title?: string | null;
    summary?: string | null;
    imageUrl?: string | null;
    existingPostId?: string | null;
  }
): Promise<string> {
  if (params.existingPostId && params.existingPostId.trim()) {
    return params.existingPostId.trim();
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Inicia sessão novamente para continuar com a promoção.');
  }

  const cleanTargetId = String(params.targetId || user.id).trim();

  // Reuse an existing backing post for this entity if owned by the same user
  const { data: existing } = await supabase
    .from('posts')
    .select('id')
    .eq('author_id', user.id)
    .eq('shared_from_type', params.targetType)
    .eq('shared_from_id', cleanTargetId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    return existing.id;
  }

  const cleanTitle = (params.title || '').trim();
  const cleanSummary = (params.summary || '').trim();

  let bodyText = '';
  if (params.targetType === 'organization') {
    bodyText = cleanTitle
      ? `${cleanTitle}${cleanSummary ? ` — ${cleanSummary.slice(0, 260)}` : ''}`
      : cleanSummary || 'Organização em destaque na KONECTA.';
  } else if (params.targetType === 'book') {
    bodyText = cleanTitle
      ? `Obra literária: ${cleanTitle}${cleanSummary ? ` — ${cleanSummary.slice(0, 240)}` : ''}`
      : cleanSummary || 'Obra literária na Biblioteca Digital KONECTA.';
  } else if (params.targetType === 'writer') {
    bodyText = cleanTitle
      ? `Escritor(a): ${cleanTitle}${cleanSummary ? ` — ${cleanSummary.slice(0, 240)}` : ''}`
      : cleanSummary || 'Escritor(a) na Biblioteca Digital KONECTA.';
  } else {
    bodyText = cleanTitle || cleanSummary || 'Conteúdo em destaque na KONECTA.';
  }

  const nowIso = new Date().toISOString();
  const { data: created, error: insertErr } = await supabase
    .from('posts')
    .insert({
      author_id: user.id,
      body: bodyText,
      visibility: 'public',
      status: 'published',
      shared_from_type: params.targetType,
      shared_from_id: cleanTargetId,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('id')
    .single();

  if (insertErr || !created?.id) {
    throw new Error(insertErr?.message || 'Não foi possível preparar a promoção.');
  }

  if (params.imageUrl && params.imageUrl.trim()) {
    try {
      await supabase.from('post_media').insert({
        post_id: created.id,
        media_url: params.imageUrl.trim(),
        media_type: 'image',
        position: 0,
      });
    } catch {
      // Media attachment is optional for promotion backing row
    }
  }

  if (params.targetType === 'video' && cleanTargetId) {
    try {
      await supabase
        .from('videos')
        .update({ post_id: created.id, updated_at: nowIso })
        .eq('id', cleanTargetId)
        .eq('author_id', user.id);
    } catch {
      // Non-fatal
    }
  }

  return created.id;
}
