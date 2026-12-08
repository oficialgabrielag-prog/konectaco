import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  ECOSYSTEM_30_DOMAINS,
  getEcosystemDomain,
  type EcosystemDomainKey,
  type EcosystemDomainSpec
} from '../ecosystem';
import {
  DOMAIN_PRIORITY_WEIGHTS,
  resolveModuleCandidateAtCursor
} from '../../../scripts/expansion/catalogBlueprints';
import {
  syncDomainTypeScriptConfigs,
  writeCandidatePackage
} from '../../../scripts/expansion/codeSynthesizer';
import {
  syncManifestsToSupabase,
  type ManifestSyncItem
} from '../../../scripts/expansion/supabaseSync';
import {
  TARGET_TOTAL_FEATURES,
  TARGET_TOTAL_FILES,
  type AuditReport,
  type EngineCheckpointState,
  type PlannedModuleCandidate,
  type VerificationReport
} from '../../../scripts/expansion/types';
import { verifyPackageDirs } from '../../../scripts/expansion/verifier';

export interface DomainRoadmapStatus {
  domainKey: EcosystemDomainKey;
  label: string;
  weight: number;
  packageDir: string;
  implementedPackages: number;
  implementedFeatures: number;
  totalPhysicalFiles: number;
  missingFeaturesEstimated: number;
  completionRatePercent: number;
}

export interface RoadmapAuditSummary {
  timestamp: string;
  totalPhysicalFiles: number;
  targetFiles: number;
  percentFilesGoal: number;
  implementedFeatures: number;
  targetFeatures: number;
  percentFeaturesGoal: number;
  packagesCount: number;
  domainRoadmaps: Record<EcosystemDomainKey, DomainRoadmapStatus>;
  emptyFiles: string[];
  duplicateModuleKeys: string[];
  duplicateFeatureKeys: string[];
  priorityRankedDomains: EcosystemDomainKey[];
}

export interface ScheduledBatchPlan {
  batchId: string;
  batchNumber: number;
  plannedAt: string;
  candidates: PlannedModuleCandidate[];
  affectedDomains: EcosystemDomainKey[];
  estimatedFilesToCreate: number;
  estimatedFeaturesToRegister: number;
  cursorStart: number;
  cursorEnd: number;
}

export interface AutonomousEngineConfig {
  rootDir?: string;
  modulesPerBatch?: number;
  maxBatches?: number;
  maxSeconds?: number;
  minFreeMemMb?: number;
  syncSupabase?: boolean;
}

export interface BatchExecutionResult {
  success: boolean;
  batchId: string;
  createdFilesCount: number;
  createdModulesCount: number;
  registeredFeaturesCount: number;
  verification: VerificationReport;
  checkpointFile: string;
  errors: string[];
  durationMs: number;
  engineState: EngineCheckpointState;
}

const ROOT_DIR = process.cwd();
const PACKAGES_DIR = path.join(ROOT_DIR, 'packages');
const CHECKPOINTS_DIR = path.join(ROOT_DIR, 'checkpoints');
const ENGINE_STATE_FILE = path.join(CHECKPOINTS_DIR, 'expansion-state.json');
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', '.aistudio', '.cache', 'tmp']);

function walkFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    if (entry.name.endsWith('.tmp') || entry.name.endsWith('.bak')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (entry.isFile()) {
      acc.push(full);
    }
  }
  return acc;
}

function findManifestFiles(dir: string): string[] {
  return walkFiles(dir).filter((f) => path.basename(f) === 'module.manifest.json');
}

export function readEngineCheckpointState(): EngineCheckpointState | null {
  if (!fs.existsSync(ENGINE_STATE_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(ENGINE_STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
}

export function writeEngineCheckpointState(state: EngineCheckpointState): void {
  fs.mkdirSync(CHECKPOINTS_DIR, { recursive: true });
  fs.writeFileSync(ENGINE_STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

/**
 * 1. AUDIT LOGIC:
 * Audits existing files, packages, manifests and compares against the 30-domain roadmap.
 */
export function auditPlatformExpansion(): RoadmapAuditSummary {
  const allFiles = walkFiles(ROOT_DIR);
  const relFiles = allFiles.map((f) => path.relative(ROOT_DIR, f));

  const emptyFiles = relFiles.filter((rel) => {
    try {
      const stat = fs.statSync(path.join(ROOT_DIR, rel));
      return stat.size === 0;
    } catch {
      return false;
    }
  });

  const manifests = findManifestFiles(PACKAGES_DIR);
  const seenModules = new Set<string>();
  const seenFeatures = new Set<string>();
  const duplicateModuleKeys: string[] = [];
  const duplicateFeatureKeys: string[] = [];

  const domainCounters: Record<
    string,
    { packages: number; features: number; files: number }
  > = {};

  for (const domain of ECOSYSTEM_30_DOMAINS) {
    domainCounters[domain.key] = { packages: 0, features: 0, files: 0 };
  }

  for (const rel of relFiles) {
    if (rel.startsWith('packages/')) {
      const parts = rel.split('/');
      const domainKey = parts[1];
      if (domainCounters[domainKey]) {
        domainCounters[domainKey].files++;
      }
    }
  }

  let totalFeatures = 0;
  for (const manifestPath of manifests) {
    try {
      const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const domain = String(raw.domain || 'other');
      if (!domainCounters[domain]) {
        domainCounters[domain] = { packages: 0, features: 0, files: 0 };
      }
      domainCounters[domain].packages++;

      const modKey = String(raw.module_key || '').toLowerCase();
      if (modKey) {
        if (seenModules.has(modKey)) duplicateModuleKeys.push(modKey);
        seenModules.add(modKey);
      }

      const feats = Array.isArray(raw.features) ? raw.features : [];
      for (const feat of feats) {
        totalFeatures++;
        domainCounters[domain].features++;
        const fKey = String(feat.feature_key || '').toLowerCase();
        if (fKey) {
          if (seenFeatures.has(fKey)) duplicateFeatureKeys.push(fKey);
          seenFeatures.add(fKey);
        }
      }
    } catch {
      // Ignore corrupted temporary read
    }
  }

  const domainRoadmaps = {} as Record<EcosystemDomainKey, DomainRoadmapStatus>;
  for (const domainSpec of ECOSYSTEM_30_DOMAINS) {
    const key = domainSpec.key;
    const stats = domainCounters[key] || { packages: 0, features: 0, files: 0 };
    const weight = DOMAIN_PRIORITY_WEIGHTS[key] ?? 50;
    // Target feature allotment proportionally weighted
    const targetDomainFeatures = Math.round((weight / 2500) * TARGET_TOTAL_FEATURES);
    const missingEstimated = Math.max(0, targetDomainFeatures - stats.features);
    const completionRate = targetDomainFeatures > 0
      ? Number(((stats.features / targetDomainFeatures) * 100).toFixed(2))
      : 0;

    domainRoadmaps[key] = {
      domainKey: key,
      label: domainSpec.label,
      weight,
      packageDir: domainSpec.packageDir,
      implementedPackages: stats.packages,
      implementedFeatures: stats.features,
      totalPhysicalFiles: stats.files,
      missingFeaturesEstimated: missingEstimated,
      completionRatePercent: completionRate
    };
  }

  const priorityRankedDomains = [...ECOSYSTEM_30_DOMAINS]
    .sort((a, b) => {
      const weightA = DOMAIN_PRIORITY_WEIGHTS[a.key] ?? 50;
      const weightB = DOMAIN_PRIORITY_WEIGHTS[b.key] ?? 50;
      return weightB - weightA;
    })
    .map((d) => d.key);

  return {
    timestamp: new Date().toISOString(),
    totalPhysicalFiles: relFiles.length,
    targetFiles: TARGET_TOTAL_FILES,
    percentFilesGoal: Number(((relFiles.length / TARGET_TOTAL_FILES) * 100).toFixed(4)),
    implementedFeatures: totalFeatures,
    targetFeatures: TARGET_TOTAL_FEATURES,
    percentFeaturesGoal: Number(((totalFeatures / TARGET_TOTAL_FEATURES) * 100).toFixed(4)),
    packagesCount: manifests.length,
    domainRoadmaps,
    emptyFiles,
    duplicateModuleKeys,
    duplicateFeatureKeys,
    priorityRankedDomains
  };
}

/**
 * 2. SCHEDULING LOGIC:
 * Iterates through the roadmap based on priority weighting, resolving the next
 * batch of missing features and preparing candidate modules.
 */
export function scheduleRoadmapBatch(options?: {
  modulesPerBatch?: number;
  cursorStart?: number;
}): ScheduledBatchPlan {
  const batchSize = Math.max(1, Math.min(200, options?.modulesPerBatch ?? 20));
  const prevState = readEngineCheckpointState();
  const startCursor = options?.cursorStart ?? (prevState?.cursorIndex ?? 0);
  const nextBatchNumber = (prevState?.batchNumber ?? 0) + 1;
  const batchId = `auto-${String(nextBatchNumber).padStart(4, '0')}`;

  const manifests = findManifestFiles(PACKAGES_DIR);
  const existingModKeys = new Set<string>();
  const existingFeatKeys = new Set<string>();

  for (const manifestPath of manifests) {
    try {
      const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (raw.module_key) existingModKeys.add(String(raw.module_key).toLowerCase());
      for (const f of raw.features || []) {
        if (f.feature_key) existingFeatKeys.add(String(f.feature_key).toLowerCase());
      }
    } catch {
      // Skip invalid manifest
    }
  }

  const selectedCandidates: PlannedModuleCandidate[] = [];
  const affectedDomains = new Set<EcosystemDomainKey>();
  let cursor = startCursor;
  let safetySpin = 0;
  const maxSpins = batchSize * 50;

  while (selectedCandidates.length < batchSize && safetySpin < maxSpins) {
    safetySpin++;
    const candidate = resolveModuleCandidateAtCursor(cursor);
    cursor++;

    const modKeyLower = candidate.module_key.toLowerCase();
    const featALower = `${candidate.module_key}.core_engine`.toLowerCase();
    const featBLower = `${candidate.module_key}.batch_audit`.toLowerCase();

    if (
      existingModKeys.has(modKeyLower) ||
      existingFeatKeys.has(featALower) ||
      existingFeatKeys.has(featBLower)
    ) {
      continue;
    }

    existingModKeys.add(modKeyLower);
    existingFeatKeys.add(featALower);
    existingFeatKeys.add(featBLower);

    selectedCandidates.push(candidate);
    affectedDomains.add(candidate.domain);
  }

  // Estimated 8 physical files per candidate module package
  const estimatedFiles = selectedCandidates.length * 8;
  const estimatedFeatures = selectedCandidates.length * 2;

  return {
    batchId,
    batchNumber: nextBatchNumber,
    plannedAt: new Date().toISOString(),
    candidates: selectedCandidates,
    affectedDomains: Array.from(affectedDomains),
    estimatedFilesToCreate: estimatedFiles,
    estimatedFeaturesToRegister: estimatedFeatures,
    cursorStart: startCursor,
    cursorEnd: cursor
  };
}

/**
 * 3. AUTOMATED CODE GENERATION & EXECUTION TRIGGER:
 * Triggers the automated generation of physical files for the scheduled plan,
 * performs validation, registers catalog features, and creates checkpoints.
 */
export async function executeAutomatedExpansionBatch(
  plan: ScheduledBatchPlan,
  config?: AutonomousEngineConfig
): Promise<BatchExecutionResult> {
  const startMs = Date.now();
  const rootDir = config?.rootDir || ROOT_DIR;
  const syncSupabase = Boolean(
    config?.syncSupabase || process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const createdPkgDirs: string[] = [];
  const createdManifests: ManifestSyncItem[] = [];
  let createdFilesCount = 0;

  for (const candidate of plan.candidates) {
    const written = writeCandidatePackage(rootDir, candidate);
    if (!written.skipped) {
      createdPkgDirs.push(written.packageDir);
      createdManifests.push(written.manifest as unknown as ManifestSyncItem);
      createdFilesCount += written.createdFiles.length;
    }
  }

  const updatedConfigs = syncDomainTypeScriptConfigs(rootDir);
  createdFilesCount += updatedConfigs.length;

  const affectedTsConfigs = plan.affectedDomains
    .map((d) => path.posix.join('packages', d, 'tsconfig.json'))
    .filter((rel) => fs.existsSync(path.join(rootDir, rel)));

  // Isolated verification: TypeScript check + test execution + security scan
  const verification: VerificationReport = verifyPackageDirs(
    rootDir,
    createdPkgDirs,
    'batch',
    affectedTsConfigs
  );

  const postAudit = auditPlatformExpansion();
  const errors: string[] = [
    ...postAudit.emptyFiles.map((f) => `Ficheiro vazio: ${f}`),
    ...postAudit.duplicateModuleKeys.map((k) => `module_key duplicado: ${k}`),
    ...postAudit.duplicateFeatureKeys.map((k) => `feature_key duplicado: ${k}`),
    ...verification.typecheckErrors,
    ...verification.securityViolations
  ];

  if (verification.failedTestFiles > 0) {
    errors.push(
      `${verification.failedTestFiles} ficheiros de teste falharam no lote ${plan.batchId}.`
    );
  }

  const prevState = readEngineCheckpointState();
  const totalNewFiles = (prevState?.totalNewFilesByEngine ?? 0) + createdFilesCount;
  const cumulativeTests = (prevState?.testsPassed ?? 0) + verification.passedAssertions;

  const supabaseSync = await syncManifestsToSupabase(createdManifests, syncSupabase);
  const success = errors.length === 0;

  const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMemMb = Math.round(os.freemem() / (1024 * 1024));

  const engineState: EngineCheckpointState = {
    version: '2.0.0',
    batchNumber: plan.batchNumber,
    batchId: plan.batchId,
    cursorIndex: plan.cursorEnd,
    status: success ? 'running' : 'failed',
    stopReason: success ? undefined : 'Falha na validação do lote',
    startedAt: prevState?.startedAt || plan.plannedAt,
    updatedAt: new Date().toISOString(),
    totalFiles: postAudit.totalPhysicalFiles,
    targetFiles: TARGET_TOTAL_FILES,
    percentFilesGoal: postAudit.percentFilesGoal,
    newFilesCreatedLastBatch: createdFilesCount,
    totalNewFilesByEngine: totalNewFiles,
    implementedFeatures: postAudit.implementedFeatures,
    testedFeatures: postAudit.implementedFeatures,
    targetFeatures: TARGET_TOTAL_FEATURES,
    percentFeaturesGoal: postAudit.percentFeaturesGoal,
    packagesCompleted: postAudit.packagesCount,
    testsPassed: cumulativeTests,
    testsFailed: verification.failedTestFiles,
    errors,
    currentCheckpointFile: `checkpoints/checkpoint-${plan.batchId}.json`,
    supabaseSync,
    resourceSnapshot: {
      freeMemMb,
      totalMemMb,
      loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
      batchDurationMs: Date.now() - startMs
    }
  };

  fs.mkdirSync(CHECKPOINTS_DIR, { recursive: true });
  const cpPath = path.join(CHECKPOINTS_DIR, `checkpoint-${plan.batchId}.json`);
  fs.writeFileSync(
    cpPath,
    JSON.stringify(
      {
        plan,
        verification,
        engineState,
        audit: postAudit
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  const latestCpPath = path.join(CHECKPOINTS_DIR, 'latest-checkpoint.json');
  fs.writeFileSync(
    latestCpPath,
    JSON.stringify(
      {
        timestamp: engineState.updatedAt,
        audit: postAudit,
        verification,
        engine: engineState
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  writeEngineCheckpointState(engineState);

  return {
    success,
    batchId: plan.batchId,
    createdFilesCount,
    createdModulesCount: createdPkgDirs.length,
    registeredFeaturesCount: createdManifests.length * 2,
    verification,
    checkpointFile: path.relative(rootDir, cpPath),
    errors,
    durationMs: Date.now() - startMs,
    engineState
  };
}

/**
 * 4. AUTONOMOUS EXPANSION ENGINE INTERFACE:
 * Unified facade providing audit, scheduling, execution and resume workflows.
 */
export const autonomousExpansionEngine = {
  audit(): RoadmapAuditSummary {
    return auditPlatformExpansion();
  },

  planNextBatch(options?: {
    modulesPerBatch?: number;
    cursorStart?: number;
  }): ScheduledBatchPlan {
    return scheduleRoadmapBatch(options);
  },

  async executeNextBatch(options?: {
    modulesPerBatch?: number;
    syncSupabase?: boolean;
  }): Promise<BatchExecutionResult> {
    const plan = scheduleRoadmapBatch({ modulesPerBatch: options?.modulesPerBatch });
    return executeAutomatedExpansionBatch(plan, { syncSupabase: options?.syncSupabase });
  },

  getStatus(): {
    state: EngineCheckpointState | null;
    audit: RoadmapAuditSummary;
  } {
    return {
      state: readEngineCheckpointState(),
      audit: auditPlatformExpansion()
    };
  }
};
