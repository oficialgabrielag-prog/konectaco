import { supabase } from './supabaseClient';

export type PlatformDomain =
  | 'core'
  | 'social'
  | 'reels'
  | 'messaging'
  | 'communities'
  | 'organizations'
  | 'library'
  | 'commerce'
  | 'ai'
  | 'security'
  | 'admin'
  | 'infrastructure'
  | 'other';

export type RegistryStatus =
  | 'planned'
  | 'development'
  | 'testing'
  | 'active'
  | 'paused'
  | 'deprecated';

export interface PlatformModule {
  id: string;
  module_key: string;
  name: string;
  description?: string;
  domain: PlatformDomain;
  status: RegistryStatus;
  version: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface PlatformFeature {
  id: string;
  module_id: string;
  feature_key: string;
  name: string;
  description?: string;
  status: RegistryStatus;
  priority: number;
  acceptance_criteria?: unknown[];
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface PlatformFeatureDependency {
  id?: string;
  feature_id: string;
  depends_on_feature_id: string;
  dependency_type: 'required' | 'optional' | 'related';
  created_at?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface RegistryCounts {
  modules: number;
  features: number;
  dependencies: number;
}

export const platformRegistry = {
  async listModules(options?: {
    limit?: number;
    offset?: number;
    domain?: PlatformDomain;
  }): Promise<PlatformModule[]> {
    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = supabase
      .from('platform_modules')
      .select('*')
      .order('created_at', { ascending: true })
      .range(offset, offset + limit - 1);

    if (options?.domain) {
      query = query.eq('domain', options.domain);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data || [];
  },

  async listModulesPaginated(options?: {
    limit?: number;
    offset?: number;
    domain?: PlatformDomain;
  }): Promise<PaginatedResult<PlatformModule>> {
    const limit = Math.min(Math.max(options?.limit ?? 25, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = supabase
      .from('platform_modules')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: true })
      .range(offset, offset + limit - 1);

    if (options?.domain) {
      query = query.eq('domain', options.domain);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    const items = data || [];
    const total = count ?? items.length;
    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total
    };
  },

  async listFeatures(
    moduleId?: string,
    options?: { limit?: number; offset?: number }
  ): Promise<PlatformFeature[]> {
    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = supabase
      .from('platform_features')
      .select('*')
      .order('priority', { ascending: false })
      .range(offset, offset + limit - 1);

    if (moduleId) {
      query = query.eq('module_id', moduleId);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data || [];
  },

  async listFeaturesPaginated(options?: {
    moduleId?: string;
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResult<PlatformFeature>> {
    const limit = Math.min(Math.max(options?.limit ?? 25, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = supabase
      .from('platform_features')
      .select('*', { count: 'exact' })
      .order('priority', { ascending: false })
      .range(offset, offset + limit - 1);

    if (options?.moduleId) {
      query = query.eq('module_id', options.moduleId);
    }

    const { data, count, error } = await query;
    if (error) throw error;

    const items = data || [];
    const total = count ?? items.length;
    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total
    };
  },

  async listDependencies(
    featureId?: string,
    options?: { limit?: number; offset?: number }
  ): Promise<PlatformFeatureDependency[]> {
    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 200);
    const offset = Math.max(options?.offset ?? 0, 0);

    let query = supabase
      .from('platform_feature_dependencies')
      .select('*')
      .range(offset, offset + limit - 1);

    if (featureId) {
      query = query.eq('feature_id', featureId);
    }

    const { data, error } = await query;

    if (error) throw error;

    return data || [];
  },

  async countCatalog(): Promise<RegistryCounts> {
    const [modRes, featRes, depRes] = await Promise.all([
      supabase.from('platform_modules').select('*', { count: 'exact', head: true }),
      supabase.from('platform_features').select('*', { count: 'exact', head: true }),
      supabase.from('platform_feature_dependencies').select('*', { count: 'exact', head: true })
    ]);

    if (modRes.error) throw modRes.error;
    if (featRes.error) throw featRes.error;
    if (depRes.error) throw depRes.error;

    return {
      modules: modRes.count ?? 0,
      features: featRes.count ?? 0,
      dependencies: depRes.count ?? 0
    };
  },

  async createModule(
    moduleData: Omit<PlatformModule, 'id' | 'created_at' | 'updated_at'>
  ) {
    const { data, error } = await supabase
      .from('platform_modules')
      .insert(moduleData)
      .select()
      .single();

    if (error) throw error;

    return data;
  },

  async createFeature(
    featureData: Omit<PlatformFeature, 'id' | 'created_at' | 'updated_at'>
  ) {
    const { data, error } = await supabase
      .from('platform_features')
      .insert(featureData)
      .select()
      .single();

    if (error) throw error;

    return data;
  },

  async upsertModulesBatch(
    modules: Omit<PlatformModule, 'id' | 'created_at' | 'updated_at'>[],
    batchSize = 50
  ): Promise<PlatformModule[]> {
    const safeSize = Math.min(Math.max(batchSize, 1), 100);
    const results: PlatformModule[] = [];

    for (let i = 0; i < modules.length; i += safeSize) {
      const chunk = modules.slice(i, i + safeSize);
      const { data, error } = await supabase
        .from('platform_modules')
        .upsert(chunk, { onConflict: 'module_key' })
        .select();

      if (error) throw error;
      if (data) results.push(...data);
    }

    return results;
  },

  async upsertFeaturesBatch(
    features: Omit<PlatformFeature, 'id' | 'created_at' | 'updated_at'>[],
    batchSize = 50
  ): Promise<PlatformFeature[]> {
    const safeSize = Math.min(Math.max(batchSize, 1), 100);
    const results: PlatformFeature[] = [];

    for (let i = 0; i < features.length; i += safeSize) {
      const chunk = features.slice(i, i + safeSize);
      const { data, error } = await supabase
        .from('platform_features')
        .upsert(chunk, { onConflict: 'feature_key' })
        .select();

      if (error) throw error;
      if (data) results.push(...data);
    }

    return results;
  },

  async updateModuleStatus(
    id: string,
    status: RegistryStatus
  ) {
    const { data, error } = await supabase
      .from('platform_modules')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return data;
  },

  async updateFeatureStatus(
    id: string,
    status: RegistryStatus
  ) {
    const { data, error } = await supabase
      .from('platform_features')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return data;
  },

  async addDependency(
    featureId: string,
    dependsOnFeatureId: string,
    dependencyType: 'required' | 'optional' | 'related' = 'required'
  ) {
    const { data, error } = await supabase
      .from('platform_feature_dependencies')
      .insert({
        feature_id: featureId,
        depends_on_feature_id: dependsOnFeatureId,
        dependency_type: dependencyType
      })
      .select()
      .single();

    if (error) throw error;

    return data;
  }
};
