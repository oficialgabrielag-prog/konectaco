import { supabase } from './supabaseClient';

export interface MusicAttachmentSettings {
  trackId?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  volume?: number | null;
}

export interface NormalizedMusicPayload {
  music_track_id: string | null;
  music_start_ms: number;
  music_end_ms: number | null;
  music_volume: number;
}

// =====================================
// BIBLIOTECA MUSICAL
// =====================================

export async function getMusicLibrary() {
  const { data, error } = await supabase
    .from('music_tracks')
    .select('*')
    .eq('status', 'published')
    .order('title', { ascending: true });

  if (error) {
    console.error('Erro ao carregar biblioteca musical:', error);
    throw error;
  }

  return data || [];
}

// =====================================
// VALIDAÇÃO DAS CONFIGURAÇÕES
// =====================================

export function normalizeMusicSettings(
  music: MusicAttachmentSettings = {}
): NormalizedMusicPayload {
  const startMs = Number(music.startMs ?? 0);
  const endMs = music.endMs == null ? null : Number(music.endMs);
  const volume = Number(music.volume ?? 1);

  if (!Number.isFinite(startMs) || startMs < 0) {
    throw new Error('Tempo inicial inválido.');
  }

  if (
    endMs !== null &&
    (!Number.isFinite(endMs) || endMs <= startMs)
  ) {
    throw new Error('Tempo final inválido.');
  }

  if (!Number.isFinite(volume) || volume < 0 || volume > 1) {
    throw new Error('O volume deve estar entre 0 e 1.');
  }

  return {
    music_track_id: music.trackId || null,
    music_start_ms: startMs,
    music_end_ms: endMs,
    music_volume: volume,
  };
}

// =====================================
// ADICIONAR MÚSICA À PUBLICAÇÃO
// =====================================

export async function attachMusicToPost(
  postId: string,
  music: MusicAttachmentSettings = {}
) {
  if (!postId) {
    throw new Error('ID da publicação é obrigatório.');
  }

  const payload = normalizeMusicSettings(music);

  const { data, error } = await supabase
    .from('posts')
    .update(payload)
    .eq('id', postId)
    .select()
    .single();

  if (error) {
    console.error('Erro ao adicionar música à publicação:', error);
    throw error;
  }

  return data;
}

// =====================================
// ADICIONAR MÚSICA AO STORY
// =====================================

export async function attachMusicToStory(
  storyId: string,
  music: MusicAttachmentSettings = {}
) {
  if (!storyId) {
    throw new Error('ID do story é obrigatório.');
  }

  const payload = normalizeMusicSettings(music);

  const { data, error } = await supabase
    .from('stories')
    .update(payload)
    .eq('id', storyId)
    .select()
    .single();

  if (error) {
    console.error('Erro ao adicionar música ao story:', error);
    throw error;
  }

  return data;
}

// =====================================
// OBTER PUBLICAÇÃO COM MÚSICA
// =====================================

export async function getPostWithMusic(postId: string) {
  if (!postId) {
    throw new Error('ID da publicação é obrigatório.');
  }

  const { data, error } = await supabase
    .from('posts')
    .select(`
      *,
      post_media(*),
      music_track:music_tracks(*)
    `)
    .eq('id', postId)
    .single();

  if (error) {
    console.error('Erro ao carregar publicação com música:', error);
    throw error;
  }

  return data;
}

// =====================================
// OBTER STORY COM MÚSICA
// =====================================

export async function getStoryWithMusic(storyId: string) {
  if (!storyId) {
    throw new Error('ID do story é obrigatório.');
  }

  const { data, error } = await supabase
    .from('stories')
    .select(`
      *,
      music_track:music_tracks(*)
    `)
    .eq('id', storyId)
    .single();

  if (error) {
    console.error('Erro ao carregar story com música:', error);
    throw error;
  }

  return data;
}

// =====================================
// REMOVER MÚSICA
// =====================================

export async function removeMusicFromPost(postId: string) {
  if (!postId) {
    throw new Error('ID da publicação é obrigatório.');
  }

  const { data, error } = await supabase
    .from('posts')
    .update({
      music_track_id: null,
      music_start_ms: 0,
      music_end_ms: null,
      music_volume: 1,
    })
    .eq('id', postId)
    .select()
    .single();

  if (error) {
    console.error('Erro ao remover música da publicação:', error);
    throw error;
  }

  return data;
}

export async function removeMusicFromStory(storyId: string) {
  if (!storyId) {
    throw new Error('ID do story é obrigatório.');
  }

  const { data, error } = await supabase
    .from('stories')
    .update({
      music_track_id: null,
      music_start_ms: 0,
      music_end_ms: null,
      music_volume: 1,
    })
    .eq('id', storyId)
    .select()
    .single();

  if (error) {
    console.error('Erro ao remover música do story:', error);
    throw error;
  }

  return data;
}
