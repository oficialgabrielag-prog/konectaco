import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import {
  RECOMMENDED_POSTS_RLS_SQL,
  runPostsRlsAudit,
  runSelfCleaningWriteReadProbe
} from '../src/domains/infrastructure/postsRlsDiagnostics';

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL || 'https://rrczdshxyuamtomuswmv.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function parseArgs(argv: string[]) {
  const out: Record<string, string | boolean> = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    if (eqIdx === -1) {
      out[arg.slice(2)] = true;
    } else {
      out[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const userIdArg = typeof args['user-id'] === 'string' ? args['user-id'] : null;
  const emailArg = typeof args['email'] === 'string' ? args['email'] : null;
  const passwordArg = typeof args['password'] === 'string' ? args['password'] : null;
  const limitArg = typeof args['limit'] === 'string' ? parseInt(args['limit'], 10) || 15 : 15;
  const probeWrite = Boolean(args['probe-write']);
  const asJson = Boolean(args['json']);
  const showSql = Boolean(args['sql']);

  const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const serviceClient = SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      })
    : null;

  let resolvedUserId: string | null = userIdArg;

  if (emailArg && passwordArg) {
    const { data, error } = await authClient.auth.signInWithPassword({
      email: emailArg,
      password: passwordArg
    });
    if (error || !data.user) {
      console.error(`Falha ao autenticar utilizador (${emailArg}):`, error?.message || 'erro desconhecido');
      process.exitCode = 1;
      return;
    }
    if (!resolvedUserId) resolvedUserId = data.user.id;
  }

  const report = await runPostsRlsAudit({
    authClient,
    anonClient,
    serviceClient,
    userId: resolvedUserId,
    limit: limitArg
  });

  let probeResult: any = null;
  if (probeWrite) {
    if (!resolvedUserId || (!emailArg && !passwordArg)) {
      probeResult = {
        executed: false,
        error: 'Para --probe-write é necessário passar --email=... e --password=...'
      };
    } else {
      probeResult = await runSelfCleaningWriteReadProbe({
        authClient,
        anonClient,
        userId: resolvedUserId
      });
    }
  }

  if (asJson) {
    console.log(JSON.stringify({ report, probeResult }, null, 2));
    return;
  }

  console.log('=== KONECTA ANGOLA — DIAGNÓSTICO DE POSTS & RLS (SUPABASE) ===');
  console.log(`Data: ${report.timestamp}`);
  console.log(`Service Role configurado: ${report.service_role_available ? 'SIM' : 'NÃO (análise via anon/auth)'}`);
  console.log(`Author ID filtrado: ${report.target_user_id || 'todos'}`);
  console.log(`Resumo: ${report.summary.headline_pt}`);
  console.log(
    `Contagens -> Total: ${report.summary.total_checked}, OK: ${report.summary.ok_count}, Bloqueados RLS: ${report.summary.rls_blocked_count}, Status != published: ${report.summary.status_hidden_count}, Visibility != public: ${report.summary.visibility_hidden_count}, Join bloqueado: ${report.summary.join_blocked_count}`
  );

  if (report.summary.likely_root_causes.length > 0) {
    console.log('\nPossíveis causas identificadas:');
    for (const c of report.summary.likely_root_causes) {
      console.log(` - ${c}`);
    }
  }

  console.log('\nVerificação RLS por tabela:');
  for (const tc of report.table_checks) {
    console.log(
      ` * ${tc.table}: anon=${tc.anon_readable ? tc.anon_count : 'ERR(' + tc.anon_error + ')'}, auth=${tc.auth_readable ? tc.auth_count : 'ERR(' + tc.auth_error + ')'}${tc.service_count !== null && tc.service_count !== undefined ? `, service_role=${tc.service_count}` : ''} -> ${tc.diagnosis}`
    );
  }

  console.log('\nPublicações analisadas:');
  for (const p of report.posts) {
    console.log(
      ` - [${p.issue_code}] ${p.id} | status=${p.status} | visibility=${p.visibility} | anon=${p.visible_to_public} | feedJoin=${p.visible_via_feed_join} | "${p.body_excerpt}"`
    );
  }

  if (probeResult) {
    console.log('\nTeste ao vivo (--probe-write):', JSON.stringify(probeResult, null, 2));
  }

  if (showSql || !report.summary.healthy) {
    console.log('\n--- SQL Recomendado para verificar/corrigir RLS no Supabase ---');
    console.log(RECOMMENDED_POSTS_RLS_SQL);
  }
}

main().catch((err) => {
  console.error('Erro no diagnóstico:', err);
  process.exit(1);
});
