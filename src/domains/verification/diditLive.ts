import crypto from 'crypto';

export const LIVE_DIDIT_APPLICATION_ID = '62f38a2d-9350-4254-9434-c0d05fd3fea4';
export const LIVE_DIDIT_KYC_WORKFLOW_ID = 'fbc9d30a-f5c7-495a-be80-ba5146674d9e';
export const LIVE_DIDIT_KYB_WORKFLOW_ID = 'd6093bb1-ba84-44d0-b65c-196f169d942f';
export const LIVE_DIDIT_CLIENT_ID = '_Yr1x4oNxr9LJCmbG_ivYw';
export const LIVE_DIDIT_BASE_URL = 'https://verification.didit.me';

// Known legacy sandbox identifiers that must NEVER be used in LIVE
export const LEGACY_SANDBOX_IDS = new Set([
  'fd452321-eb1f-4413-b328-13e4c26a7571',
  '2ff17dd6-e06d-4176-b0d0-36933fd33594',
  '6e57bec1-d247-4af6-88be-155edef5cac0',
  '4f066c5c-aa85-45ff-931b-65fb9abf96fb'
]);

export type VerificationTargetType = 'profile' | 'organization';
export type DiditWorkflowKind = 'KYC' | 'KYB';
export type InternalVerificationStatus =
  | 'approved'
  | 'rejected'
  | 'in_review'
  | 'subscription_expired';

export interface DiditLiveConfig {
  environment: 'LIVE';
  applicationId: string;
  clientId: string;
  kycWorkflowId: string;
  kybWorkflowId: string;
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
}

function pickLiveIdentifier(
  candidates: Array<string | undefined>,
  canonicalFallback: string
): string {
  for (const candidate of candidates) {
    const cleaned = (candidate || '').trim();
    if (!cleaned) continue;
    if (LEGACY_SANDBOX_IDS.has(cleaned.toLowerCase())) continue;
    return cleaned;
  }
  return canonicalFallback;
}

export function getDiditLiveConfig(
  env: Record<string, string | undefined> = process.env
): DiditLiveConfig {
  return {
    environment: 'LIVE',
    applicationId: pickLiveIdentifier(
      [env.DIDIT_APPLICATION_ID, env.DIDIT_APP_ID],
      LIVE_DIDIT_APPLICATION_ID
    ),
    clientId: pickLiveIdentifier(
      [env.DIDIT_CLIENT_ID],
      LIVE_DIDIT_CLIENT_ID
    ),
    kycWorkflowId: pickLiveIdentifier(
      [env.DIDIT_KYC_WORKFLOW_ID, env.DIDIT_WORKFLOW_BI_ID],
      LIVE_DIDIT_KYC_WORKFLOW_ID
    ),
    kybWorkflowId: pickLiveIdentifier(
      [env.DIDIT_KYB_WORKFLOW_ID, env.DIDIT_WORKFLOW_EMPRESA_ID],
      LIVE_DIDIT_KYB_WORKFLOW_ID
    ),
    baseUrl: (env.DIDIT_BASE_URL || LIVE_DIDIT_BASE_URL).trim().replace(/\/+$/, ''),
    apiKey: (env.DIDIT_API_KEY || '').trim(),
    webhookSecret: (env.DIDIT_WEBHOOK_SECRET || '').trim()
  };
}

export function getPublicDiditConfig(
  env: Record<string, string | undefined> = process.env
) {
  const cfg = getDiditLiveConfig(env);
  return {
    environment: cfg.environment,
    applicationId: cfg.applicationId,
    clientId: cfg.clientId,
    workflows: {
      individual: {
        id: cfg.kycWorkflowId,
        type: 'KYC' as const,
        priceAOA: 5000
      },
      organization: {
        id: cfg.kybWorkflowId,
        type: 'KYB' as const,
        priceAOA: 10000
      }
    },
    apiConfigured: Boolean(cfg.apiKey),
    webhookConfigured: Boolean(cfg.webhookSecret)
  };
}

export function resolveWorkflowForTarget(
  targetType: VerificationTargetType,
  config: DiditLiveConfig
): { workflowId: string; workflowType: DiditWorkflowKind; priceAOA: number } {
  if (targetType === 'organization') {
    return {
      workflowId: config.kybWorkflowId,
      workflowType: 'KYB',
      priceAOA: 10000
    };
  }
  return {
    workflowId: config.kycWorkflowId,
    workflowType: 'KYC',
    priceAOA: 5000
  };
}

export function buildDiditVendorData(
  targetType: VerificationTargetType,
  targetId: string
): string {
  const cleanId = targetId.trim();
  return targetType === 'organization' ? `org:${cleanId}` : `profile:${cleanId}`;
}

export function parseDiditVendorData(rawVendorData?: string | null): {
  targetType: VerificationTargetType | null;
  targetId: string;
} {
  const raw = (rawVendorData || '').trim();
  if (!raw) return { targetType: null, targetId: '' };
  if (raw.startsWith('org:')) {
    return { targetType: 'organization', targetId: raw.slice(4).trim() };
  }
  if (raw.startsWith('profile:')) {
    return { targetType: 'profile', targetId: raw.slice(8).trim() };
  }
  return { targetType: null, targetId: raw };
}

export function resolveTargetTypeFromWorkflowAndVendor(
  workflowId: string | undefined | null,
  vendorData: string | undefined | null,
  config: DiditLiveConfig
): {
  targetType: VerificationTargetType | null;
  targetId: string;
  mismatch: boolean;
} {
  const parsedVendor = parseDiditVendorData(vendorData);
  const cleanWorkflow = (workflowId || '').trim();

  let workflowTarget: VerificationTargetType | null = null;
  if (cleanWorkflow === config.kycWorkflowId) {
    workflowTarget = 'profile';
  } else if (cleanWorkflow === config.kybWorkflowId) {
    workflowTarget = 'organization';
  }

  if (workflowTarget && parsedVendor.targetType && workflowTarget !== parsedVendor.targetType) {
    return {
      targetType: null,
      targetId: parsedVendor.targetId,
      mismatch: true
    };
  }

  return {
    targetType: workflowTarget || parsedVendor.targetType,
    targetId: parsedVendor.targetId,
    mismatch: false
  };
}

export async function createLiveDiditSession(params: {
  targetType: VerificationTargetType;
  targetId: string;
  callbackUrl: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<{
  sessionId: string;
  verificationUrl: string;
  workflowId: string;
  workflowType: DiditWorkflowKind;
  applicationId: string;
}> {
  const config = getDiditLiveConfig(params.env);
  if (!config.apiKey) {
    const err: any = new Error(
      'DIDIT_API_KEY (LIVE) não configurada no servidor. Configure a chave da aplicação LIVE da Didit nas variáveis de ambiente.'
    );
    err.statusCode = 503;
    err.code = 'DIDIT_API_KEY_MISSING';
    throw err;
  }

  const { workflowId, workflowType } = resolveWorkflowForTarget(params.targetType, config);
  const vendorData = buildDiditVendorData(params.targetType, params.targetId);
  const fetchFn = params.fetchImpl || fetch;

  const response = await fetchFn(`${config.baseUrl}/v3/session/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-api-key': config.apiKey
    },
    body: JSON.stringify({
      workflow_id: workflowId,
      vendor_data: vendorData,
      callback: params.callbackUrl,
      metadata: {
        application_id: config.applicationId,
        client_id: config.clientId,
        environment: 'LIVE',
        workflow_type: workflowType,
        target_type: params.targetType
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    const err: any = new Error(
      `Didit LIVE v3 respondeu com estado ${response.status}: ${errText || 'falha ao criar sessão'}`
    );
    err.statusCode = 502;
    err.code = 'DIDIT_API_ERROR';
    throw err;
  }

  const data: any = await response.json();
  const sessionId = data?.session_id || data?.id;
  const verificationUrl = data?.url || data?.session_url || data?.verification_url;

  if (!sessionId || !verificationUrl) {
    const err: any = new Error(
      'Resposta inválida da Didit LIVE: session_id ou URL de verificação em falta.'
    );
    err.statusCode = 502;
    err.code = 'DIDIT_INVALID_RESPONSE';
    throw err;
  }

  return {
    sessionId,
    verificationUrl,
    workflowId,
    workflowType,
    applicationId: config.applicationId
  };
}

export async function fetchLiveDiditSessionDecision(
  sessionId: string,
  options?: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  }
): Promise<{
  sessionId: string;
  status: string;
  decision?: string;
  workflowId?: string;
  vendorData?: string;
} | null> {
  const config = getDiditLiveConfig(options?.env);
  if (!config.apiKey || !sessionId || sessionId.startsWith('didit_sess_')) {
    return null;
  }

  const fetchFn = options?.fetchImpl || fetch;
  const response = await fetchFn(
    `${config.baseUrl}/v3/session/${encodeURIComponent(sessionId)}/decision/`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'x-api-key': config.apiKey
      }
    }
  );

  if (!response.ok) return null;
  const data: any = await response.json();
  return {
    sessionId: data?.session_id || sessionId,
    status: data?.status || data?.decision?.status || 'In Review',
    decision: data?.decision?.status || data?.status,
    workflowId: data?.workflow_id,
    vendorData: data?.vendor_data
  };
}

function sortJsonKeys(value: any): any {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeys);
  }
  if (value !== null && typeof value === 'object') {
    const sorted: Record<string, any> = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortJsonKeys(value[key]);
    }
    return sorted;
  }
  return value;
}

export function canonicalizeDiditJson(body: any): string {
  return JSON.stringify(sortJsonKeys(body));
}

function safeTimingEqual(a: string, b: string): boolean {
  const cleanA = a.trim().replace(/^sha256=/i, '');
  const cleanB = b.trim().replace(/^sha256=/i, '');
  if (!cleanA || !cleanB) return false;

  if (/^[0-9a-f]+$/i.test(cleanA) && /^[0-9a-f]+$/i.test(cleanB) && cleanA.length === cleanB.length) {
    return crypto.timingSafeEqual(
      Buffer.from(cleanA.toLowerCase(), 'hex'),
      Buffer.from(cleanB.toLowerCase(), 'hex')
    );
  }

  const bufA = Buffer.from(cleanA, 'utf8');
  const bufB = Buffer.from(cleanB, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyDiditWebhookSignature(
  req: {
    headers: Record<string, any>;
    body?: any;
    rawBody?: Buffer | string;
  },
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): { valid: boolean; reason?: string; method?: string } {
  const secret = (webhookSecret || '').trim();
  if (!secret) {
    return { valid: false, reason: 'DIDIT_WEBHOOK_SECRET_MISSING' };
  }

  const headers = req.headers || {};
  const sigV2 = typeof headers['x-signature-v2'] === 'string' ? headers['x-signature-v2'] : '';
  const sigSimple = typeof headers['x-signature-simple'] === 'string' ? headers['x-signature-simple'] : '';
  const sigLegacy = typeof headers['x-signature'] === 'string' ? headers['x-signature'] : '';
  const headerTimestamp =
    headers['x-timestamp'] ?? headers['timestamp'] ?? req.body?.timestamp;

  if (!sigV2 && !sigSimple && !sigLegacy) {
    return { valid: false, reason: 'MISSING_SIGNATURE_HEADER' };
  }

  if (headerTimestamp !== undefined && headerTimestamp !== null && headerTimestamp !== '') {
    const parsedTs = parseInt(String(headerTimestamp), 10);
    if (isNaN(parsedTs) || Math.abs(nowSeconds - parsedTs) > 300) {
      return { valid: false, reason: 'STALE_OR_INVALID_TIMESTAMP' };
    }
  }

  const rawBodyStr = req.rawBody
    ? Buffer.isBuffer(req.rawBody)
      ? req.rawBody.toString('utf8')
      : String(req.rawBody)
    : JSON.stringify(req.body || {});

  // 1. Check X-Signature-V2 (Didit recommended: HMAC-SHA256 of sorted canonical JSON, or raw body)
  if (sigV2) {
    if (req.body && typeof req.body === 'object') {
      const canonical = canonicalizeDiditJson(req.body);
      const expectedCanonical = crypto
        .createHmac('sha256', secret)
        .update(canonical, 'utf8')
        .digest('hex');
      if (safeTimingEqual(sigV2, expectedCanonical)) {
        return { valid: true, method: 'x-signature-v2-canonical' };
      }
    }
    const expectedRaw = crypto
      .createHmac('sha256', secret)
      .update(rawBodyStr, 'utf8')
      .digest('hex');
    if (safeTimingEqual(sigV2, expectedRaw)) {
      return { valid: true, method: 'x-signature-v2-raw' };
    }
  }

  // 2. Check X-Signature-Simple (Didit envelope signature)
  if (sigSimple && req.body && typeof req.body === 'object') {
    const body = req.body;
    const sessionId = body.session_id || body.sessionId || '';
    const status = body.status || body.decision || '';
    const webhookType = body.webhook_type || '';
    const ts = body.timestamp ?? headerTimestamp ?? '';
    const createdAt = body.created_at || '';

    const simpleCandidates = [
      `${ts}:${sessionId}:${status}:${webhookType}`,
      `${sessionId}|${status}|${createdAt}`
    ];

    for (const candidate of simpleCandidates) {
      const expected = crypto
        .createHmac('sha256', secret)
        .update(candidate, 'utf8')
        .digest('hex');
      if (safeTimingEqual(sigSimple, expected)) {
        return { valid: true, method: 'x-signature-simple' };
      }
    }
  }

  // 3. Check X-Signature (Legacy V1: rawBody or timestamp.rawBody)
  if (sigLegacy) {
    const expectedRaw = crypto
      .createHmac('sha256', secret)
      .update(rawBodyStr, 'utf8')
      .digest('hex');
    if (safeTimingEqual(sigLegacy, expectedRaw)) {
      return { valid: true, method: 'x-signature-raw' };
    }

    if (headerTimestamp) {
      const expectedPrefixed = crypto
        .createHmac('sha256', secret)
        .update(`${headerTimestamp}.${rawBodyStr}`, 'utf8')
        .digest('hex');
      if (safeTimingEqual(sigLegacy, expectedPrefixed)) {
        return { valid: true, method: 'x-signature-ts-raw' };
      }
    }
  }

  return { valid: false, reason: 'SIGNATURE_MISMATCH' };
}

export function mapDiditDecisionToInternalStatus(
  rawDecision: unknown
): InternalVerificationStatus {
  const lowerDec = String(rawDecision || '').trim().toLowerCase();
  if (lowerDec === 'approved' || lowerDec === 'allow') {
    return 'approved';
  }
  if (lowerDec === 'declined' || lowerDec === 'rejected' || lowerDec === 'block') {
    return 'rejected';
  }
  if (lowerDec === 'expired' || lowerDec === 'kyc expired') {
    return 'subscription_expired';
  }
  return 'in_review';
}

export function shouldGrantVerifiedBadge(params: {
  mappedStatus: InternalVerificationStatus;
  isPaid: boolean;
}): boolean {
  return params.mappedStatus === 'approved' && params.isPaid === true;
}

export function isVerificationExpired(
  verifiedUntil?: string | null,
  nowMs: number = Date.now()
): boolean {
  if (!verifiedUntil) return false;
  const ts = Date.parse(verifiedUntil);
  if (Number.isNaN(ts)) return false;
  return ts <= nowMs;
}

export interface DiditDecisionHistoryEntry {
  decision: string;
  mapped_status: InternalVerificationStatus;
  session_id?: string;
  workflow_id?: string;
  badge_granted: boolean;
  recorded_at: string;
}

export function appendDiditDecisionHistory(
  existing: unknown,
  entry: DiditDecisionHistoryEntry,
  maxEntries = 15
): DiditDecisionHistoryEntry[] {
  const arr = Array.isArray(existing) ? existing.slice() : [];
  arr.unshift(entry);
  return arr.slice(0, maxEntries);
}

export function canResubmitVerification(status?: string | null): boolean {
  const s = String(status || '').trim().toLowerCase();
  return s === 'rejected' || s === 'subscription_expired' || s === 'not_verified' || s === '';
}

