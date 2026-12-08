CREATE OR REPLACE FUNCTION public.moderation_decide(
  p_queue_id uuid,
  p_decision text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_item public.content_moderation_queue%rowtype;
  v_decision text := lower(trim(coalesce(p_decision, '')));
  v_reason text := trim(coalesce(p_reason, ''));
  v_new_queue_status text;
  v_target_status text;
  v_target_author uuid;
  v_rows integer := 0;
BEGIN
  IF v_caller IS NULL OR NOT public.is_konecta_moderator() THEN
    RAISE EXCEPTION 'Acesso restrito a moderadores/administradores.' USING ERRCODE = '42501';
  END IF;

  IF v_decision NOT IN ('approve', 'reject', 'escalate') THEN
    RAISE EXCEPTION 'Decisão de moderação inválida.' USING ERRCODE = '22023';
  END IF;

  IF length(v_reason) < 3 THEN
    IF v_decision = 'approve' THEN
      v_reason := 'Aprovado pela moderação.';
    ELSE
      RAISE EXCEPTION 'Indica um motivo com pelo menos 3 caracteres.' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT q.* INTO v_item
  FROM public.content_moderation_queue q
  WHERE (q.id = p_queue_id OR q.content_id = p_queue_id)
    AND q.status IN ('pending', 'assigned', 'escalated')
  ORDER BY CASE WHEN q.id = p_queue_id THEN 0 ELSE 1 END, q.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item pendente não encontrado. Atualiza a fila e tenta novamente.' USING ERRCODE = 'P0002';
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

  v_target_author := coalesce(v_item.content_author_id, v_item.submitted_by);

  IF v_item.content_id IS NOT NULL AND v_target_status IS NOT NULL THEN
    IF v_item.content_type IN ('organization_post', 'organization_posts') THEN
      UPDATE public.organization_posts
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;

    ELSIF v_item.content_type IN ('reel', 'reels') THEN
      UPDATE public.reels
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;

    ELSIF v_item.content_type IN ('post', 'posts', 'photo', 'story') THEN
      UPDATE public.posts
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;

    ELSIF v_item.content_type IN ('video', 'videos') THEN
      UPDATE public.videos
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;

    ELSIF v_item.content_type IN ('comment', 'post_comment', 'post_comments') THEN
      UPDATE public.post_comments
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;

    ELSIF v_item.content_type = 'reel_comment' THEN
      RAISE EXCEPTION 'A moderação de comentários de Reels ainda não está configurada no esquema.' USING ERRCODE = '0A000';

    ELSIF v_item.content_type IN ('idea', 'ideas') THEN
      UPDATE public.ideas
      SET status = v_target_status, updated_at = now()
      WHERE id = v_item.content_id
      RETURNING author_id INTO v_target_author;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
    END IF;

    IF v_rows = 0 THEN
      RAISE EXCEPTION 'O conteúdo associado a este pedido já não existe ou o tipo não é suportado. Nada foi aprovado. Atualiza a fila.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  UPDATE public.content_moderation_queue
  SET status = v_new_queue_status,
      decision_reason = v_reason,
      reviewed_at = now(),
      assigned_to = CASE WHEN v_decision = 'escalate' THEN assigned_to ELSE coalesce(assigned_to, v_caller) END,
      priority = CASE WHEN v_decision = 'escalate' THEN greatest(coalesce(priority, 1), 9) ELSE priority END
  WHERE id = v_item.id;

  INSERT INTO public.moderation_actions
    (moderator_id, target_type, target_id, action, reason, target_author_id, created_at)
  VALUES
    (v_caller, coalesce(v_item.content_type, 'post'),
     coalesce(v_item.content_id, v_item.id), v_decision, v_reason,
     v_target_author, now());

  IF v_target_author IS NOT NULL AND v_decision IN ('approve', 'reject') THEN
    BEGIN
      INSERT INTO public.notifications
        (user_id, actor_id, title, body, notification_type, target_type, target_id, created_at)
      VALUES
        (v_target_author, v_caller,
         CASE WHEN v_decision = 'approve' THEN 'Conteúdo aprovado' ELSE 'Conteúdo removido pela moderação' END,
         v_reason, 'moderation_decision', coalesce(v_item.content_type, 'post'),
         coalesce(v_item.content_id, v_item.id), now());
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Não foi possível criar a notificação de moderação: %', SQLERRM;
    END;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'queue_id', v_item.id,
    'content_id', v_item.content_id,
    'status', v_new_queue_status,
    'target_status', v_target_status
  );
END;
$function$;
