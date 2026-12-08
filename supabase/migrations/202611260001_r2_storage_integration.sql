-- ============================================================================
-- KONECTA Angola — Integração Real Cloudflare R2 + Supabase (Aditiva e Não Destrutiva)
-- Projeto: rrczdshxyuamtomuswmv
-- ============================================================================
-- NOTA:
-- 1. Preserva todos os Reels, publicações, faixas musicais e ficheiros legados do Cloudinary (veajfhm1).
-- 2. Não altera nem remove URLs existentes do Cloudinary.
-- 3. Adiciona colunas opcionais `storage_provider` e `storage_key` para rastrear novos ficheiros no R2.
-- ============================================================================

-- 1. Tabela public.reels (reforço idempotente caso 202611250001 ainda não tenha sido aplicada)
ALTER TABLE public.reels
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';

ALTER TABLE public.reels
  ADD COLUMN IF NOT EXISTS storage_key text NULL;

CREATE INDEX IF NOT EXISTS idx_reels_storage_provider
  ON public.reels (storage_provider, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reels_storage_key
  ON public.reels (storage_key)
  WHERE storage_key IS NOT NULL;

-- 2. Tabela public.post_media (imagens e vídeos das publicações da comunidade)
DO $$
BEGIN
  IF to_regclass('public.post_media') IS NOT NULL THEN
    ALTER TABLE public.post_media
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.post_media
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
    CREATE INDEX IF NOT EXISTS idx_post_media_storage_provider
      ON public.post_media (storage_provider, post_id);
  END IF;
END $$;

-- 3. Tabela public.music_tracks (faixas de áudio e capas)
DO $$
BEGIN
  IF to_regclass('public.music_tracks') IS NOT NULL THEN
    ALTER TABLE public.music_tracks
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.music_tracks
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
  END IF;
END $$;

-- 4. Tabelas do Video Studio (creator_video_*)
DO $$
BEGIN
  IF to_regclass('public.creator_video_projects') IS NOT NULL THEN
    ALTER TABLE public.creator_video_projects
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.creator_video_projects
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
  END IF;

  IF to_regclass('public.creator_video_clips') IS NOT NULL THEN
    ALTER TABLE public.creator_video_clips
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.creator_video_clips
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
  END IF;

  IF to_regclass('public.creator_video_audio_tracks') IS NOT NULL THEN
    ALTER TABLE public.creator_video_audio_tracks
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.creator_video_audio_tracks
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
  END IF;

  IF to_regclass('public.creator_video_exports') IS NOT NULL THEN
    ALTER TABLE public.creator_video_exports
      ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';
    ALTER TABLE public.creator_video_exports
      ADD COLUMN IF NOT EXISTS storage_key text NULL;
  END IF;
END $$;

-- 5. Marcação não destrutiva: apenas registos cujo URL já aponta explicitamente para R2 são marcados como 'r2'
UPDATE public.reels
SET storage_provider = 'r2'
WHERE storage_provider = 'cloudinary'
  AND video_url IS NOT NULL
  AND video_url NOT ILIKE '%res.cloudinary.com%'
  AND (
    video_url ILIKE '%/api/storage/r2/media/%'
    OR video_url ILIKE '%.r2.dev/%'
    OR video_url ILIKE '%.r2.cloudflarestorage.com/%'
  );
