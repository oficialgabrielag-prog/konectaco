import React, { useEffect, useState } from 'react';
import {
  Blocks,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import {
  platformRegistry,
  type PaginatedResult,
  type PlatformDomain,
  type PlatformFeature,
  type PlatformFeatureDependency,
  type PlatformModule,
  type RegistryCounts,
  type RegistryStatus
} from '../../../lib/platformRegistry';
import { KONECTA_DOMAINS } from '../../catalog';
import { ECOSYSTEM_30_DOMAINS } from '../../ecosystem';
import { registryService } from '../../infrastructure/registryService';
import { useToast } from '../../../context/UIContext';

const STATUS_OPTIONS: RegistryStatus[] = [
  'planned',
  'development',
  'testing',
  'active',
  'paused',
  'deprecated'
];

const STATUS_BADGE: Record<RegistryStatus, string> = {
  planned: 'bg-slate-100 text-slate-700 border-slate-200',
  development: 'bg-blue-50 text-blue-700 border-blue-200',
  testing: 'bg-amber-50 text-amber-800 border-amber-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-orange-50 text-orange-700 border-orange-200',
  deprecated: 'bg-red-50 text-red-700 border-red-200'
};

const PAGE_SIZE = 20;

export const PlatformRegistryPanel: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<PlatformModule[]>([]);
  const [features, setFeatures] = useState<PlatformFeature[]>([]);
  const [dependencies, setDependencies] = useState<PlatformFeatureDependency[]>([]);
  const [counts, setCounts] = useState<RegistryCounts>({ modules: 0, features: 0, dependencies: 0 });
  const [modulesPage, setModulesPage] = useState<PaginatedResult<PlatformModule> | null>(null);
  const [featuresPage, setFeaturesPage] = useState<PaginatedResult<PlatformFeature> | null>(null);
  const [moduleOffset, setModuleOffset] = useState(0);
  const [featureOffset, setFeatureOffset] = useState(0);
  const [selectedDomain, setSelectedDomain] = useState<PlatformDomain | 'all'>('all');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Module state
  const [modKey, setModKey] = useState('');
  const [modName, setModName] = useState('');
  const [modDomain, setModDomain] = useState<PlatformDomain>('infrastructure');
  const [modDesc, setModDesc] = useState('');
  const [modVersion, setModVersion] = useState('1.0.0');
  const [savingModule, setSavingModule] = useState(false);

  // Create Feature state
  const [featModuleId, setFeatModuleId] = useState('');
  const [featKey, setFeatKey] = useState('');
  const [featName, setFeatName] = useState('');
  const [featDesc, setFeatDesc] = useState('');
  const [featPriority, setFeatPriority] = useState('50');
  const [featCriteria, setFeatCriteria] = useState('');
  const [savingFeature, setSavingFeature] = useState(false);

  // Dependency linking state
  const [depFeatureId, setDepFeatureId] = useState('');
  const [depTargetId, setDepTargetId] = useState('');
  const [depType, setDepType] = useState<'required' | 'optional' | 'related'>('required');
  const [savingDep, setSavingDep] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadSnapshot = async (
    nextModOffset = moduleOffset,
    nextFeatOffset = featureOffset,
    nextDomain = selectedDomain,
    nextModuleId = selectedModuleId
  ) => {
    setLoading(true);
    setErrorMsg(null);
    const snap = await registryService.fetchSnapshot({
      moduleLimit: PAGE_SIZE,
      moduleOffset: nextModOffset,
      featureLimit: PAGE_SIZE,
      featureOffset: nextFeatOffset,
      domain: nextDomain === 'all' ? undefined : nextDomain,
      moduleId: nextModuleId || undefined
    });
    if (!snap.compatible) {
      setErrorMsg(snap.errorMessage || 'Erro ao carregar catálogo Supabase.');
    }
    setModules(snap.modules);
    setFeatures(snap.features);
    setDependencies(snap.dependencies);
    setCounts(snap.counts);
    setModulesPage(snap.modulesPage);
    setFeaturesPage(snap.featuresPage);
    if (!featModuleId && snap.modules.length > 0) {
      setFeatModuleId(snap.modules[0].id);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadSnapshot(moduleOffset, featureOffset, selectedDomain, selectedModuleId);
  }, [moduleOffset, featureOffset, selectedDomain, selectedModuleId]);

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingModule(true);
    try {
      await registryService.registerModuleValidated(
        {
          module_key: modKey,
          name: modName,
          domain: modDomain,
          description: modDesc,
          version: modVersion,
          status: 'development'
        },
        modules
      );
      showToast('Módulo registado no catálogo Supabase.', 'success');
      setModKey('');
      setModName('');
      setModDesc('');
      await loadSnapshot();
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível criar o módulo.', 'error');
    } finally {
      setSavingModule(false);
    }
  };

  const handleCreateFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFeature(true);
    try {
      const criteriaList = featCriteria
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      await registryService.registerFeatureValidated({
        module_id: featModuleId,
        feature_key: featKey,
        name: featName,
        description: featDesc,
        priority: Number(featPriority) || 50,
        status: 'planned',
        acceptance_criteria: criteriaList
      });
      showToast('Funcionalidade registada no catálogo.', 'success');
      setFeatKey('');
      setFeatName('');
      setFeatDesc('');
      setFeatCriteria('');
      await loadSnapshot();
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível criar a funcionalidade.', 'error');
    } finally {
      setSavingFeature(false);
    }
  };

  const handleStatusChange = async (
    kind: 'module' | 'feature',
    id: string,
    status: RegistryStatus
  ) => {
    try {
      if (kind === 'module') {
        await platformRegistry.updateModuleStatus(id, status);
      } else {
        await platformRegistry.updateFeatureStatus(id, status);
      }
      showToast('Estado atualizado no Supabase.', 'success');
      await loadSnapshot();
    } catch (err: any) {
      showToast(err?.message || 'Sem permissão ou falha ao atualizar estado.', 'error');
    }
  };

  const handleAddDependency = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDep(true);
    try {
      await registryService.linkFeatureDependency(depFeatureId, depTargetId, depType);
      showToast('Dependência entre funcionalidades registada.', 'success');
      setDepFeatureId('');
      setDepTargetId('');
      await loadSnapshot();
    } catch (err: any) {
      showToast(err?.message || 'Falha ao adicionar dependência.', 'error');
    } finally {
      setSavingDep(false);
    }
  };

  const handleSeedBaseline = async () => {
    setSeeding(true);
    try {
      const res = await registryService.seedMissingBaselineModules();
      showToast(
        `Sincronização concluída: ${res.created.length} módulos adicionados, ${res.skipped} já existiam.`,
        'success'
      );
      await loadSnapshot();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao sincronizar módulos base (verifique RLS de admin).', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Blocks size={18} className="text-konecta-gold" />
              <h3 className="text-lg font-bold text-konecta-navy">
                Catálogo Modular & Expansão KONECTA
              </h3>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Consultas paginadas sobre `platform_modules`, `platform_features` e `platform_feature_dependencies` no Supabase.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSeedBaseline}
              disabled={seeding || loading}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {seeding ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              Sincronizar Módulos Base
            </button>
            <button
              type="button"
              onClick={() => loadSnapshot()}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gray-50 text-konecta-navy border border-gray-200 hover:bg-gray-100 flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Atualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {errorMsg}
          </div>
        )}

        {/* Real counts from Supabase */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <span className="text-[10px] font-bold uppercase text-gray-400">Domínios Ecossistema</span>
            <p className="text-2xl font-black text-konecta-navy mt-1">{ECOSYSTEM_30_DOMAINS.length}</p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <span className="text-[10px] font-bold uppercase text-gray-400">Módulos no Supabase</span>
            <p className="text-2xl font-black text-konecta-navy mt-1">{counts.modules}</p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <span className="text-[10px] font-bold uppercase text-gray-400">Funcionalidades</span>
            <p className="text-2xl font-black text-konecta-navy mt-1">{counts.features}</p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100">
            <span className="text-[10px] font-bold uppercase text-gray-400">Dependências</span>
            <p className="text-2xl font-black text-konecta-navy mt-1">{counts.dependencies}</p>
          </div>
        </div>

        {/* Forms Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateModule} className="p-5 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-konecta-navy uppercase tracking-wider">
              <Layers size={14} className="text-konecta-gold" />
              Registar Novo Módulo
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={modKey}
                onChange={(e) => setModKey(e.target.value)}
                placeholder="module_key (ex: social.polls)"
                className="input-konecta text-xs"
              />
              <input
                type="text"
                required
                value={modName}
                onChange={(e) => setModName(e.target.value)}
                placeholder="Nome do módulo"
                className="input-konecta text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={modDomain}
                onChange={(e) => setModDomain(e.target.value as PlatformDomain)}
                className="input-konecta text-xs"
              >
                {KONECTA_DOMAINS.map((d) => (
                  <option key={d.domain} value={d.domain}>
                    {d.label} ({d.domain})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={modVersion}
                onChange={(e) => setModVersion(e.target.value)}
                placeholder="Versão SemVer (ex: 1.0.0)"
                className="input-konecta text-xs"
              />
            </div>
            <input
              type="text"
              value={modDesc}
              onChange={(e) => setModDesc(e.target.value)}
              placeholder="Descrição objetiva do módulo"
              className="input-konecta w-full text-xs"
            />
            <button
              type="submit"
              disabled={savingModule}
              className="btn-primary px-4 py-2 text-xs font-bold flex items-center gap-1.5"
            >
              {savingModule ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Adicionar Módulo
            </button>
          </form>

          <form onSubmit={handleCreateFeature} className="p-5 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-konecta-navy uppercase tracking-wider">
              <ShieldCheck size={14} className="text-konecta-gold" />
              Registar Funcionalidade
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={featModuleId}
                onChange={(e) => setFeatModuleId(e.target.value)}
                className="input-konecta text-xs"
              >
                <option value="">Selecionar módulo...</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.module_key})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                max={100}
                value={featPriority}
                onChange={(e) => setFeatPriority(e.target.value)}
                placeholder="Prioridade (0-100)"
                className="input-konecta text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={featKey}
                onChange={(e) => setFeatKey(e.target.value)}
                placeholder="feature_key (ex: feed.cursor_paging)"
                className="input-konecta text-xs"
              />
              <input
                type="text"
                required
                value={featName}
                onChange={(e) => setFeatName(e.target.value)}
                placeholder="Nome da funcionalidade"
                className="input-konecta text-xs"
              />
            </div>
            <input
              type="text"
              value={featDesc}
              onChange={(e) => setFeatDesc(e.target.value)}
              placeholder="Descrição técnica"
              className="input-konecta w-full text-xs"
            />
            <textarea
              rows={2}
              value={featCriteria}
              onChange={(e) => setFeatCriteria(e.target.value)}
              placeholder="Critérios de aceitação (um por linha)"
              className="input-konecta w-full text-xs resize-none"
            />
            <button
              type="submit"
              disabled={savingFeature || modules.length === 0}
              className="btn-gold px-4 py-2 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              {savingFeature ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Adicionar Funcionalidade
            </button>
          </form>
        </div>

        {/* Modules List + Pagination */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-konecta-navy">
              Módulos Registados ({modulesPage?.total ?? modules.length})
            </h4>
            <div className="flex items-center gap-2">
              <select
                value={selectedDomain}
                onChange={(e) => {
                  setModuleOffset(0);
                  setSelectedDomain(e.target.value as PlatformDomain | 'all');
                }}
                className="input-konecta text-xs"
              >
                <option value="all">Todos os domínios</option>
                {KONECTA_DOMAINS.map((d) => (
                  <option key={d.domain} value={d.domain}>
                    {d.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={moduleOffset === 0}
                onClick={() => setModuleOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"
                title="Página anterior"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                type="button"
                disabled={!modulesPage?.hasMore}
                onClick={() => setModuleOffset((prev) => prev + PAGE_SIZE)}
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"
                title="Próxima página"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {modules.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-gray-200 text-center text-xs text-gray-500">
              Nenhum módulo registado ainda nesta página. Use &quot;Sincronizar Módulos Base&quot; ou adicione um novo módulo acima.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {modules.map((mod) => (
                <div
                  key={mod.id}
                  className="p-4 rounded-2xl border border-gray-200 bg-white flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono text-gray-400">{mod.module_key}</span>
                      <h5 className="text-sm font-bold text-konecta-navy">{mod.name}</h5>
                      {mod.description && (
                        <p className="text-xs text-gray-500 mt-0.5">{mod.description}</p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        STATUS_BADGE[mod.status] || STATUS_BADGE.planned
                      }`}
                    >
                      {mod.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-[11px]">
                    <span className="text-gray-500 font-semibold">
                      {mod.domain} · v{mod.version}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFeatureOffset(0);
                          setSelectedModuleId((prev) => (prev === mod.id ? '' : mod.id));
                        }}
                        className="text-konecta-navy hover:text-konecta-gold font-bold"
                      >
                        {selectedModuleId === mod.id ? 'Ver todas' : 'Filtrar features'}
                      </button>
                      <select
                        value={mod.status}
                        onChange={(e) =>
                          handleStatusChange('module', mod.id, e.target.value as RegistryStatus)
                        }
                        className="border border-gray-200 rounded-lg px-2 py-1 text-[11px]"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Features & Dependencies */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-konecta-navy">
                Funcionalidades ({featuresPage?.total ?? features.length})
              </h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={featureOffset === 0}
                  onClick={() => setFeatureOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={!featuresPage?.hasMore}
                  onClick={() => setFeatureOffset((prev) => prev + PAGE_SIZE)}
                  className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
            {features.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-gray-200 text-center text-xs text-gray-500">
                Nenhuma funcionalidade registada para o filtro atual.
              </div>
            ) : (
              <div className="space-y-2.5">
                {features.map((feat) => (
                  <div
                    key={feat.id}
                    className="p-4 rounded-2xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono text-gray-400">{feat.feature_key}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                          P{feat.priority}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-konecta-navy">{feat.name}</p>
                      {feat.description && (
                        <p className="text-[11px] text-gray-500">{feat.description}</p>
                      )}
                    </div>
                    <select
                      value={feat.status}
                      onChange={(e) =>
                        handleStatusChange('feature', feat.id, e.target.value as RegistryStatus)
                      }
                      className="border border-gray-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold shrink-0"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAddDependency} className="p-5 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-3 h-fit">
            <div className="flex items-center gap-2 text-xs font-black text-konecta-navy uppercase tracking-wider">
              <GitBranch size={14} className="text-konecta-gold" />
              Dependências entre Features
            </div>
            <select
              required
              value={depFeatureId}
              onChange={(e) => setDepFeatureId(e.target.value)}
              className="input-konecta w-full text-xs"
            >
              <option value="">Funcionalidade origem...</option>
              {features.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.feature_key} — {f.name}
                </option>
              ))}
            </select>
            <select
              required
              value={depTargetId}
              onChange={(e) => setDepTargetId(e.target.value)}
              className="input-konecta w-full text-xs"
            >
              <option value="">Depende de...</option>
              {features.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.feature_key} — {f.name}
                </option>
              ))}
            </select>
            <select
              value={depType}
              onChange={(e) => setDepType(e.target.value as 'required' | 'optional' | 'related')}
              className="input-konecta w-full text-xs"
            >
              <option value="required">required (obrigatória)</option>
              <option value="optional">optional (opcional)</option>
              <option value="related">related (relacionada)</option>
            </select>
            <button
              type="submit"
              disabled={savingDep || features.length < 2}
              className="btn-primary w-full py-2 text-xs font-bold disabled:opacity-50"
            >
              {savingDep ? 'A registar...' : 'Vincular Dependência'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};
