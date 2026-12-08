import React, { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserSearch
} from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';
import { useToast } from '../../../context/UIContext';
import { d1Client } from '../../../lib/d1Client';
import {
  PostsRlsAuditReport,
  WriteReadProbeResult,
  runPostsRlsAudit,
  runSelfCleaningWriteReadProbe
} from '../../infrastructure/postsRlsDiagnostics';

const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  'https://rrczdshxyuamtomuswmv.supabase.co';
const SUPABASE_ANON_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';

function createIsolatedAnonClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}

interface PostsRlsDiagnosticPanelProps {
  user: any;
}

export const PostsRlsDiagnosticPanel: React.FC<PostsRlsDiagnosticPanelProps> = ({ user }) => {
  const { showToast } = useToast();
  const [targetUserId, setTargetUserId] = useState<string>(user?.id || '');
  const [checkAllAuthors, setCheckAllAuthors] = useState<boolean>(false);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [runningProbe, setRunningProbe] = useState(false);
  const [publishingPending, setPublishingPending] = useState(false);
  const [report, setReport] = useState<PostsRlsAuditReport | null>(null);
  const [serverAudit, setServerAudit] = useState<any>(null);
  const [probeResult, setProbeResult] = useState<WriteReadProbeResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunAudit = async () => {
    setLoadingAudit(true);
    setErrorMsg(null);
    try {
      const anonClient = createIsolatedAnonClient();
      let localCachedPosts: any[] = [];
      try {
        const raw = localStorage.getItem('konecta_cached_posts');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) localCachedPosts = parsed;
        }
      } catch {
        localCachedPosts = [];
      }

      const authorFilter = checkAllAuthors ? null : targetUserId.trim() || user?.id || null;

      const clientReport = await runPostsRlsAudit({
        authClient: supabase,
        anonClient,
        userId: authorFilter,
        limit: 20,
        localCachedPosts
      });
      setReport(clientReport);

      // Also query server diagnostic route to leverage SERVICE_ROLE_KEY if configured on backend
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        const params = new URLSearchParams();
        if (authorFilter) params.set('userId', authorFilter);

        const resp = await fetch(`/api/debug/posts-rls?${params.toString()}`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
        });
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (resp.ok && contentType.includes('application/json')) {
          const json = await resp.json();
          setServerAudit(json);
        }
      } catch {
        // Backend optional enrichment
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao executar auditoria de Posts e RLS.');
    } finally {
      setLoadingAudit(false);
    }
  };

  const handlePublishPending = async () => {
    setPublishingPending(true);
    setErrorMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken || !user?.id) {
        showToast('Inicia sessão como administrador para publicar posts pendentes.', 'error');
        return;
      }

      let apiHandled = false;
      try {
        const resp = await fetch('/api/posts/publish-pending', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`
          }
        });
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('application/json')) {
          const json = await resp.json();
          apiHandled = true;
          if (!resp.ok || !json.success) {
            showToast(json?.error || 'Falha ao publicar posts pendentes.', 'error');
            return;
          }
          showToast(
            json.publishedCount > 0
              ? `${json.publishedCount} publicação(ões) segura(s) tornada(s) visíveis para todos.`
              : 'Não existem publicações pendentes sem sinalização para promover.',
            json.publishedCount > 0 ? 'success' : 'info'
          );
        }
      } catch {
        // API backend unavailable on static deploy; use direct Supabase fallback below
      }

      if (!apiHandled) {
        const isAdm = await d1Client.isAdmin();
        if (!isAdm) {
          showToast('Apenas administradores podem publicar posts pendentes.', 'error');
          return;
        }

        const [{ data: pendingPosts, error: fetchErr }, { data: openReports }] = await Promise.all([
          supabase
            .from('posts')
            .select('id, user_id, body, status, visibility')
            .eq('status', 'review')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('reports')
            .select('target_id')
            .eq('target_type', 'post')
            .in('status', ['open', 'pending', 'assigned', 'escalated', 'review'])
        ]);

        if (fetchErr) {
          throw new Error(fetchErr.message || 'Erro ao consultar publicações pendentes.');
        }

        const reportedIds = new Set((openReports || []).map((r: any) => r.target_id).filter(Boolean));
        const safePosts = (pendingPosts || []).filter((p: any) => !reportedIds.has(p.id));

        if (safePosts.length === 0) {
          showToast('Não existem publicações pendentes sem sinalização para promover.', 'info');
        } else {
          const safeIds = safePosts.map((p: any) => p.id);
          const nowIso = new Date().toISOString();

          const { error: updErr } = await supabase
            .from('posts')
            .update({ status: 'published', visibility: 'public', updated_at: nowIso })
            .in('id', safeIds);

          if (updErr) {
            throw new Error(updErr.message || 'Falha ao promover publicações pendentes.');
          }

          await supabase
            .from('content_moderation_queue')
            .update({ status: 'approved', resolved_at: nowIso })
            .eq('content_type', 'post')
            .in('content_id', safeIds)
            .in('status', ['pending', 'assigned', 'escalated', 'open', 'review']);

          const authorNotifs = safePosts
            .filter((p: any) => Boolean(p.user_id))
            .map((p: any) => ({
              user_id: p.user_id,
              actor_id: user.id,
              notification_type: 'moderation_decision',
              target_type: 'post',
              target_id: p.id,
              title: 'Publicação aprovada e visível!',
              body: 'A tua publicação foi revista pela administração e já está disponível no feed.',
              created_at: nowIso
            }));

          if (authorNotifs.length > 0) {
            await supabase.from('notifications').insert(authorNotifs);
          }

          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('konecta-posts-updated'));
            window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
          }

          showToast(
            `${safePosts.length} publicação(ões) segura(s) tornada(s) visíveis para todos.`,
            'success'
          );
        }
      }

      await handleRunAudit();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao publicar posts pendentes.');
    } finally {
      setPublishingPending(false);
    }
  };

  const handleRunProbe = async () => {
    if (!user?.id) {
      showToast('Inicia sessão para executar o teste de inserção e leitura cruzada.', 'error');
      return;
    }
    setRunningProbe(true);
    setErrorMsg(null);
    try {
      const anonClient = createIsolatedAnonClient();
      const res = await runSelfCleaningWriteReadProbe({
        authClient: supabase,
        anonClient,
        userId: user.id
      });
      setProbeResult(res);
      if (res.public_read_ok && res.feed_join_read_ok) {
        showToast('Teste concluído: publicação visível para outros utilizadores.', 'success');
      } else {
        showToast('Teste detetou falha de visibilidade RLS entre utilizadores.', 'error');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao executar teste RLS.');
    } finally {
      setRunningProbe(false);
    }
  };

  const copySql = async () => {
    if (!report?.sql_remediation) return;
    try {
      await navigator.clipboard.writeText(report.sql_remediation);
      showToast('SQL de verificação/correção RLS copiado.', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const issueBadge = (code: string) => {
    switch (code) {
      case 'OK':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'STATUS_NOT_PUBLISHED':
      case 'VISIBILITY_NOT_PUBLIC':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'RLS_HIDDEN_FROM_OTHERS':
      case 'NOT_IN_DB':
      case 'JOIN_OR_MEDIA_RLS_BLOCKED':
        return 'bg-red-50 text-red-700 border-red-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <section className="space-y-6">
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-4">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-konecta-gold block">
              Diagnóstico Supabase & Row Level Security
            </span>
            <h3 className="text-lg font-bold text-konecta-navy flex items-center gap-2 mt-0.5">
              <Database size={18} className="text-konecta-gold" />
              Auditoria de Inserção e Visibilidade de Posts
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-2xl">
              Verifica se as publicações recentes existem em <code className="bg-gray-100 px-1 rounded">public.posts</code>, se estão em{' '}
              <code className="bg-gray-100 px-1 rounded">status = &apos;published&apos;</code> /{' '}
              <code className="bg-gray-100 px-1 rounded">visibility = &apos;public&apos;</code> e se outros utilizadores conseguem lê-las sem bloqueio de RLS.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRunAudit}
              disabled={loadingAudit}
              className="btn-primary py-2.5 px-4 text-xs flex items-center gap-1.5"
            >
              {loadingAudit ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Executar Auditoria
            </button>
            <button
              type="button"
              onClick={handlePublishPending}
              disabled={publishingPending}
              className="py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {publishingPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Publicar Pendentes Seguros
            </button>
            <button
              type="button"
              onClick={handleRunProbe}
              disabled={runningProbe}
              className="btn-gold py-2.5 px-4 text-xs flex items-center gap-1.5"
            >
              {runningProbe ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Testar Inserção + Leitura Cruzada
            </button>
          </div>
        </div>

        {/* Scope Filters */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100">
          <div className="flex-1">
            <label className="block text-[11px] font-bold text-konecta-navy uppercase tracking-wider mb-1">
              Author ID (UUID do utilizador)
            </label>
            <div className="relative">
              <UserSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                disabled={checkAllAuthors}
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                placeholder="UUID do autor (por defeito o teu ID)"
                className="input-konecta w-full pl-9 text-xs disabled:opacity-50"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-konecta-navy pb-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checkAllAuthors}
              onChange={(e) => setCheckAllAuthors(e.target.checked)}
              className="rounded text-konecta-navy focus:ring-konecta-navy"
            />
            Auditar todos os autores recentes
          </label>
        </div>

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold flex items-center gap-2">
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Probe Results */}
        {probeResult && (
          <div
            className={`p-5 rounded-2xl border space-y-3 ${
              probeResult.public_read_ok && probeResult.feed_join_read_ok
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-red-50/70 border-red-200'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                {probeResult.public_read_ok && probeResult.feed_join_read_ok ? (
                  <ShieldCheck size={18} className="text-emerald-700" />
                ) : (
                  <ShieldAlert size={18} className="text-red-700" />
                )}
                <h4 className="text-sm font-bold text-konecta-navy">
                  Resultado do Teste ao Vivo (Auto-Limpeza)
                </h4>
              </div>
              {probeResult.inserted_id && (
                <span className="text-[10px] font-mono bg-white/80 px-2 py-0.5 rounded border border-gray-200">
                  ID: {probeResult.inserted_id.slice(0, 8)}...
                </span>
              )}
            </div>

            <p className="text-xs font-semibold text-gray-800">{probeResult.diagnosis}</p>

            <div className="space-y-2 pt-1">
              {probeResult.steps.map((s) => (
                <div
                  key={s.step}
                  className="bg-white/90 rounded-xl p-2.5 border border-gray-200/70 flex items-start gap-2.5 text-xs"
                >
                  {s.passed ? (
                    <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle size={15} className="text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-konecta-navy">{s.step}</p>
                    <p className="text-gray-600 mt-0.5">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Audit Summary */}
        {report && (
          <div className="space-y-6">
            <div
              className={`p-5 rounded-2xl border ${
                report.summary.healthy ? 'bg-emerald-50/60 border-emerald-200' : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-konecta-navy">{report.summary.headline_pt}</h4>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    Verificados: {report.summary.total_checked} · OK: {report.summary.ok_count} · Bloqueados RLS:{' '}
                    {report.summary.rls_blocked_count} · Status não-publicado: {report.summary.status_hidden_count} · Apenas cache local:{' '}
                    {report.summary.local_cache_only_count}
                  </p>
                </div>
                {serverAudit && (
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white border border-gray-200 text-gray-700 self-start">
                    Backend Service Role: {serverAudit.serviceRoleConfigured ? 'Ativo' : 'Não configurado'}
                  </span>
                )}
              </div>

              {report.summary.likely_root_causes.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-gray-800 list-disc pl-5">
                  {report.summary.likely_root_causes.map((cause, idx) => (
                    <li key={idx}>{cause}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Table RLS Matrix */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-konecta-navy">
                Verificação RLS por Tabela
              </h4>
              <div className="overflow-x-auto border border-gray-200 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-[10px] font-black uppercase text-gray-500 border-b border-gray-200">
                    <tr>
                      <th className="p-3">Tabela</th>
                      <th className="p-3">Autor / Auth</th>
                      <th className="p-3">Outro Utilizador / Anon</th>
                      <th className="p-3">Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {report.table_checks.map((tc) => (
                      <tr key={tc.table} className="hover:bg-gray-50/70">
                        <td className="p-3 font-mono font-bold text-konecta-navy">{tc.table}</td>
                        <td className="p-3">
                          {tc.auth_readable ? `${tc.auth_count} registo(s)` : `Erro: ${tc.auth_error}`}
                        </td>
                        <td className="p-3">
                          {tc.anon_readable ? `${tc.anon_count} registo(s)` : `Bloqueado: ${tc.anon_error}`}
                        </td>
                        <td className="p-3 text-gray-700">{tc.diagnosis}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Posts Breakdown */}
            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-konecta-navy">
                Publicações Analisadas ({report.posts.length})
              </h4>
              {report.posts.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-500 border border-dashed border-gray-200 rounded-2xl">
                  Nenhuma publicação devolvida para o filtro selecionado.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {report.posts.map((item) => (
                    <div key={item.id} className="p-4 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${issueBadge(item.issue_code)}`}>
                          {item.issue_code}
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {item.id} · status={String(item.status)} · visibility={String(item.visibility)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-konecta-navy line-clamp-2">{item.body_excerpt}</p>
                      <p className="text-xs text-gray-700">{item.diagnosis_pt}</p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-gray-500">
                        <span>BD: {item.in_database ? 'Sim' : 'Não'}</span>
                        <span>Autor lê: {item.visible_to_author ? 'Sim' : 'Não'}</span>
                        <span>Outros leem (anon): {item.visible_to_public ? 'Sim' : 'Não'}</span>
                        <span>Feed join: {item.visible_via_feed_join ? 'Sim' : 'Não'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SQL Verification & Remediation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-konecta-navy">
                  SQL para Verificar e Corrigir RLS no Supabase SQL Editor
                </h4>
                <button
                  type="button"
                  onClick={copySql}
                  className="text-xs font-bold text-konecta-navy hover:text-konecta-gold flex items-center gap-1"
                >
                  <Copy size={13} /> Copiar SQL
                </button>
              </div>
              <pre className="p-4 rounded-2xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                {report.sql_remediation}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
