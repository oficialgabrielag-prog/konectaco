import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import {
  appendDiditDecisionHistory,
  buildDiditVendorData,
  createLiveDiditSession,
  fetchLiveDiditSessionDecision,
  getDiditLiveConfig,
  getPublicDiditConfig,
  isVerificationExpired,
  mapDiditDecisionToInternalStatus,
  resolveTargetTypeFromWorkflowAndVendor,
  shouldGrantVerifiedBadge,
  verifyDiditWebhookSignature
} from './src/domains/verification/diditLive';
import {
  aggregateDailyEngagement,
  getWindowStartIso,
  normalizeEngagementWindowDays
} from './src/domains/admin/engagementMetrics';
import { registerPlatformPinsAndAdminRoutes } from './src/domains/admin/adminServerHandlers';
import { validateExportCanPublish } from './src/domains/videoStudio/timelineMath';
import {
  AsyncCoalescedJsonStore,
  BoundedTTLCache,
  TokenBucketRateLimiter,
} from './src/domains/infrastructure/realtimeScale';
import {
  buildR2ObjectKey,
  createR2PresignedUrl,
  deleteHealthcheckObjectFromR2,
  fetchObjectFromR2,
  getR2Config,
  headObjectInR2,
  isR2Configured,
  isValidR2ObjectKey,
  listObjectsInR2,
  putObjectToR2,
  resolveR2PublicUrl,
  validateR2UploadRequest,
} from './src/domains/storage/r2Server';
import { getD1Config, probeD1Connection } from './src/domains/storage/d1EdgeCache';
import { cldVideo } from './src/lib/cloudinary';
import { isAllowedKonectaMediaUrl } from './src/lib/mediaStorage';
import { extractR2ObjectKey } from './src/domains/videoStudio/reelPlayback';
import { isFfmpegInstalled, normalizeAndUploadR2Video } from './src/domains/storage/videoNormalizer';

function isAllowedServerMediaUrl(rawUrl: unknown): rawUrl is string {
  const r2Cfg = getR2Config();
  return isAllowedKonectaMediaUrl(rawUrl, {
    r2PublicBaseUrl: r2Cfg.publicBaseUrl || null,
    workerUrl: r2Cfg.workerUrl || null,
  });
}

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.set('etag', 'weak');

// High-concurrency rate limiting + payload bounds on /api/*
const apiWriteRateLimiter = new TokenBucketRateLimiter({
  maxRequestsPerWindow: 240,
  windowMs: 60_000,
  maxTrackedKeys: 25_000,
});
const publicReadRateLimiter = new TokenBucketRateLimiter({
  maxRequestsPerWindow: 600,
  windowMs: 60_000,
  maxTrackedKeys: 25_000,
});

app.use('/api', (req, res, next) => {
  const clientIp = String(req.ip || req.headers['x-forwarded-for'] || 'anon').split(',')[0].trim();
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  const limiter = isRead ? publicReadRateLimiter : apiWriteRateLimiter;
  const verdict = limiter.consume(`${clientIp}:${isRead ? 'r' : 'w'}`);
  res.setHeader('X-RateLimit-Remaining', String(verdict.remaining));
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSec));
    return res.status(429).json({ error: 'Muitos pedidos em simultâneo. Tenta novamente dentro de instantes.' });
  }
  return next();
});

// Parse JSON with 1MB limit and rawBody capture for webhook signature verification
app.use(express.json({
  limit: '1mb',
  verify: (req: any, _res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const PORT = process.env.PORT || 3000;
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://rrczdshxyuamtomuswmv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

// Didit LIVE Configuration (v3 API)
const APP_BASE_URL = (
  process.env.PUBLIC_APP_URL ||
  (process.env.SHARED_APP_URL && !process.env.SHARED_APP_URL.includes('ais-dev-') ? process.env.SHARED_APP_URL : '') ||
  (process.env.APP_BASE_URL && !process.env.APP_BASE_URL.includes('verify.didit.me') && !process.env.APP_BASE_URL.includes('ais-dev-') ? process.env.APP_BASE_URL : '') ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
  'https://konectaangola.online'
).replace(/\/+$/, '');
const OFFICIAL_PLATFORM_LINK = APP_BASE_URL;
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';
const HAS_SERVICE_ROLE_KEY = Boolean(
  process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
);

function createRequestSupabaseClient(req: express.Request) {
  if (HAS_SERVICE_ROLE_KEY) return supabase;
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return supabase;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`
      }
    },
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

const DATA_DIR = process.env.VERCEL ? '/tmp/.data' : path.resolve(process.cwd(), '.data');
const FAVORITES_STORE_PATH = path.join(DATA_DIR, 'user_favorites.json');
const SHARES_STORE_PATH = path.join(DATA_DIR, 'shares_fallback.json');

function resolvePublicOrigin(req: express.Request): string {
  const fwdHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const fwdProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim().toLowerCase();
  const proto = fwdProto === 'http' ? 'http' : 'https';
  if (fwdHost && !fwdHost.includes('verify.didit.me') && /^[a-z0-9.:-]+$/i.test(fwdHost)) {
    return `${proto}://${fwdHost}`.replace(/\/+$/, '');
  }
  return APP_BASE_URL;
}

type FavoritesStore = Record<string, { books: string[]; ideas: string[] }>;
type SharesFallbackStore = Record<string, Record<string, number>>;

const favoritesStore = new AsyncCoalescedJsonStore<FavoritesStore>(FAVORITES_STORE_PATH, () => ({}));
const sharesStore = new AsyncCoalescedJsonStore<SharesFallbackStore>(SHARES_STORE_PATH, () => ({}));
const sharesCountCache = new BoundedTTLCache<Record<string, number>>({ maxEntries: 2000, defaultTtlMs: 5000 });
const reelsPublicCache = new BoundedTTLCache<any>({ maxEntries: 60, defaultTtlMs: 4000 });

async function getMergedShareCountsMap(
  targetType: string,
  targetIds: string[]
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const uniqueIds = Array.from(new Set(targetIds.filter(Boolean))).sort();
  if (uniqueIds.length === 0) return counts;

  const cacheKey = `${targetType}:${uniqueIds.join(',')}`;
  const cached = sharesCountCache.get(cacheKey);
  if (cached) {
    return { ...cached };
  }

  try {
    const { data: shareRows } = await supabase
      .from('content_shares')
      .select('target_id')
      .eq('target_type', targetType)
      .in('target_id', uniqueIds);
    for (const row of shareRows || []) {
      if (row?.target_id) {
        counts[row.target_id] = (counts[row.target_id] || 0) + 1;
      }
    }
  } catch {}

  try {
    const fallbackStore = await sharesStore.read();
    const typeCounts = fallbackStore[targetType] || {};
    for (const id of uniqueIds) {
      const extra = Number(typeCounts[id] || 0);
      if (Number.isFinite(extra) && extra > 0) {
        counts[id] = (counts[id] || 0) + Math.floor(extra);
      }
    }
  } catch {}

  sharesCountCache.set(cacheKey, counts, 5000);
  return { ...counts };
}

async function verifyAuthenticatedCaller(req: express.Request) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

// Strict RBAC validation: ONLY user_roles table and is_konecta_admin() RPC (NEVER user_metadata.role)
async function isCallerAdminUser(caller: any, req?: express.Request): Promise<boolean> {
  if (!caller?.id) return false;

  if (req) {
    try {
      const reqClient = createRequestSupabaseClient(req);
      const { data: rpcAdmin, error: rpcErr } = await reqClient.rpc('is_konecta_admin');
      if (!rpcErr && rpcAdmin === true) return true;
    } catch {}
  }

  try {
    const db = req ? createRequestSupabaseClient(req) : supabase;
    const { data: roles } = await db
      .from('user_roles')
      .select('role')
      .eq('user_id', caller.id)
      .in('role', ['admin', 'super_admin', 'moderator'])
      .limit(1);
    if (Array.isArray(roles) && roles.length > 0) return true;
  } catch {}

  return false;
}

async function verifyAdminCaller(req: express.Request) {
  const caller = await verifyAuthenticatedCaller(req);
  if (!caller) return null;
  const ok = await isCallerAdminUser(caller, req);
  return ok ? caller : null;
}

// Fallback memory guard used only if didit_webhook_events table is unavailable
const processedWebhooks = new Set<string>();

async function applyVerifiedDiditDecision(params: {
  targetType: 'profile' | 'organization';
  reqRow: any;
  rawDecision: string;
  sessionId?: string;
  workflowId?: string;
}): Promise<{ mappedStatus: string; badgeGranted: boolean }> {
  const { targetType, reqRow, rawDecision, sessionId, workflowId } = params;
  const mappedStatus = mapDiditDecisionToInternalStatus(rawDecision);
  const now = new Date();
  const validUntil = new Date(now.getTime() + 30 * 86400000).toISOString();

  let meta: any = {};
  try { meta = JSON.parse(reqRow.evidence_url || '{}'); } catch {}

  const isPaid =
    meta.payment_status === 'paid' ||
    reqRow.status === 'verification_pending' ||
    reqRow.status === 'approved';
  const badgeGranted = shouldGrantVerifiedBadge({ mappedStatus, isPaid });

  meta.didit_decision = rawDecision;
  meta.didit_status = mappedStatus;
  if (sessionId) meta.didit_session_id = sessionId;
  if (workflowId) meta.workflow_id = workflowId;
  meta.workflow_type = targetType === 'organization' ? 'KYB' : 'KYC';
  meta.environment = 'LIVE';
  meta.webhook_received_at = now.toISOString();
  meta.decision_history = appendDiditDecisionHistory(meta.decision_history, {
    decision: rawDecision,
    mapped_status: mappedStatus,
    session_id: sessionId,
    workflow_id: workflowId,
    badge_granted: badgeGranted,
    recorded_at: now.toISOString()
  });

  const table =
    targetType === 'organization'
      ? 'organization_verification_requests'
      : 'profile_verification_requests';

  if (badgeGranted) {
    const { error: reqErr } = await supabase
      .from(table)
      .update({
        status: 'approved',
        reviewed_at: now.toISOString(),
        evidence_url: JSON.stringify(meta)
      })
      .eq('id', reqRow.id);
    if (reqErr) console.error(`Error updating ${table} approval:`, reqErr);

    if (targetType === 'profile' && reqRow.user_id) {
      const { error: profErr } = await supabase
        .from('profiles')
        .update({
          is_verified: true,
          verified_at: now.toISOString(),
          verified_until: validUntil,
          updated_at: now.toISOString()
        })
        .eq('user_id', reqRow.user_id);
      if (profErr) console.error('Error updating profile verification status:', profErr);
    } else if (targetType === 'organization' && reqRow.organization_id) {
      const { error: orgErr } = await supabase
        .from('organizations')
        .update({
          verification_status: 'verified',
          verified_at: now.toISOString(),
          verified_until: validUntil,
          updated_at: now.toISOString()
        })
        .eq('id', reqRow.organization_id);
      if (orgErr) console.error('Error updating organization verification status:', orgErr);
    }
  } else {
    const targetReqStatus = mappedStatus === 'approved' ? 'verification_pending' : mappedStatus;
    const { error: reqErr } = await supabase
      .from(table)
      .update({
        status: targetReqStatus,
        reviewed_at: now.toISOString(),
        evidence_url: JSON.stringify(meta)
      })
      .eq('id', reqRow.id);
    if (reqErr) console.error(`Error updating ${table} status:`, reqErr);

    if (mappedStatus === 'rejected' || mappedStatus === 'subscription_expired') {
      if (targetType === 'profile' && reqRow.user_id) {
        const { error: profErr } = await supabase
          .from('profiles')
          .update({
            is_verified: false,
            updated_at: now.toISOString()
          })
          .eq('user_id', reqRow.user_id);
        if (profErr) console.error('Error revoking profile verification:', profErr);
      } else if (targetType === 'organization' && reqRow.organization_id) {
        const { error: orgErr } = await supabase
          .from('organizations')
          .update({
            verification_status: 'unverified',
            updated_at: now.toISOString()
          })
          .eq('id', reqRow.organization_id);
        if (orgErr) console.error('Error revoking org verification:', orgErr);
      }
    }
  }

  return { mappedStatus, badgeGranted };
}

// -------------------------------------------------------------
// 1. PUBLIC DIDIT LIVE CONFIG (NO SECRETS EXPOSED)
// -------------------------------------------------------------
app.get('/api/didit/config', (req, res) => {
  res.json(getPublicDiditConfig());
});

// -------------------------------------------------------------
// 2. START KYC (BI / INDIVIDUAL USER) VERIFICATION SESSION
// Route: POST /api/verification/bi/start
// -------------------------------------------------------------
async function handleStartBiVerification(req: express.Request, res: express.Response) {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária para iniciar verificação KYC.' });
    }

    const { userId, fullName, biNumber, nifOrBi, targetId: clientTargetId } = req.body || {};
    const targetId = String(clientTargetId || userId || caller.id).trim();
    const isAdmin = await isCallerAdminUser(caller);
    if (targetId !== caller.id && !isAdmin) {
      return res.status(403).json({ error: 'Sem permissão para iniciar verificação KYC para outro utilizador.' });
    }

    const liveConfig = getDiditLiveConfig();
    const priceAOA = 5000;
    const callbackUrl = `${resolvePublicOrigin(req)}/verification-return`;

    let apiResult;
    try {
      apiResult = await createLiveDiditSession({
        targetType: 'profile',
        targetId,
        callbackUrl
      });
    } catch (apiErr: any) {
      console.error('Didit LIVE v3 KYC session error:', apiErr);
      return res.status(apiErr?.statusCode || 502).json({
        error: apiErr?.message || 'Erro ao comunicar com a API LIVE da Didit.'
      });
    }

    const { sessionId, verificationUrl, workflowId } = apiResult;
    const evidenceMeta = {
      didit_session_id: sessionId,
      application_id: liveConfig.applicationId,
      workflow_id: workflowId,
      workflow_type: 'KYC',
      environment: 'LIVE',
      vendor_data: buildDiditVendorData('profile', targetId),
      verification_url: verificationUrl,
      full_name: fullName || '',
      bi_number: biNumber || nifOrBi || '',
      price_aoa: priceAOA,
      payment_status: 'payment_pending',
      didit_status: 'pending',
      created_at: new Date().toISOString()
    };

    let requestId = '';
    const { data: existing } = await supabase
      .from('profile_verification_requests')
      .select('id')
      .eq('user_id', targetId)
      .in('status', ['payment_pending', 'pending'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      requestId = existing.id;
      const { error: updateErr } = await supabase
        .from('profile_verification_requests')
        .update({
          status: 'payment_pending',
          requested_name: fullName || 'Membro Konecta',
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .eq('id', existing.id);

      if (updateErr) {
        console.error('Supabase profile request update error:', updateErr);
        return res.status(500).json({ error: `Erro ao atualizar pedido de verificação: ${updateErr.message}` });
      }
    } else {
      const { data: inserted, error: insertError } = await supabase
        .from('profile_verification_requests')
        .insert({
          user_id: targetId,
          status: 'payment_pending',
          requested_name: fullName || 'Membro Konecta',
          explanation: fullName || 'Membro Konecta',
          price_amount: priceAOA,
          currency: 'AOA',
          duration_days: 30,
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .select('id')
        .maybeSingle();

      if (insertError || !inserted?.id) {
        console.error('Supabase profile verification request insert error:', insertError);
        return res.status(500).json({
          error: `Erro ao gravar pedido de verificação: ${insertError?.message || 'falha ao persistir pedido'}`
        });
      }
      requestId = inserted.id;
    }

    return res.json({
      success: true,
      environment: 'LIVE',
      workflowType: 'KYC',
      sessionId,
      workflowId,
      verificationUrl,
      priceAOA,
      priceKz: priceAOA,
      status: 'payment_pending',
      requestId
    });
  } catch (err: any) {
    console.error('Error starting KYC verification:', err);
    return res.status(500).json({ error: err.message || 'Erro ao iniciar verificação KYC' });
  }
}

app.post('/api/verification/bi/start', handleStartBiVerification);

// -------------------------------------------------------------
// 3. START KYB (COMPANY / ORGANIZATION) VERIFICATION SESSION
// Route: POST /api/verification/company/start
// -------------------------------------------------------------
async function handleStartCompanyVerification(req: express.Request, res: express.Response) {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária para iniciar verificação KYB.' });
    }

    const { organizationId, targetId: clientTargetId, companyName, fullName, nif, nifOrBi } = req.body || {};
    const targetId = String(organizationId || clientTargetId || '').trim();

    if (!targetId) {
      return res.status(400).json({ error: 'Identificador da empresa é obrigatório para verificação KYB.' });
    }

    const { data: orgRow } = await supabase
      .from('organizations')
      .select('id, owner_id, name')
      .eq('id', targetId)
      .maybeSingle();

    if (!orgRow) {
      return res.status(404).json({ error: 'Organização não encontrada.' });
    }

    const isAdmin = await isCallerAdminUser(caller);
    if (orgRow.owner_id !== caller.id && !isAdmin) {
      return res.status(403).json({ error: 'Apenas o proprietário da empresa pode iniciar a verificação KYB.' });
    }

    const liveConfig = getDiditLiveConfig();
    const priceAOA = 10000;
    const callbackUrl = `${resolvePublicOrigin(req)}/verification-return`;

    let apiResult;
    try {
      apiResult = await createLiveDiditSession({
        targetType: 'organization',
        targetId,
        callbackUrl
      });
    } catch (apiErr: any) {
      console.error('Didit LIVE v3 KYB session error:', apiErr);
      return res.status(apiErr?.statusCode || 502).json({
        error: apiErr?.message || 'Erro ao comunicar com a API LIVE da Didit.'
      });
    }

    const { sessionId, verificationUrl, workflowId } = apiResult;
    const resolvedCompanyName = companyName || fullName || orgRow.name || 'Empresa Konecta';

    const evidenceMeta = {
      didit_session_id: sessionId,
      application_id: liveConfig.applicationId,
      workflow_id: workflowId,
      workflow_type: 'KYB',
      environment: 'LIVE',
      vendor_data: buildDiditVendorData('organization', targetId),
      verification_url: verificationUrl,
      company_name: resolvedCompanyName,
      nif: nif || nifOrBi || '',
      price_aoa: priceAOA,
      payment_status: 'payment_pending',
      didit_status: 'pending',
      created_at: new Date().toISOString()
    };

    let requestId = '';
    const { data: existing } = await supabase
      .from('organization_verification_requests')
      .select('id')
      .eq('organization_id', targetId)
      .in('status', ['payment_pending', 'pending'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      requestId = existing.id;
      const { error: updateErr } = await supabase
        .from('organization_verification_requests')
        .update({
          status: 'payment_pending',
          requested_name: resolvedCompanyName,
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .eq('id', existing.id);

      if (updateErr) {
        console.error('Supabase org request update error:', updateErr);
        return res.status(500).json({ error: `Erro ao atualizar pedido de verificação empresarial: ${updateErr.message}` });
      }
    } else {
      const { data: inserted, error: insertError } = await supabase
        .from('organization_verification_requests')
        .insert({
          organization_id: targetId,
          requested_by: caller.id,
          status: 'payment_pending',
          requested_name: resolvedCompanyName,
          price_amount: priceAOA,
          currency: 'AOA',
          evidence_url: JSON.stringify(evidenceMeta)
        })
        .select('id')
        .maybeSingle();

      if (insertError || !inserted?.id) {
        console.error('Supabase organization verification request insert error:', insertError);
        return res.status(500).json({
          error: `Erro ao gravar pedido de verificação empresarial: ${insertError?.message || 'falha ao persistir pedido'}`
        });
      }
      requestId = inserted.id;
    }

    return res.json({
      success: true,
      environment: 'LIVE',
      workflowType: 'KYB',
      sessionId,
      workflowId,
      verificationUrl,
      priceAOA,
      priceKz: priceAOA,
      status: 'payment_pending',
      requestId
    });
  } catch (err: any) {
    console.error('Error starting KYB verification:', err);
    return res.status(500).json({ error: err.message || 'Erro ao iniciar verificação KYB' });
  }
}

app.post('/api/verification/company/start', handleStartCompanyVerification);

// Alias endpoint routing strictly by targetType (KYC vs KYB)
app.post('/api/didit/create-session', async (req, res) => {
  const { targetType } = req.body || {};
  if (targetType === 'organization') {
    return handleStartCompanyVerification(req, res);
  }
  if (targetType === 'profile') {
    return handleStartBiVerification(req, res);
  }
  return res.status(400).json({ error: 'targetType inválido: utilize "profile" (KYC) ou "organization" (KYB).' });
});

async function verifyKonectaTurnstile(token: string, req: any): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  try {
    const form = new URLSearchParams({ secret, response: token });
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded) form.set("remoteip", forwarded);
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form,
    });
    if (!response.ok) return false;
    const result: any = await response.json();
    return result.success === true && ["konectaangola.online", "www.konectaangola.online", "localhost", "127.0.0.1"].includes(String(result.hostname || ""));
  } catch {
    return false;
  }
}

// -------------------------------------------------------------
// 4. CONFIRM PAYMENT FOR VERIFICATION REQUEST
// Route: POST /api/verification/confirm-payment
// -------------------------------------------------------------
app.post(['/api/verification/confirm-payment', '/api/didit/confirm-payment'], async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária para confirmar pagamento.' });
    }

    const { requestId, targetType, paymentMethod, phoneNumber, turnstileToken } = req.body || {};
    if (!(await verifyKonectaTurnstile(String(turnstileToken || ''), req))) {
      return res.status(403).json({ error: 'Verificação de segurança inválida ou expirada. Tenta novamente.' });
    }
    if (targetType !== 'profile' && targetType !== 'organization') {
      return res.status(400).json({ error: 'targetType inválido.' });
    }

    const table = targetType === 'organization' ? 'organization_verification_requests' : 'profile_verification_requests';
    const now = new Date().toISOString();

    const cleanUuid = String(requestId || '').trim();
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanUuid);
    if (!isValidUuid) {
      return res.status(400).json({ error: 'requestId inválido.' });
    }

    const { data: currentReq, error: fetchErr } = await supabase
      .from(table)
      .select('*')
      .eq('id', cleanUuid)
      .maybeSingle();

    if (fetchErr || !currentReq) {
      return res.status(404).json({ error: 'Pedido de verificação não encontrado.' });
    }

    const isAdmin = await isCallerAdminUser(caller);
    const ownerId = targetType === 'organization' ? currentReq.requested_by : currentReq.user_id;
    if (ownerId !== caller.id && !isAdmin) {
      return res.status(403).json({ error: 'Sem permissão para confirmar pagamento deste pedido.' });
    }

    let meta: any = {};
    try { meta = JSON.parse(currentReq.evidence_url || '{}'); } catch {}

    meta.payment_method = paymentMethod || 'mc_express';
    meta.payment_phone = phoneNumber || '';
    meta.payment_status = 'paid';
    meta.paid_at = now;
    meta.paid_amount = targetType === 'organization' ? 10000 : 5000;

    // Badge ONLY granted if Didit LIVE has ALREADY confirmed approval
    const isDiditApproved = meta.didit_status === 'approved';
    const nextStatus = isDiditApproved ? 'approved' : 'verification_pending';

    if (isDiditApproved) {
      const validUntil = new Date(Date.now() + 30 * 86400000).toISOString();
      if (targetType === 'profile' && currentReq.user_id) {
        await supabase.from('profiles').update({
          is_verified: true,
          verified_at: now,
          verified_until: validUntil,
          updated_at: now
        }).eq('user_id', currentReq.user_id);
      } else if (targetType === 'organization' && currentReq.organization_id) {
        await supabase.from('organizations').update({
          verification_status: 'verified',
          verified_at: now,
          verified_until: validUntil,
          updated_at: now
        }).eq('id', currentReq.organization_id);
      }
    }

    const { data: updatedReq, error: updateErr } = await supabase
      .from(table)
      .update({
        status: nextStatus,
        evidence_url: JSON.stringify(meta)
      })
      .eq('id', currentReq.id)
      .select('*')
      .maybeSingle();

    if (updateErr) {
      console.error('Supabase confirm payment update error:', updateErr);
      return res.status(500).json({ error: `Erro ao atualizar pagamento: ${updateErr.message}` });
    }

    return res.json({
      success: true,
      status: nextStatus,
      requestId: currentReq.id,
      request: updatedReq,
      paymentConfirmed: true,
      badgeGranted: isDiditApproved
    });
  } catch (err: any) {
    console.error('Error confirming payment:', err);
    return res.status(500).json({ error: err.message || 'Erro ao confirmar pagamento' });
  }
});

// -------------------------------------------------------------
// 5. LIVE WEBHOOK RECEIVER & DIDIT RESULT PROCESSING
// Route: POST /api/didit/webhook & POST /api/verification/didit-webhook
// -------------------------------------------------------------
app.post(['/api/verification/didit-webhook', '/api/didit/webhook'], async (req, res) => {
  try {
    const liveConfig = getDiditLiveConfig();
    const sigCheck = verifyDiditWebhookSignature(req, liveConfig.webhookSecret);

    if (!sigCheck.valid) {
      if (sigCheck.reason === 'DIDIT_WEBHOOK_SECRET_MISSING') {
        console.error('Didit webhook rejected: DIDIT_WEBHOOK_SECRET não configurado.');
        return res.status(503).json({ error: 'DIDIT_WEBHOOK_SECRET não configurado no servidor.' });
      }
      console.warn('Didit webhook signature verification failed:', sigCheck.reason);
      return res.status(401).json({ error: 'Assinatura do webhook Didit inválida.' });
    }

    const event = req.body || {};
    const sessionId = event.session_id || event.sessionId || event.data?.session_id || '';
    const workflowId = event.workflow_id || event.workflowId || event.data?.workflow_id || '';
    const rawDecision =
      event.decision?.status ||
      event.status ||
      event.decision ||
      event.data?.decision?.status ||
      event.data?.status ||
      event.data?.decision ||
      'In Review';
    const vendorData = event.vendor_data || event.vendorData || event.data?.vendor_data || '';

    if (!sessionId && !vendorData) {
      return res.status(400).json({ error: 'Payload de webhook Didit sem session_id nem vendor_data.' });
    }

    const eventKey = `${sessionId}_${rawDecision}_${event.webhook_type || ''}`;

    // Persistent DB idempotency via didit_webhook_events (with safe memory fallback if migration pending)
    let isDuplicateEvent = processedWebhooks.has(eventKey);
    if (!isDuplicateEvent) {
      try {
        const { data: existingEvt } = await supabase
          .from('didit_webhook_events')
          .select('id')
          .eq('event_key', eventKey)
          .maybeSingle();
        if (existingEvt?.id) isDuplicateEvent = true;
      } catch {}
    }
    if (isDuplicateEvent) {
      return res.json({ success: true, duplicate: true, message: 'Evento já processado' });
    }

    const resolution = resolveTargetTypeFromWorkflowAndVendor(workflowId, vendorData, liveConfig);
    if (resolution.mismatch) {
      console.error('Didit KYC/KYB workflow mismatch detected:', { workflowId, vendorData });
      return res.status(400).json({ error: 'Incompatibilidade entre workflow KYC/KYB e entidade destino.' });
    }

    let profileReq: any = null;
    let orgReq: any = null;

    // 1. Lookup ONLY the resolved entity type (or look up by sessionId first without mixing)
    if (resolution.targetType !== 'organization' && sessionId) {
      const { data: pData } = await supabase
        .from('profile_verification_requests')
        .select('*')
        .like('evidence_url', `%${sessionId}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      profileReq = pData;
    }

    if (resolution.targetType !== 'profile' && sessionId) {
      const { data: oData } = await supabase
        .from('organization_verification_requests')
        .select('*')
        .like('evidence_url', `%${sessionId}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      orgReq = oData;
    }

    // 2. Fallback lookup strictly within the resolved targetType using parsed targetId
    if (!profileReq && resolution.targetType === 'profile' && resolution.targetId) {
      const { data: pData } = await supabase
        .from('profile_verification_requests')
        .select('*')
        .eq('user_id', resolution.targetId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      profileReq = pData;
    }

    if (!orgReq && resolution.targetType === 'organization' && resolution.targetId) {
      const { data: oData } = await supabase
        .from('organization_verification_requests')
        .select('*')
        .eq('organization_id', resolution.targetId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      orgReq = oData;
    }

    let result: { mappedStatus: string; badgeGranted: boolean } = {
      mappedStatus: mapDiditDecisionToInternalStatus(rawDecision),
      badgeGranted: false
    };

    if (profileReq && (!orgReq || resolution.targetType === 'profile')) {
      result = await applyVerifiedDiditDecision({
        targetType: 'profile',
        reqRow: profileReq,
        rawDecision: String(rawDecision),
        sessionId: sessionId || undefined,
        workflowId: workflowId || liveConfig.kycWorkflowId
      });
    } else if (orgReq) {
      result = await applyVerifiedDiditDecision({
        targetType: 'organization',
        reqRow: orgReq,
        rawDecision: String(rawDecision),
        sessionId: sessionId || undefined,
        workflowId: workflowId || liveConfig.kybWorkflowId
      });
    }

    processedWebhooks.add(eventKey);
    const resolvedEntityType = profileReq ? 'profile' : orgReq ? 'organization' : resolution.targetType;

    try {
      await supabase.from('didit_webhook_events').insert({
        event_key: eventKey,
        session_id: sessionId || null,
        workflow_id: workflowId || null,
        workflow_type: resolvedEntityType === 'organization' ? 'KYB' : 'KYC',
        vendor_data: vendorData || null,
        target_type: resolvedEntityType || null,
        target_id: resolution.targetId || (profileReq?.user_id || orgReq?.organization_id || null),
        raw_decision: String(rawDecision),
        mapped_status: result.mappedStatus,
        badge_granted: result.badgeGranted,
        signature_method: sigCheck.method || null,
        payload: event,
        processed_at: new Date().toISOString()
      });
    } catch {}

    return res.json({
      success: true,
      environment: 'LIVE',
      targetType: resolvedEntityType,
      mappedStatus: result.mappedStatus,
      badgeGranted: result.badgeGranted,
      sessionId
    });
  } catch (err: any) {
    console.error('Error in Didit webhook:', err);
    return res.status(500).json({ error: err.message || 'Erro ao processar webhook' });
  }
});

// -------------------------------------------------------------
// 6. GET VERIFICATION STATUS BY REQUEST ID OR DIDIT SESSION ID
// Route: GET /api/verification/status/:requestId
// -------------------------------------------------------------
app.get(['/api/verification/status/:requestId', '/api/verification/session/:requestId'], async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária para consultar verificação.' });
    }

    const { requestId } = req.params;
    const cleanId = String(requestId || '').trim();
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);

    let requestData: any = null;
    let type: 'profile' | 'organization' = 'profile';

    if (isValidUuid) {
      const { data: pData } = await supabase
        .from('profile_verification_requests')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();
      if (pData) {
        requestData = pData;
        type = 'profile';
      } else {
        const { data: oData } = await supabase
          .from('organization_verification_requests')
          .select('*')
          .eq('id', cleanId)
          .maybeSingle();
        if (oData) {
          requestData = oData;
          type = 'organization';
        }
      }
    }

    // Fallback search by Didit session_id stored inside evidence_url (for /verification-return)
    if (!requestData && cleanId) {
      const { data: pBySession } = await supabase
        .from('profile_verification_requests')
        .select('*')
        .like('evidence_url', `%${cleanId}%`)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pBySession) {
        requestData = pBySession;
        type = 'profile';
      } else {
        const { data: oBySession } = await supabase
          .from('organization_verification_requests')
          .select('*')
          .like('evidence_url', `%${cleanId}%`)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (oBySession) {
          requestData = oBySession;
          type = 'organization';
        }
      }
    }

    if (!requestData) {
      return res.status(404).json({ error: 'Pedido de verificação não encontrado.' });
    }

    const isAdmin = await isCallerAdminUser(caller);
    const ownerId = type === 'organization' ? requestData.requested_by : requestData.user_id;
    if (ownerId !== caller.id && !isAdmin) {
      return res.status(403).json({ error: 'Sem permissão para aceder a este pedido.' });
    }

    let meta: any = {};
    try { meta = JSON.parse(requestData.evidence_url || '{}'); } catch {}

    // If still awaiting final Didit outcome, query Didit LIVE v3 session decision endpoint
    const diditSessionId = meta.didit_session_id || (!isValidUuid ? cleanId : '');
    if (
      diditSessionId &&
      ['pending', 'in_review'].includes(String(meta.didit_status || 'pending'))
    ) {
      try {
        const liveDecision = await fetchLiveDiditSessionDecision(diditSessionId);
        if (liveDecision?.decision || liveDecision?.status) {
          const rawOutcome = liveDecision.decision || liveDecision.status;
          const mapped = mapDiditDecisionToInternalStatus(rawOutcome);
          if (mapped !== 'in_review' || rawOutcome.toLowerCase() === 'in review') {
            await applyVerifiedDiditDecision({
              targetType: type,
              reqRow: requestData,
              rawDecision: rawOutcome,
              sessionId: liveDecision.sessionId,
              workflowId: liveDecision.workflowId
            });
            const table = type === 'organization' ? 'organization_verification_requests' : 'profile_verification_requests';
            const { data: refreshed } = await supabase.from(table).select('*').eq('id', requestData.id).maybeSingle();
            if (refreshed) {
              requestData = refreshed;
              try { meta = JSON.parse(requestData.evidence_url || '{}'); } catch {}
            }
          }
        }
      } catch (pollErr) {
        console.warn('Didit LIVE status sync warning:', pollErr);
      }
    }

    // Check automatic expiration based on verified_until on target profile/organization
    if (requestData.status === 'approved') {
      if (type === 'profile' && requestData.user_id) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('is_verified, verified_until')
          .eq('user_id', requestData.user_id)
          .maybeSingle();
        if (prof?.verified_until && isVerificationExpired(prof.verified_until)) {
          await supabase.from('profiles').update({ is_verified: false, updated_at: new Date().toISOString() }).eq('user_id', requestData.user_id);
          await supabase.from('profile_verification_requests').update({ status: 'subscription_expired' }).eq('id', requestData.id);
          requestData.status = 'subscription_expired';
        }
      } else if (type === 'organization' && requestData.organization_id) {
        const { data: org } = await supabase
          .from('organizations')
          .select('verification_status, verified_until')
          .eq('id', requestData.organization_id)
          .maybeSingle();
        if (org?.verified_until && isVerificationExpired(org.verified_until)) {
          await supabase.from('organizations').update({ verification_status: 'unverified', updated_at: new Date().toISOString() }).eq('id', requestData.organization_id);
          await supabase.from('organization_verification_requests').update({ status: 'subscription_expired' }).eq('id', requestData.id);
          requestData.status = 'subscription_expired';
        }
      }
    }

    return res.json({
      success: true,
      environment: 'LIVE',
      requestId: requestData.id,
      sessionId: meta.didit_session_id,
      targetType: type,
      workflowType: type === 'organization' ? 'KYB' : 'KYC',
      status: requestData.status,
      paymentStatus: meta.payment_status || 'payment_pending',
      diditStatus: meta.didit_status || 'pending',
      decisionHistory: Array.isArray(meta.decision_history) ? meta.decision_history : [],
      verificationUrl: meta.verification_url,
      createdAt: requestData.created_at,
      reviewedAt: requestData.reviewed_at
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao consultar estado' });
  }
});

// -------------------------------------------------------------
// 7. ADMIN VERIFICATION MODERATION (SUSPEND / REACTIVATE / REVOKE)
// Route: POST /api/verification/admin-badge
// -------------------------------------------------------------
app.post('/api/verification/admin-badge', async (req, res) => {
  try {
    const admin = await verifyAdminCaller(req);
    if (!admin) {
      return res.status(403).json({ error: 'Apenas administradores podem gerir selos de verificação.' });
    }

    const { requestId, targetType, targetId, decision } = req.body || {};
    if (targetType !== 'profile' && targetType !== 'organization') {
      return res.status(400).json({ error: 'targetType inválido.' });
    }
    if (!['approved', 'rejected', 'subscription_expired', 'badge_suspended', 'not_verified'].includes(decision)) {
      return res.status(400).json({ error: 'Decisão administrativa inválida.' });
    }

    const now = new Date();
    const validUntil = new Date(now.getTime() + 30 * 86400000).toISOString();
    const expiredUntil = new Date(now.getTime() - 86400000).toISOString();
    const isUuid = Boolean(requestId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId));

    if (targetType === 'profile') {
      if (isUuid) {
        await supabase.from('profile_verification_requests').update({ status: decision, reviewed_at: now.toISOString() }).eq('id', requestId);
      } else if (targetId) {
        await supabase.from('profile_verification_requests').update({ status: decision, reviewed_at: now.toISOString() }).eq('user_id', targetId);
      }

      if (decision === 'approved' && targetId) {
        await supabase.from('profiles').update({ is_verified: true, verified_at: now.toISOString(), verified_until: validUntil, updated_at: now.toISOString() }).eq('user_id', targetId);
      } else if (decision === 'subscription_expired' && targetId) {
        await supabase.from('profiles').update({ is_verified: false, verified_until: expiredUntil, updated_at: now.toISOString() }).eq('user_id', targetId);
      } else if (targetId) {
        await supabase.from('profiles').update({ is_verified: false, updated_at: now.toISOString() }).eq('user_id', targetId);
      }
    } else {
      if (isUuid) {
        await supabase.from('organization_verification_requests').update({ status: decision, reviewed_at: now.toISOString() }).eq('id', requestId);
      } else if (targetId) {
        await supabase.from('organization_verification_requests').update({ status: decision, reviewed_at: now.toISOString() }).eq('organization_id', targetId);
      }

      if (decision === 'approved' && targetId) {
        await supabase.from('organizations').update({ verification_status: 'verified', verified_at: now.toISOString(), verified_until: validUntil, updated_at: now.toISOString() }).eq('id', targetId);
      } else if (decision === 'subscription_expired' && targetId) {
        await supabase.from('organizations').update({ verification_status: 'unverified', verified_until: expiredUntil, updated_at: now.toISOString() }).eq('id', targetId);
      } else if (targetId) {
        await supabase.from('organizations').update({ verification_status: 'unverified', updated_at: now.toISOString() }).eq('id', targetId);
      }
    }

    return res.json({ success: true, decision, targetId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro na gestão administrativa do selo' });
  }
});

// Sandbox simulation endpoint explicitly disabled in LIVE environment
app.post('/api/didit/simulate-decision', (_req, res) => {
  return res.status(410).json({
    error: 'Simulação de decisões Sandbox desativada. A integração Didit está configurada exclusivamente em ambiente LIVE.'
  });
});

// -------------------------------------------------------------
// 8. MOTOR AUTÓNOMO DE EXPANSÃO (STATUS, AUDIT, TRIGGER)
// -------------------------------------------------------------
app.get('/api/expansion/status', async (req, res) => {
  try {
    const { autonomousExpansionEngine } = await import('./src/domains/infrastructure/autonomousExpansionEngine');
    const status = autonomousExpansionEngine.getStatus();
    return res.json({ success: true, ...status });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao consultar estado da expansão' });
  }
});

app.get('/api/expansion/audit', async (req, res) => {
  try {
    const { autonomousExpansionEngine } = await import('./src/domains/infrastructure/autonomousExpansionEngine');
    const audit = autonomousExpansionEngine.audit();
    return res.json({ success: true, audit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro na auditoria da expansão' });
  }
});

app.post('/api/expansion/plan-batch', async (req, res) => {
  try {
    const { modulesPerBatch, cursorStart } = req.body || {};
    const { autonomousExpansionEngine } = await import('./src/domains/infrastructure/autonomousExpansionEngine');
    const plan = autonomousExpansionEngine.planNextBatch({ modulesPerBatch, cursorStart });
    return res.json({ success: true, plan });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao planear lote de expansão' });
  }
});

app.post('/api/expansion/trigger-batch', async (req, res) => {
  try {
    const { modulesPerBatch } = req.body || {};
    const { autonomousExpansionEngine } = await import('./src/domains/infrastructure/autonomousExpansionEngine');
    const result = await autonomousExpansionEngine.executeNextBatch({ modulesPerBatch });
    return res.json({ success: result.success, result });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao executar lote de expansão' });
  }
});

// -------------------------------------------------------------
// 9. DIAGNÓSTICO DE POSTS & POLÍTICAS RLS (SUPABASE)
// -------------------------------------------------------------
app.get('/api/debug/posts-rls', async (req, res) => {
  try {
    const userIdParam = typeof req.query.userId === 'string' && req.query.userId.trim() ? req.query.userId.trim() : null;
    const limitParam = typeof req.query.limit === 'string' ? Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15)) : 15;
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJyY3pkc2h4eXVhbXRvbXVzd212Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMzNjkzODEsImV4cCI6MjEwODk0NTM4MX0.kNAHRVs4J5Z43ehGfutE6C9J0DmFzleoOxS2bi3ItCw';
    const serviceRoleConfigured = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0);

    const anonClient = createClient(SUPABASE_URL, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const authHeader = req.headers.authorization;
    const userClient = authHeader
      ? createClient(SUPABASE_URL, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: authHeader } }
        })
      : anonClient;

    const { runPostsRlsAudit } = await import('./src/domains/infrastructure/postsRlsDiagnostics');
    const report = await runPostsRlsAudit({
      authClient: userClient,
      anonClient,
      serviceClient: serviceRoleConfigured ? supabase : null,
      userId: userIdParam,
      limit: limitParam
    });

    let moderationQueuePreview: any[] = [];
    let moderationQueueError: string | null = null;
    if (serviceRoleConfigured) {
      const { data: mq, error: mqErr } = await supabase
        .from('content_moderation_queue')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      moderationQueuePreview = mq || [];
      moderationQueueError = mqErr?.message || null;
    }

    return res.json({
      success: true,
      serviceRoleConfigured,
      report,
      moderationQueuePreview,
      moderationQueueError
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao executar diagnóstico RLS' });
  }
});

// -------------------------------------------------------------
// 10. VISIBILIDADE PÚBLICA & FINALIZAÇÃO DE POSTS (SUPABASE)
// -------------------------------------------------------------
let lastApprovedReconcileAtMs = 0;
let activeReconcilePromise: Promise<{ postsPromoted: number; reelsPromoted: number }> | null = null;

async function reconcileApprovedContent(force = false): Promise<{
  postsPromoted: number;
  reelsPromoted: number;
}> {
  if (!HAS_SERVICE_ROLE_KEY) {
    return { postsPromoted: 0, reelsPromoted: 0 };
  }
  const nowMs = Date.now();
  if (!force && nowMs - lastApprovedReconcileAtMs < 4000) {
    return { postsPromoted: 0, reelsPromoted: 0 };
  }
  if (activeReconcilePromise) {
    return activeReconcilePromise;
  }

  activeReconcilePromise = (async () => {
    let postsPromoted = 0;
    let reelsPromoted = 0;
    const nowIso = new Date().toISOString();

    try {
      // 1. Any post/reel marked 'approved' is promoted to 'published' with non-empty public visibility
      const [approvedPostsRes, approvedReelsRes, approvedQueueRes] = await Promise.allSettled([
        supabase
          .from('posts')
          .select('id, visibility')
          .eq('status', 'approved')
          .limit(100),
        supabase
          .from('reels')
          .select('id, visibility')
          .eq('status', 'approved')
          .limit(100),
        supabase
          .from('content_moderation_queue')
          .select('content_type, content_id')
          .eq('status', 'approved')
          .order('reviewed_at', { ascending: false })
          .limit(200),
      ]);

      const postIdsToPublish = new Set<string>();
      const postVisMap = new Map<string, string | null>();
      if (approvedPostsRes.status === 'fulfilled') {
        for (const p of approvedPostsRes.value?.data || []) {
          if (p?.id) {
            postIdsToPublish.add(p.id);
            postVisMap.set(p.id, p.visibility ?? null);
          }
        }
      }

      const reelIdsToPublish = new Set<string>();
      const reelVisMap = new Map<string, string | null>();
      if (approvedReelsRes.status === 'fulfilled') {
        for (const r of approvedReelsRes.value?.data || []) {
          if (r?.id) {
            reelIdsToPublish.add(r.id);
            reelVisMap.set(r.id, r.visibility ?? null);
          }
        }
      }

      const queuePostIds: string[] = [];
      const queueReelIds: string[] = [];
      if (approvedQueueRes.status === 'fulfilled') {
        for (const q of approvedQueueRes.value?.data || []) {
          const cid = typeof q?.content_id === 'string' ? q.content_id.trim() : '';
          const ctype = String(q?.content_type || '').trim().toLowerCase();
          if (!cid) continue;
          if (ctype === 'post' || ctype === 'posts') queuePostIds.push(cid);
          else if (ctype === 'reel' || ctype === 'reels') queueReelIds.push(cid);
        }
      }

      if (queuePostIds.length > 0) {
        const { data: qPosts } = await supabase
          .from('posts')
          .select('id, status, visibility')
          .in('id', Array.from(new Set(queuePostIds)).slice(0, 120));
        for (const p of qPosts || []) {
          const st = String(p?.status || '').toLowerCase();
          if (st !== 'published' && st !== 'removed' && st !== 'rejected' && st !== 'blocked') {
            postIdsToPublish.add(p.id);
            postVisMap.set(p.id, p.visibility ?? null);
          }
        }
      }

      if (queueReelIds.length > 0) {
        const { data: qReels } = await supabase
          .from('reels')
          .select('id, status, visibility')
          .in('id', Array.from(new Set(queueReelIds)).slice(0, 120));
        for (const r of qReels || []) {
          const st = String(r?.status || '').toLowerCase();
          if (st !== 'published' && st !== 'removed' && st !== 'rejected' && st !== 'blocked') {
            reelIdsToPublish.add(r.id);
            reelVisMap.set(r.id, r.visibility ?? null);
          }
        }
      }

      for (const pid of postIdsToPublish) {
        const vis = postVisMap.get(pid);
        const nextVis = vis && String(vis).trim() ? vis : 'public';
        const { error: pErr } = await supabase
          .from('posts')
          .update({ status: 'published', visibility: nextVis, updated_at: nowIso })
          .eq('id', pid);
        if (!pErr) postsPromoted++;
      }

      for (const rid of reelIdsToPublish) {
        const vis = reelVisMap.get(rid);
        const nextVis = vis && String(vis).trim() ? vis : 'public';
        const { error: rErr } = await supabase
          .from('reels')
          .update({ status: 'published', visibility: nextVis, updated_at: nowIso })
          .eq('id', rid);
        if (!rErr) reelsPromoted++;
      }

      if (reelsPromoted > 0) {
        reelsPublicCache.clear();
      }
    } catch {
      // Best-effort sync
    } finally {
      lastApprovedReconcileAtMs = Date.now();
      activeReconcilePromise = null;
    }

    return { postsPromoted, reelsPromoted };
  })();

  return activeReconcilePromise;
}

async function publishSafePendingPosts(): Promise<{
  publishedCount: number;
  publishedIds: string[];
  skippedIds: string[];
  error?: string;
}> {
  const hasServiceRole = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
  );
  if (!hasServiceRole) {
    return { publishedCount: 0, publishedIds: [], skippedIds: [], error: 'SUPABASE_SERVICE_ROLE_KEY ausente.' };
  }

  const { isSafeToAutoPublish } = await import('./src/domains/infrastructure/postsRlsDiagnostics');
  const { data: pendingPosts, error: fetchErr } = await supabase
    .from('posts')
    .select('id, author_id, status, visibility, created_at')
    .or('status.eq.review,status.is.null')
    .order('created_at', { ascending: false })
    .limit(100);

  if (fetchErr || !pendingPosts || pendingPosts.length === 0) {
    return {
      publishedCount: 0,
      publishedIds: [],
      skippedIds: [],
      error: fetchErr?.message
    };
  }

  const postIds = pendingPosts.map((p: any) => p.id);
  const { data: queueRows } = await supabase
    .from('content_moderation_queue')
    .select('id, content_id, status, source, priority, flagged_categories, report_id')
    .in('content_id', postIds);

  const queueByPost = new Map<string, any[]>();
  for (const row of queueRows || []) {
    if (!row?.content_id) continue;
    const list = queueByPost.get(row.content_id) || [];
    list.push(row);
    queueByPost.set(row.content_id, list);
  }

  const publishedIds: string[] = [];
  const skippedIds: string[] = [];
  const nowIso = new Date().toISOString();

  for (const post of pendingPosts) {
    const matchingQueue = queueByPost.get(post.id) || [];
    if (!isSafeToAutoPublish(post, matchingQueue)) {
      skippedIds.push(post.id);
      continue;
    }

    const { error: updErr } = await supabase
      .from('posts')
      .update({
        status: 'published',
        visibility: post.visibility || 'public',
        updated_at: nowIso
      })
      .eq('id', post.id);

    if (!updErr) {
      publishedIds.push(post.id);
      const autoPendingIds = matchingQueue
        .filter((q: any) => q.status === 'pending' && q.source === 'auto' && q.id)
        .map((q: any) => q.id);
      if (autoPendingIds.length > 0) {
        await supabase
          .from('content_moderation_queue')
          .update({
            status: 'approved',
            decision_reason: 'Publicação automática confirmada (sem sinalizações)',
            reviewed_at: nowIso
          })
          .in('id', autoPendingIds);
      }
    } else {
      skippedIds.push(post.id);
    }
  }

  return {
    publishedCount: publishedIds.length,
    publishedIds,
    skippedIds
  };
}

app.get('/api/posts/public', async (req, res) => {
  try {
    const hasServiceRole = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
    );
    if (!hasServiceRole) {
      return res.status(503).json({ error: 'Serviço indisponível para leitura hidratada.' });
    }

    await reconcileApprovedContent(false);

    const limit = Math.min(80, Math.max(1, parseInt(String(req.query.limit || '30'), 10) || 30));
    const offset = Math.max(0, parseInt(String(req.query.offset || '0'), 10) || 0);
    const userId = typeof req.query.userId === 'string' && req.query.userId.trim() ? req.query.userId.trim() : null;
    const communityId = typeof req.query.communityId === 'string' && req.query.communityId.trim() ? req.query.communityId.trim() : null;
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'all';

    // Optional caller auth to include own review posts & filter blocked authors
    let callerId: string | null = null;
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const { data: authData } = await supabase.auth.getUser(token);
      callerId = authData?.user?.id || null;
    }

    let blockedIds = new Set<string>();
    if (callerId) {
      const { data: blocks } = await supabase
        .from('user_blocks')
        .select('blocked_id')
        .eq('blocker_id', callerId);
      blockedIds = new Set((blocks || []).map((b: any) => b.blocked_id).filter(Boolean));
    }

    const isOwnProfileFeed = Boolean(userId && callerId && userId === callerId);
    const statusFilter = isOwnProfileFeed
      ? 'status.is.null,status.eq.published,status.eq.approved,status.eq.review,status.eq.pending,status.eq.draft'
      : callerId
        ? `status.is.null,status.eq.published,status.eq.approved,and(status.eq.review,author_id.eq.${callerId})`
        : 'status.is.null,status.eq.published,status.eq.approved';

    let query = supabase
      .from('posts')
      .select('*, post_media(*), post_comments(*), post_reactions(*), communities(id, name, slug, avatar_url, visibility)')
      .or(statusFilter)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (userId) {
      query = query.eq('author_id', userId);
    }
    if (communityId) {
      query = query.eq('community_id', communityId);
    } else if (scope === 'network') {
      query = query.is('community_id', null);
    } else if (scope === 'communities') {
      query = query.not('community_id', 'is', null);
    }

    const { data: rawPosts, error: postsErr } = await query;
    if (postsErr) {
      return res.status(500).json({ error: postsErr.message });
    }

    let isFollowingTarget = false;
    if (userId && callerId && callerId !== userId) {
      try {
        const { data: followRow } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', callerId)
          .eq('following_id', userId)
          .maybeSingle();
        isFollowingTarget = Boolean(followRow);
      } catch {}
    }

    let userCommunityIds = new Set<string>();
    let ownedCommunityIds = new Set<string>();
    if (callerId) {
      try {
        const [memsRes, ownedRes] = await Promise.all([
          supabase.from('community_members').select('community_id').eq('user_id', callerId),
          supabase.from('communities').select('id').eq('owner_id', callerId)
        ]);
        (memsRes.data || []).forEach((m: any) => m.community_id && userCommunityIds.add(m.community_id));
        (ownedRes.data || []).forEach((c: any) => c.id && ownedCommunityIds.add(c.id));
      } catch {}
    }

    const candidateVisiblePosts = (rawPosts || []).filter((p: any) => {
      const st = String(p.status || '').toLowerCase();
      if (st === 'removed' || st === 'rejected' || st === 'blocked') return false;
      if ((st === 'review' || st === 'pending' || st === 'draft') && p.author_id !== callerId) return false;
      if (p.author_id && blockedIds.has(p.author_id)) return false;

      // Group posts visibility rules
      if (p.community_id) {
        if (!callerId) return false; // Unauthenticated visitors never see group posts
        const comm = p.communities;
        if (comm && String(comm.visibility || '').toLowerCase() === 'private') {
          if (!userCommunityIds.has(p.community_id) && !ownedCommunityIds.has(p.community_id) && p.author_id !== callerId) {
            return false;
          }
        }
      }

      const vis = String(p.visibility || '').toLowerCase().trim();
      if (p.author_id === callerId) return true;
      if (!vis || vis === 'public' || vis === 'community' || vis === 'all') return true;
      if ((vis === 'followers' || vis === 'connections') && isFollowingTarget) return true;
      return false;
    });

    // Exclude backing posts belonging to standalone Videos (videos live exclusively in VideosPage)
    const videoPostIdsSet = new Set<string>();
    const candidatePostIds = candidateVisiblePosts.map((p: any) => p.id).filter(Boolean);
    if (candidatePostIds.length > 0) {
      try {
        const { data: videoBackings } = await supabase
          .from('videos')
          .select('post_id')
          .in('post_id', candidatePostIds);
        (videoBackings || []).forEach((vb: any) => {
          if (vb?.post_id) videoPostIdsSet.add(String(vb.post_id));
        });
      } catch {}
    }

    const visiblePosts = candidateVisiblePosts.filter((p: any) => {
      if (videoPostIdsSet.has(String(p.id))) return false;
      if (Array.isArray(p.post_media) && p.post_media.some((m: any) => m.media_type === 'video')) {
        return false;
      }
      return true;
    });

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const authorIds = Array.from(new Set(visiblePosts.map((p: any) => p.author_id).filter(Boolean)));
    const profilesMap: Record<string, any> = {};
    if (authorIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', authorIds);
      for (const prof of profs || []) {
        const displayName = prof.display_name || prof.full_name || prof.username || 'Inovador Konecta';
        profilesMap[prof.user_id] = {
          id: prof.user_id,
          user_id: prof.user_id,
          full_name: displayName,
          display_name: displayName,
          username: prof.username || undefined,
          avatar_url: prof.avatar_url || null,
          bio: prof.bio || undefined,
          province: prof.province || undefined,
          municipality: prof.municipality || undefined,
          is_verified: Boolean(prof.is_verified),
          badge_type: prof.badge_type || undefined,
          verified_at: prof.verified_at || undefined,
          verified_until: prof.verified_until || undefined,
          active_plan_name: prof.active_plan_name || undefined
        };
      }
    }

    const shareCountsMap = await getMergedShareCountsMap(
      'post',
      visiblePosts.map((p: any) => p.id)
    );

    const isAudioUrl = (url?: string | null) => {
      if (!url || typeof url !== 'string') return false;
      return /\.(mp3|wav|ogg|m4a|aac)($|\?)/i.test(url) || url.includes('/music/');
    };

    const allCandidateAudioUrls: string[] = [];
    const allCandidateTrackIds: string[] = [];
    visiblePosts.forEach((p: any) => {
      const rawMedia = Array.isArray(p.post_media) ? p.post_media : [];
      rawMedia.forEach((m: any) => {
        if (m.media_type === 'audio' || isAudioUrl(m.media_url || m.url)) {
          const u = m.media_url || m.url;
          if (u) allCandidateAudioUrls.push(u);
        }
      });
      if (p.audio_url) allCandidateAudioUrls.push(p.audio_url);
      if (p.music_track_id) allCandidateTrackIds.push(p.music_track_id);
    });

    const uniqueAudioUrls = Array.from(new Set(allCandidateAudioUrls));
    const uniqueTrackIds = Array.from(new Set(allCandidateTrackIds));
    const tracksByUrl: Record<string, any> = {};
    const tracksById: Record<string, any> = {};
    if (uniqueTrackIds.length > 0 || uniqueAudioUrls.length > 0) {
      try {
        const queries: Promise<any>[] = [];
        if (uniqueTrackIds.length > 0) {
          queries.push(
            supabase
              .from('music_tracks')
              .select('*, music_categories(*)')
              .in('id', uniqueTrackIds) as any
          );
        }
        if (uniqueAudioUrls.length > 0) {
          queries.push(
            supabase
              .from('music_tracks')
              .select('*, music_categories(*)')
              .in('audio_url', uniqueAudioUrls) as any
          );
        }
        const results = await Promise.all(queries);
        results.forEach((result) => {
          (result?.data || []).forEach((t: any) => {
            if (t?.id) tracksById[t.id] = t;
            if (t?.audio_url) tracksByUrl[t.audio_url] = t;
          });
        });
      } catch (err) {
        console.warn('Erro ao carregar faixas associadas a posts no server:', err);
      }
    }

    const formatted = visiblePosts.map((p: any) => {
      const rawMedia = Array.isArray(p.post_media) ? p.post_media : [];
      const sortedMedia = [...rawMedia].sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
      const imageItem = sortedMedia.find(
        (m: any) => m.media_type === 'image' || (!m.media_type && !isAudioUrl(m.media_url || m.url))
      );
      const audioItem = sortedMedia.find(
        (m: any) => m.media_type === 'audio' || isAudioUrl(m.media_url || m.url)
      );
      const firstMediaUrl = imageItem?.media_url || imageItem?.url || p.image_url || null;
      const matchedMusicTrack =
        (p.music_track_id && tracksById[p.music_track_id]) ||
        (audioItem?.media_url && tracksByUrl[audioItem.media_url]) ||
        (audioItem?.url && tracksByUrl[audioItem.url]) ||
        (p.audio_url && tracksByUrl[p.audio_url]) ||
        p.music_track ||
        null;
      const postAudioUrl = audioItem?.media_url || audioItem?.url || p.audio_url || matchedMusicTrack?.audio_url || null;
      const resolvedStartMs = Number(p.music_start_ms ?? 0) || 0;
      const resolvedEndMs = p.music_end_ms != null ? Number(p.music_end_ms) : null;
      const resolvedVolume = p.music_volume != null ? Number(p.music_volume) : 1;

      return {
        id: p.id,
        author_id: p.author_id,
        user_id: p.author_id,
        content: p.body,
        body: p.body,
        community_id: p.community_id,
        communities: p.communities || null,
        visibility: p.visibility,
        status: p.status,
        image_url: firstMediaUrl,
        audio_url: postAudioUrl,
        music_track_id: p.music_track_id || matchedMusicTrack?.id || null,
        music_start_ms: resolvedStartMs,
        music_end_ms: resolvedEndMs,
        music_volume: resolvedVolume,
        music_track: matchedMusicTrack
          ? {
              ...matchedMusicTrack,
              music_start_ms: resolvedStartMs,
              music_end_ms: resolvedEndMs,
              music_volume: resolvedVolume
            }
          : null,
        post_media: sortedMedia,
        post_reactions: p.post_reactions || [],
        is_liked: Boolean(
          callerId &&
            Array.isArray(p.post_reactions) &&
            p.post_reactions.some((r: any) => r?.user_id === callerId)
        ),
        likes_count: p.post_reactions?.length ?? p.likes_count ?? 0,
        comments_count: Array.isArray(p.post_comments)
          ? p.post_comments.filter((c: any) => c.status !== 'removed').length
          : (p.comments_count ?? 0),
        shares_count: shareCountsMap[p.id] || 0,
        created_at: p.created_at,
        profiles: profilesMap[p.author_id] || {
          id: p.author_id,
          user_id: p.author_id,
          full_name: 'Inovador Konecta',
          display_name: 'Inovador Konecta',
          avatar_url: null
        }
      };
    });

    return res.json({ success: true, posts: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar publicações públicas' });
  }
});

// -------------------------------------------------------------
// 9A2. STORIES FEED & PUBLISH ENDPOINTS
// -------------------------------------------------------------
app.get('/api/stories', async (req, res) => {
  try {
    const dbClient = createRequestSupabaseClient(req);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '30'), 10) || 30));

    let callerId: string | null = null;
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const { data: authData } = await supabase.auth.getUser(token);
      callerId = authData?.user?.id || null;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cutoff24hIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
    const { data: rows, error: storiesErr } = await dbClient
      .from('stories')
      .select('*')
      .gte('created_at', cutoff24hIso)
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (storiesErr) {
      return res.status(500).json({ error: storiesErr.message });
    }

    const visibleStories = (rows || []).filter((s: any) => {
      const vis = String(s.visibility || 'public').toLowerCase().trim();
      const createdMs = s.created_at ? new Date(s.created_at).getTime() : 0;
      const within24h = createdMs > 0 && nowMs - createdMs <= 24 * 60 * 60 * 1000;
      const notExpired = !s.expires_at || new Date(s.expires_at).getTime() > nowMs;
      if (!within24h || !notExpired) return false;
      if (s.author_id === callerId) return true;
      return !vis || vis === 'public' || vis === 'all';
    });

    const authorIds = Array.from(new Set(visibleStories.map((s: any) => s.author_id).filter(Boolean)));
    const trackIds = Array.from(new Set(visibleStories.map((s: any) => s.music_track_id).filter(Boolean)));

    const profilesMap: Record<string, any> = {};
    if (authorIds.length > 0) {
      const { data: profs } = await dbClient.from('profiles').select('*').in('user_id', authorIds);
      for (const prof of profs || []) {
        const displayName = prof.display_name || prof.full_name || prof.username || 'Inovador Konecta';
        profilesMap[prof.user_id] = {
          id: prof.user_id,
          user_id: prof.user_id,
          full_name: displayName,
          display_name: displayName,
          username: prof.username || undefined,
          avatar_url: prof.avatar_url || null,
          province: prof.province || undefined,
          is_verified: Boolean(prof.is_verified),
          badge_type: prof.badge_type || undefined
        };
      }
    }

    const tracksMap: Record<string, any> = {};
    if (trackIds.length > 0) {
      const { data: tracks } = await dbClient.from('music_tracks').select('*').in('id', trackIds);
      for (const t of tracks || []) {
        if (t?.id) tracksMap[t.id] = t;
      }
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const formatted = visibleStories.map((s: any) => {
      const matchedTrack = s.music_track_id ? tracksMap[s.music_track_id] || null : null;
      const startMs = Number(s.music_start_ms ?? 0) || 0;
      const endMs = s.music_end_ms != null ? Number(s.music_end_ms) : null;
      const volume = s.music_volume != null ? Number(s.music_volume) : 1;
      return {
        ...s,
        music_start_ms: startMs,
        music_end_ms: endMs,
        music_volume: volume,
        music_track: matchedTrack
          ? {
              ...matchedTrack,
              music_start_ms: startMs,
              music_end_ms: endMs,
              music_volume: volume
            }
          : null,
        profiles: profilesMap[s.author_id] || {
          id: s.author_id,
          user_id: s.author_id,
          full_name: 'Inovador Konecta',
          display_name: 'Inovador Konecta',
          avatar_url: null
        }
      };
    });

    return res.json({ success: true, stories: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar stories' });
  }
});

app.get('/api/stories/:id', async (req, res) => {
  try {
    const storyId = req.params.id;
    if (!storyId) {
      return res.status(400).json({ error: 'ID do story inválido.' });
    }
    const dbClient = createRequestSupabaseClient(req);
    const { data: row, error } = await dbClient
      .from('stories')
      .select('*')
      .eq('id', storyId)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    if (!row) {
      return res.status(404).json({ error: 'Story não encontrado ou expirado.' });
    }

    const nowMs = Date.now();
    const createdMs = row.created_at ? new Date(row.created_at).getTime() : 0;
    const within24h = createdMs > 0 && nowMs - createdMs <= 24 * 60 * 60 * 1000;
    const notExpired = !row.expires_at || new Date(row.expires_at).getTime() > nowMs;
    if (!within24h || !notExpired) {
      return res.status(410).json({ error: 'Este story já expirou (24h).' });
    }

    let profileData: any = null;
    if (row.author_id) {
      const { data: prof } = await dbClient
        .from('profiles')
        .select('*')
        .eq('user_id', row.author_id)
        .maybeSingle();
      if (prof) {
        const displayName = prof.display_name || prof.full_name || prof.username || 'Inovador Konecta';
        profileData = {
          id: prof.user_id,
          user_id: prof.user_id,
          full_name: displayName,
          display_name: displayName,
          username: prof.username || undefined,
          avatar_url: prof.avatar_url || null,
          province: prof.province || undefined,
          is_verified: Boolean(prof.is_verified),
          badge_type: prof.badge_type || undefined
        };
      }
    }

    let trackData: any = null;
    if (row.music_track_id) {
      const { data: trk } = await dbClient
        .from('music_tracks')
        .select('*')
        .eq('id', row.music_track_id)
        .maybeSingle();
      if (trk) trackData = trk;
    }

    const startMs = Number(row.music_start_ms ?? 0) || 0;
    const endMs = row.music_end_ms != null ? Number(row.music_end_ms) : null;
    const volume = row.music_volume != null ? Number(row.music_volume) : 1;

    return res.json({
      success: true,
      story: {
        ...row,
        music_start_ms: startMs,
        music_end_ms: endMs,
        music_volume: volume,
        music_track: trackData
          ? {
              ...trackData,
              music_start_ms: startMs,
              music_end_ms: endMs,
              music_volume: volume
            }
          : null,
        profiles: profileData || {
          id: row.author_id,
          user_id: row.author_id,
          full_name: 'Inovador Konecta',
          display_name: 'Inovador Konecta',
          avatar_url: null
        }
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar story.' });
  }
});

app.post('/api/stories', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }

    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (authErr || !caller) {
      return res.status(401).json({ error: 'Sessão inválida.' });
    }

    const body = req.body || {};
    const caption = typeof body.caption === 'string' ? body.caption.trim() || null : null;
    const photoUrl = typeof body.photo_url === 'string' && body.photo_url.trim() ? body.photo_url.trim() : null;
    if (photoUrl && !isAllowedServerMediaUrl(photoUrl)) {
      return res.status(400).json({ error: 'URL de imagem inválida para o story.' });
    }

    const musicTrackId = typeof body.music_track_id === 'string' && body.music_track_id.trim() ? body.music_track_id.trim() : null;
    const musicStartMs = Math.max(0, Number(body.music_start_ms ?? 0) || 0);
    const musicEndMs = body.music_end_ms != null && Number(body.music_end_ms) > musicStartMs ? Number(body.music_end_ms) : null;
    const musicVolume = Math.max(0, Math.min(1, Number(body.music_volume ?? 1) || 1));
    const visibility = typeof body.visibility === 'string' && body.visibility.trim() ? body.visibility.trim() : 'public';

    if (!caption && !photoUrl && !musicTrackId) {
      return res.status(400).json({ error: 'O story precisa de uma fotografia, texto ou música.' });
    }

    const dbClient = createRequestSupabaseClient(req);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { data: inserted, error: insertErr } = await dbClient
      .from('stories')
      .insert({
        id: crypto.randomUUID(),
        author_id: caller.id,
        caption,
        photo_url: photoUrl,
        music_track_id: musicTrackId,
        music_start_ms: musicStartMs,
        music_end_ms: musicEndMs,
        music_volume: musicVolume,
        visibility,
        expires_at: expiresAt,
        created_at: nowIso
      })
      .select()
      .single();

    if (insertErr || !inserted) {
      return res.status(500).json({ error: insertErr?.message || 'Erro ao guardar story.' });
    }

    return res.json({ success: true, story: inserted });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao publicar story.' });
  }
});

app.delete('/api/stories/:id', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }
    const { data: authData, error: authErr } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (authErr || !caller) {
      return res.status(401).json({ error: 'Sessão inválida.' });
    }

    const dbClient = createRequestSupabaseClient(req);
    const { error: delErr } = await dbClient
      .from('stories')
      .delete()
      .eq('id', req.params.id)
      .eq('author_id', caller.id);

    if (delErr) {
      return res.status(500).json({ error: delErr.message });
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao eliminar story.' });
  }
});

// Record Story View
app.post('/api/stories/:id/view', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Não autenticado.' });
    const { data: authData } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (!caller) return res.status(401).json({ error: 'Sessão inválida.' });

    const storyId = req.params.id;
    const dbClient = createRequestSupabaseClient(req);

    // Verify story exists
    const { data: story } = await dbClient.from('stories').select('id, author_id').eq('id', storyId).maybeSingle();
    if (!story) return res.status(404).json({ error: 'Story não encontrado.' });

    // Upsert view
    const { error: viewErr } = await dbClient
      .from('story_views')
      .upsert(
        { story_id: storyId, viewer_id: caller.id, viewed_at: new Date().toISOString() },
        { onConflict: 'story_id,viewer_id' }
      );

    if (viewErr) {
      console.warn('Aviso ao registar visualização de story:', viewErr);
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao registar visualização.' });
  }
});

// Get Story Viewers (Strictly Owner Only)
app.get('/api/stories/:id/views', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Não autenticado.' });
    const { data: authData } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (!caller) return res.status(401).json({ error: 'Sessão inválida.' });

    const storyId = req.params.id;
    const dbClient = createRequestSupabaseClient(req);

    // Verify caller is story owner
    const { data: story } = await dbClient.from('stories').select('id, author_id').eq('id', storyId).maybeSingle();
    if (!story) return res.status(404).json({ error: 'Story não encontrado.' });
    if (story.author_id !== caller.id) {
      return res.status(403).json({ error: 'Apenas o autor do story pode consultar a lista de visualizações.' });
    }

    const { data: views, error: viewsErr } = await dbClient
      .from('story_views')
      .select('viewer_id, viewed_at')
      .eq('story_id', storyId)
      .order('viewed_at', { ascending: false });

    if (viewsErr) return res.status(500).json({ error: viewsErr.message });

    const viewerIds = Array.from(new Set((views || []).map((v: any) => v.viewer_id).filter(Boolean)));
    const profilesMap: Record<string, any> = {};
    if (viewerIds.length > 0) {
      const { data: profs } = await dbClient.from('profiles').select('*').in('user_id', viewerIds);
      (profs || []).forEach((p: any) => {
        const name = p.display_name || p.full_name || p.username || 'Membro Konecta';
        profilesMap[p.user_id] = {
          id: p.user_id,
          user_id: p.user_id,
          full_name: name,
          display_name: name,
          username: p.username || undefined,
          avatar_url: p.avatar_url || null,
          province: p.province || undefined
        };
      });
    }

    const formatted = (views || []).map((v: any) => ({
      viewer_id: v.viewer_id,
      viewed_at: v.viewed_at,
      profile: profilesMap[v.viewer_id] || {
        id: v.viewer_id,
        user_id: v.viewer_id,
        full_name: 'Membro Konecta',
        avatar_url: null
      }
    }));

    return res.json({ success: true, views: formatted });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar visualizações.' });
  }
});

// Get My Viewed Story IDs
app.get('/api/stories/my-viewed', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return res.json({ success: true, viewedIds: [] });
    const { data: authData } = await supabase.auth.getUser(token);
    const caller = authData?.user;
    if (!caller) return res.json({ success: true, viewedIds: [] });

    const dbClient = createRequestSupabaseClient(req);
    const { data: views } = await dbClient.from('story_views').select('story_id').eq('viewer_id', caller.id);
    const viewedIds = (views || []).map((v: any) => v.story_id).filter(Boolean);

    return res.json({ success: true, viewedIds });
  } catch (err: any) {
    return res.json({ success: true, viewedIds: [] });
  }
});

// -------------------------------------------------------------
// 9B. CLOUDFLARE R2 MEDIA STORAGE (PRESIGNED UPLOAD & MEDIA PROXY)
// -------------------------------------------------------------
app.get('/api/storage/status', (_req, res) => {
  const cfg = getR2Config();
  const r2Ready = isR2Configured();
  const cldName = (process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || 'qe3ptsoj').trim();
  return res.json({
    configured: r2Ready || Boolean(cfg.workerUrl),
    r2Configured: r2Ready || Boolean(cfg.workerUrl),
    primaryProvider: r2Ready || Boolean(cfg.workerUrl) ? 'r2' : 'cloudinary',
    legacyCloudinaryCloudName: cldName,
    cloudinaryCloudName: cldName,
    bucketName: cfg.bucketName,
    r2Bucket: cfg.bucketName,
    publicBaseConfigured: Boolean(cfg.publicBaseUrl),
    r2PublicBaseConfigured: Boolean(cfg.publicBaseUrl),
    r2PublicBaseUrl: cfg.publicBaseUrl || null,
    workerConfigured: Boolean(cfg.workerUrl),
    workerUrl: cfg.workerUrl || null,
  });
});

app.post('/api/storage/r2/presign', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária para enviar ficheiros.' });
    }
    const cfg = getR2Config();
    if (!isR2Configured() && !cfg.workerUrl) {
      return res.status(503).json({ error: 'Cloudflare R2 não configurado no servidor.' });
    }
    const { kind, contentType, sizeBytes, filename } = req.body || {};
    const validation = validateR2UploadRequest({
      kind: String(kind || 'other'),
      contentType: String(contentType || ''),
      sizeBytes: Number(sizeBytes || 0),
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.reason || 'Pedido de envio inválido.' });
    }

    if (cfg.workerUrl) {
      try {
        const authHeader = req.headers.authorization || '';
        const workerResp = await fetch(`${cfg.workerUrl}/upload/authorize`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            kind: String(kind || 'other'),
            filename: typeof filename === 'string' ? filename : undefined,
            contentType: validation.normalizedMime,
            sizeBytes: Number(sizeBytes || 0),
          }),
        });
        if (workerResp.ok) {
          const workerJson: any = await workerResp.json().catch(() => null);
          if (workerJson?.uploadUrl && workerJson?.objectKey && workerJson?.publicUrl) {
            return res.json({
              success: true,
              via: 'worker',
              uploadUrl: workerJson.uploadUrl,
              headers: { 'Content-Type': validation.normalizedMime },
              objectKey: workerJson.objectKey,
              publicUrl: workerJson.publicUrl,
              contentType: validation.normalizedMime,
              storageProvider: 'r2',
            });
          }
        }
      } catch {
        // Fall through to direct R2 SigV4 presign when S3 credentials exist
      }
    }

    if (!isR2Configured()) {
      return res.status(503).json({ error: 'Credenciais S3 ou Worker do Cloudflare R2 indisponíveis.' });
    }

    const objectKey = buildR2ObjectKey({
      userId: caller.id,
      kind: String(kind || 'other'),
      filename: typeof filename === 'string' ? filename : undefined,
      contentType: validation.normalizedMime,
    });
    const presigned = createR2PresignedUrl({
      method: 'PUT',
      objectKey,
      contentType: validation.normalizedMime,
      expiresSec: 600,
    });
    const publicUrl = resolveR2PublicUrl(objectKey, cfg);
    return res.json({
      success: true,
      via: 's3_presign',
      uploadUrl: presigned.url,
      headers: presigned.headers,
      objectKey,
      publicUrl,
      contentType: validation.normalizedMime,
      storageProvider: 'r2',
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao assinar envio para Cloudflare R2.' });
  }
});

app.post('/api/storage/r2/verify', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária.' });
    }
    const objectKey = String(req.body?.objectKey || '').trim();
    if (!isValidR2ObjectKey(objectKey)) {
      return res.status(400).json({ error: 'Chave R2 inválida.' });
    }
    // Ensure caller owns the object key path segment
    const parts = objectKey.split('/');
    const keyOwner = parts.length >= 4 ? parts[parts.length - 2] : '';
    if (keyOwner && keyOwner !== caller.id && !(await isCallerAdminUser(caller, req))) {
      return res.status(403).json({ error: 'Sem permissão para validar este objeto.' });
    }
    if (!isR2Configured()) {
      return res.json({ ok: true, exists: true, unverifiedS3Disabled: true });
    }
    const meta = await headObjectInR2({ objectKey });
    return res.json({
      ok: meta.exists,
      exists: meta.exists,
      status: meta.status,
      contentLength: meta.contentLength,
      contentType: meta.contentType,
      publicUrl: resolveR2PublicUrl(objectKey),
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, exists: false, error: err?.message || 'Erro ao verificar objeto R2.' });
  }
});

app.post(
  '/api/storage/r2/upload',
  express.raw({ type: '*/*', limit: '105mb' }),
  async (req, res) => {
    try {
      const caller = await verifyAuthenticatedCaller(req);
      if (!caller) {
        return res.status(401).json({ error: 'Sessão necessária para enviar ficheiros.' });
      }
      if (!isR2Configured()) {
        return res.status(503).json({ error: 'Cloudflare R2 não configurado no servidor.' });
      }
      const rawKind = String(req.headers['x-konecta-kind'] || req.headers['x-r2-kind'] || req.query.kind || 'other');
      const rawFilename = decodeURIComponent(
        String(req.headers['x-konecta-filename'] || req.headers['x-r2-filename'] || req.query.filename || 'media')
      );
      const rawContentType = String(req.headers['x-r2-content-type'] || req.headers['content-type'] || 'application/octet-stream');
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : null;
      if (!bodyBuffer || bodyBuffer.length === 0) {
        return res.status(400).json({ error: 'Corpo do ficheiro vazio ou inválido.' });
      }
      const validation = validateR2UploadRequest({
        kind: rawKind,
        contentType: rawContentType,
        sizeBytes: bodyBuffer.length,
      });
      if (!validation.valid) {
        return res.status(400).json({ error: validation.reason || 'Ficheiro não permitido.' });
      }
      const objectKey = buildR2ObjectKey({
        userId: caller.id,
        kind: rawKind,
        filename: rawFilename,
        contentType: validation.normalizedMime,
      });
      const putRes = await putObjectToR2({
        objectKey,
        contentType: validation.normalizedMime,
        body: bodyBuffer,
      });
      const extMatch = /\.([a-z0-9]+)$/i.exec(putRes.objectKey);
      return res.json({
        success: true,
        objectKey: putRes.objectKey,
        public_id: putRes.objectKey,
        storageKey: putRes.objectKey,
        publicUrl: putRes.publicUrl,
        secure_url: putRes.publicUrl,
        format: extMatch ? extMatch[1].toLowerCase() : undefined,
        contentType: putRes.contentType,
        sizeBytes: putRes.bytes,
        bytes: putRes.bytes,
        storageProvider: 'r2',
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erro no envio via servidor para R2.' });
    }
  }
);

function inferR2ContentType(objectKey: string, upstreamType?: string | null): string {
  const cleanUpstream = String(upstreamType || '').split(';')[0].trim().toLowerCase();
  if (cleanUpstream && cleanUpstream !== 'application/octet-stream') {
    return cleanUpstream;
  }
  const extMatch = /\.([a-z0-9]+)$/i.exec(objectKey);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  const map: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    m4v: 'video/mp4',
    mkv: 'video/x-matroska',
    '3gp': 'video/3gpp',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
  };
  return map[ext] || cleanUpstream || 'application/octet-stream';
}

async function handleR2MediaRequest(req: express.Request, res: express.Response, method: 'GET' | 'HEAD') {
  try {
    const rawKey = decodeURIComponent(String((req.params as any)?.[0] || '')).replace(/^\/+/, '');
    if (!isValidR2ObjectKey(rawKey)) {
      return res.status(400).json({ error: 'Chave de ficheiro inválida.' });
    }
    if (!isR2Configured()) {
      return res.status(503).json({ error: 'Cloudflare R2 não configurado.' });
    }
    const rangeHeader = method === 'GET' && typeof req.headers.range === 'string' ? req.headers.range : undefined;
    const upstream = await fetchObjectFromR2({ objectKey: rawKey, rangeHeader, method });
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Média indisponível no R2.' });
    }
    res.status(upstream.status);
    const contentType = inferR2ContentType(rawKey, upstream.headers.get('content-type'));
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    const etag = upstream.headers.get('etag');
    if (etag) res.setHeader('ETag', etag);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    const contentLen = upstream.headers.get('content-length');
    if (contentLen) res.setHeader('Content-Length', contentLen);
    if (method === 'HEAD' || !upstream.body) {
      return res.end();
    }
    const { Readable } = await import('stream');
    return Readable.fromWeb(upstream.body as any).pipe(res);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao servir média do R2.' });
  }
}

app.head('/api/storage/r2/media/*', (req, res) => handleR2MediaRequest(req, res, 'HEAD'));
app.get('/api/storage/r2/media/*', (req, res) => handleR2MediaRequest(req, res, 'GET'));

app.post('/api/storage/r2/normalize-video', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária para otimizar vídeo.' });
    }
    if (!isR2Configured()) {
      return res.json({ normalized: false, skipped: true, reason: 'r2_not_configured' });
    }
    if (!(await isFfmpegInstalled())) {
      return res.json({ normalized: false, skipped: true, reason: 'ffmpeg_unavailable' });
    }

    const objectKey = String(req.body?.objectKey || '').trim();
    if (!isValidR2ObjectKey(objectKey)) {
      return res.status(400).json({ error: 'Chave R2 inválida.' });
    }
    const parts = objectKey.split('/');
    const keyOwner = parts.length >= 4 ? parts[parts.length - 2] : '';
    if (keyOwner && keyOwner !== caller.id && !(await isCallerAdminUser(caller, req))) {
      return res.status(403).json({ error: 'Sem permissão para otimizar este vídeo.' });
    }

    const captureThumbnail = Boolean(req.body?.captureThumbnail);
    const deleteOriginal = req.body?.deleteOriginal !== false;
    const forceNormalize = Boolean(req.body?.forceNormalize);

    const result = await normalizeAndUploadR2Video({
      userId: keyOwner || caller.id,
      sourceObjectKey: objectKey,
      captureThumbnail,
      deleteReplacedSourceKey: deleteOriginal,
      forceNormalize,
    });

    return res.json({
      success: true,
      ...result,
      secure_url: result.publicUrl,
      storageProvider: 'r2',
    });
  } catch (err: any) {
    console.warn('[KONECTA:NormalizeVideo] Falha não fatal:', err?.message || err);
    return res.status(500).json({
      normalized: false,
      error: err?.message || 'Erro ao normalizar vídeo para MP4 H.264.',
    });
  }
});

async function normalizeReelRecordOnServer(
  reelId: string,
  opts?: { forceNormalize?: boolean }
): Promise<{
  updated: boolean;
  normalized: boolean;
  bakedMusic: boolean;
  reasons: string[];
  videoUrl?: string;
  thumbnailUrl?: string | null;
}> {
  if (!HAS_SERVICE_ROLE_KEY || !isR2Configured() || !(await isFfmpegInstalled())) {
    return { updated: false, normalized: false, bakedMusic: false, reasons: ['pipeline_unavailable'] };
  }

  const { data: reel, error: reelErr } = await supabase
    .from('reels')
    .select(
      'id, author_id, video_url, thumbnail_url, storage_provider, storage_key, cloudinary_public_id, format, width, height, duration_seconds, bytes, reel_music_uses(id, track_id, start_ms, end_ms, music_volume, original_audio_volume, created_at, music_tracks(id, audio_url, file_url, media_url, url))'
    )
    .eq('id', reelId)
    .maybeSingle();

  if (reelErr || !reel || !reel.video_url || !isAllowedServerMediaUrl(reel.video_url)) {
    return { updated: false, normalized: false, bakedMusic: false, reasons: ['reel_not_eligible'] };
  }

  const rawUses = Array.isArray((reel as any).reel_music_uses)
    ? [...(reel as any).reel_music_uses].sort(
        (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      )
    : (reel as any).reel_music_uses
      ? [(reel as any).reel_music_uses]
      : [];
  const musicUse = rawUses[0] || null;
  const trackObj = musicUse?.music_tracks
    ? Array.isArray(musicUse.music_tracks)
      ? musicUse.music_tracks[0]
      : musicUse.music_tracks
    : null;
  const rawMusicUrl =
    trackObj?.audio_url || trackObj?.file_url || trackObj?.media_url || trackObj?.url || null;
  const musicVol = Number(musicUse?.music_volume ?? 0);
  const origVol = Number(musicUse?.original_audio_volume ?? 1);
  const shouldBakeMusic = Boolean(
    rawMusicUrl &&
      Number.isFinite(musicVol) &&
      musicVol > 0.01 &&
      isAllowedServerMediaUrl(rawMusicUrl)
  );

  const sourceObjectKey =
    (reel.storage_key && isValidR2ObjectKey(reel.storage_key) ? reel.storage_key : null) ||
    extractR2ObjectKey(reel.video_url) ||
    (reel.storage_provider !== 'cloudinary' &&
    reel.cloudinary_public_id &&
    isValidR2ObjectKey(reel.cloudinary_public_id)
      ? reel.cloudinary_public_id
      : null);

  const musicObjectKey = shouldBakeMusic ? extractR2ObjectKey(rawMusicUrl) : null;

  // Migrate legacy Cloudinary or non-MP4 reels OR bake unmixed companion audio into single MP4
  const needsR2Migration = !sourceObjectKey && String(reel.video_url).includes('res.cloudinary.com');
  const norm = await normalizeAndUploadR2Video({
    userId: String(reel.author_id || 'konecta'),
    sourceObjectKey,
    sourceUrl: reel.video_url,
    musicUrl: shouldBakeMusic ? rawMusicUrl : null,
    musicObjectKey,
    musicStartMs: Number(musicUse?.start_ms || 0),
    musicEndMs: Number(musicUse?.end_ms || 0),
    musicVolume: shouldBakeMusic ? musicVol : 0,
    originalVolume: shouldBakeMusic ? (Number.isFinite(origVol) ? origVol : 0.2) : 1,
    captureThumbnail: !reel.thumbnail_url,
    deleteReplacedSourceKey: false,
    forceNormalize: Boolean(opts?.forceNormalize || needsR2Migration),
  });

  if (!norm.normalized && !norm.bakedMusic && !norm.thumbnailUrl) {
    return {
      updated: false,
      normalized: false,
      bakedMusic: false,
      reasons: norm.reasons,
      videoUrl: reel.video_url,
      thumbnailUrl: reel.thumbnail_url,
    };
  }

  const updateFields: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  if (norm.normalized || norm.bakedMusic) {
    updateFields.video_url = norm.publicUrl;
    updateFields.storage_provider = 'r2';
    updateFields.storage_key = norm.objectKey;
    updateFields.cloudinary_public_id = norm.objectKey;
    updateFields.format = 'mp4';
    updateFields.width = norm.width;
    updateFields.height = norm.height;
    updateFields.duration_seconds = norm.durationSeconds;
    updateFields.bytes = norm.bytes;
  }
  if (norm.thumbnailUrl && !reel.thumbnail_url) {
    updateFields.thumbnail_url = norm.thumbnailUrl;
  }

  const { error: updErr } = await supabase.from('reels').update(updateFields).eq('id', reelId);
  if (updErr) {
    throw new Error(updErr.message);
  }

  if (norm.bakedMusic && musicUse?.id) {
    await supabase
      .from('reel_music_uses')
      .update({
        music_volume: 0,
        original_audio_volume: 1,
      })
      .eq('id', musicUse.id);
  }

  reelsPublicCache.clear();
  return {
    updated: true,
    normalized: norm.normalized,
    bakedMusic: Boolean(norm.bakedMusic),
    reasons: norm.reasons,
    videoUrl: updateFields.video_url || reel.video_url,
    thumbnailUrl: updateFields.thumbnail_url || reel.thumbnail_url,
  };
}

app.post('/api/admin/reels/normalize', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária.' });
    }
    if (!(await isCallerAdminUser(caller, req))) {
      return res.status(403).json({ error: 'Acesso reservado a administradores.' });
    }
    if (!HAS_SERVICE_ROLE_KEY || !isR2Configured() || !(await isFfmpegInstalled())) {
      return res.status(503).json({
        error: 'Pipeline FFmpeg + R2 + Service Role indisponível neste servidor.',
      });
    }

    const reelId = typeof req.body?.reelId === 'string' ? req.body.reelId.trim() : '';
    const forceNormalize = Boolean(req.body?.forceNormalize);

    if (reelId) {
      const result = await normalizeReelRecordOnServer(reelId, { forceNormalize });
      return res.json({ success: true, count: result.updated ? 1 : 0, results: [{ reelId, ...result }] });
    }

    const limit = Math.min(20, Math.max(1, Number(req.body?.limit || 5)));
    const { data: candidates, error: listErr } = await supabase
      .from('reels')
      .select('id, storage_provider, format, video_url, reel_music_uses(music_volume)')
      .neq('status', 'removed')
      .order('created_at', { ascending: false })
      .limit(50);

    if (listErr) {
      return res.status(500).json({ error: listErr.message });
    }

    const eligible = (candidates || [])
      .filter((r: any) => {
        if (forceNormalize) return true;
        const isWebmOrOther = String(r.format || '').toLowerCase() !== 'mp4';
        const isCloudinary = r.storage_provider === 'cloudinary' || String(r.video_url || '').includes('res.cloudinary.com');
        const hasUnmixedMusic = Array.isArray(r.reel_music_uses)
          ? r.reel_music_uses.some((m: any) => Number(m?.music_volume || 0) > 0.01)
          : false;
        return isWebmOrOther || isCloudinary || hasUnmixedMusic;
      })
      .slice(0, limit);

    const results: any[] = [];
    for (const row of eligible) {
      try {
        const resItem = await normalizeReelRecordOnServer(row.id, { forceNormalize });
        results.push({ reelId: row.id, ...resItem });
      } catch (itemErr: any) {
        results.push({ reelId: row.id, updated: false, error: itemErr?.message || 'Erro' });
      }
    }

    return res.json({
      success: true,
      scanned: (candidates || []).length,
      processed: results.length,
      updatedCount: results.filter((r) => r.updated).length,
      results,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao normalizar Reels existentes.' });
  }
});

async function ensureContentModerationQueueEntry(
  db: any,
  params: {
    contentType: string;
    contentId: string;
    submittedBy: string;
    source: string;
    priority: number;
    categories?: Record<string, boolean>;
    scores?: Record<string, number>;
    excerpt?: string | null;
    mediaUrls?: string[];
  }
): Promise<string | null> {
  const { contentType, contentId, submittedBy, source, priority, categories, scores, excerpt, mediaUrls } = params;
  if (!contentId) return null;
  try {
    const { data: existing } = await db
      .from('content_moderation_queue')
      .select('id, status')
      .eq('content_id', contentId)
      .in('status', ['pending', 'review', 'assigned', 'escalated', 'open', 'approved'])
      .limit(1)
      .maybeSingle();
    if (existing?.id) return existing.id;
  } catch {}

  try {
    const { data: rpcId, error: rpcErr } = await db.rpc('enqueue_moderation', {
      p_type: contentType,
      p_id: contentId,
      p_submitted_by: submittedBy,
      p_source: source,
      p_priority: priority,
      p_categories: categories || {},
      p_scores: scores || {},
      p_excerpt: excerpt ? excerpt.slice(0, 500) : null,
      p_media: mediaUrls || [],
      p_report: null,
    });
    if (!rpcErr && rpcId) return String(rpcId);
  } catch {}

  try {
    const { data: inserted } = await db
      .from('content_moderation_queue')
      .insert({
        content_type: contentType,
        content_id: contentId,
        submitted_by: submittedBy,
        status: 'pending',
        source,
        priority,
        flagged_categories: categories || {},
        category_scores: scores || {},
        content_excerpt: excerpt ? excerpt.slice(0, 500) : null,
        media_urls: mediaUrls || [],
        created_at: new Date().toISOString(),
      })
      .select('id')
      .maybeSingle();
    if (inserted?.id) return String(inserted.id);
  } catch {}
  return null;
}

app.post('/api/moderation/analyze', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    const callerId = caller?.id || null;
    if (!callerId) {
      return res.status(401).json({ error: 'Sessão inválida para moderação.' });
    }

    const body = req.body || {};
    const contentType = String(body.content_type || 'general').trim();
    const contentId =
      typeof body.content_id === 'string' && body.content_id.trim().length > 0
        ? body.content_id.trim()
        : crypto.randomUUID();
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 20000) : '';
    const mediaUrls = [
      ...(Array.isArray(body.image_urls) ? body.image_urls : []),
      ...(Array.isArray(body.video_frame_urls) ? body.video_frame_urls : []),
    ]
      .filter((u: unknown): u is string => typeof u === 'string' && isAllowedServerMediaUrl(u.trim()))
      .slice(0, 8);

    const db = createRequestSupabaseClient(req);
    const tableMap: Record<string, string> = {
      post: 'posts',
      comment: 'post_comments',
      organization_post: 'organization_posts',
      reel: 'reels',
    };
    const targetTable = tableMap[contentType];
    const isReel = contentType === 'reel';
    const queueableTypes = new Set([
      'post', 'comment', 'profile', 'story', 'photo', 'reel', 'reel_comment',
      'organization_post', 'organization', 'idea', 'community', 'event', 'message',
    ]);

    let isOwnerOrAdmin = true;
    if (targetTable && contentId) {
      const { data: existingTarget } = await db
        .from(targetTable)
        .select('id, author_id')
        .eq('id', contentId)
        .maybeSingle();
      if (existingTarget && existingTarget.author_id && existingTarget.author_id !== callerId) {
        const isAdmin = await isCallerAdminUser(caller, req);
        if (!isAdmin) {
          isOwnerOrAdmin = false;
        }
      }
    }
    if (!isOwnerOrAdmin) {
      return res.status(403).json({ error: 'Sem permissão para moderar ou alterar conteúdo de outro utilizador.' });
    }

    if (contentType === 'reel' || contentType === 'video') {
      if (isReel && contentId) {
        try {
          await db.from('reels').update({ status: 'published' }).eq('id', contentId).eq('author_id', callerId);
        } catch {}
      }
      return res.json({
        ok: true,
        decision: 'allow',
        action: 'allow',
        flagged: false,
        unavailable: false,
        human_review_required: false,
        content_id: contentId,
        message: 'Vídeo publicado de imediato.',
      });
    }

    if (!text && mediaUrls.length === 0) {
      return res.json({
        ok: true,
        decision: 'allow',
        action: 'allow',
        flagged: false,
        unavailable: false,
        content_id: contentId,
        message: 'Conteúdo aprovado.',
      });
    }

    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (!openaiKey && SUPABASE_URL && SUPABASE_ANON_KEY) {
      const authHeader = req.headers.authorization || '';
      const callerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (callerToken) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        try {
          const safeImages = (Array.isArray(body.image_urls) ? body.image_urls : [])
            .filter((u: unknown): u is string => typeof u === 'string' && isAllowedServerMediaUrl(u.trim()))
            .slice(0, 4);
          const safeFrames = (Array.isArray(body.video_frame_urls) ? body.video_frame_urls : [])
            .filter((u: unknown): u is string => typeof u === 'string' && isAllowedServerMediaUrl(u.trim()))
            .slice(0, 4);
          const edgeResp = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/moderate-content`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${callerToken}`,
              apikey: SUPABASE_ANON_KEY,
            },
            body: JSON.stringify({
              content_id: contentId,
              content_type: contentType,
              text,
              image_urls: safeImages,
              video_frame_urls: safeFrames,
            }),
            signal: controller.signal,
          });
          if (edgeResp.ok) {
            const edgeJson: any = await edgeResp.json().catch(() => null);
            if (edgeJson && typeof edgeJson === 'object' && (edgeJson.decision || edgeJson.action)) {
              const rawDecision: string = edgeJson.decision || edgeJson.action || 'review';
              if (isReel && rawDecision !== 'block') {
                await db.from('reels').update({ status: 'review' }).eq('id', contentId).eq('author_id', callerId);
                const queueId =
                  edgeJson.queue_id ||
                  (await ensureContentModerationQueueEntry(db, {
                    contentType: 'reel',
                    contentId,
                    submittedBy: callerId,
                    source: edgeJson.unavailable ? 'unavailable_fallback' : 'reel_submission',
                    priority: rawDecision === 'review' ? 2 : 1,
                    excerpt: text || null,
                    mediaUrls,
                  }));
                return res.json({
                  ...edgeJson,
                  decision: 'review',
                  action: 'review',
                  content_id: contentId,
                  queue_id: queueId,
                  human_review_required: true,
                  message: 'Reel submetido e encaminhado para aprovação na fila de moderação.',
                });
              }
              return res.json(edgeJson);
            }
          }
        } catch {
          // Fall through to local OpenAI or safe unavailable_fallback queue entry
        } finally {
          clearTimeout(timer);
        }
      }
    }

    if (openaiKey) {
      const callOpenAiModeration = async (inputItems: any[]) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        try {
          const resp = await fetch('https://api.openai.com/v1/moderations', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${openaiKey}`,
            },
            body: JSON.stringify({ model: 'omni-moderation-latest', input: inputItems }),
            signal: controller.signal,
          });
          if (!resp.ok) return null;
          const payload: any = await resp.json();
          return payload?.results?.[0] || null;
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      const input: any[] = [];
      if (text) input.push({ type: 'text', text });
      for (const u of mediaUrls) {
        if (/^https:\/\//i.test(u)) input.push({ type: 'image_url', image_url: { url: u } });
      }

      let modResult = input.length > 0 ? await callOpenAiModeration(input) : null;
      if (!modResult && text && mediaUrls.length > 0) {
        modResult = await callOpenAiModeration([{ type: 'text', text }]);
      }

      if (modResult && typeof modResult === 'object') {
        const categories: Record<string, boolean> = modResult.categories || {};
        const scores: Record<string, number> = modResult.category_scores || {};
        const flagged = Object.keys(categories).filter((k) => categories[k]);
        const blockThresholds: Record<string, number> = {
          sexual: 0.95,
          'violence/graphic': 0.9,
          'self-harm/instructions': 0.9,
          'harassment/threatening': 0.9,
          'hate/threatening': 0.9,
          'illicit/violent': 0.9,
        };
        const isBlock =
          Boolean(categories['sexual/minors']) ||
          Object.entries(blockThresholds).some(([k, lim]) => (scores[k] ?? 0) >= lim);
        const decision: 'allow' | 'review' | 'block' = isBlock
          ? 'block'
          : modResult.flagged || flagged.length > 0
            ? 'review'
            : 'allow';

        let queueId: string | null = null;
        if (decision === 'allow' && !isReel && targetTable && contentId) {
          await db.from(targetTable).update({ status: 'published' }).eq('id', contentId).eq('author_id', callerId);
        } else if (decision === 'block' && targetTable && contentId) {
          if (contentType === 'post') {
            await db.from('post_media').delete().eq('post_id', contentId);
          } else if (isReel) {
            await db.from('reel_music_uses').delete().eq('reel_id', contentId);
          }
          await db.from(targetTable).delete().eq('id', contentId);
        }

        if ((decision === 'review' || (isReel && decision !== 'block')) && queueableTypes.has(contentType)) {
          const flaggedMap: Record<string, boolean> = {};
          for (const k of flagged) flaggedMap[k] = true;
          queueId = await ensureContentModerationQueueEntry(db, {
            contentType,
            contentId,
            submittedBy: callerId,
            source: isReel ? 'reel_submission' : 'openai',
            priority: Math.max(isReel ? 1 : 0, decision === 'review' ? 2 : 1),
            categories: flaggedMap,
            scores,
            excerpt: text || null,
            mediaUrls,
          });
        }

        const effectiveDecision = isReel && decision === 'allow' ? 'review' : decision;
        return res.json({
          ok: true,
          decision: effectiveDecision,
          action: effectiveDecision,
          flagged: decision !== 'allow',
          flagged_categories: flagged,
          category_scores: scores,
          content_id: contentId,
          queue_id: queueId,
          human_review_required: effectiveDecision === 'review',
          unavailable: false,
          message:
            effectiveDecision === 'block'
              ? 'Este conteúdo parece violar as regras da comunidade e não pode ser publicado.'
              : effectiveDecision === 'review'
                ? isReel
                  ? 'Reel submetido e encaminhado para aprovação na fila de moderação.'
                  : 'O conteúdo será revisto antes de ficar visível.'
                : 'Conteúdo aprovado.',
        });
      }
    }

    let fallbackQueueId: string | null = null;
    if (queueableTypes.has(contentType) && contentId) {
      fallbackQueueId = await ensureContentModerationQueueEntry(db, {
        contentType,
        contentId,
        submittedBy: callerId,
        source: 'unavailable_fallback',
        priority: isReel ? 2 : 1,
        excerpt: text || null,
        mediaUrls,
      });
    }

    return res.json({
      ok: true,
      decision: 'review',
      action: 'review',
      flagged: false,
      flagged_categories: [],
      category_scores: {},
      content_id: contentId,
      queue_id: fallbackQueueId,
      human_review_required: true,
      unavailable: true,
      message: 'A moderação automática está temporariamente indisponível. O conteúdo seguirá para verificação segura.',
    });
  } catch {
    return res.json({
      ok: true,
      decision: 'review',
      action: 'review',
      flagged: false,
      unavailable: true,
      message: 'A moderação automática está temporariamente indisponível. O conteúdo seguirá para verificação segura.',
    });
  }
});

app.post('/api/posts/finalize', async (req, res) => {
  try {
    const hasServiceRole = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
    );
    if (!hasServiceRole) {
      return res.status(503).json({ error: 'Service role não configurado.' });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const caller = userData?.user;
    if (userErr || !caller) {
      return res.status(401).json({ error: 'Sessão inválida.' });
    }

    const { postId, modDecision, modUnavailable } = req.body || {};
    if (!postId || typeof postId !== 'string') {
      return res.status(400).json({ error: 'postId é obrigatório.' });
    }
    if (modDecision === 'block') {
      return res.status(403).json({ error: 'Publicação bloqueada pela moderação.' });
    }

    const { data: postRow, error: postErr } = await supabase
      .from('posts')
      .select('id, author_id, status, visibility')
      .eq('id', postId)
      .maybeSingle();

    if (postErr || !postRow) {
      return res.status(404).json({ error: 'Publicação não encontrada.' });
    }
    if (postRow.author_id !== caller.id) {
      return res.status(403).json({ error: 'Sem permissão para finalizar esta publicação.' });
    }

    await ensureContentModerationQueueEntry(supabase, {
      contentType: 'post',
      contentId: postId,
      submittedBy: caller.id,
      source: modUnavailable ? 'unavailable_fallback' : 'user_submission',
      priority: 2,
    });
    return res.json({
      success: true,
      published: false,
      post: {
        id: postRow.id,
        status: postRow.status || 'review',
        visibility: postRow.visibility,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao finalizar publicação' });
  }
});

// -------------------------------------------------------------
// POST DELETION (AUTHORIZED AUTHOR OR ADMIN)
// -------------------------------------------------------------
app.delete('/api/posts/:id', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária para eliminar publicação.' });
    }

    const { id: postId } = req.params;
    if (!postId) {
      return res.status(400).json({ error: 'Identificador do post é obrigatório.' });
    }

    const db = createRequestSupabaseClient(req);
    const { data: postRow, error: postErr } = await db
      .from('posts')
      .select('id, author_id, status')
      .eq('id', postId)
      .maybeSingle();

    if (postErr) {
      return res.status(500).json({ error: postErr.message });
    }
    if (!postRow) {
      return res.status(404).json({ error: 'Publicação não encontrada.' });
    }

    const isAdmin = await isCallerAdminUser(caller, req);
    if (!isAdmin && postRow.author_id !== caller.id) {
      return res.status(403).json({ error: 'Não tens permissão para eliminar esta publicação.' });
    }

    // 1. Delete dependent relations (safe best-effort)
    await Promise.allSettled([
      db.from('post_media').delete().eq('post_id', postId),
      db.from('saved_posts').delete().eq('post_id', postId),
      db.from('post_reactions').delete().eq('post_id', postId),
      db.from('post_comments').delete().eq('post_id', postId),
      db.from('platform_pins').delete().match({ content_type: 'post', content_id: postId }),
      db.from('reports').delete().match({ target_type: 'post', target_id: postId }),
      db.from('content_moderation_queue').delete().match({ content_type: 'post', content_id: postId })
    ]);

    // 2. Try hard deletion first
    const { error: delErr } = await db.from('posts').delete().eq('id', postId);

    // 3. If hard deletion encounters foreign key constraint or restriction, soft delete so it's immediately removed from all feeds
    if (delErr) {
      const { error: softErr } = await db
        .from('posts')
        .update({
          status: 'removed',
          visibility: 'private',
          updated_at: new Date().toISOString()
        })
        .eq('id', postId);

      if (softErr) {
        return res.status(500).json({ error: delErr.message || softErr.message });
      }
    }

    return res.json({ success: true, deleted: true, id: postId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao eliminar publicação' });
  }
});

app.post('/api/posts/publish-pending', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }

    const adminCaller = await verifyAdminCaller(req);
    if (!adminCaller) {
      return res.status(403).json({ error: 'Acesso reservado a administradores autorizados.' });
    }

    await reconcileApprovedContent(true);
    const [postsResult, reelsResult] = await Promise.all([
      publishSafePendingPosts(),
      publishSafePendingReels()
    ]);
    const totalPublished = postsResult.publishedCount + reelsResult.publishedCount;
    return res.json({
      success: !postsResult.error && !reelsResult.error,
      publishedCount: totalPublished,
      publishedIds: [...postsResult.publishedIds, ...reelsResult.publishedIds],
      skippedIds: [...postsResult.skippedIds, ...reelsResult.skippedIds],
      posts: postsResult,
      reels: reelsResult
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao publicar conteúdos pendentes' });
  }
});

// -------------------------------------------------------------
// 11. VISIBILIDADE PÚBLICA & FINALIZAÇÃO DE REELS (SUPABASE)
// -------------------------------------------------------------
async function publishSafePendingReels(): Promise<{
  publishedCount: number;
  publishedIds: string[];
  skippedIds: string[];
  error?: string;
}> {
  const hasServiceRole = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
  );
  if (!hasServiceRole) {
    return { publishedCount: 0, publishedIds: [], skippedIds: [], error: 'SUPABASE_SERVICE_ROLE_KEY ausente.' };
  }

  const { isSafeToAutoPublish } = await import('./src/domains/infrastructure/postsRlsDiagnostics');
  const { data: pendingReels, error: fetchErr } = await supabase
    .from('reels')
    .select('id, author_id, status, visibility, created_at')
    .or('status.eq.review,status.is.null')
    .order('created_at', { ascending: false })
    .limit(100);

  if (fetchErr || !pendingReels || pendingReels.length === 0) {
    return {
      publishedCount: 0,
      publishedIds: [],
      skippedIds: [],
      error: fetchErr?.message
    };
  }

  const reelIds = pendingReels.map((r: any) => r.id);
  const { data: queueRows } = await supabase
    .from('content_moderation_queue')
    .select('id, content_id, status, source, priority, flagged_categories, report_id')
    .in('content_id', reelIds);

  const queueByReel = new Map<string, any[]>();
  for (const row of queueRows || []) {
    if (!row?.content_id) continue;
    const list = queueByReel.get(row.content_id) || [];
    list.push(row);
    queueByReel.set(row.content_id, list);
  }

  const publishedIds: string[] = [];
  const skippedIds: string[] = [];
  const nowIso = new Date().toISOString();

  for (const reel of pendingReels) {
    const matchingQueue = queueByReel.get(reel.id) || [];
    const explicitlyApprovedByAdmin = matchingQueue.some(
      (q: any) => String(q.status || '').toLowerCase() === 'approved' && q.source !== 'auto'
    );
    if (!explicitlyApprovedByAdmin) {
      skippedIds.push(reel.id);
      continue;
    }

    const { error: updErr } = await supabase
      .from('reels')
      .update({
        status: 'published',
        visibility: reel.visibility || 'public',
        updated_at: nowIso
      })
      .eq('id', reel.id);

    if (!updErr) {
      publishedIds.push(reel.id);
    } else {
      skippedIds.push(reel.id);
    }
  }

  return {
    publishedCount: publishedIds.length,
    publishedIds,
    skippedIds
  };
}

app.get('/api/reels/public', async (req, res) => {
  try {
    const hasServiceRole = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
    );
    if (!hasServiceRole) {
      return res.status(503).json({ error: 'Serviço indisponível para leitura hidratada de reels.' });
    }

    const limit = Math.min(80, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const offset = Math.max(0, parseInt(String(req.query.offset || '0'), 10) || 0);
    const userId = typeof req.query.userId === 'string' && req.query.userId.trim() ? req.query.userId.trim() : null;

    let callerId: string | null = null;
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      const { data: authData } = await supabase.auth.getUser(token);
      callerId = authData?.user?.id || null;
    }

    const anonCacheKey = !callerId ? `reels:${limit}:${offset}:${userId || 'all'}` : null;
    if (anonCacheKey) {
      const cached = reelsPublicCache.get(anonCacheKey);
      if (cached) {
        res.setHeader('Cache-Control', 'public, max-age=3, stale-while-revalidate=15');
        return res.json(cached);
      }
    }

    let blockedIds = new Set<string>();
    if (callerId) {
      const { data: blocks } = await supabase
        .from('user_blocks')
        .select('blocked_id')
        .eq('blocker_id', callerId);
      blockedIds = new Set((blocks || []).map((b: any) => b.blocked_id).filter(Boolean));
    }

    await reconcileApprovedContent(false);

    const statusFilter = callerId
      ? `status.is.null,status.eq.published,status.eq.approved,and(status.eq.review,author_id.eq.${callerId})`
      : 'status.is.null,status.eq.published,status.eq.approved';

    // Compact relation projections prevent fetching full comment bodies & reaction timestamps on feed queries
    let query = supabase
      .from('reels')
      .select('id, author_id, caption, video_url, thumbnail_url, storage_provider, storage_key, cloudinary_public_id, duration_seconds, format, width, height, visibility, status, created_at, reel_comments(id), reel_reactions(user_id), reel_saves(user_id), reel_music_uses(*, music_tracks(*))')
      .or(statusFilter)
      .or('visibility.is.null,visibility.eq.public,visibility.eq.')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (userId) {
      query = query.eq('author_id', userId);
    }

    const { data: rawReels, error: reelsErr } = await query;
    if (reelsErr) {
      return res.status(500).json({ error: reelsErr.message });
    }

    const visibleReels = (rawReels || []).filter((r: any) => {
      if (r.status === 'removed' || r.status === 'rejected' || r.status === 'blocked') return false;
      if (r.author_id && blockedIds.has(r.author_id)) return false;
      return true;
    });

    const authorIds = Array.from(new Set(visibleReels.map((r: any) => r.author_id).filter(Boolean)));
    const profilesMap: Record<string, any> = {};
    const [profsResult, reelShareCountsMap] = await Promise.all([
      authorIds.length > 0
        ? supabase
            .from('profiles')
            .select('*')
            .in('user_id', authorIds)
        : Promise.resolve({ data: [] as any[] }),
      getMergedShareCountsMap(
        'reel',
        visibleReels.map((r: any) => r.id)
      ),
    ]);

    for (const prof of profsResult.data || []) {
      const realName = prof.display_name || prof.full_name || prof.username || 'Criador Konecta';
      const profId = prof.user_id || prof.id;
      const profObj = {
        id: profId,
        user_id: profId,
        full_name: realName,
        display_name: realName,
        username: prof.username || undefined,
        avatar_url: prof.avatar_url || null,
        bio: prof.bio || undefined,
        province: prof.province || undefined,
        municipality: prof.municipality || undefined,
        is_verified: Boolean(prof.is_verified),
        badge_type: prof.badge_type || undefined,
        verified_at: prof.verified_at || undefined,
        verified_until: prof.verified_until || undefined,
        active_plan_name: prof.active_plan_name || undefined
      };
      if (prof.user_id) profilesMap[prof.user_id] = profObj;
      if (prof.id) profilesMap[prof.id] = profObj;
    }

    const formatted = visibleReels.map((r: any) => {
      const rawUses = Array.isArray(r.reel_music_uses)
        ? [...r.reel_music_uses].sort((a: any, b: any) =>
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
          )
        : r.reel_music_uses
          ? [r.reel_music_uses]
          : [];
      const musicUse = rawUses[0] || null;
      const trackObj = musicUse?.music_tracks
        ? (Array.isArray(musicUse.music_tracks) ? musicUse.music_tracks[0] : musicUse.music_tracks)
        : null;

      return {
        id: r.id,
        author_id: r.author_id,
        caption: r.caption,
        video_url: r.video_url,
        thumbnail_url: r.thumbnail_url,
        storage_provider:
          r.storage_provider || (String(r.video_url || '').includes('res.cloudinary.com') ? 'cloudinary' : 'r2'),
        storage_key: r.storage_key || r.cloudinary_public_id || null,
        format: r.format,
        width: r.width,
        height: r.height,
        visibility: r.visibility,
        status: r.status,
        created_at: r.created_at,
        likes_count: r.reel_reactions?.length || 0,
        comments_count: Array.isArray(r.reel_comments)
          ? r.reel_comments.filter((c: any) => c.status !== 'removed').length
          : 0,
        saves_count: r.reel_saves?.length || 0,
        shares_count: reelShareCountsMap[r.id] || 0,
        is_liked: callerId ? (r.reel_reactions || []).some((rx: any) => rx.user_id === callerId) : false,
        is_saved: callerId ? (r.reel_saves || []).some((s: any) => s.user_id === callerId) : false,
        profiles: profilesMap[r.author_id] || {
          id: r.author_id,
          user_id: r.author_id,
          full_name: 'Criador Konecta',
          display_name: 'Criador Konecta',
          avatar_url: null
        },
        music_info: musicUse && trackObj ? {
          track: trackObj,
          settings: {
            startMs: musicUse.start_ms || 0,
            endMs: musicUse.end_ms || 0,
            musicVolume: musicUse.music_volume ?? 0.8,
            originalVolume: musicUse.original_audio_volume ?? 1
          }
        } : null
      };
    });

    const payload = { success: true, reels: formatted };
    if (anonCacheKey) {
      reelsPublicCache.set(anonCacheKey, payload, 4000);
      res.setHeader('Cache-Control', 'public, max-age=3, stale-while-revalidate=15');
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    return res.json(payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar reels públicos' });
  }
});

const serverVideoTelemetryLog: Array<Record<string, unknown>> = [];

app.post('/api/telemetry/video', (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Payload de telemetria inválido.' });
  }
  const entry = {
    reelId: typeof body.reelId === 'string' ? body.reelId.slice(0, 80) : null,
    diagnosis: typeof body.diagnosis === 'string' ? body.diagnosis.slice(0, 40) : 'UNKNOWN',
    stallCount: Number.isFinite(Number(body.stallCount)) ? Number(body.stallCount) : 0,
    stallDurationMs: Number.isFinite(Number(body.stallDurationMs)) ? Number(body.stallDurationMs) : 0,
    errorCount: Number.isFinite(Number(body.errorCount)) ? Number(body.errorCount) : 0,
    ts: new Date().toISOString(),
  };
  serverVideoTelemetryLog.push(entry);
  if (serverVideoTelemetryLog.length > 200) {
    serverVideoTelemetryLog.shift();
  }
  return res.status(202).json({ success: true });
});

app.post('/api/reels/finalize', async (req, res) => {
  try {
    const hasServiceRole = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
    );
    if (!hasServiceRole) {
      return res.status(503).json({ error: 'Service role não configurado.' });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const caller = userData?.user;
    if (userErr || !caller) {
      return res.status(401).json({ error: 'Sessão inválida.' });
    }

    const { reelId, modDecision, modUnavailable, musicTrackId, musicSettings, storageProvider, storageKey } = req.body || {};
    if (!reelId || typeof reelId !== 'string') {
      return res.status(400).json({ error: 'reelId é obrigatório.' });
    }
    if (modDecision === 'block') {
      return res.status(403).json({ error: 'Reel bloqueado pela moderação.' });
    }

    const { data: reelRow, error: reelErr } = await supabase
      .from('reels')
      .select(
        'id, author_id, caption, video_url, thumbnail_url, cloudinary_public_id, storage_provider, storage_key, format, status, visibility'
      )
      .eq('id', reelId)
      .maybeSingle();

    if (reelErr || !reelRow) {
      return res.status(404).json({ error: 'Reel não encontrado.' });
    }
    if (reelRow.author_id !== caller.id) {
      return res.status(403).json({ error: 'Sem permissão para finalizar este reel.' });
    }
    if (!isAllowedServerMediaUrl(reelRow.video_url)) {
      return res.status(400).json({ error: 'O vídeo do Reel não tem um URL de armazenamento válido.' });
    }

    const inferredProvider =
      storageProvider || (String(reelRow.video_url || '').includes('res.cloudinary.com') ? 'cloudinary' : 'r2');
    const inferredKey = storageKey || reelRow.cloudinary_public_id || null;

    if (inferredProvider || inferredKey) {
      try {
        await supabase
          .from('reels')
          .update({
            ...(inferredProvider ? { storage_provider: String(inferredProvider) } : {}),
            ...(inferredKey ? { storage_key: String(inferredKey) } : {}),
          })
          .eq('id', reelId);
      } catch {}
    }

    if (musicTrackId && typeof musicTrackId === 'string') {
      const { data: existingMusic } = await supabase
        .from('reel_music_uses')
        .select('id')
        .eq('reel_id', reelId)
        .eq('track_id', musicTrackId)
        .maybeSingle();

      const clampVol = (v: unknown, fb: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fb;
      };
      const startMs = Math.max(0, Number(musicSettings?.start_ms ?? musicSettings?.startMs ?? 0) || 0);
      const rawEndMs = Number(musicSettings?.end_ms ?? musicSettings?.endMs ?? 0) || 0;
      const musicVol = clampVol(musicSettings?.music_volume ?? musicSettings?.musicVolume, 0.85);
      const origVol = clampVol(musicSettings?.original_audio_volume ?? musicSettings?.originalVolume, 0.2);

      if (!existingMusic) {
        await supabase.from('reel_music_uses').insert({
          reel_id: reelId,
          track_id: musicTrackId,
          start_ms: startMs,
          end_ms: rawEndMs > startMs ? rawEndMs : startMs + 30000,
          music_volume: musicVol,
          original_audio_volume: origVol,
          created_by: caller.id,
          created_at: new Date().toISOString()
        });
      }
    }

    let finalVideoUrl = reelRow.video_url;
    let finalThumbUrl = reelRow.thumbnail_url;
    try {
      const normRes = await normalizeReelRecordOnServer(reelId);
      if (normRes.updated) {
        if (normRes.videoUrl) finalVideoUrl = normRes.videoUrl;
        if (normRes.thumbnailUrl) finalThumbUrl = normRes.thumbnailUrl;
      }
    } catch (normErr: any) {
      console.warn('[KONECTA:ReelsFinalize] Normalização ignorada (fallback seguro):', normErr?.message || normErr);
    }

    // Vídeos e Reels são publicados de imediato sem passar pela fila de moderação
    if (reelRow.status !== 'published') {
      await supabase
        .from('reels')
        .update({
          status: 'published',
          visibility: reelRow.visibility || 'public',
          updated_at: new Date().toISOString(),
        })
        .eq('id', reelId);
    }

    try {
      await supabase
        .from('content_moderation_queue')
        .delete()
        .eq('content_id', reelId)
        .in('content_type', ['reel', 'reels']);
    } catch {}

    reelsPublicCache.clear();
    return res.json({
      success: true,
      published: true,
      requiresModerationApproval: false,
      reel: {
        id: reelRow.id,
        status: 'published',
        visibility: reelRow.visibility || 'public',
        video_url: finalVideoUrl,
        thumbnail_url: finalThumbUrl,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao finalizar reel' });
  }
});

app.post('/api/videos/finalize', async (req, res) => {
  try {
    const hasServiceRole = Boolean(
      process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
    );
    if (!hasServiceRole) {
      return res.status(503).json({ error: 'Service role não configurado.' });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário.' });
    }

    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    const caller = userData?.user;
    if (userErr || !caller) {
      return res.status(401).json({ error: 'Sessão inválida.' });
    }

    const { videoId, postId, visibility } = req.body || {};
    if (!videoId || typeof videoId !== 'string') {
      return res.status(400).json({ error: 'videoId é obrigatório.' });
    }

    const { data: videoRow, error: videoErr } = await supabase
      .from('videos')
      .select('id, post_id, author_id, status')
      .eq('id', videoId)
      .maybeSingle();

    if (videoErr || !videoRow) {
      return res.status(404).json({ error: 'Vídeo não encontrado.' });
    }
    if (videoRow.author_id !== caller.id) {
      return res.status(403).json({ error: 'Sem permissão para finalizar este vídeo.' });
    }

    const nowIso = new Date().toISOString();
    const resolvedPostId = videoRow.post_id || (typeof postId === 'string' ? postId : null);

    await supabase
      .from('videos')
      .update({ status: 'published', updated_at: nowIso })
      .eq('id', videoId);

    if (resolvedPostId) {
      await supabase
        .from('posts')
        .update({
          status: 'published',
          visibility: typeof visibility === 'string' && visibility.trim() ? visibility.trim() : 'public',
          updated_at: nowIso,
        })
        .eq('id', resolvedPostId)
        .eq('author_id', caller.id);
    }

    const idsToClear = [videoId, resolvedPostId].filter((id): id is string => Boolean(id));
    if (idsToClear.length > 0) {
      await supabase
        .from('content_moderation_queue')
        .delete()
        .in('content_id', idsToClear)
        .in('status', ['pending', 'review']);
    }

    return res.json({
      success: true,
      published: true,
      videoId,
      postId: resolvedPostId,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao finalizar vídeo' });
  }
});

// -------------------------------------------------------------
// REEL DELETION (AUTHORIZED AUTHOR OR ADMIN)
// -------------------------------------------------------------
app.delete('/api/reels/:id', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária para eliminar reel.' });
    }

    const { id: reelId } = req.params;
    if (!reelId) {
      return res.status(400).json({ error: 'Identificador do reel é obrigatório.' });
    }

    const db = createRequestSupabaseClient(req);
    const { data: reelRow, error: reelErr } = await db
      .from('reels')
      .select('id, author_id, status')
      .eq('id', reelId)
      .maybeSingle();

    if (reelErr) {
      return res.status(500).json({ error: reelErr.message });
    }
    if (!reelRow) {
      return res.status(404).json({ error: 'Reel não encontrado.' });
    }

    const isAdmin = await isCallerAdminUser(caller, req);
    if (!isAdmin && reelRow.author_id !== caller.id) {
      return res.status(403).json({ error: 'Não tens permissão para eliminar este reel.' });
    }

    // 1. Delete dependent relations (safe best-effort)
    await Promise.allSettled([
      db.from('reel_reactions').delete().eq('reel_id', reelId),
      db.from('reel_comments').delete().eq('reel_id', reelId),
      db.from('reel_saves').delete().eq('reel_id', reelId),
      db.from('reel_music_uses').delete().eq('reel_id', reelId),
      db.from('platform_pins').delete().match({ content_type: 'reel', content_id: reelId }),
      db.from('reports').delete().match({ target_type: 'reel', target_id: reelId }),
      db.from('content_moderation_queue').delete().match({ content_type: 'reel', content_id: reelId })
    ]);

    // 2. Try hard deletion first
    const { error: delErr } = await db.from('reels').delete().eq('id', reelId);

    // 3. If hard deletion encounters foreign key constraint or restriction, soft delete
    if (delErr) {
      const { error: softErr } = await db
        .from('reels')
        .update({
          status: 'removed',
          visibility: 'private',
          updated_at: new Date().toISOString()
        })
        .eq('id', reelId);

      if (softErr) {
        return res.status(500).json({ error: delErr.message || softErr.message });
      }
    }

    reelsPublicCache.clear();
    return res.json({ success: true, deleted: true, id: reelId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao eliminar reel' });
  }
});

// -------------------------------------------------------------
// KONECTA VIDEO STUDIO — VERIFICAÇÃO DE EXPORTAÇÃO & LIGAÇÃO A REEL
// -------------------------------------------------------------
app.post('/api/video-studio/projects/:id/link-reel', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária.' });
    }

    const projectId = String(req.params.id || '').trim();
    const { exportId, reelId } = req.body || {};
    if (!projectId || !exportId || !reelId) {
      return res.status(400).json({ error: 'projectId, exportId e reelId são obrigatórios.' });
    }

    const db = createRequestSupabaseClient(req);

    const [projRes, expRes, reelRes] = await Promise.all([
      db
        .from('creator_video_projects')
        .select('id, owner_id, status')
        .eq('id', projectId)
        .maybeSingle(),
      db
        .from('creator_video_exports')
        .select('id, project_id, owner_id, status, output_url, cloudinary_public_id')
        .eq('id', String(exportId))
        .maybeSingle(),
      db
        .from('reels')
        .select('id, author_id')
        .eq('id', String(reelId))
        .maybeSingle(),
    ]);

    if (projRes.error || expRes.error || reelRes.error) {
      return res.status(500).json({
        error: projRes.error?.message || expRes.error?.message || reelRes.error?.message || 'Erro ao validar projeto.'
      });
    }

    const check = validateExportCanPublish(projRes.data as any, expRes.data as any, caller.id);
    if (!check.valid) {
      return res.status(403).json({ error: check.reason || 'Publicação não autorizada.' });
    }

    if (!reelRes.data || reelRes.data.author_id !== caller.id) {
      return res.status(403).json({ error: 'O Reel indicado não pertence ao utilizador autenticado.' });
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await db
      .from('creator_video_projects')
      .update({
        published_reel_id: String(reelId),
        status: 'published',
        updated_at: nowIso,
      })
      .eq('id', projectId)
      .eq('owner_id', caller.id)
      .select('id, status, published_reel_id, updated_at')
      .single();

    if (updErr) {
      return res.status(500).json({ error: updErr.message });
    }

    return res.json({ success: true, project: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao associar projeto ao Reel.' });
  }
});

app.get('/api/video-studio/schedule/status', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Autenticação necessária.' });
    }

    const db = createRequestSupabaseClient(req);
    const { data, error } = await db
      .from('creator_content_schedule')
      .select('*')
      .eq('owner_id', caller.id)
      .order('scheduled_for', { ascending: true });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const autoPublishWorkerConfigured = Boolean(process.env.KONECTA_SCHEDULE_WORKER_URL);

    return res.json({
      success: true,
      autoPublishWorkerConfigured,
      workerNotice: autoPublishWorkerConfigured
        ? 'Agendamento automático ativo.'
        : 'Agendamento guardado no Supabase. A execução automática na data marcada requer ativação de um Cron/Edge Function no servidor.',
      schedules: data || [],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao consultar agendamentos.' });
  }
});

// -------------------------------------------------------------
// PLATFORM PINS (SUPABASE) & COMPLETE ADMIN API ROUTES
// -------------------------------------------------------------
registerPlatformPinsAndAdminRoutes(app, {
  supabase,
  getDbForReq: createRequestSupabaseClient,
  verifyAdminCaller,
  officialPlatformLink: OFFICIAL_PLATFORM_LINK,
  onReelsMutated: () => {
    reelsPublicCache.clear();
    void reconcileApprovedContent(true);
  },
  onPostsMutated: () => {
    void reconcileApprovedContent(true);
  },
});

void reconcileApprovedContent(true);

// -------------------------------------------------------------
// UNIFIED FAVORITES STORE (BOOKS & IDEAS COMPLEMENTING SUPABASE)
// -------------------------------------------------------------
app.get('/api/favorites', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária.' });
    }
    const store = await favoritesStore.read();
    const entry = store[caller.id] || { books: [], ideas: [] };
    return res.json({ success: true, books: entry.books || [], ideas: entry.ideas || [] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar favoritos' });
  }
});

app.post('/api/favorites/toggle', async (req, res) => {
  try {
    const caller = await verifyAuthenticatedCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'Sessão necessária.' });
    }
    const { type, itemId, currentlyBookmarked } = req.body || {};
    if ((type !== 'book' && type !== 'idea') || !itemId || typeof itemId !== 'string') {
      return res.status(400).json({ error: 'Tipo ou itemId inválido.' });
    }
    let bookmarked = false;
    const updatedStore = await favoritesStore.update((store) => {
      const curr = store[caller.id] || { books: [], ideas: [] };
      const key = type === 'book' ? 'books' : 'ideas';
      const list = Array.isArray(curr[key]) ? [...curr[key]] : [];
      const exists = list.includes(itemId);
      const shouldRemove = typeof currentlyBookmarked === 'boolean' ? currentlyBookmarked : exists;

      let nextList: string[];
      if (shouldRemove) {
        nextList = list.filter((id) => id !== itemId);
        bookmarked = false;
      } else {
        nextList = exists ? list : [itemId, ...list];
        bookmarked = true;
      }

      return {
        ...store,
        [caller.id]: {
          books: key === 'books' ? nextList : curr.books || [],
          ideas: key === 'ideas' ? nextList : curr.ideas || []
        }
      };
    });
    const entry = updatedStore[caller.id] || { books: [], ideas: [] };
    return res.json({
      success: true,
      bookmarked,
      books: entry.books,
      ideas: entry.ideas
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao atualizar favorito' });
  }
});

// -------------------------------------------------------------
// SHARE COUNTS & FALLBACK ENGAGEMENT TRACKING
// -------------------------------------------------------------
const ALLOWED_SHARE_TARGET_TYPES = new Set([
  'post',
  'idea',
  'reel',
  'video',
  'community',
  'book',
  'profile',
  'user',
  'organization',
  'organization_post',
]);

app.get('/api/shares/counts', async (req, res) => {
  try {
    const targetType = String(req.query.targetType || '').trim();
    const rawIds = String(req.query.ids || '').trim();
    if (!ALLOWED_SHARE_TARGET_TYPES.has(targetType)) {
      return res.status(400).json({ error: 'targetType inválido.' });
    }
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100);
    if (ids.length === 0) {
      return res.json({ success: true, counts: {} });
    }
    const counts = await getMergedShareCountsMap(targetType, ids);
    res.setHeader('Cache-Control', 'public, max-age=5, stale-while-revalidate=15');
    return res.json({ success: true, counts });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao carregar contagens de partilhas' });
  }
});

app.post('/api/shares/record', async (req, res) => {
  try {
    const { targetType, targetId } = req.body || {};
    const cleanType = typeof targetType === 'string' ? targetType.trim() : '';
    const cleanId = typeof targetId === 'string' ? targetId.trim() : '';
    if (!ALLOWED_SHARE_TARGET_TYPES.has(cleanType) || !cleanId || cleanId.length > 128) {
      return res.status(400).json({ error: 'targetType ou targetId inválido.' });
    }
    const nextStore = await sharesStore.update((store) => ({
      ...store,
      [cleanType]: {
        ...(store[cleanType] || {}),
        [cleanId]: ((store[cleanType] || {})[cleanId] || 0) + 1,
      },
    }));
    sharesCountCache.invalidatePrefix(`${cleanType}:`);
    const merged = await getMergedShareCountsMap(cleanType, [cleanId]);
    return res.json({ success: true, count: merged[cleanId] || nextStore[cleanType][cleanId] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Erro ao registar partilha' });
  }
});

// -------------------------------------------------------------
// ADMIN DAILY ENGAGEMENT ANALYTICS (IDEAS, VOTES, COMMENTS)
// -------------------------------------------------------------
app.get('/api/admin/engagement-daily', async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ') || !authHeader.slice(7).trim()) {
      return res.status(401).json({ error: 'Autenticação obrigatória.' });
    }

    const admin = await verifyAdminCaller(req);
    if (!admin) {
      return res.status(403).json({ error: 'Acesso restrito a administradores.' });
    }

    const days = normalizeEngagementWindowDays(req.query.days);
    const startIso = getWindowStartIso(days);

    const [ideasRes, votesRes, ideaCommentsRes, postCommentsRes, postsRes] = await Promise.allSettled([
      supabase.from('ideas').select('created_at, status').gte('created_at', startIso).limit(10000),
      supabase.from('idea_votes').select('created_at').gte('created_at', startIso).limit(10000),
      supabase.from('idea_comments').select('created_at').gte('created_at', startIso).limit(10000),
      supabase.from('post_comments').select('created_at, status').gte('created_at', startIso).limit(10000),
      supabase.from('posts').select('created_at, status').gte('created_at', startIso).limit(10000),
    ]);

    const extractRows = (result: PromiseSettledResult<any>) => {
      if (result.status !== 'fulfilled') return [];
      if (result.value?.error || !Array.isArray(result.value?.data)) return [];
      return result.value.data;
    };

    const summary = aggregateDailyEngagement({
      days,
      ideas: extractRows(ideasRes),
      ideaVotes: extractRows(votesRes),
      ideaComments: extractRows(ideaCommentsRes),
      postComments: extractRows(postCommentsRes),
      posts: extractRows(postsRes),
    });

    return res.json({ success: true, summary });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao carregar métricas diárias de engajamento.' });
  }
});

// -------------------------------------------------------------
// 10. LIVE INTEGRATION DIAGNOSTICS (NON-DESTRUCTIVE, NO SECRETS)
// -------------------------------------------------------------
async function isAuthorizedDiagnosticsCaller(req: express.Request): Promise<boolean> {
  const admin = await verifyAdminCaller(req);
  if (admin) return true;
  if (process.env.NODE_ENV !== 'production' && !req.headers['x-forwarded-for']) {
    const addr = req.socket?.remoteAddress || '';
    if (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1') {
      return true;
    }
  }
  return false;
}

app.get('/api/integrations/health', async (req, res) => {
  try {
    if (!(await isAuthorizedDiagnosticsCaller(req))) {
      return res.status(403).json({ error: 'Acesso restrito a administradores.' });
    }

    const r2Cfg = getR2Config();
    const d1Cfg = getD1Config();
    const cldCloudName = (process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || 'qe3ptsoj').trim();
    const cldApiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    const cldApiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    // 1) Supabase (Auth, DB tables & schema, Edge Function reachability)
    const supabaseStatus: Record<string, any> = {
      env: {
        urlConfigured: Boolean(SUPABASE_URL),
        anonKeyConfigured: Boolean(SUPABASE_ANON_KEY),
        serviceRoleKeyConfigured: HAS_SERVICE_ROLE_KEY,
      },
      authHealth: { ok: false, status: 0 },
      tables: {},
      schema: { reelsStorageColumnsOk: false, reelMusicColumnsOk: false },
      edgeFunctionModerateContent: { reachable: false, status: 0 },
    };

    try {
      const authResp = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/health`, {
        headers: { apikey: SUPABASE_ANON_KEY },
      });
      supabaseStatus.authHealth = { ok: authResp.ok, status: authResp.status };
    } catch (err: any) {
      supabaseStatus.authHealth = { ok: false, status: 0, error: err?.message || 'Erro de rede' };
    }

    const tableNames = [
      'reels',
      'posts',
      'content_moderation_queue',
      'creator_video_projects',
      'creator_video_clips',
      'creator_video_exports',
      'music_tracks',
      'reel_music_uses',
    ] as const;

    const tableChecks = await Promise.all(
      tableNames.map(async (tbl) => {
        const { count, error } = await supabase.from(tbl).select('id', { count: 'exact', head: true });
        return [tbl, { ok: !error, count: count ?? null, error: error?.message || null }] as const;
      })
    );
    supabaseStatus.tables = Object.fromEntries(tableChecks);

    const [reelsColProbe, musicColProbe] = await Promise.all([
      supabase.from('reels').select('id, status, storage_provider, storage_key').limit(1),
      supabase.from('reel_music_uses').select('reel_id, track_id, music_volume, original_audio_volume').limit(1),
    ]);
    supabaseStatus.schema = {
      reelsStorageColumnsOk: !reelsColProbe.error,
      reelsSchemaError: reelsColProbe.error?.message || null,
      reelMusicColumnsOk: !musicColProbe.error,
      reelMusicSchemaError: musicColProbe.error?.message || null,
    };

    try {
      const edgeResp = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/moderate-content`, {
        method: 'OPTIONS',
        headers: { apikey: SUPABASE_ANON_KEY },
      });
      supabaseStatus.edgeFunctionModerateContent = {
        reachable: edgeResp.status >= 200 && edgeResp.status < 500,
        status: edgeResp.status,
      };
    } catch (err: any) {
      supabaseStatus.edgeFunctionModerateContent = { reachable: false, status: 0, error: err?.message };
    }

    // 2) Cloudflare R2 (konecta-media)
    const r2List = await listObjectsInR2({ maxKeys: 5 });
    const configuredEnvKeyNames = Object.keys(process.env)
      .filter((k) => /^(?:R2_|CF_|CLOUDFLARE_|D1_|CLOUDINARY_|SUPABASE_|OPENAI_)/i.test(k) && Boolean(process.env[k]?.trim()))
      .sort();
    const r2Status = {
      configured: r2Cfg.configured,
      accountId: r2Cfg.accountId,
      bucketName: r2Cfg.bucketName,
      bucketId: r2Cfg.bucketId,
      signingRegion: r2Cfg.region,
      accessKeyLength: r2Cfg.accessKeyId.length,
      secretKeyLength: r2Cfg.secretAccessKey.length,
      endpointHost: (() => {
        try {
          return new URL(r2Cfg.endpoint).host;
        } catch {
          return null;
        }
      })(),
      publicBaseConfigured: Boolean(r2Cfg.publicBaseUrl),
      configuredEnvKeyNames,
      listCheck: r2List,
    };

    // 3) Cloudinary (veajfhm1 legacy compatibility)
    const cloudinaryStatus: Record<string, any> = {
      cloudName: cldCloudName,
      apiKeyConfigured: Boolean(cldApiKey),
      apiSecretConfigured: Boolean(cldApiSecret),
      adminApiCheck: { tested: false, ok: false, status: 0 },
      legacyAssetPlaybackCheck: { tested: false, ok: false },
    };

    if (cldApiKey && cldApiSecret) {
      try {
        const basicAuth = Buffer.from(`${cldApiKey}:${cldApiSecret}`).toString('base64');
        const cldResp = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cldCloudName)}/resources/video?max_results=1`,
          { headers: { Authorization: `Basic ${basicAuth}` } }
        );
        const cldJson: any = await cldResp.json().catch(() => null);
        cloudinaryStatus.adminApiCheck = {
          tested: true,
          ok: cldResp.ok,
          status: cldResp.status,
          sampleResourcesCount: Array.isArray(cldJson?.resources) ? cldJson.resources.length : 0,
          error: cldResp.ok ? null : cldJson?.error?.message || cldResp.statusText,
        };
      } catch (err: any) {
        cloudinaryStatus.adminApiCheck = { tested: true, ok: false, status: 0, error: err?.message };
      }
    }

    const { data: legacyReel } = await supabase
      .from('reels')
      .select('id, video_url, status')
      .ilike('video_url', `%res.cloudinary.com/${cldCloudName}%`)
      .limit(1)
      .maybeSingle();

    if (legacyReel?.video_url) {
      const optimizedUrl = cldVideo(legacyReel.video_url, 720);
      try {
        const headResp = await fetch(optimizedUrl, { method: 'HEAD' });
        cloudinaryStatus.legacyAssetPlaybackCheck = {
          tested: true,
          ok: headResp.ok || headResp.status === 206,
          status: headResp.status,
          contentType: headResp.headers.get('content-type') || null,
          h264AacTransformApplied: optimizedUrl.includes('f_mp4') && optimizedUrl.includes('vc_h264') && optimizedUrl.includes('ac_aac'),
        };
      } catch (err: any) {
        cloudinaryStatus.legacyAssetPlaybackCheck = {
          tested: true,
          ok: false,
          status: 0,
          error: err?.message,
        };
      }
    }

    // 4) Cloudflare D1 (konecta-edge-cache)
    const d1Probe = await probeD1Connection(d1Cfg);

    // 5) Reels & Video Studio sync snapshot
    const [publishedReelsCount, reviewReelsCount, pendingQueueCount, studioProjectsCount] = await Promise.all([
      supabase.from('reels').select('id', { count: 'exact', head: true }).eq('status', 'published'),
      supabase.from('reels').select('id', { count: 'exact', head: true }).eq('status', 'review'),
      supabase
        .from('content_moderation_queue')
        .select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'review', 'assigned', 'escalated', 'open']),
      supabase.from('creator_video_projects').select('id', { count: 'exact', head: true }),
    ]);

    let deepAudit: Record<string, any> | undefined;
    if (String(req.query.deep || '') === '1') {
      const cfToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
      const cfAccountId = r2Cfg.accountId;
      const cfAudit: Record<string, any> = {
        tokenConfigured: Boolean(cfToken),
        configuredWorkerUrl: r2Cfg.workerUrl || null,
        configuredPublicBaseUrl: r2Cfg.publicBaseUrl || null,
        workerMatchesPublicBase: Boolean(r2Cfg.workerUrl && r2Cfg.publicBaseUrl && r2Cfg.workerUrl === r2Cfg.publicBaseUrl),
      };

      if (r2Cfg.workerUrl) {
        try {
          const wHealth = await fetch(`${r2Cfg.workerUrl.replace(/\/+$/, '')}/health`);
          const wText = await wHealth.text().catch(() => '');
          cfAudit.configuredWorkerHealthCheck = {
            status: wHealth.status,
            ok: wHealth.ok,
            bodyPreview: wText.slice(0, 200),
          };
        } catch (err: any) {
          cfAudit.configuredWorkerHealthCheck = { status: 0, ok: false, error: err?.message };
        }
      }

      if (cfToken) {
        const cfFetch = async (cfPath: string) => {
          try {
            const resp = await fetch(`https://api.cloudflare.com/client/v4${cfPath}`, {
              headers: { Authorization: `Bearer ${cfToken}` },
            });
            const json: any = await resp.json().catch(() => null);
            return { status: resp.status, ok: resp.ok, success: Boolean(json?.success), result: json?.result ?? null, errors: json?.errors ?? null };
          } catch (err: any) {
            return { status: 0, ok: false, success: false, error: err?.message };
          }
        };

        const [tokenVerify, workersSubdomain, workersList, r2Cors] = await Promise.all([
          cfFetch('/user/tokens/verify'),
          cfFetch(`/accounts/${cfAccountId}/workers/subdomain`),
          cfFetch(`/accounts/${cfAccountId}/workers/scripts`),
          cfFetch(`/accounts/${cfAccountId}/r2/buckets/${encodeURIComponent(r2Cfg.bucketName)}/cors`),
        ]);

        const workerScripts = Array.isArray(workersList.result)
          ? workersList.result.map((s: any) => ({
              id: s.id,
              modified_on: s.modified_on,
              created_on: s.created_on,
            }))
          : null;

        const konectaWorker = workerScripts?.find((s: any) => s.id === 'konecta-r2-media') || null;
        let konectaWorkerHealth: any = null;
        if (konectaWorker && workersSubdomain.result?.subdomain) {
          const derivedWorkerOrigin = `https://konecta-r2-media.${workersSubdomain.result.subdomain}.workers.dev`;
          try {
            const wh = await fetch(`${derivedWorkerOrigin}/health`);
            const whJson = await wh.json().catch(() => null);
            konectaWorkerHealth = { url: derivedWorkerOrigin, status: wh.status, ok: wh.ok, body: whJson };
          } catch (err: any) {
            konectaWorkerHealth = { url: derivedWorkerOrigin, status: 0, ok: false, error: err?.message };
          }
        }

        cfAudit.tokenVerify = tokenVerify;
        cfAudit.workersSubdomain = workersSubdomain;
        cfAudit.workerScripts = workerScripts;
        cfAudit.workersListError = workersList.ok ? null : workersList.errors;
        cfAudit.konectaWorkerDeployed = Boolean(konectaWorker);
        cfAudit.konectaWorkerHealth = konectaWorkerHealth;
        cfAudit.r2Cors = r2Cors;
      }

      const [queueSampleRes, postsSampleRes, reelsSampleRes, actionsSampleRes, rpcProbeRes] = await Promise.all([
        supabase.from('content_moderation_queue').select('*').order('created_at', { ascending: false }).limit(15),
        supabase.from('posts').select('id, author_id, status, visibility, created_at').order('created_at', { ascending: false }).limit(20),
        supabase.from('reels').select('id, author_id, status, visibility, storage_provider, storage_key, video_url, thumbnail_url, created_at').order('created_at', { ascending: false }).limit(20),
        supabase.from('moderation_actions').select('*').order('created_at', { ascending: false }).limit(8),
        supabase.rpc('moderation_decide', {
          p_queue_id: '00000000-0000-0000-0000-000000000000',
          p_decision: 'approve',
          p_reason: 'readonly probe',
        }),
      ]);

      const queueCols = Array.isArray(queueSampleRes.data) && queueSampleRes.data[0] ? Object.keys(queueSampleRes.data[0]) : [];
      const actionsCols = Array.isArray(actionsSampleRes.data) && actionsSampleRes.data[0] ? Object.keys(actionsSampleRes.data[0]) : [];

      deepAudit = {
        cloudflare: cfAudit,
        supabaseDeep: {
          queueColumns: queueCols,
          queueError: queueSampleRes.error?.message || null,
          queueSample: (queueSampleRes.data || []).map((q: any) => ({
            id: q.id,
            content_type: q.content_type,
            content_id: q.content_id,
            status: q.status,
            source: q.source,
            priority: q.priority,
            reviewed_by: q.reviewed_by,
            created_at: q.created_at,
          })),
          postsSample: postsSampleRes.data || [],
          reelsSample: (reelsSampleRes.data || []).map((r: any) => ({
            id: r.id,
            status: r.status,
            visibility: r.visibility,
            storage_provider: r.storage_provider,
            storage_key: r.storage_key,
            hasVideoUrl: Boolean(r.video_url),
            videoHost: (() => { try { return new URL(r.video_url).host; } catch { return null; } })(),
            hasThumbUrl: Boolean(r.thumbnail_url),
            thumbLooksVideo: /\.(mp4|webm|mov|m4v|mkv|3gp)(\?|$)/i.test(String(r.thumbnail_url || '')),
          })),
          actionsColumns: actionsCols,
          actionsSample: actionsSampleRes.data || [],
          moderationDecideRpcProbe: {
            data: rpcProbeRes.data ?? null,
            error: rpcProbeRes.error?.message || null,
            code: rpcProbeRes.error?.code || null,
          },
        },
      };
    }

    return res.json({
      ok: true,
      checkedAt: new Date().toISOString(),
      supabase: supabaseStatus,
      r2: r2Status,
      cloudinary: cloudinaryStatus,
      d1: {
        configured: d1Cfg.configured,
        accountId: d1Cfg.accountId,
        databaseId: d1Cfg.databaseId,
        databaseName: d1Cfg.databaseName,
        probe: d1Probe,
      },
      reelsAndStudioSync: {
        publishedReels: publishedReelsCount.count ?? null,
        reviewReels: reviewReelsCount.count ?? null,
        pendingModerationQueue: pendingQueueCount.count ?? null,
        studioProjects: studioProjectsCount.count ?? null,
        publicEndpointReady: !publishedReelsCount.error,
      },
      ...(deepAudit ? { deepAudit } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro no diagnóstico das integrações.' });
  }
});

app.post('/api/integrations/health/r2-probe', async (req, res) => {
  const probeKey = `konecta/_healthcheck/probe-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.txt`;
  const probePayload = `konecta-r2-ok-${new Date().toISOString()}`;
  let uploaded = false;
  try {
    if (!(await isAuthorizedDiagnosticsCaller(req))) {
      return res.status(403).json({ error: 'Acesso restrito a administradores.' });
    }
    if (!isR2Configured()) {
      return res.status(503).json({ ok: false, error: 'Credenciais do R2 não configuradas no servidor.' });
    }

    const putRes = await putObjectToR2({
      objectKey: probeKey,
      contentType: 'text/plain',
      body: Buffer.from(probePayload, 'utf8'),
      cacheControl: 'no-store',
    });
    uploaded = true;

    const getRes = await fetchObjectFromR2({ objectKey: probeKey });
    const readText = getRes.ok ? await getRes.text() : '';
    const s3ReadMatch = getRes.ok && readText === probePayload;

    let publicUrlCheck: { tested: boolean; ok: boolean; status: number; via: string } = {
      tested: false,
      ok: false,
      status: 0,
      via: 'none',
    };
    const publicUrl = resolveR2PublicUrl(probeKey);
    if (/^https?:\/\//i.test(publicUrl)) {
      try {
        const pubResp = await fetch(publicUrl);
        const pubText = pubResp.ok ? await pubResp.text() : '';
        publicUrlCheck = {
          tested: true,
          ok: pubResp.ok && pubText === probePayload,
          status: pubResp.status,
          via: 'r2_public_base_url',
        };
      } catch {
        publicUrlCheck = { tested: true, ok: false, status: 0, via: 'r2_public_base_url' };
      }
    }

    const delRes = await deleteHealthcheckObjectFromR2({ objectKey: probeKey });
    uploaded = !delRes.ok;

    return res.json({
      ok: Boolean(putRes.bytes === probePayload.length && s3ReadMatch),
      bucket: putRes.bucket,
      probeKey,
      uploadBytes: putRes.bytes,
      s3ReadOk: s3ReadMatch,
      s3ReadStatus: getRes.status,
      publicUrlCheck,
      cleanupOk: delRes.ok,
      cleanupStatus: delRes.status,
    });
  } catch (err: any) {
    if (uploaded) {
      await deleteHealthcheckObjectFromR2({ objectKey: probeKey }).catch(() => {});
    }
    return res.status(500).json({ ok: false, error: err?.message || 'Falha no teste de gravação/leitura R2.' });
  }
});

async function syncAllContentToModerationQueue(): Promise<{
  enqueuedPosts: number;
  enqueuedReels: number;
  error?: string;
}> {
  const hasServiceRole = Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0
  );
  if (!hasServiceRole) {
    return { enqueuedPosts: 0, enqueuedReels: 0, error: 'SUPABASE_SERVICE_ROLE_KEY ausente.' };
  }

  try {
    const [postsRes, videosRes, queueRes] = await Promise.all([
      supabase.from('posts').select('id, author_id, body, created_at').order('created_at', { ascending: false }).limit(300),
      supabase.from('videos').select('post_id').limit(500),
      supabase.from('content_moderation_queue').select('content_id, content_type')
    ]);

    const videoPostIds = new Set((videosRes.data || []).map((v: any) => v.post_id).filter(Boolean));
    const existingKeys = new Set(
      (queueRes.data || []).map((q: any) => `${q.content_type || 'post'}:${q.content_id}`)
    );

    const itemsToInsert: any[] = [];
    let enqueuedPosts = 0;
    const enqueuedReels = 0;

    for (const p of postsRes.data || []) {
      if (videoPostIds.has(p.id)) continue;
      const key = `post:${p.id}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        enqueuedPosts++;
        itemsToInsert.push({
          id: crypto.randomUUID(),
          content_type: 'post',
          content_id: p.id,
          submitted_by: p.author_id,
          status: 'pending',
          source: 'post_submission',
          priority: 2,
          content_excerpt: (p.body || '').slice(0, 500) || null,
          media_urls: [],
          created_at: p.created_at || new Date().toISOString()
        });
      }
    }

    if (itemsToInsert.length > 0) {
      await supabase.from('content_moderation_queue').insert(itemsToInsert);
    }

    return { enqueuedPosts, enqueuedReels };
  } catch (err: any) {
    return { enqueuedPosts: 0, enqueuedReels: 0, error: err?.message };
  }
}

async function startServer() {
  const PORT = process.env.PORT || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom'
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        const fs = await import('fs');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e: any) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    syncAllContentToModerationQueue()
      .then((res) => {
        if (res.enqueuedPosts > 0 || res.enqueuedReels > 0) {
          console.log(`[ModerationQueue] Sincronizados ${res.enqueuedPosts} post(s) e ${res.enqueuedReels} reel(s) pendentes para moderação administrativa.`);
        }
      })
      .catch((err) => {
        console.warn('[ModerationQueue] Aviso ao sincronizar fila de moderação:', err?.message || err);
      });
  });
}

export { app };
export default app;

if (!process.env.VERCEL) {
  startServer();
}
