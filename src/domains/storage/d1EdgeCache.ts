export const DEFAULT_CLOUDFLARE_ACCOUNT_ID = '08421a35d6856d59ffd7a3a13041e637';
export const DEFAULT_D1_DATABASE_ID = '22128ce2-6f1f-4ede-8e62-76a14886eecf';
export const DEFAULT_D1_DATABASE_NAME = 'konecta-edge-cache';

export interface D1ServerConfig {
  accountId: string;
  databaseId: string;
  databaseName: string;
  apiToken: string;
  configured: boolean;
}

export function getD1Config(env: NodeJS.ProcessEnv = process.env): D1ServerConfig {
  const accountId = (
    env.CLOUDFLARE_ACCOUNT_ID ||
    env.R2_ACCOUNT_ID ||
    DEFAULT_CLOUDFLARE_ACCOUNT_ID
  ).trim();
  const databaseId = (
    env.CLOUDFLARE_D1_DATABASE_ID ||
    env.D1_DATABASE_ID ||
    DEFAULT_D1_DATABASE_ID
  ).trim();
  const databaseName = (env.CLOUDFLARE_D1_DATABASE_NAME || DEFAULT_D1_DATABASE_NAME).trim();
  const apiToken = (
    env.CLOUDFLARE_API_TOKEN ||
    env.CF_API_TOKEN ||
    env.CLOUDFLARE_D1_TOKEN ||
    env.D1_API_TOKEN ||
    ''
  ).trim();

  return {
    accountId,
    databaseId,
    databaseName,
    apiToken,
    configured: Boolean(accountId && databaseId && apiToken),
  };
}

export function isD1Configured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getD1Config(env).configured;
}

export async function queryD1<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
  config: D1ServerConfig = getD1Config()
): Promise<{ ok: boolean; status: number; rows: T[]; error?: string }> {
  if (!config.configured) {
    return { ok: false, status: 503, rows: [], error: 'CLOUDFLARE_API_TOKEN não configurado.' };
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    config.accountId
  )}/d1/database/${encodeURIComponent(config.databaseId)}/query`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiToken}`,
      },
      body: JSON.stringify({ sql, params }),
      signal: controller.signal,
    });

    const json: any = await resp.json().catch(() => null);
    if (!resp.ok || json?.success === false) {
      const errMsg =
        json?.errors?.[0]?.message ||
        json?.messages?.[0]?.message ||
        resp.statusText ||
        'Erro ao consultar Cloudflare D1.';
      return { ok: false, status: resp.status, rows: [], error: String(errMsg).slice(0, 200) };
    }

    const firstResult = Array.isArray(json?.result) ? json.result[0] : json?.result;
    const rows = Array.isArray(firstResult?.results) ? (firstResult.results as T[]) : [];
    return { ok: true, status: resp.status, rows };
  } catch (err: any) {
    return { ok: false, status: 502, rows: [], error: err?.message || 'Falha de rede no Cloudflare D1.' };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeD1Connection(
  config: D1ServerConfig = getD1Config()
): Promise<{
  configured: boolean;
  ok: boolean;
  status: number;
  databaseId: string;
  databaseName: string;
  metaName?: string;
  selectOneOk?: boolean;
  error?: string;
}> {
  if (!config.configured) {
    return {
      configured: false,
      ok: false,
      status: 503,
      databaseId: config.databaseId,
      databaseName: config.databaseName,
      error: 'CLOUDFLARE_API_TOKEN não encontrado no servidor.',
    };
  }

  const metaUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    config.accountId
  )}/d1/database/${encodeURIComponent(config.databaseId)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let metaName: string | undefined;
  try {
    const metaResp = await fetch(metaUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${config.apiToken}` },
      signal: controller.signal,
    });
    const metaJson: any = await metaResp.json().catch(() => null);
    if (!metaResp.ok || metaJson?.success === false) {
      return {
        configured: true,
        ok: false,
        status: metaResp.status,
        databaseId: config.databaseId,
        databaseName: config.databaseName,
        error: metaJson?.errors?.[0]?.message || metaResp.statusText || 'Falha na autenticação D1.',
      };
    }
    metaName = typeof metaJson?.result?.name === 'string' ? metaJson.result.name : undefined;
  } catch (err: any) {
    return {
      configured: true,
      ok: false,
      status: 502,
      databaseId: config.databaseId,
      databaseName: config.databaseName,
      error: err?.message || 'Falha ao contactar Cloudflare D1.',
    };
  } finally {
    clearTimeout(timer);
  }

  const q = await queryD1<{ ok: number }>('SELECT 1 AS ok', [], config);
  return {
    configured: true,
    ok: q.ok && q.rows?.[0]?.ok === 1,
    status: q.status,
    databaseId: config.databaseId,
    databaseName: config.databaseName,
    metaName,
    selectOneOk: q.ok && q.rows?.[0]?.ok === 1,
    error: q.error,
  };
}
