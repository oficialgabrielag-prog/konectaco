import {
  platformRegistry,
  type PaginatedResult,
  type PlatformDomain,
  type PlatformFeature,
  type PlatformFeatureDependency,
  type PlatformModule,
  type RegistryCounts,
  type RegistryStatus
} from '../../lib/platformRegistry';
import { BASELINE_KONECTA_MODULES, findEquivalentModule } from '../catalog';
import {
  normalizePriority,
  sanitizeTextInput,
  validateFeatureKey,
  validateModuleKey,
  validateSemver
} from '../security/inputGuards';

export interface RegistrySnapshot {
  modules: PlatformModule[];
  features: PlatformFeature[];
  dependencies: PlatformFeatureDependency[];
  counts: RegistryCounts;
  modulesPage: PaginatedResult<PlatformModule>;
  featuresPage: PaginatedResult<PlatformFeature>;
  compatible: boolean;
  errorMessage?: string;
}

export interface CreateModuleInput {
  module_key: string;
  name: string;
  description?: string;
  domain: PlatformDomain;
  status?: RegistryStatus;
  version?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateFeatureInput {
  module_id: string;
  feature_key: string;
  name: string;
  description?: string;
  status?: RegistryStatus;
  priority?: number;
  acceptance_criteria?: unknown[];
  metadata?: Record<string, unknown>;
}

export const registryService = {
  async fetchSnapshot(options?: {
    moduleLimit?: number;
    moduleOffset?: number;
    featureLimit?: number;
    featureOffset?: number;
    domain?: PlatformDomain;
    moduleId?: string;
  }): Promise<RegistrySnapshot> {
    try {
      const [modulesPage, featuresPage, dependencies, counts] = await Promise.all([
        platformRegistry.listModulesPaginated({
          limit: options?.moduleLimit ?? 20,
          offset: options?.moduleOffset ?? 0,
          domain: options?.domain
        }),
        platformRegistry.listFeaturesPaginated({
          moduleId: options?.moduleId,
          limit: options?.featureLimit ?? 20,
          offset: options?.featureOffset ?? 0
        }),
        platformRegistry.listDependencies(undefined, { limit: 50, offset: 0 }),
        platformRegistry.countCatalog()
      ]);

      return {
        modules: modulesPage.items,
        features: featuresPage.items,
        dependencies,
        counts,
        modulesPage,
        featuresPage,
        compatible: true
      };
    } catch (err: any) {
      return {
        modules: [],
        features: [],
        dependencies: [],
        counts: { modules: 0, features: 0, dependencies: 0 },
        modulesPage: { items: [], total: 0, limit: 20, offset: 0, hasMore: false },
        featuresPage: { items: [], total: 0, limit: 20, offset: 0, hasMore: false },
        compatible: false,
        errorMessage: err?.message || 'Erro ao consultar catálogo no Supabase.'
      };
    }
  },

  async registerModuleValidated(
    input: CreateModuleInput,
    existingModules?: PlatformModule[]
  ): Promise<PlatformModule> {
    const keyRes = validateModuleKey(input.module_key);
    if (!keyRes.valid || !keyRes.value) {
      throw new Error(keyRes.error || 'Chave de módulo inválida.');
    }

    const cleanName = sanitizeTextInput(input.name, 120);
    if (cleanName.length < 3) {
      throw new Error('O nome do módulo deve ter pelo menos 3 caracteres.');
    }

    const versionRes = validateSemver(input.version || '1.0.0');
    if (!versionRes.valid || !versionRes.value) {
      throw new Error(versionRes.error || 'Versão inválida.');
    }

    const currentList = existingModules ?? (await platformRegistry.listModules({ limit: 200 }));
    const duplicate = findEquivalentModule(currentList, {
      module_key: keyRes.value,
      name: cleanName,
      domain: input.domain
    });

    if (duplicate) {
      throw new Error(`Já existe um módulo equivalente registado (${duplicate.module_key}).`);
    }

    return platformRegistry.createModule({
      module_key: keyRes.value,
      name: cleanName,
      description: sanitizeTextInput(input.description || '', 500) || undefined,
      domain: input.domain,
      status: input.status || 'planned',
      version: versionRes.value,
      metadata: input.metadata || {}
    });
  },

  async registerFeatureValidated(input: CreateFeatureInput): Promise<PlatformFeature> {
    if (!input.module_id) {
      throw new Error('Selecione o módulo responsável pela funcionalidade.');
    }

    const keyRes = validateFeatureKey(input.feature_key);
    if (!keyRes.valid || !keyRes.value) {
      throw new Error(keyRes.error || 'Chave de funcionalidade inválida.');
    }

    const cleanName = sanitizeTextInput(input.name, 140);
    if (cleanName.length < 3) {
      throw new Error('O nome da funcionalidade deve ter pelo menos 3 caracteres.');
    }

    return platformRegistry.createFeature({
      module_id: input.module_id,
      feature_key: keyRes.value,
      name: cleanName,
      description: sanitizeTextInput(input.description || '', 600) || undefined,
      status: input.status || 'planned',
      priority: normalizePriority(input.priority ?? 50, 0, 100),
      acceptance_criteria: Array.isArray(input.acceptance_criteria) ? input.acceptance_criteria : [],
      metadata: input.metadata || {}
    });
  },

  async linkFeatureDependency(
    featureId: string,
    dependsOnFeatureId: string,
    dependencyType: 'required' | 'optional' | 'related' = 'required'
  ) {
    if (!featureId || !dependsOnFeatureId) {
      throw new Error('Selecione ambas as funcionalidades para criar a dependência.');
    }
    if (featureId === dependsOnFeatureId) {
      throw new Error('Uma funcionalidade não pode depender de si própria.');
    }
    return platformRegistry.addDependency(featureId, dependsOnFeatureId, dependencyType);
  },

  async seedMissingBaselineModules(): Promise<{ created: PlatformModule[]; skipped: number }> {
    const existing = await platformRegistry.listModules({ limit: 200 });
    const created: PlatformModule[] = [];
    let skipped = 0;

    for (const bp of BASELINE_KONECTA_MODULES) {
      const match = findEquivalentModule(existing, bp);
      if (match) {
        skipped++;
        continue;
      }
      const inserted = await platformRegistry.createModule({
        module_key: bp.module_key,
        name: bp.name,
        description: bp.description,
        domain: bp.domain,
        status: bp.status,
        version: bp.version,
        metadata: { source: 'konecta_baseline_audit' }
      });
      created.push(inserted);
      existing.push(inserted);
    }

    return { created, skipped };
  }
};
