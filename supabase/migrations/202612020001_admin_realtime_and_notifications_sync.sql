-- ============================================================================
-- KONECTA Angola — Idempotent Realtime & Admin Moderation RLS Synchronization
-- Preserves all existing data on project rrczdshxyuamtomuswmv
-- ============================================================================

-- 1. Ensure core social, messaging, notification and reel tables emit Realtime events
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'notifications',
    'messages',
    'conversation_members',
    'conversations',
    'posts',
    'post_media',
    'post_comments',
    'reels',
    'reel_comments',
    'reel_music_uses',
    'ideas',
    'admin_messages',
    'admin_message_recipients',
    'content_moderation_queue',
    'moderation_actions',
    'moderation_appeals',
    'reports',
    'comment_reports',
    'platform_pins',
    'app_announcements'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = v_table
      ) AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = v_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      END IF;
    END LOOP;
  END IF;
END $$;

-- 2. Ensure administrators and moderators can perform client-authenticated moderation actions
--    on static SPA deployments (e.g. Netlify) without leaking secrets.
DO $$
BEGIN
  -- Notifications: moderators/admins can insert decision/warning/message notifications for users
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'notifications') THEN
    DROP POLICY IF EXISTS konecta_mods_insert_notifications ON public.notifications;
    CREATE POLICY konecta_mods_insert_notifications
      ON public.notifications
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_konecta_moderator() OR user_id = auth.uid() OR actor_id = auth.uid());
  END IF;

  -- Reports & Comment Reports: moderators/admins can read & resolve
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'reports') THEN
    DROP POLICY IF EXISTS konecta_mods_all_reports ON public.reports;
    CREATE POLICY konecta_mods_all_reports
      ON public.reports
      FOR ALL
      TO authenticated
      USING (public.is_konecta_moderator() OR reporter_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR reporter_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'comment_reports') THEN
    DROP POLICY IF EXISTS konecta_mods_all_comment_reports ON public.comment_reports;
    CREATE POLICY konecta_mods_all_comment_reports
      ON public.comment_reports
      FOR ALL
      TO authenticated
      USING (public.is_konecta_moderator() OR reporter_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR reporter_id = auth.uid());
  END IF;

  -- Profiles: admins can update account_status / suspension / is_verified
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles') THEN
    DROP POLICY IF EXISTS konecta_admins_update_profiles ON public.profiles;
    CREATE POLICY konecta_admins_update_profiles
      ON public.profiles
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_admin() OR user_id = auth.uid())
      WITH CHECK (public.is_konecta_admin() OR user_id = auth.uid());
  END IF;

  -- Posts, Reels, Ideas, Post Comments, Reel Comments: moderators/admins can approve or remove
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'posts') THEN
    DROP POLICY IF EXISTS konecta_mods_manage_posts ON public.posts;
    CREATE POLICY konecta_mods_manage_posts
      ON public.posts
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_moderator() OR author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR author_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'reels') THEN
    DROP POLICY IF EXISTS konecta_mods_manage_reels ON public.reels;
    CREATE POLICY konecta_mods_manage_reels
      ON public.reels
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_moderator() OR author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR author_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ideas') THEN
    DROP POLICY IF EXISTS konecta_mods_manage_ideas ON public.ideas;
    CREATE POLICY konecta_mods_manage_ideas
      ON public.ideas
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_moderator() OR author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR author_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'post_comments') THEN
    DROP POLICY IF EXISTS konecta_mods_manage_post_comments ON public.post_comments;
    CREATE POLICY konecta_mods_manage_post_comments
      ON public.post_comments
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_moderator() OR author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR author_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'reel_comments') THEN
    DROP POLICY IF EXISTS konecta_mods_manage_reel_comments ON public.reel_comments;
    CREATE POLICY konecta_mods_manage_reel_comments
      ON public.reel_comments
      FOR UPDATE
      TO authenticated
      USING (public.is_konecta_moderator() OR author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR author_id = auth.uid());
  END IF;

  -- Content Moderation Queue, Moderation Actions, User Warnings, User Roles
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'content_moderation_queue') THEN
    DROP POLICY IF EXISTS konecta_mods_all_queue ON public.content_moderation_queue;
    CREATE POLICY konecta_mods_all_queue
      ON public.content_moderation_queue
      FOR ALL
      TO authenticated
      USING (public.is_konecta_moderator() OR submitted_by = auth.uid())
      WITH CHECK (public.is_konecta_moderator() OR submitted_by = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'moderation_actions') THEN
    DROP POLICY IF EXISTS konecta_mods_all_actions ON public.moderation_actions;
    CREATE POLICY konecta_mods_all_actions
      ON public.moderation_actions
      FOR ALL
      TO authenticated
      USING (public.is_konecta_moderator() OR target_author_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_warnings') THEN
    DROP POLICY IF EXISTS konecta_mods_all_warnings ON public.user_warnings;
    CREATE POLICY konecta_mods_all_warnings
      ON public.user_warnings
      FOR ALL
      TO authenticated
      USING (public.is_konecta_moderator() OR user_id = auth.uid())
      WITH CHECK (public.is_konecta_moderator());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_roles') THEN
    DROP POLICY IF EXISTS konecta_admins_manage_user_roles ON public.user_roles;
    CREATE POLICY konecta_admins_manage_user_roles
      ON public.user_roles
      FOR ALL
      TO authenticated
      USING (public.is_konecta_admin() OR user_id = auth.uid())
      WITH CHECK (public.is_konecta_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'platform_pins') THEN
    DROP POLICY IF EXISTS konecta_admins_manage_platform_pins ON public.platform_pins;
    CREATE POLICY konecta_admins_manage_platform_pins
      ON public.platform_pins
      FOR ALL
      TO authenticated
      USING (public.is_konecta_admin() OR is_active = true)
      WITH CHECK (public.is_konecta_admin());
  END IF;
END $$;
