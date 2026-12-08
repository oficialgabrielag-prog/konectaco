-- Garante que a coluna description em creator_video_projects nunca falha por NOT NULL
-- mantendo a restrição NOT NULL e preservando todos os registos existentes.

UPDATE public.creator_video_projects
SET description = ''
WHERE description IS NULL;

ALTER TABLE public.creator_video_projects
  ALTER COLUMN description SET DEFAULT '';
