import type { EcosystemDomainKey } from '../../src/domains/ecosystem';
import type { PlatformDomain } from '../../src/lib/platformRegistry';

export const TARGET_TOTAL_FILES = 500_000;
export const TARGET_TOTAL_FEATURES = 1_000_000;

export type FeaturePattern =
  | 'validator'
  | 'state_machine'
  | 'scorer'
  | 'parser'
  | 'quota_buffer'
  | 'policy_matrix'
  | 'scheduler_queue'
  | 'analytics_rollup';

export interface DomainCapabilityTemplate {
  subsystem: string;
  titlePt: string;
  summaryPt: string;
  pattern: FeaturePattern;
  entityName: string;
  primaryFields: string[];
  states: string[];
  rules: string[];
  priority: number;
  dependsOnDomain?: EcosystemDomainKey;
}

export interface PlannedModuleCandidate {
  cursorIndex: number;
  domain: EcosystemDomainKey;
  supabaseDomain: PlatformDomain;
  moduleSlug: string;
  module_key: string;
  name: string;
  description: string;
  version: string;
  status: 'active';
  pattern: FeaturePattern;
  entityName: string;
  primaryFields: string[];
  states: string[];
  rules: string[];
  priority: number;
  dependsOnFeatureKey?: string;
}

export interface AuditReport {
  timestamp: string;
  totalFiles: number;
  srcFiles: number;
  packageFiles: number;
  testFiles: number;
  scriptFiles: number;
  emptyFiles: string[];
  duplicateModuleKeys: string[];
  duplicateFeatureKeys: string[];
  registeredPackages: number;
  registeredFeatures: number;
  domainCounts: Record<string, { packages: number; features: number }>;
}

export interface VerificationReport {
  scope: 'batch' | 'full';
  packagesChecked: number;
  passedTestFiles: number;
  failedTestFiles: number;
  passedAssertions: number;
  typecheckPassed: boolean;
  typecheckErrors: string[];
  securityViolations: string[];
  durationMs: number;
}

export interface SupabaseSyncSummary {
  attempted: boolean;
  status: 'synced' | 'skipped_no_credentials' | 'skipped_rls' | 'error';
  modulesSynced: number;
  featuresSynced: number;
  dependenciesSynced: number;
  message: string;
}

export interface EngineCheckpointState {
  version: string;
  batchNumber: number;
  batchId: string;
  cursorIndex: number;
  status: 'idle' | 'running' | 'paused_budget' | 'completed' | 'failed';
  stopReason?: string;
  startedAt: string;
  updatedAt: string;
  totalFiles: number;
  targetFiles: number;
  percentFilesGoal: number;
  newFilesCreatedLastBatch: number;
  totalNewFilesByEngine: number;
  implementedFeatures: number;
  testedFeatures: number;
  targetFeatures: number;
  percentFeaturesGoal: number;
  packagesCompleted: number;
  testsPassed: number;
  testsFailed: number;
  errors: string[];
  currentCheckpointFile: string;
  supabaseSync: SupabaseSyncSummary;
  resourceSnapshot: {
    freeMemMb: number;
    totalMemMb: number;
    loadAvg1m: number;
    batchDurationMs: number;
  };
}
