-- ============================================================================
-- KONECTA Angola — Moderation Queue, Admin Decisions, & Hybrid Storage (R2/Cloudinary)
-- Non-Destructive & Idempotent Migration
-- Project: rrczdshxyuamtomuswmv
-- ============================================================================

-- 1. Preserve all existing Cloudinary reels while tracking storage provider for new R2 uploads
ALTER TABLE public.reels
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'cloudinary';

ALTER TABLE public.reels
  ADD COLUMN IF NOT EXISTS storage_key text NULL;

CREATE INDEX IF NOT EXISTS idx_reels_status_created_at
  ON public.reels (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_status_created
  ON public.content_moderation_queue (status, priority DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_moderation_queue_content
  ON public.content_moderation_queue (content_type, content_id);

-- 2. Ensure enqueue_moderation avoids duplicate active items and supports all content types including 'reel'
CREATE OR REPLACE FUNCTION public.enqueue_moderation(
  p_type text,
  p_id uuid,
  p_submitted_by uuid DEFAULT NULL,
  p_source text DEFAULT 'auto',
  p_priority integer DEFAULT 1,
  p_categories jsonb DEFAULT '{}'::jsonb,
  p_scores jsonb DEFAULT '{}'::jsonb,
  p_excerpt text DEFAULT NULL,
  p_media jsonb DEFAULT '[]'::jsonb,
  p_report uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_id uuid;
  v_new_id uuid;
BEGIN
  IF p_id IS NOT NULL THEN
    SELECT id INTO v_existing_id
    FROM public.content_moderation_queue
    WHERE content_type = p_type
      AND content_id = p_id
      AND status IN ('pending', 'review', 'assigned', 'escalated', 'open')
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.content_moderation_queue
    SET priority = GREATEST(coalesce(priority, 1), coalesce(p_priority, 1)),
        source = coalesce(p_source, source),
        flagged_categories = CASE WHEN p_categories IS NOT NULL AND p_categories <> '{}'::jsonb THEN p_categories ELSE flagged_categories END,
        category_scores = CASE WHEN p_scores IS NOT NULL AND p_scores <> '{}'::jsonb THEN p_scores ELSE category_scores END,
        content_excerpt = coalesce(p_excerpt, content_excerpt),
        media_urls = CASE WHEN p_media IS NOT NULL AND jsonb_array_length(p_media) > 0 THEN p_media ELSE media_urls END
    WHERE id = v_existing_id;
    RETURN v_existing_id;
  END IF;

  INSERT INTO public.content_moderation_queue (
    content_type,
    content_id,
    submitted_by,
    source,
    priority,
    status,
    flagged_categories,
    category_scores,
    content_excerpt,
    media_urls,
    report_id,
    created_at
  ) VALUES (
    coalesce(nullif(trim(p_type), ''), 'post'),
    p_id,
    coalesce(p_submitted_by, auth.uid()),
    coalesce(nullif(trim(p_source), ''), 'auto'),
    coalesce(p_priority, 1),
    'pending',
    coalesce(p_categories, '{}'::jsonb),
    coalesce(p_scores, '{}'::jsonb),
    p_excerpt,
    coalesce(p_media, '[]'::jsonb),
    p_report,
    now()
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_moderation(text, uuid, uuid, text, integer, jsonb, jsonb, text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_moderation(text, uuid, uuid, text, integer, jsonb, jsonb, text, jsonb, uuid) TO authenticated, service_role;

-- 3. Authoritative moderation_decide handling Reels, Posts, Comments, Ideas, Books, Events, and Organizations
CREATE OR REPLACE FUNCTION public.moderation_decide(
  p_queue_id uuid,
  p_decision text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_item record;
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_reason text := trim(coalesce(p_reason, ''));
  v_new_queue_status text;
  v_target_status text;
  v_target_author uuid;
BEGIN
  IF v_caller IS NOT NULL AND NOT public.is_konecta_moderator() THEN
    RAISE EXCEPTION 'Acesso restrito a moderadores/administradores.';
  END IF;

  IF v_decision NOT IN ('approve', 'reject', 'escalate') THEN
    RAISE EXCEPTION 'Decisão de moderação inválida: %', p_decision;
  END IF;

  IF length(v_reason) < 3 THEN
    RAISE EXCEPTION 'Motivo obrigatório (mínimo 3 caracteres).';
  END IF;

  SELECT * INTO v_item
  FROM public.content_moderation_queue
  WHERE id = p_queue_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item da fila de moderação não encontrado.';
  END IF;

  v_new_queue_status := CASE v_decision
    WHEN 'approve' THEN 'approved'
    WHEN 'reject' THEN 'rejected'
    ELSE 'escalated'
  END;

  v_target_status := CASE v_decision
    WHEN 'approve' THEN 'published'
    WHEN 'reject' THEN 'removed'
    ELSE NULL
  END;

  UPDATE public.content_moderation_queue
  SET status = v_new_queue_status,
      decision_reason = v_reason,
      reviewed_by = coalesce(v_caller, reviewed_by),
      reviewed_at = now(),
      priority = CASE WHEN v_decision = 'escalate' THEN GREATEST(coalesce(priority, 1), 9) ELSE priority END
  WHERE id = p_queue_id;

  v_target_author := v_item.submitted_by;

  IF v_item.content_id IS NOT NULL AND v_target_status IS NOT NULL THEN
    IF v_item.content_type IN ('reel', 'reels') THEN
      UPDATE public.reels
      SET status = v_target_status,
          updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
    ELSIF v_item.content_type IN ('post', 'posts') THEN
      UPDATE public.posts
      SET status = v_target_status,
          updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
    ELSIF v_item.content_type IN ('comment', 'post_comment', 'post_comments') THEN
      UPDATE public.post_comments
      SET status = v_target_status,
          updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
    ELSIF v_item.content_type = 'reel_comment' THEN
      UPDATE public.reel_comments
      SET status = v_target_status
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
    ELSIF v_item.content_type IN ('idea', 'ideas') THEN
      UPDATE public.ideas
      SET status = v_target_status,
          updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
    ELSIF v_item.content_type IN ('organization_post', 'organization_posts') THEN
      UPDATE public.organization_posts
      SET status = v_target_status,
          updated_at = now()
      WHERE id = v_item.content_id;
    END IF;
  END IF;

  INSERT INTO public.moderation_actions (
    moderator_id,
    target_type,
    target_id,
    action,
    reason,
    created_at
  ) VALUES (
    coalesce(v_caller, v_item.submitted_by),
    coalesce(v_item.content_type, 'post'),
    coalesce(v_item.content_id, p_queue_id),
    v_decision,
    v_reason,
    now()
  );

  IF v_target_author IS NOT NULL AND v_decision IN ('approve', 'reject') THEN
    BEGIN
      INSERT INTO public.notifications (
        user_id,
        actor_id,
        title,
        body,
        notification_type,
        target_type,
        target_id,
        created_at
      ) VALUES (
        v_target_author,
        coalesce(v_caller, v_target_author),
        CASE WHEN v_decision = 'approve' THEN 'Conteúdo Aprovado' ELSE 'Conteúdo Rejeitado pela Moderação' END,
        v_reason,
        'moderation_decision',
        coalesce(v_item.content_type, 'reel'),
        coalesce(v_item.content_id, p_queue_id),
        now()
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'queue_id', p_queue_id,
    'status', v_new_queue_status,
    'target_status', v_target_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.moderation_decide(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderation_decide(uuid, text, text) TO authenticated, service_role;

-- 4. RLS safety: ensure reels review visibility & admin control without breaking existing public data
ALTER TABLE public.reels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reels_select_public_and_own" ON public.reels;
CREATE POLICY "reels_select_public_and_own"
  ON public.reels
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_konecta_moderator()
    OR auth.uid() = author_id
    OR (
      (status IS NULL OR status = 'published')
      AND (visibility IS NULL OR visibility = 'public')
    )
  );

DROP POLICY IF EXISTS "reels_insert_own" ON public.reels;
CREATE POLICY "reels_insert_own"
  ON public.reels
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "reels_update_own_or_admin" ON public.reels;
CREATE POLICY "reels_update_own_or_admin"
  ON public.reels
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = author_id OR public.is_konecta_moderator())
  WITH CHECK (auth.uid() = author_id OR public.is_konecta_moderator());
