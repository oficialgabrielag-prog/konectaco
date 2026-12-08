-- ============================================================================
-- KONECTA Angola — Idempotent Sync for content_moderation_queue & moderation_decide
-- Preserves all existing data on project rrczdshxyuamtomuswmv
-- ============================================================================

-- Ensure optional audit columns exist safely on content_moderation_queue
ALTER TABLE public.content_moderation_queue
  ADD COLUMN IF NOT EXISTS reviewed_by uuid NULL;

ALTER TABLE public.content_moderation_queue
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NULL;

-- Recreate moderation_decide cleanly:
-- - Prevents duplicate decisions on already approved/rejected items
-- - Synchronizes content_moderation_queue + target table status
-- - Writes a single authoritative moderation_actions audit row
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
  v_action_id uuid;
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
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item da fila de moderação não encontrado.';
  END IF;

  v_new_queue_status := CASE v_decision
    WHEN 'approve' THEN 'approved'
    WHEN 'reject' THEN 'rejected'
    ELSE 'escalated'
  END;

  IF lower(coalesce(v_item.status, '')) IN ('approved', 'rejected')
     AND lower(coalesce(v_item.status, '')) = v_new_queue_status THEN
    RAISE EXCEPTION 'Este item já se encontra com a decisão aplicada (%).', v_item.status;
  END IF;

  v_target_status := CASE v_decision
    WHEN 'approve' THEN 'published'
    WHEN 'reject' THEN 'removed'
    ELSE NULL
  END;

  UPDATE public.content_moderation_queue
  SET status = v_new_queue_status,
      decision_reason = v_reason,
      assigned_to = coalesce(v_caller, assigned_to),
      reviewed_by = coalesce(v_caller, reviewed_by),
      reviewed_at = now(),
      updated_at = now(),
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
    target_author_id,
    action,
    reason,
    created_at
  ) VALUES (
    coalesce(v_caller, v_item.submitted_by),
    coalesce(v_item.content_type, 'post'),
    coalesce(v_item.content_id, p_queue_id),
    v_target_author,
    CASE v_decision WHEN 'approve' THEN 'approve_content' WHEN 'reject' THEN 'remove_content' ELSE 'escalate' END,
    v_reason,
    now()
  )
  RETURNING id INTO v_action_id;

  UPDATE public.content_moderation_queue
  SET action_id = v_action_id
  WHERE id = p_queue_id;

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
    'action_id', v_action_id,
    'status', v_new_queue_status,
    'target_status', v_target_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.moderation_decide(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.moderation_decide(uuid, text, text) TO authenticated, service_role;
