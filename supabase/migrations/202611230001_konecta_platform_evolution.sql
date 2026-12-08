-- ============================================================================
-- KONECTA Angola — Platform Evolution Migration (Non-Destructive & Idempotent)
-- Project: rrczdshxyuamtomuswmv
-- Scope:
--   1. Strict RBAC via user_roles + is_konecta_admin() (NO user_metadata trust)
--   2. User Account Status & Warnings (user_warnings, profiles status columns)
--   3. Permanent Footer Pins (platform_pins) & Official Platform Link support
--   4. Admin Messaging & Read Receipts (admin_messages, admin_message_recipients)
--   5. Persistent Didit LIVE Webhook Audit & Idempotency (didit_webhook_events)
--   6. Auto-linking triggers: reports & comment_reports -> content_moderation_queue
--   7. Supabase Realtime Publication & Grants
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Ensure strict RBAC helper functions (based solely on public.user_roles)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_konecta_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND lower(ur.role) IN ('admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_konecta_moderator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND lower(ur.role) IN ('admin', 'super_admin', 'moderator')
  );
$$;

REVOKE ALL ON FUNCTION public.is_konecta_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_konecta_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_konecta_moderator() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_konecta_moderator() TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. User Account Status & Warnings
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'active';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspended_until timestamptz NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason text NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_account_status
  ON public.profiles (account_status);

CREATE OR REPLACE FUNCTION public.is_user_suspended(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = uid
      AND lower(coalesce(p.account_status, 'active')) = 'suspended'
      AND (p.suspended_until IS NULL OR p.suspended_until > now())
  );
$$;

REVOKE ALL ON FUNCTION public.is_user_suspended(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_user_suspended(uuid) TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.user_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  issued_by uuid NOT NULL,
  reason text NOT NULL,
  severity text NOT NULL DEFAULT 'warning' CHECK (severity IN ('notice', 'warning', 'severe')),
  related_report_id uuid NULL,
  expires_at timestamptz NULL,
  acknowledged_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_warnings_user_id_created
  ON public.user_warnings (user_id, created_at DESC);

ALTER TABLE public.user_warnings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_warnings_admin_all ON public.user_warnings;
CREATE POLICY user_warnings_admin_all
  ON public.user_warnings
  FOR ALL
  TO authenticated
  USING (public.is_konecta_admin())
  WITH CHECK (public.is_konecta_admin());

DROP POLICY IF EXISTS user_warnings_owner_select ON public.user_warnings;
CREATE POLICY user_warnings_owner_select
  ON public.user_warnings
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS user_warnings_owner_ack ON public.user_warnings;
CREATE POLICY user_warnings_owner_ack
  ON public.user_warnings
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_warnings TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Permanent Footer Pins (platform_pins)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_pins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL DEFAULT 'announcement',
  content_id text NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  tag text NOT NULL DEFAULT 'Destaque Oficial',
  route text NULL,
  link_url text NULL,
  pinned_by uuid NULL,
  author_name text NULL,
  is_active boolean NOT NULL DEFAULT true,
  priority integer NOT NULL DEFAULT 0,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_platform_pins_active_priority
  ON public.platform_pins (is_active, priority DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_pins_expires_at
  ON public.platform_pins (expires_at);

-- Deduplicate active pinned content items of same (content_type, content_id)
CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_pins_active_content
  ON public.platform_pins (content_type, content_id)
  WHERE is_active = true AND content_id IS NOT NULL;

ALTER TABLE public.platform_pins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_pins_public_read ON public.platform_pins;
CREATE POLICY platform_pins_public_read
  ON public.platform_pins
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_konecta_admin()
    OR (
      is_active = true
      AND starts_at <= now()
      AND (expires_at IS NULL OR expires_at > now())
    )
  );

DROP POLICY IF EXISTS platform_pins_admin_insert ON public.platform_pins;
CREATE POLICY platform_pins_admin_insert
  ON public.platform_pins
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_konecta_admin());

DROP POLICY IF EXISTS platform_pins_admin_update ON public.platform_pins;
CREATE POLICY platform_pins_admin_update
  ON public.platform_pins
  FOR UPDATE
  TO authenticated
  USING (public.is_konecta_admin())
  WITH CHECK (public.is_konecta_admin());

DROP POLICY IF EXISTS platform_pins_admin_delete ON public.platform_pins;
CREATE POLICY platform_pins_admin_delete
  ON public.platform_pins
  FOR DELETE
  TO authenticated
  USING (public.is_konecta_admin());

GRANT SELECT ON public.platform_pins TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_pins TO authenticated, service_role;

-- Ensure app_announcements supports key/value official platform config non-destructively
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'app_announcements'
  ) THEN
    ALTER TABLE public.app_announcements
      ADD COLUMN IF NOT EXISTS announcement_key text NULL;
    ALTER TABLE public.app_announcements
      ADD COLUMN IF NOT EXISTS action_url text NULL;
    ALTER TABLE public.app_announcements
      ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Admin Messaging & Recipient Read Receipts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  message_type text NOT NULL DEFAULT 'official_notice'
    CHECK (message_type IN ('individual', 'broadcast', 'group', 'official_notice', 'platform_update')),
  target_scope text NOT NULL DEFAULT 'all'
    CHECK (target_scope IN ('individual', 'group', 'all')),
  target_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  action_url text NULL,
  send_push boolean NOT NULL DEFAULT false,
  recipient_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_messages_created_at
  ON public.admin_messages (created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_message_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.admin_messages(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL,
  notification_id uuid NULL,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_message_recipients_recipient
  ON public.admin_message_recipients (recipient_id, read_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_message_recipients_message
  ON public.admin_message_recipients (message_id, read_at);

ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_message_recipients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_messages_admin_all ON public.admin_messages;
CREATE POLICY admin_messages_admin_all
  ON public.admin_messages
  FOR ALL
  TO authenticated
  USING (public.is_konecta_admin())
  WITH CHECK (public.is_konecta_admin());

DROP POLICY IF EXISTS admin_messages_recipient_select ON public.admin_messages;
CREATE POLICY admin_messages_recipient_select
  ON public.admin_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admin_message_recipients amr
      WHERE amr.message_id = id
        AND amr.recipient_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS admin_msg_recipients_admin_all ON public.admin_message_recipients;
CREATE POLICY admin_msg_recipients_admin_all
  ON public.admin_message_recipients
  FOR ALL
  TO authenticated
  USING (public.is_konecta_admin())
  WITH CHECK (public.is_konecta_admin());

DROP POLICY IF EXISTS admin_msg_recipients_own_select ON public.admin_message_recipients;
CREATE POLICY admin_msg_recipients_own_select
  ON public.admin_message_recipients
  FOR SELECT
  TO authenticated
  USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS admin_msg_recipients_own_update ON public.admin_message_recipients;
CREATE POLICY admin_msg_recipients_own_update
  ON public.admin_message_recipients
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_messages TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_message_recipients TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 5. Persistent Didit LIVE Webhook Audit & Idempotency
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.didit_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE,
  session_id text NULL,
  workflow_id text NULL,
  workflow_type text NULL,
  vendor_data text NULL,
  target_type text NULL,
  target_id text NULL,
  raw_decision text NULL,
  mapped_status text NULL,
  badge_granted boolean NOT NULL DEFAULT false,
  signature_method text NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_didit_webhook_events_session
  ON public.didit_webhook_events (session_id, created_at DESC);

ALTER TABLE public.didit_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS didit_webhook_events_admin_select ON public.didit_webhook_events;
CREATE POLICY didit_webhook_events_admin_select
  ON public.didit_webhook_events
  FOR SELECT
  TO authenticated
  USING (public.is_konecta_admin());

GRANT SELECT, INSERT, UPDATE ON public.didit_webhook_events TO service_role;
GRANT SELECT ON public.didit_webhook_events TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. Auto-Link reports & comment_reports -> content_moderation_queue
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.konecta_enqueue_report_to_moderation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_content_type text;
  v_content_id uuid;
  v_reason text;
  v_reporter uuid;
  v_excerpt text;
BEGIN
  IF TG_TABLE_NAME = 'comment_reports' THEN
    v_content_type := 'comment';
    v_content_id := NEW.comment_id;
    v_reason := coalesce(NEW.reason, 'Comentário denunciado');
    v_reporter := NEW.reporter_id;
    SELECT left(coalesce(pc.body, ''), 240)
      INTO v_excerpt
      FROM public.post_comments pc
      WHERE pc.id = NEW.comment_id
      LIMIT 1;
  ELSE
    v_content_type := coalesce(NEW.target_type, 'post');
    v_content_id := CASE
      WHEN coalesce(NEW.target_id::text, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN NEW.target_id::uuid
      ELSE NULL
    END;
    v_reason := coalesce(NEW.reason, 'Conteúdo denunciado');
    v_reporter := NEW.reporter_id;
    v_excerpt := NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.content_moderation_queue q
    WHERE q.report_id = NEW.id
  ) THEN
    RETURN NEW;
  END IF;

  BEGIN
    INSERT INTO public.content_moderation_queue (
      content_type,
      content_id,
      report_id,
      submitted_by,
      source,
      priority,
      status,
      content_excerpt,
      decision_reason,
      created_at
    ) VALUES (
      v_content_type,
      v_content_id,
      NEW.id,
      v_reporter,
      'report',
      8,
      'pending',
      v_excerpt,
      v_reason,
      now()
    );
  EXCEPTION WHEN OTHERS THEN
    -- Non-blocking fallback so user report submission always succeeds
    NULL;
  END;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'reports'
  ) THEN
    DROP TRIGGER IF EXISTS trg_reports_enqueue_moderation ON public.reports;
    CREATE TRIGGER trg_reports_enqueue_moderation
      AFTER INSERT ON public.reports
      FOR EACH ROW
      EXECUTE FUNCTION public.konecta_enqueue_report_to_moderation();
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'comment_reports'
  ) THEN
    DROP TRIGGER IF EXISTS trg_comment_reports_enqueue_moderation ON public.comment_reports;
    CREATE TRIGGER trg_comment_reports_enqueue_moderation
      AFTER INSERT ON public.comment_reports
      FOR EACH ROW
      EXECUTE FUNCTION public.konecta_enqueue_report_to_moderation();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. Realtime Publication Synchronization (Non-Destructive)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'platform_pins',
    'admin_messages',
    'admin_message_recipients',
    'user_warnings',
    'reports',
    'comment_reports',
    'content_moderation_queue',
    'moderation_actions',
    'moderation_appeals',
    'app_announcements',
    'reel_music_uses',
    'profile_verification_requests',
    'organization_verification_requests',
    'user_presence'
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
