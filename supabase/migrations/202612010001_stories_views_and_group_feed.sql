-- ============================================================================
-- KONECTA Angola — Stories 2026 + Groups in Feed Migration (Idempotent)
-- ============================================================================

-- 1. Ensure story_views table exists
CREATE TABLE IF NOT EXISTS public.story_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL,
  viewer_id uuid NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_story_viewer UNIQUE (story_id, viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_story_views_story_id_viewed_at
  ON public.story_views (story_id, viewed_at DESC);

ALTER TABLE public.story_views ENABLE ROW LEVEL SECURITY;

-- RLS: Users can insert their own view
DROP POLICY IF EXISTS "story_views_insert_own" ON public.story_views;
CREATE POLICY "story_views_insert_own"
  ON public.story_views
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = viewer_id);

-- RLS: Story author can select all views for their stories, or user can select their own view
DROP POLICY IF EXISTS "story_views_select_owner_or_self" ON public.story_views;
CREATE POLICY "story_views_select_owner_or_self"
  ON public.story_views
  FOR SELECT
  TO authenticated
  USING (
    viewer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_views.story_id
        AND s.author_id = auth.uid()
    )
  );

GRANT SELECT, INSERT ON public.story_views TO authenticated, service_role;

-- 2. Ensure story_reactions table exists for "Adoro"
CREATE TABLE IF NOT EXISTS public.story_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id uuid NOT NULL,
  user_id uuid NOT NULL,
  reaction_type text NOT NULL DEFAULT 'adoro',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_story_reaction UNIQUE (story_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_story_reactions_story_id
  ON public.story_reactions (story_id);

ALTER TABLE public.story_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "story_reactions_all_auth" ON public.story_reactions;
CREATE POLICY "story_reactions_all_auth"
  ON public.story_reactions
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "story_reactions_select_public" ON public.story_reactions;
CREATE POLICY "story_reactions_select_public"
  ON public.story_reactions
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.story_reactions TO anon, authenticated, service_role;

-- 3. Enable Realtime on stories and story_views
ALTER PUBLICATION supabase_realtime ADD TABLE public.stories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.story_views;
ALTER PUBLICATION supabase_realtime ADD TABLE public.story_reactions;
