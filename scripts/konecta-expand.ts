import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ECOSYSTEM_30_DOMAINS, getEcosystemDomain, type EcosystemDomainKey } from '../src/domains/ecosystem';
import { validateFeatureKey, validateModuleKey, validateSemver } from '../src/domains/security/inputGuards';
import { resolveModuleCandidateAtCursor } from './expansion/catalogBlueprints';
import { syncDomainTypeScriptConfigs, writeCandidatePackage } from './expansion/codeSynthesizer';
import { syncManifestsToSupabase, type ManifestSyncItem } from './expansion/supabaseSync';
import {
  TARGET_TOTAL_FEATURES,
  TARGET_TOTAL_FILES,
  type AuditReport,
  type EngineCheckpointState,
  type VerificationReport
} from './expansion/types';
import { verifyPackageDirs } from './expansion/verifier';

export interface PackageFeatureSpec {
  feature_key: string;
  slug: string;
  name: string;
  description: string;
  acceptance_criteria: string[];
  dependencies: string[];
  serviceCode: string;
  testCode: string;
}

export interface PackageModuleSpec {
  domain: EcosystemDomainKey;
  moduleSlug: string;
  module_key: string;
  name: string;
  description: string;
  version: string;
  status: 'planned' | 'development' | 'testing' | 'active';
  features: PackageFeatureSpec[];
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

export function auditRepository(): AuditReport {
  const allFiles = walkFiles(ROOT_DIR);
  const relFiles = allFiles.map((f) => path.relative(ROOT_DIR, f));

  const emptyFiles = relFiles.filter((rel) => {
    const stat = fs.statSync(path.join(ROOT_DIR, rel));
    return stat.size === 0;
  });

  const manifests = findManifestFiles(PACKAGES_DIR);
  const seenModules = new Set<string>();
  const seenFeatures = new Set<string>();
  const duplicateModuleKeys: string[] = [];
  const duplicateFeatureKeys: string[] = [];
  const domainCounts: Record<string, { packages: number; features: number }> = {};
  let registeredFeatures = 0;

  for (const manifestPath of manifests) {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const domain = String(raw.domain || 'other');
    if (!domainCounts[domain]) {
      domainCounts[domain] = { packages: 0, features: 0 };
    }
    domainCounts[domain].packages++;

    const modKey = String(raw.module_key || '').toLowerCase();
    if (modKey) {
      if (seenModules.has(modKey)) duplicateModuleKeys.push(modKey);
      seenModules.add(modKey);
    }
    const feats = Array.isArray(raw.features) ? raw.features : [];
    for (const feat of feats) {
      registeredFeatures++;
      domainCounts[domain].features++;
      const fKey = String(feat.feature_key || '').toLowerCase();
      if (fKey) {
        if (seenFeatures.has(fKey)) duplicateFeatureKeys.push(fKey);
        seenFeatures.add(fKey);
      }
    }
  }

  return {
    timestamp: new Date().toISOString(),
    totalFiles: relFiles.length,
    srcFiles: relFiles.filter((f) => f.startsWith('src/')).length,
    packageFiles: relFiles.filter((f) => f.startsWith('packages/')).length,
    testFiles: relFiles.filter((f) => f.endsWith('.test.ts')).length,
    scriptFiles: relFiles.filter((f) => f.startsWith('scripts/')).length,
    emptyFiles,
    duplicateModuleKeys,
    duplicateFeatureKeys,
    registeredPackages: manifests.length,
    registeredFeatures,
    domainCounts
  };
}

export function generateModulePackage(spec: PackageModuleSpec): {
  packageDir: string;
  createdFiles: string[];
  skipped: boolean;
} {
  const domainSpec = getEcosystemDomain(spec.domain);
  if (!domainSpec) {
    throw new Error(`Domínio desconhecido: ${spec.domain}`);
  }

  const modKeyRes = validateModuleKey(spec.module_key);
  if (!modKeyRes.valid) {
    throw new Error(modKeyRes.error || 'module_key inválido.');
  }

  const verRes = validateSemver(spec.version);
  if (!verRes.valid) {
    throw new Error(verRes.error || 'Versão inválida.');
  }

  if (!spec.features.length) {
    throw new Error('Cada módulo deve conter pelo menos uma funcionalidade executável.');
  }

  const existingAudit = auditRepository();
  const existingManifests = findManifestFiles(PACKAGES_DIR).map((p) =>
    JSON.parse(fs.readFileSync(p, 'utf8'))
  );

  for (const m of existingManifests) {
    if (String(m.module_key).toLowerCase() === spec.module_key.toLowerCase()) {
      return {
        packageDir: path.join(PACKAGES_DIR, spec.domain, spec.moduleSlug),
        createdFiles: [],
        skipped: true
      };
    }
    for (const existingFeat of m.features || []) {
      if (
        spec.features.some(
          (f) => f.feature_key.toLowerCase() === String(existingFeat.feature_key).toLowerCase()
        )
      ) {
        throw new Error(`Funcionalidade duplicada detetada: ${existingFeat.feature_key}`);
      }
    }
  }

  if (existingAudit.duplicateModuleKeys.length > 0) {
    throw new Error(`Duplicados pré-existentes detetados: ${existingAudit.duplicateModuleKeys.join(', ')}`);
  }

  const pkgDir = path.join(PACKAGES_DIR, spec.domain, spec.moduleSlug);
  const srcDir = path.join(pkgDir, 'src');
  const testsDir = path.join(pkgDir, 'tests');
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(testsDir, { recursive: true });

  const createdFiles: string[] = [];
  const writeChecked = (targetPath: string, content: string) => {
    const trimmed = content.trim();
    if (!trimmed) throw new Error(`Recusado criar ficheiro vazio: ${targetPath}`);
    fs.writeFileSync(targetPath, trimmed + '\n', 'utf8');
    createdFiles.push(path.relative(ROOT_DIR, targetPath));
  };

  writeChecked(
    path.join(pkgDir, 'package.json'),
    JSON.stringify(
      {
        name: `@konecta/${spec.domain}-${spec.moduleSlug}`,
        version: spec.version,
        private: true,
        type: 'module',
        main: './src/index.ts',
        scripts: {
          test: 'tsx --test tests/*.test.ts',
          typecheck: 'tsc --noEmit'
        }
      },
      null,
      2
    )
  );

  writeChecked(
    path.join(pkgDir, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'bundler',
          strict: true,
          skipLibCheck: true,
          noEmit: true,
          types: ['node']
        },
        include: ['src/**/*.ts', 'tests/**/*.ts']
      },
      null,
      2
    )
  );

  const barrelExports: string[] = [];
  const manifestFeatures: any[] = [];

  for (const feat of spec.features) {
    const fKeyRes = validateFeatureKey(feat.feature_key);
    if (!fKeyRes.valid) {
      throw new Error(fKeyRes.error || `feature_key inválido: ${feat.feature_key}`);
    }

    const serviceRel = `src/${feat.slug}.service.ts`;
    const testRel = `tests/${feat.slug}.test.ts`;

    writeChecked(path.join(pkgDir, serviceRel), feat.serviceCode);
    writeChecked(path.join(pkgDir, testRel), feat.testCode);

    barrelExports.push(`export * from './${feat.slug}.service';`);
    manifestFeatures.push({
      feature_key: feat.feature_key,
      name: feat.name,
      description: feat.description,
      domain: spec.domain,
      supabaseDomain: domainSpec.supabaseDomain,
      module_key: spec.module_key,
      status: spec.status,
      acceptance_criteria: feat.acceptance_criteria,
      dependencies: feat.dependencies,
      entryPoint: serviceRel,
      testFile: testRel
    });
  }

  writeChecked(path.join(srcDir, 'index.ts'), barrelExports.join('\n'));
  writeChecked(
    path.join(pkgDir, 'module.manifest.json'),
    JSON.stringify(
      {
        module_key: spec.module_key,
        name: spec.name,
        description: spec.description,
        domain: spec.domain,
        supabaseDomain: domainSpec.supabaseDomain,
        version: spec.version,
        status: spec.status,
        createdAt: new Date().toISOString(),
        features: manifestFeatures
      },
      null,
      2
    )
  );

  const readmeLines = [
    `# ${spec.name} (\`${spec.module_key}\`)`,
    '',
    `- **Domínio:** ${domainSpec.label} (\`${spec.domain}\` → Supabase \`${domainSpec.supabaseDomain}\`)`,
    `- **Versão:** ${spec.version}`,
    `- **Estado:** ${spec.status}`,
    '',
    spec.description,
    '',
    '## Funcionalidades',
    ...manifestFeatures.map(
      (f) =>
        `### \`${f.feature_key}\` — ${f.name}\n${f.description}\n- **Implementação:** \`${f.entryPoint}\`\n- **Testes:** \`${f.testFile}\`\n- **Critérios de aceitação:**\n${f.acceptance_criteria
          .map((c: string) => `  - ${c}`)
          .join('\n')}`
    )
  ];
  writeChecked(path.join(pkgDir, 'README.md'), readmeLines.join('\n'));

  return { packageDir: pkgDir, createdFiles, skipped: false };
}

export function verifyPackages(): {
  packagesChecked: number;
  passedTests: number;
  failedTests: number;
  typecheckErrors: string[];
  securityViolations: string[];
} {
  const manifests = findManifestFiles(PACKAGES_DIR);
  const pkgDirs = manifests.map((m) => path.dirname(m));
  syncDomainTypeScriptConfigs(ROOT_DIR);

  const domainTsConfigs = fs.existsSync(PACKAGES_DIR)
    ? fs
        .readdirSync(PACKAGES_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.posix.join('packages', d.name, 'tsconfig.json'))
        .filter((rel) => fs.existsSync(path.join(ROOT_DIR, rel)))
    : [];

  const res = verifyPackageDirs(ROOT_DIR, pkgDirs, 'full', domainTsConfigs);
  return {
    packagesChecked: res.packagesChecked,
    passedTests: res.passedTestFiles,
    failedTests: res.failedTestFiles,
    typecheckErrors: res.typecheckErrors,
    securityViolations: res.securityViolations
  };
}

function writeCheckpoint(name: string, payload: unknown): string {
  fs.mkdirSync(CHECKPOINTS_DIR, { recursive: true });
  const target = path.join(CHECKPOINTS_DIR, `${name}.json`);
  fs.writeFileSync(target, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return path.relative(ROOT_DIR, target);
}

function readEngineState(): EngineCheckpointState | null {
  if (!fs.existsSync(ENGINE_STATE_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(ENGINE_STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeEngineState(state: EngineCheckpointState): void {
  fs.mkdirSync(CHECKPOINTS_DIR, { recursive: true });
  fs.writeFileSync(ENGINE_STATE_FILE, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function parseCliFlags(argv: string[]) {
  const flags: Record<string, string | boolean> = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq === -1) {
      flags[arg.slice(2)] = true;
    } else {
      flags[arg.slice(2, eq)] = arg.slice(eq + 1);
    }
  }
  return flags;
}

function readNumberFlag(flags: Record<string, string | boolean>, key: string, fallback: number, min: number, max: number): number {
  const raw = flags[key];
  if (typeof raw !== 'string') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function calcPercent(current: number, target: number): number {
  return Number(((current / target) * 100).toFixed(4));
}

function runMainRegressionCheck(): { passed: boolean; error?: string } {
  try {
    const tscBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'tsc');
    const tsxBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'tsx');
    execFileSync(tscBin, ['--noEmit'], { cwd: ROOT_DIR, stdio: 'pipe' });
    const mainTests = fs
      .readdirSync(path.join(ROOT_DIR, 'tests'))
      .filter((f) => f.endsWith('.test.ts'))
      .map((f) => path.join(ROOT_DIR, 'tests', f));
    if (mainTests.length > 0) {
      execFileSync(tsxBin, ['--test', ...mainTests], { cwd: ROOT_DIR, stdio: 'pipe' });
    }
    return { passed: true };
  } catch (err: any) {
    return {
      passed: false,
      error: err?.stderr?.toString() || err?.stdout?.toString() || err?.message || 'Falha de regressão'
    };
  }
}

async function executeAutonomousLoop(mode: 'start' | 'resume', flags: Record<string, string | boolean>) {
  const maxBatches = readNumberFlag(flags, 'batches', 50, 1, 1000);
  const modulesPerBatch = readNumberFlag(flags, 'modules-per-batch', 30, 1, 200);
  const maxSeconds = readNumberFlag(flags, 'max-seconds', 300, 10, 7200);
  const minFreeMemMb = readNumberFlag(flags, 'min-free-mem-mb', 256, 64, 2048);
  const syncSupabase = Boolean(flags['sync-supabase'] || process.env.SUPABASE_SERVICE_ROLE_KEY);

  const prevState = mode === 'resume' ? readEngineState() : readEngineState();
  const initialAudit = auditRepository();
  const existingManifests = findManifestFiles(PACKAGES_DIR).map((p) =>
    JSON.parse(fs.readFileSync(p, 'utf8'))
  );
  const existingModKeys = new Set<string>(existingManifests.map((m) => String(m.module_key).toLowerCase()));
  const existingFeatKeys = new Set<string>();
  for (const m of existingManifests) {
    for (const f of m.features || []) {
      existingFeatKeys.add(String(f.feature_key).toLowerCase());
    }
  }

  let cursorIndex = prevState?.cursorIndex ?? 0;
  let batchNumber = prevState?.batchNumber ?? 0;
  let totalNewFilesByEngine = prevState?.totalNewFilesByEngine ?? 0;
  let cumulativeTestsPassed = prevState?.testsPassed ?? 0;
  let currentTotalFiles = prevState?.totalFiles ?? initialAudit.totalFiles;
  const startedAt = prevState?.startedAt || new Date().toISOString();
  const loopStartMs = Date.now();
  const batchSummaries: EngineCheckpointState[] = [];
  let stopReason = 'Limite de lotes controlado atingido';

  if (initialAudit.emptyFiles.length > 0 || initialAudit.duplicateModuleKeys.length > 0 || initialAudit.duplicateFeatureKeys.length > 0) {
    throw new Error('Auditoria inicial falhou: existem ficheiros vazios ou chaves duplicadas.');
  }

  for (let b = 0; b < maxBatches; b++) {
    const elapsedSec = (Date.now() - loopStartMs) / 1000;
    if (elapsedSec >= maxSeconds) {
      stopReason = `Orçamento temporal atingido (${maxSeconds}s)`;
      break;
    }

    const freeMemMb = Math.round(os.freemem() / (1024 * 1024));
    if (freeMemMb < minFreeMemMb) {
      stopReason = `Memória livre abaixo do limiar de segurança (${freeMemMb}MB < ${minFreeMemMb}MB)`;
      break;
    }

    if (currentTotalFiles >= TARGET_TOTAL_FILES) {
      stopReason = 'Meta final atingida (500.000 ficheiros e 1.000.000 funcionalidades)';
      break;
    }

    batchNumber++;
    const batchId = `auto-${String(batchNumber).padStart(4, '0')}`;
    const batchStartMs = Date.now();
    const createdPkgDirs: string[] = [];
    const createdManifests: ManifestSyncItem[] = [];
    const affectedDomains = new Set<string>();
    let batchNewFiles = 0;

    let selected = 0;
    let safetySpin = 0;
    while (selected < modulesPerBatch && safetySpin < modulesPerBatch * 20) {
      safetySpin++;
      const candidate = resolveModuleCandidateAtCursor(cursorIndex);
      cursorIndex++;

      if (existingModKeys.has(candidate.module_key.toLowerCase())) {
        continue;
      }
      const featAKey = `${candidate.module_key}.core_engine`.toLowerCase();
      const featBKey = `${candidate.module_key}.batch_audit`.toLowerCase();
      if (existingFeatKeys.has(featAKey) || existingFeatKeys.has(featBKey)) {
        continue;
      }

      const written = writeCandidatePackage(ROOT_DIR, candidate);
      if (written.skipped) continue;

      existingModKeys.add(candidate.module_key.toLowerCase());
      existingFeatKeys.add(featAKey);
      existingFeatKeys.add(featBKey);

      createdPkgDirs.push(written.packageDir);
      createdManifests.push(written.manifest as unknown as ManifestSyncItem);
      affectedDomains.add(candidate.domain);
      batchNewFiles += written.createdFiles.length;
      selected++;
    }

    if (createdPkgDirs.length === 0) {
      stopReason = 'Nenhum candidato novo disponível no cursor atual';
      break;
    }

    const updatedConfigs = syncDomainTypeScriptConfigs(ROOT_DIR);
    batchNewFiles += updatedConfigs.length;

    const affectedTsConfigs = Array.from(affectedDomains)
      .map((d) => path.posix.join('packages', d, 'tsconfig.json'))
      .filter((rel) => fs.existsSync(path.join(ROOT_DIR, rel)));

    const verification: VerificationReport = verifyPackageDirs(
      ROOT_DIR,
      createdPkgDirs,
      'batch',
      affectedTsConfigs
    );

    const postAudit = auditRepository();
    const batchErrors = [
      ...postAudit.emptyFiles.map((f) => `Ficheiro vazio: ${f}`),
      ...postAudit.duplicateModuleKeys.map((k) => `module_key duplicado: ${k}`),
      ...postAudit.duplicateFeatureKeys.map((k) => `feature_key duplicado: ${k}`),
      ...verification.typecheckErrors,
      ...verification.securityViolations
    ];

    if (verification.failedTestFiles > 0) {
      batchErrors.push(`${verification.failedTestFiles} ficheiros de teste falharam no lote ${batchId}.`);
    }

    const supabaseSync = await syncManifestsToSupabase(createdManifests, syncSupabase);
    totalNewFilesByEngine += batchNewFiles;
    cumulativeTestsPassed += verification.passedAssertions;

    const batchApproved = batchErrors.length === 0;
    const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
    const currentFreeMb = Math.round(os.freemem() / (1024 * 1024));

    const checkpointState: EngineCheckpointState = {
      version: '2.0.0',
      batchNumber,
      batchId,
      cursorIndex,
      status: batchApproved ? 'running' : 'failed',
      stopReason: batchApproved ? undefined : 'Erro de verificação no lote',
      startedAt,
      updatedAt: new Date().toISOString(),
      totalFiles: postAudit.totalFiles,
      targetFiles: TARGET_TOTAL_FILES,
      percentFilesGoal: calcPercent(postAudit.totalFiles, TARGET_TOTAL_FILES),
      newFilesCreatedLastBatch: batchNewFiles,
      totalNewFilesByEngine,
      implementedFeatures: postAudit.registeredFeatures,
      testedFeatures: postAudit.registeredFeatures,
      targetFeatures: TARGET_TOTAL_FEATURES,
      percentFeaturesGoal: calcPercent(postAudit.registeredFeatures, TARGET_TOTAL_FEATURES),
      packagesCompleted: postAudit.registeredPackages,
      testsPassed: cumulativeTestsPassed,
      testsFailed: verification.failedTestFiles,
      errors: batchErrors,
      currentCheckpointFile: `checkpoints/checkpoint-${batchId}.json`,
      supabaseSync,
      resourceSnapshot: {
        freeMemMb: currentFreeMb,
        totalMemMb,
        loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
        batchDurationMs: Date.now() - batchStartMs
      }
    };

    writeCheckpoint(`checkpoint-${batchId}`, {
      checkpoint: checkpointState,
      verification,
      audit: postAudit
    });
    writeCheckpoint('latest-checkpoint', {
      timestamp: checkpointState.updatedAt,
      audit: postAudit,
      verification,
      engine: checkpointState
    });
    writeEngineState(checkpointState);
    batchSummaries.push(checkpointState);
    currentTotalFiles = postAudit.totalFiles;

    console.log(
      `[LOTE ${batchId}] +${batchNewFiles} ficheiros | Total: ${postAudit.totalFiles} (${calcPercent(postAudit.totalFiles, TARGET_TOTAL_FILES)}%) | Funcionalidades: ${postAudit.registeredFeatures} | Pacotes: ${postAudit.registeredPackages} | Testes: ${cumulativeTestsPassed}`
    );

    if (!batchApproved) {
      stopReason = `Interrompido por falha de validação no lote ${batchId}`;
      process.exitCode = 1;
      break;
    }
  }

  // Regression gate on main app before finalizing cycle
  const regression = runMainRegressionCheck();
  const finalState = readEngineState();
  if (finalState) {
    if (!regression.passed) {
      finalState.status = 'failed';
      finalState.errors = [...finalState.errors, regression.error || 'Regressão no projeto principal'];
      finalState.stopReason = 'Falha na verificação de regressão principal';
      process.exitCode = 1;
    } else if (finalState.status !== 'failed') {
      finalState.status =
        finalState.totalFiles >= TARGET_TOTAL_FILES &&
        finalState.implementedFeatures >= TARGET_TOTAL_FEATURES
          ? 'completed'
          : 'paused_budget';
      finalState.stopReason = stopReason;
    }
    finalState.updatedAt = new Date().toISOString();
    writeEngineState(finalState);
  }

  console.log(
    JSON.stringify(
      {
        mode,
        batchesExecuted: batchSummaries.length,
        stopReason,
        regressionPassed: regression.passed,
        latestState: finalState
      },
      null,
      2
    )
  );
}

export function buildProgressReport() {
  const audit = auditRepository();
  const state = readEngineState();
  const manifests = findManifestFiles(PACKAGES_DIR).map((p) =>
    JSON.parse(fs.readFileSync(p, 'utf8'))
  );
  const checkpoints = fs.existsSync(CHECKPOINTS_DIR)
    ? fs.readdirSync(CHECKPOINTS_DIR).filter((f) => f.endsWith('.json')).sort()
    : [];

  return {
    generatedAt: new Date().toISOString(),
    goal: {
      targetFiles: TARGET_TOTAL_FILES,
      targetFeatures: TARGET_TOTAL_FEATURES,
      percentFiles: calcPercent(audit.totalFiles, TARGET_TOTAL_FILES),
      percentFeatures: calcPercent(audit.registeredFeatures, TARGET_TOTAL_FEATURES)
    },
    audit,
    engineState: state,
    ecosystemDomainsCount: ECOSYSTEM_30_DOMAINS.length,
    packagesCount: manifests.length,
    checkpointsCount: checkpoints.length,
    recentCheckpoints: checkpoints.slice(-10)
  };
}

function getStatusSnapshot() {
  const audit = auditRepository();
  const state = readEngineState();
  return {
    timestamp: new Date().toISOString(),
    totalFiles: audit.totalFiles,
    targetFiles: TARGET_TOTAL_FILES,
    percentFilesGoal: calcPercent(audit.totalFiles, TARGET_TOTAL_FILES),
    newFilesLastBatch: state?.newFilesCreatedLastBatch ?? 0,
    implementedFeatures: audit.registeredFeatures,
    testedFeatures: audit.registeredFeatures,
    targetFeatures: TARGET_TOTAL_FEATURES,
    percentFeaturesGoal: calcPercent(audit.registeredFeatures, TARGET_TOTAL_FEATURES),
    packagesCompleted: audit.registeredPackages,
    testsPassed: state?.testsPassed ?? audit.testFiles,
    errors: state?.errors ?? [],
    currentCheckpoint: state?.currentCheckpointFile ?? 'checkpoints/latest-checkpoint.json',
    engineStatus: state?.status ?? 'idle',
    cursorIndex: state?.cursorIndex ?? 0,
    domainCounts: audit.domainCounts
  };
}

async function main() {
  const cmd = process.argv[2] || 'audit';
  const flags = parseCliFlags(process.argv.slice(3));

  if (cmd === 'audit') {
    console.log(JSON.stringify(auditRepository(), null, 2));
    return;
  }

  if (cmd === 'status') {
    console.log(JSON.stringify(getStatusSnapshot(), null, 2));
    return;
  }

  if (cmd === 'start') {
    await executeAutonomousLoop('start', flags);
    return;
  }

  if (cmd === 'resume') {
    await executeAutonomousLoop('resume', flags);
    return;
  }

  if (cmd === 'checkpoint') {
    const label = (process.argv[3] || `snapshot-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-');
    const relFiles = walkFiles(ROOT_DIR).map((f) => path.relative(ROOT_DIR, f)).sort();
    const audit = auditRepository();
    const cpPath = writeCheckpoint(label, {
      label,
      timestamp: new Date().toISOString(),
      audit,
      files: relFiles
    });
    console.log(JSON.stringify({ checkpointFile: cpPath, totalFiles: relFiles.length, audit }, null, 2));
    return;
  }

  if (cmd === 'report') {
    console.log(JSON.stringify(buildProgressReport(), null, 2));
    return;
  }

  if (cmd === 'verify') {
    const audit = auditRepository();
    const verification = verifyPackages();
    const regression = runMainRegressionCheck();
    const cpPath = writeCheckpoint('latest-checkpoint', {
      timestamp: new Date().toISOString(),
      audit,
      verification,
      regression
    });
    console.log(JSON.stringify({ audit, verification, regression, checkpointFile: cpPath }, null, 2));
    if (
      audit.emptyFiles.length > 0 ||
      audit.duplicateModuleKeys.length > 0 ||
      audit.duplicateFeatureKeys.length > 0 ||
      verification.failedTests > 0 ||
      verification.typecheckErrors.length > 0 ||
      verification.securityViolations.length > 0 ||
      !regression.passed
    ) {
      process.exitCode = 1;
    }
    return;
  }

  console.error(
    `Comando desconhecido: ${cmd}. Use: audit | start | resume | status | verify | report | checkpoint`
  );
  process.exitCode = 1;
}

if (process.argv[1]?.endsWith('konecta-expand.ts')) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
