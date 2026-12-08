import type { SupabaseClient } from '@supabase/supabase-js';

export type PostVisibilityIssueCode =
  | 'OK'
  | 'NOT_IN_DB'
  | 'STATUS_NOT_PUBLISHED'
  | 'VISIBILITY_NOT_PUBLIC'
  | 'RLS_HIDDEN_FROM_OTHERS'
  | 'JOIN_OR_MEDIA_RLS_BLOCKED';

export interface PostRowSnapshot {
  id: string;
  author_id?: string | null;
  body?: string | null;
  content?: string | null;
  status?: string | null;
  visibility?: string | null;
  community_id?: string | null;
  created_at?: string | null;
}

export interface PostDiagnosticItem {
  id: string;
  author_id: string | null;
  created_at: string | null;
  body_excerpt: string;
  status: string | null;
  visibility: string | null;
  community_id: string | null;
  in_database: boolean;
  visible_to_author: boolean;
  visible_to_public: boolean;
  visible_via_feed_join: boolean;
  in_local_cache_only: boolean;
  media_count_author: number;
  media_count_public: number;
  issue_code: PostVisibilityIssueCode;
  diagnosis_pt: string;
}

export interface TableRlsCheckResult {
  table: string;
  anon_readable: boolean;
  anon_count: number;
  anon_error: string | null;
  auth_readable: boolean;
  auth_count: number;
  auth_error: string | null;
  service_count?: number | null;
  diagnosis: string;
}

export interface ProbeStepResult {
  step: string;
  passed: boolean;
  detail: string;
}

export interface WriteReadProbeResult {
  executed: boolean;
  inserted_id: string | null;
  insert_error: string | null;
  author_read_ok: boolean;
  public_read_ok: boolean;
  feed_join_read_ok: boolean;
  post_status_after_insert: string | null;
  post_visibility_after_insert: string | null;
  cleanup_ok: boolean;
  cleanup_error: string | null;
  diagnosis: string;
  steps: ProbeStepResult[];
}

export interface PostsRlsAuditReport {
  timestamp: string;
  target_user_id: string | null;
  service_role_available: boolean;
  summary: {
    healthy: boolean;
    total_checked: number;
    ok_count: number;
    rls_blocked_count: number;
    status_hidden_count: number;
    visibility_hidden_count: number;
    local_cache_only_count: number;
    join_blocked_count: number;
    headline_pt: string;
    likely_root_causes: string[];
  };
  table_checks: TableRlsCheckResult[];
  posts: PostDiagnosticItem[];
  sql_remediation: string;
}

export const RECOMMENDED_POSTS_RLS_SQL = `-- 1) Verificar políticas RLS atuais nas tabelas do feed e reels
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('posts', 'post_media', 'post_comments', 'post_reactions', 'reels', 'reel_comments', 'reel_reactions', 'profiles', 'communities')
ORDER BY tablename, policyname;

-- 2) Garantir leitura pública de publicações aprovadas ('published' ou NULL) e visíveis ('public' ou NULL),
-- mantendo posts em 'review' ou 'draft' visíveis apenas ao próprio autor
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
);

DROP POLICY IF EXISTS "posts_insert_own" ON public.posts;
CREATE POLICY "posts_insert_own"
ON public.posts
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "posts_update_own" ON public.posts;
CREATE POLICY "posts_update_own"
ON public.posts
FOR UPDATE
TO authenticated
USING (auth.uid() = author_id)
WITH CHECK (auth.uid() = author_id);

-- 3) Garantir leitura pública de Reels aprovados ('published', 'approved' ou NULL) e visíveis ('public', '' ou NULL)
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
);

-- 4) Garantir que tabelas relacionadas no join do feed não bloqueiam a query principal para outros utilizadores
ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "post_media_select_public" ON public.post_media;
CREATE POLICY "post_media_select_public"
ON public.post_media
FOR SELECT
TO anon, authenticated
USING (true);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public"
ON public.profiles
FOR SELECT
TO anon, authenticated
USING (visibility IS NULL OR visibility = 'public' OR auth.uid() = user_id);

ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "communities_select_public" ON public.communities;
CREATE POLICY "communities_select_public"
ON public.communities
FOR SELECT
TO anon, authenticated
USING (visibility IS NULL OR visibility = 'public' OR auth.uid() = owner_id);`;

export function classifyPostVisibility(input: {
  inDatabase: boolean;
  inLocalCacheOnly?: boolean;
  status?: string | null;
  visibility?: string | null;
  visibleToAuthor: boolean;
  visibleToPublic: boolean;
  visibleViaFeedJoin: boolean;
}): { issue_code: PostVisibilityIssueCode; diagnosis_pt: string } {
  if (!input.inDatabase || input.inLocalCacheOnly) {
    return {
      issue_code: 'NOT_IN_DB',
      diagnosis_pt:
        'A publicação existe apenas no cache local (localStorage) e não foi encontrada na tabela public.posts do Supabase.'
    };
  }

  const normalizedStatus = input.status ?? null;
  if (normalizedStatus !== null && normalizedStatus !== 'published') {
    return {
      issue_code: 'STATUS_NOT_PUBLISHED',
      diagnosis_pt: `A publicação está com status="${normalizedStatus}" (não está "published"); por isso aparece só para o autor e fica oculta para outros utilizadores.`
    };
  }

  const normalizedVisibility = input.visibility ?? null;
  if (normalizedVisibility !== null && normalizedVisibility !== 'public') {
    return {
      issue_code: 'VISIBILITY_NOT_PUBLIC',
      diagnosis_pt: `A publicação tem visibility="${normalizedVisibility}", impedindo que outros utilizadores a vejam.`
    };
  }

  if (!input.visibleToPublic) {
    return {
      issue_code: 'RLS_HIDDEN_FROM_OTHERS',
      diagnosis_pt:
        'A publicação está "published" e "public", mas outro utilizador/anon não consegue lê-la via SELECT — política RLS na tabela public.posts está a restringir a leitura ao autor.'
    };
  }

  if (!input.visibleViaFeedJoin) {
    return {
      issue_code: 'JOIN_OR_MEDIA_RLS_BLOCKED',
      diagnosis_pt:
        'O registo em public.posts é legível diretamente, mas falhou ou foi filtrado na consulta composta do feed (joins com post_media/post_comments/post_reactions/communities).'
    };
  }

  return {
    issue_code: 'OK',
    diagnosis_pt: 'Inserida no Supabase e visível publicamente para outros utilizadores.'
  };
}

export function summarizeAuditReport(
  posts: PostDiagnosticItem[],
  tableChecks: TableRlsCheckResult[]
): PostsRlsAuditReport['summary'] {
  const total_checked = posts.length;
  const ok_count = posts.filter((p) => p.issue_code === 'OK').length;
  const rls_blocked_count = posts.filter((p) => p.issue_code === 'RLS_HIDDEN_FROM_OTHERS').length;
  const status_hidden_count = posts.filter((p) => p.issue_code === 'STATUS_NOT_PUBLISHED').length;
  const visibility_hidden_count = posts.filter((p) => p.issue_code === 'VISIBILITY_NOT_PUBLIC').length;
  const local_cache_only_count = posts.filter((p) => p.issue_code === 'NOT_IN_DB').length;
  const join_blocked_count = posts.filter((p) => p.issue_code === 'JOIN_OR_MEDIA_RLS_BLOCKED').length;

  const likely_root_causes: string[] = [];

  if (rls_blocked_count > 0) {
    likely_root_causes.push(
      `${rls_blocked_count} publicação(ões) publicada(s) estão bloqueadas por RLS para outros utilizadores na tabela public.posts.`
    );
  }
  if (status_hidden_count > 0) {
    likely_root_causes.push(
      `${status_hidden_count} publicação(ões) ficaram com status diferente de "published" (ex.: "review" após moderação ou trigger) e ficam visíveis apenas para o autor.`
    );
  }
  if (visibility_hidden_count > 0) {
    likely_root_causes.push(
      `${visibility_hidden_count} publicação(ões) não têm visibility="public".`
    );
  }
  if (local_cache_only_count > 0) {
    likely_root_causes.push(
      `${local_cache_only_count} publicação(ões) existem apenas no localStorage do navegador atual e nunca foram gravadas no Supabase.`
    );
  }
  if (join_blocked_count > 0) {
    likely_root_causes.push(
      `${join_blocked_count} publicação(ões) falham na consulta com joins do feed.`
    );
  }

  const restrictedTables = tableChecks.filter((t) => !t.anon_readable || (t.auth_count > 0 && t.anon_count === 0));
  for (const tbl of restrictedTables) {
    if (tbl.table === 'content_moderation_queue') continue;
    likely_root_causes.push(
      `Tabela "${tbl.table}": ${tbl.diagnosis}`
    );
  }

  const hasIssues =
    rls_blocked_count > 0 ||
    status_hidden_count > 0 ||
    visibility_hidden_count > 0 ||
    local_cache_only_count > 0 ||
    join_blocked_count > 0;

  const healthy = !hasIssues && restrictedTables.every((t) => t.table === 'content_moderation_queue');

  let headline_pt = 'Nenhuma publicação encontrada para diagnosticar.';
  if (total_checked > 0 && healthy) {
    headline_pt = `Todas as ${total_checked} publicações verificadas estão gravadas no Supabase e visíveis para outros utilizadores.`;
  } else if (hasIssues) {
    headline_pt = `Detetados problemas de visibilidade em ${total_checked - ok_count} de ${total_checked} publicações verificadas.`;
  } else if (!healthy && restrictedTables.length > 0) {
    headline_pt = 'Detetadas restrições RLS em tabelas auxiliares do feed (ex.: profiles/communities).';
  }

  return {
    healthy,
    total_checked,
    ok_count,
    rls_blocked_count,
    status_hidden_count,
    visibility_hidden_count,
    local_cache_only_count,
    join_blocked_count,
    headline_pt,
    likely_root_causes
  };
}

const FEED_TABLES = [
  'posts',
  'post_media',
  'post_comments',
  'post_reactions',
  'reels',
  'reel_comments',
  'reel_reactions',
  'profiles',
  'communities',
  'content_moderation_queue'
] as const;

export async function inspectTableRls(params: {
  authClient: SupabaseClient;
  anonClient: SupabaseClient;
  serviceClient?: SupabaseClient | null;
}): Promise<TableRlsCheckResult[]> {
  const { authClient, anonClient, serviceClient } = params;
  const results: TableRlsCheckResult[] = [];

  for (const table of FEED_TABLES) {
    const [anonRes, authRes, svcRes] = await Promise.all([
      anonClient.from(table).select('*', { count: 'exact', head: false }).limit(20),
      authClient.from(table).select('*', { count: 'exact', head: false }).limit(20),
      serviceClient
        ? serviceClient.from(table).select('*', { count: 'exact', head: false }).limit(20)
        : Promise.resolve(null)
    ]);

    const anonCount = typeof anonRes.count === 'number' ? anonRes.count : (anonRes.data?.length ?? 0);
    const authCount = typeof authRes.count === 'number' ? authRes.count : (authRes.data?.length ?? 0);
    const serviceCount = svcRes
      ? typeof svcRes.count === 'number'
        ? svcRes.count
        : (svcRes.data?.length ?? 0)
      : null;

    const anonReadable = !anonRes.error;
    const authReadable = !authRes.error;

    let diagnosis = 'Leitura pública OK.';
    if (table === 'content_moderation_queue') {
      diagnosis = anonReadable
        ? 'Aviso: fila de moderação exposta a utilizadores anónimos.'
        : 'Protegida corretamente contra leitura anónima.';
    } else if (!anonReadable) {
      diagnosis = `Leitura bloqueada para outros utilizadores/anon (${anonRes.error?.message}).`;
    } else if (serviceCount !== null && serviceCount > 0 && anonCount === 0) {
      diagnosis = `Existem ${serviceCount} registo(s) reais na BD, mas 0 visíveis para anon/outros utilizadores (RLS restritivo).`;
    } else if (authCount > 0 && anonCount === 0) {
      diagnosis = `Utilizador autenticado vê ${authCount} registo(s), mas outro leitor/anon vê 0 (política SELECT exige autenticação ou author_id = auth.uid()).`;
    } else if (serviceCount !== null && anonCount < serviceCount) {
      diagnosis = `${anonCount} de ${serviceCount} registos visíveis publicamente (parcialmente filtrado por status/visibility/RLS).`;
    }

    results.push({
      table,
      anon_readable: anonReadable,
      anon_count: anonCount,
      anon_error: anonRes.error?.message || null,
      auth_readable: authReadable,
      auth_count: authCount,
      auth_error: authRes.error?.message || null,
      service_count: serviceCount,
      diagnosis
    });
  }

  return results;
}

export async function runPostsRlsAudit(params: {
  authClient: SupabaseClient;
  anonClient: SupabaseClient;
  serviceClient?: SupabaseClient | null;
  userId?: string | null;
  limit?: number;
  localCachedPosts?: PostRowSnapshot[];
}): Promise<PostsRlsAuditReport> {
  const { authClient, anonClient, serviceClient = null, userId = null, limit = 15, localCachedPosts = [] } = params;

  const table_checks = await inspectTableRls({ authClient, anonClient, serviceClient });

  // 1. Collect source posts from service_role (if available) + authenticated user client
  let authQuery = authClient
    .from('posts')
    .select('id, author_id, body, status, visibility, community_id, created_at, post_media(id)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (userId) authQuery = authQuery.eq('author_id', userId);

  const authRes = await authQuery;
  const authRows: any[] = Array.isArray(authRes.data) ? authRes.data : [];

  let svcRows: any[] = [];
  if (serviceClient) {
    let svcQuery = serviceClient
      .from('posts')
      .select('id, author_id, body, status, visibility, community_id, created_at, post_media(id)')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (userId) svcQuery = svcQuery.eq('author_id', userId);
    const svcRes = await svcQuery;
    if (Array.isArray(svcRes.data)) svcRows = svcRes.data;
  }

  // Merge unique DB posts by ID
  const dbMap = new Map<string, any>();
  svcRows.forEach((r) => dbMap.set(r.id, { ...r, _fromService: true }));
  authRows.forEach((r) => {
    const prev = dbMap.get(r.id) || {};
    dbMap.set(r.id, { ...prev, ...r, _visibleToAuthor: true });
  });

  const dbPostIds = Array.from(dbMap.keys());

  // 2. Check visibility using isolated anon/other-user client + feed join query
  const publicDirectMap = new Map<string, any>();
  const publicFeedJoinMap = new Map<string, any>();

  if (dbPostIds.length > 0) {
    const [pubDirectRes, pubJoinRes] = await Promise.all([
      anonClient
        .from('posts')
        .select('id, status, visibility, post_media(id)')
        .in('id', dbPostIds),
      anonClient
        .from('posts')
        .select('id, post_media(*), post_comments(*), post_reactions(*), communities(*)')
        .in('id', dbPostIds)
        .or('status.is.null,status.eq.published')
    ]);

    if (Array.isArray(pubDirectRes.data)) {
      pubDirectRes.data.forEach((r: any) => publicDirectMap.set(r.id, r));
    }
    if (Array.isArray(pubJoinRes.data)) {
      pubJoinRes.data.forEach((r: any) => publicFeedJoinMap.set(r.id, r));
    }
  }

  const diagnostics: PostDiagnosticItem[] = [];

  for (const row of dbMap.values()) {
    const pubRow = publicDirectMap.get(row.id);
    const joinRow = publicFeedJoinMap.get(row.id);
    const visibleToAuthor = Boolean(row._visibleToAuthor) || !userId;
    const visibleToPublic = Boolean(pubRow);
    const visibleViaFeedJoin = Boolean(joinRow);

    const classified = classifyPostVisibility({
      inDatabase: true,
      status: row.status ?? null,
      visibility: row.visibility ?? null,
      visibleToAuthor,
      visibleToPublic,
      visibleViaFeedJoin
    });

    const excerpt = String(row.body || '').trim().slice(0, 90) || '(sem texto)';

    diagnostics.push({
      id: row.id,
      author_id: row.author_id || null,
      created_at: row.created_at || null,
      body_excerpt: excerpt,
      status: row.status ?? null,
      visibility: row.visibility ?? null,
      community_id: row.community_id || null,
      in_database: true,
      visible_to_author: visibleToAuthor,
      visible_to_public: visibleToPublic,
      visible_via_feed_join: visibleViaFeedJoin,
      in_local_cache_only: false,
      media_count_author: Array.isArray(row.post_media) ? row.post_media.length : 0,
      media_count_public: Array.isArray(pubRow?.post_media) ? pubRow.post_media.length : 0,
      issue_code: classified.issue_code,
      diagnosis_pt: classified.diagnosis_pt
    });
  }

  // 3. Detect posts present in browser localStorage cache that are NOT in Supabase
  const relevantLocal = (localCachedPosts || []).filter((p) => {
    if (!p?.id || String(p.id).startsWith('can-')) return false;
    if (userId && p.author_id !== userId && (p as any).user_id !== userId) return false;
    return !dbMap.has(p.id);
  });

  if (relevantLocal.length > 0) {
    const localIds = relevantLocal.slice(0, 10).map((p) => p.id);
    const checkDbRes = await authClient.from('posts').select('id, author_id, body, status, visibility, created_at').in('id', localIds);
    const foundMap = new Map<string, any>((checkDbRes.data || []).map((r: any) => [r.id, r]));

    for (const lp of relevantLocal.slice(0, 10)) {
      if (!foundMap.has(lp.id)) {
        const classified = classifyPostVisibility({
          inDatabase: false,
          inLocalCacheOnly: true,
          status: lp.status ?? null,
          visibility: lp.visibility ?? null,
          visibleToAuthor: true,
          visibleToPublic: false,
          visibleViaFeedJoin: false
        });
        diagnostics.push({
          id: lp.id,
          author_id: lp.author_id || (lp as any).user_id || null,
          created_at: lp.created_at || null,
          body_excerpt: String(lp.content || lp.body || '').trim().slice(0, 90) || '(cache local)',
          status: lp.status ?? null,
          visibility: lp.visibility ?? null,
          community_id: lp.community_id || null,
          in_database: false,
          visible_to_author: true,
          visible_to_public: false,
          visible_via_feed_join: false,
          in_local_cache_only: true,
          media_count_author: 0,
          media_count_public: 0,
          issue_code: classified.issue_code,
          diagnosis_pt: classified.diagnosis_pt
        });
      }
    }
  }

  diagnostics.sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tb - ta;
  });

  return {
    timestamp: new Date().toISOString(),
    target_user_id: userId,
    service_role_available: Boolean(serviceClient),
    summary: summarizeAuditReport(diagnostics, table_checks),
    table_checks,
    posts: diagnostics,
    sql_remediation: RECOMMENDED_POSTS_RLS_SQL
  };
}

export async function runSelfCleaningWriteReadProbe(params: {
  authClient: SupabaseClient;
  anonClient: SupabaseClient;
  userId: string;
}): Promise<WriteReadProbeResult> {
  const { authClient, anonClient, userId } = params;
  const testId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const steps: ProbeStepResult[] = [];

  // 1. Insert real probe row under authenticated user
  const { data: inserted, error: insertError } = await authClient
    .from('posts')
    .insert({
      id: testId,
      author_id: userId,
      body: `[DIAGNOSTIC_PROBE_${testId.slice(0, 8)}] Verificação automática de visibilidade RLS.`,
      community_id: null,
      visibility: 'public',
      status: 'published',
      created_at: nowIso,
      updated_at: nowIso
    })
    .select('id, author_id, status, visibility')
    .single();

  if (insertError || !inserted) {
    steps.push({
      step: '1. Inserir publicação de teste em public.posts',
      passed: false,
      detail: insertError?.message || 'Inserção falhou sem dados.'
    });
    return {
      executed: true,
      inserted_id: null,
      insert_error: insertError?.message || 'Falha ao inserir',
      author_read_ok: false,
      public_read_ok: false,
      feed_join_read_ok: false,
      post_status_after_insert: null,
      post_visibility_after_insert: null,
      cleanup_ok: true,
      cleanup_error: null,
      diagnosis: `A inserção na tabela public.posts foi rejeitada pelo Supabase (${insertError?.message || 'erro desconhecido'}). Verifica a política RLS de INSERT.`,
      steps
    };
  }

  steps.push({
    step: '1. Inserir publicação de teste em public.posts',
    passed: true,
    detail: `Inserida com id=${inserted.id}, status=${inserted.status}, visibility=${inserted.visibility}.`
  });

  // 2. Read back as author
  const authorRead = await authClient
    .from('posts')
    .select('id, status, visibility')
    .eq('id', testId)
    .maybeSingle();
  const author_read_ok = Boolean(authorRead.data?.id === testId);
  steps.push({
    step: '2. Leitura pelo próprio autor',
    passed: author_read_ok,
    detail: author_read_ok
      ? `Autor conseguiu ler (status=${authorRead.data?.status}, visibility=${authorRead.data?.visibility}).`
      : `Autor não conseguiu ler (${authorRead.error?.message || '0 linhas'}).`
  });

  // 3. Read back using isolated unauthenticated client (simulating other user)
  const pubRead = await anonClient
    .from('posts')
    .select('id, status, visibility')
    .eq('id', testId)
    .maybeSingle();
  const public_read_ok = Boolean(pubRead.data?.id === testId);
  steps.push({
    step: '3. Leitura por outro utilizador (cliente isolado anon)',
    passed: public_read_ok,
    detail: public_read_ok
      ? 'Outro utilizador/anon conseguiu ler o post diretamente em public.posts.'
      : `Outro utilizador/anon NÃO conseguiu ler (${pubRead.error?.message || '0 linhas devolvidas por RLS'}).`
  });

  // 4. Read back using the exact feed join query from d1Client.posts.list
  const joinRead = await anonClient
    .from('posts')
    .select('*, post_media(*), post_comments(*), post_reactions(*), communities(*)')
    .eq('id', testId)
    .or('status.is.null,status.eq.published')
    .maybeSingle();
  const feed_join_read_ok = Boolean(joinRead.data?.id === testId);
  steps.push({
    step: '4. Leitura pela query completa do feed (joins)',
    passed: feed_join_read_ok,
    detail: feed_join_read_ok
      ? 'Query composta do feed devolveu o post para outros utilizadores.'
      : `Query composta do feed falhou ou devolveu 0 linhas (${joinRead.error?.message || 'filtrado por RLS/join'}).`
  });

  // 5. Cleanup temporary row
  const delRes = await authClient.from('posts').delete().eq('id', testId);
  const cleanup_ok = !delRes.error;
  steps.push({
    step: '5. Limpeza do registo temporário',
    passed: cleanup_ok,
    detail: cleanup_ok ? 'Registo de teste eliminado com sucesso.' : `Erro na limpeza: ${delRes.error?.message}`
  });

  let diagnosis = 'Inserção e visibilidade pública entre utilizadores estão a funcionar corretamente.';
  if (inserted.status && inserted.status !== 'published') {
    diagnosis = `A publicação foi gravada com status="${inserted.status}" (possivelmente por default/trigger da BD), ocultando-a de outros utilizadores.`;
  } else if (author_read_ok && !public_read_ok) {
    diagnosis =
      'CONFIRMADO: O autor lê a publicação recém-criada, mas outros utilizadores/anon recebem 0 linhas. A política RLS SELECT de public.posts está incorreta.';
  } else if (public_read_ok && !feed_join_read_ok) {
    diagnosis =
      'O registo em posts é visível, mas a query composta do feed falhou nos joins (post_media/post_comments/post_reactions/communities).';
  }

  return {
    executed: true,
    inserted_id: testId,
    insert_error: null,
    author_read_ok,
    public_read_ok,
    feed_join_read_ok,
    post_status_after_insert: inserted.status ?? null,
    post_visibility_after_insert: inserted.visibility ?? null,
    cleanup_ok,
    cleanup_error: delRes.error?.message || null,
    diagnosis,
    steps
  };
}

export interface ModerationQueueSnapshot {
  id?: string;
  content_id?: string | null;
  status?: string | null;
  source?: string | null;
  priority?: number | null;
  flagged_categories?: Record<string, boolean> | null;
  report_id?: string | null;
}

export function isSafeToAutoPublish(
  postRow: { status?: string | null; visibility?: string | null },
  queueEntries: ModerationQueueSnapshot[] = []
): boolean {
  const status = postRow?.status ?? null;
  if (status === 'removed' || status === 'rejected' || status === 'blocked') {
    return false;
  }

  const visibility = postRow?.visibility ?? null;
  if (visibility !== null && visibility !== 'public') {
    return false;
  }

  for (const entry of queueEntries) {
    if (!entry) continue;
    const qStatus = entry.status ?? null;
    if (qStatus === 'rejected' || qStatus === 'escalated') {
      return false;
    }
    if (entry.report_id || entry.source === 'report') {
      return false;
    }
    const flagged = entry.flagged_categories || {};
    if (Object.values(flagged).some(Boolean)) {
      return false;
    }
    if (entry.source === 'openai' && (entry.priority ?? 0) >= 3) {
      return false;
    }
  }

  return true;
}

