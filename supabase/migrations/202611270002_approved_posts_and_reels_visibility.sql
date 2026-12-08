-- ============================================================================
-- KONECTA Angola — Idempotent Visibility Sync for Approved Posts & Reels
-- Project: rrczdshxyuamtomuswmv
-- Safe & Non-Destructive: preserves all existing rows, media, and accounts.
-- ============================================================================

-- 1. Promote any posts/reels marked 'approved' (or approved in moderation queue) to 'published' + 'public'
UPDATE public.posts p
SET
  status = 'published',
  visibility = COALESCE(NULLIF(trim(p.visibility), ''), 'public'),
  updated_at = now()
WHERE lower(coalesce(p.status, '')) = 'approved'
   OR (
     lower(coalesce(p.status, 'review')) IN ('review', 'pending', 'draft', '')
     AND EXISTS (
       SELECT 1
       FROM public.content_moderation_queue q
       WHERE q.content_id = p.id
         AND lower(coalesce(q.content_type, '')) IN ('post', 'posts')
         AND lower(coalesce(q.status, '')) = 'approved'
     )
   );

UPDATE public.reels r
SET
  status = 'published',
  visibility = COALESCE(NULLIF(trim(r.visibility), ''), 'public'),
  updated_at = now()
WHERE lower(coalesce(r.status, '')) = 'approved'
   OR (
     lower(coalesce(r.status, 'review')) IN ('review', 'pending', 'draft', '')
     AND EXISTS (
       SELECT 1
       FROM public.content_moderation_queue q
       WHERE q.content_id = r.id
         AND lower(coalesce(q.content_type, '')) IN ('reel', 'reels')
         AND lower(coalesce(q.status, '')) = 'approved'
     )
   );

-- 2. Prevent anon permission denied on is_konecta_moderator() / is_konecta_admin() in SELECT RLS expressions
CREATE OR REPLACE FUNCTION public.is_konecta_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND lower(ur.role) IN ('admin', 'super_admin', 'moderator')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_konecta_moderator() TO anon, authenticated, service_role;

-- 3. Ensure posts & reels RLS policies expose all approved/published public content to everyone
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "posts_select_public_and_own" ON public.posts;
CREATE POLICY "posts_select_public_and_own"
ON public.posts
FOR SELECT
TO anon, authenticated
USING (
  (
    (status IS NULL OR lower(status) IN ('published', 'approved'))
    AND (visibility IS NULL OR lower(visibility) IN ('public', ''))
  )
  OR auth.uid() = author_id
  OR public.is_konecta_moderator()
);

ALTER TABLE public.reels ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "reels_select_public_and_own" ON public.reels;
CREATE POLICY "reels_select_public_and_own"
ON public.reels
FOR SELECT
TO anon, authenticated
USING (
  (
    (status IS NULL OR lower(status) IN ('published', 'approved'))
    AND (visibility IS NULL OR lower(visibility) IN ('public', ''))
  )
  OR auth.uid() = author_id
  OR public.is_konecta_moderator()
);
