import { createClient } from '@supabase/supabase-js';
import type { RegistryStatus } from '../../src/lib/platformRegistry';
import type { SupabaseSyncSummary } from './types';

export interface ManifestSyncItem {
  module_key: string;
  name: string;
  description: string;
  domain: string;
  supabaseDomain: string;
  version: string;
  status: RegistryStatus;
  features: Array<{
    feature_key: string;
    name: string;
    description: string;
    status: RegistryStatus;
    priority: number;
    acceptance_criteria: string[];
    dependencies?: string[];
  }>;
}

export async function syncManifestsToSupabase(
  manifests: ManifestSyncItem[],
  enabled: boolean
): Promise<SupabaseSyncSummary> {
  if (!enabled || manifests.length === 0) {
    return {
      attempted: false,
      status: 'skipped_no_credentials',
      modulesSynced: 0,
      featuresSynced: 0,
      dependenciesSynced: 0,
      message: 'Sincronização Supabase executada apenas quando ativada com credencial administrativa.'
    };
  }

  const supabaseUrl =
    process.env.VITE_SUPABASE_URL || 'https://rrczdshxyuamtomuswmv.supabase.co';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!serviceKey) {
    return {
      attempted: false,
      status: 'skipped_no_credentials',
      modulesSynced: 0,
      featuresSynced: 0,
      dependenciesSynced: 0,
      message:
        'SUPABASE_SERVICE_ROLE_KEY não definida no ambiente CLI; políticas RLS preservadas e manifestos prontos para sincronização admin.'
    };
  }

  try {
    const client = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const modRows = manifests.map((m) => ({
      module_key: m.module_key,
      name: m.name,
      description: m.description,
      domain: m.supabaseDomain || 'other',
      status: m.status,
      version: m.version,
      metadata: { ecosystem_domain: m.domain }
    }));

    const { data: upsertedMods, error: modErr } = await client
      .from('platform_modules')
      .upsert(modRows, { onConflict: 'module_key' })
      .select('id, module_key');

    if (modErr) {
      return {
        attempted: true,
        status: modErr.code === '42501' ? 'skipped_rls' : 'error',
        modulesSynced: 0,
        featuresSynced: 0,
        dependenciesSynced: 0,
        message: modErr.message
      };
    }

    const modIdByKey = new Map<string, string>(
      (upsertedMods || []).map((m: any) => [m.module_key, m.id])
    );

    const featureRows: any[] = [];
    for (const m of manifests) {
      const moduleId = modIdByKey.get(m.module_key);
      if (!moduleId) continue;
      for (const f of m.features) {
        featureRows.push({
          module_id: moduleId,
          feature_key: f.feature_key,
          name: f.name,
          description: f.description,
          status: f.status,
          priority: Math.max(0, Math.min(100, Math.round(f.priority ?? 50))),
          acceptance_criteria: f.acceptance_criteria,
          metadata: { ecosystem_domain: m.domain, module_key: m.module_key }
        });
      }
    }

    let featuresSynced = 0;
    const featIdByKey = new Map<string, string>();
    for (let i = 0; i < featureRows.length; i += 50) {
      const chunk = featureRows.slice(i, i + 50);
      const { data: upFeats, error: featErr } = await client
        .from('platform_features')
        .upsert(chunk, { onConflict: 'feature_key' })
        .select('id, feature_key');
      if (featErr) {
        return {
          attempted: true,
          status: featErr.code === '42501' ? 'skipped_rls' : 'error',
          modulesSynced: upsertedMods?.length || 0,
          featuresSynced,
          dependenciesSynced: 0,
          message: featErr.message
        };
      }
      for (const row of upFeats || []) {
        featIdByKey.set((row as any).feature_key, (row as any).id);
        featuresSynced++;
      }
    }

    const depRows: any[] = [];
    for (const m of manifests) {
      for (const f of m.features) {
        const fid = featIdByKey.get(f.feature_key);
        if (!fid) continue;
        for (const depKey of f.dependencies || []) {
          const targetId = featIdByKey.get(depKey);
          if (targetId && targetId !== fid) {
            depRows.push({
              feature_id: fid,
              depends_on_feature_id: targetId,
              dependency_type: 'required'
            });
          }
        }
      }
    }

    let dependenciesSynced = 0;
    if (depRows.length > 0) {
      const { error: depErr } = await client
        .from('platform_feature_dependencies')
        .upsert(depRows, { onConflict: 'feature_id,depends_on_feature_id' });
      if (!depErr) {
        dependenciesSynced = depRows.length;
      }
    }

    return {
      attempted: true,
      status: 'synced',
      modulesSynced: upsertedMods?.length || 0,
      featuresSynced,
      dependenciesSynced,
      message: 'Catálogo sincronizado com sucesso no Supabase.'
    };
  } catch (err: any) {
    return {
      attempted: true,
      status: 'error',
      modulesSynced: 0,
      featuresSynced: 0,
      dependenciesSynced: 0,
      message: err?.message || 'Erro ao sincronizar catálogo com Supabase.'
    };
  }
}
