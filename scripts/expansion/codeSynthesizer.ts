import fs from 'node:fs';
import path from 'node:path';
import { getEcosystemDomain } from '../../src/domains/ecosystem';
import { validateFeatureKey, validateModuleKey, validateSemver } from '../../src/domains/security/inputGuards';
import type { PlannedModuleCandidate } from './types';

function toPascal(raw: string): string {
  return raw
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

function toCamel(raw: string): string {
  const pascal = toPascal(raw);
  return pascal ? pascal.charAt(0).toLowerCase() + pascal.slice(1) : 'item';
}

function sanitizeFieldName(field: string): string {
  const clean = field.replace(/[^a-zA-Z0-9_]/g, '');
  return clean || 'value';
}

const RESERVED_BASE_FIELDS = new Set(['id', 'actorId', 'createdAtMs', 'status']);

function inferFieldTsType(name: string): 'number' | 'boolean' | 'string[]' | 'string' {
  const lower = name.toLowerCase();
  if (lower.endsWith('ids') || lower.endsWith('keys')) {
    return 'string[]';
  }
  if (
    lower.endsWith('id') ||
    lower.endsWith('keyword') ||
    lower.endsWith('url') ||
    lower.endsWith('hex') ||
    lower.endsWith('tag') ||
    lower.endsWith('text') ||
    lower.endsWith('code') ||
    lower.endsWith('path') ||
    lower.endsWith('name') ||
    lower.endsWith('title')
  ) {
    return 'string';
  }
  if (
    lower.includes('count') ||
    lower.includes('ms') ||
    lower.includes('sec') ||
    lower.includes('score') ||
    lower.includes('size') ||
    lower.includes('width') ||
    lower.includes('height') ||
    lower.includes('port') ||
    lower.includes('bpm') ||
    lower.includes('limit') ||
    lower.includes('priority') ||
    lower.includes('attempts') ||
    lower.includes('age') ||
    lower.includes('depth') ||
    lower.includes('index') ||
    lower.includes('pct') ||
    lower.includes('days') ||
    lower.includes('capacity') ||
    lower.includes('page') ||
    lower.includes('stars') ||
    lower.includes('hours') ||
    lower.includes('bars') ||
    lower.includes('ratio') ||
    lower.includes('amount') ||
    lower.includes('velocity') ||
    lower.includes('decimals') ||
    lower.includes('offset') ||
    lower.includes('bandwidth')
  ) {
    return 'number';
  }
  if (
    lower.startsWith('is') ||
    lower.startsWith('has') ||
    lower.includes('blocked') ||
    lower.includes('viewed') ||
    lower.includes('verified') ||
    lower.includes('muted') ||
    lower.includes('pinned') ||
    lower.includes('urgent') ||
    lower.includes('enabled') ||
    lower.includes('qualified') ||
    lower.includes('override') ||
    lower.includes('cleared') ||
    lower.includes('requires')
  ) {
    return 'boolean';
  }
  return 'string';
}

function sampleValueForField(name: string): string {
  const kind = inferFieldTsType(name);
  if (kind === 'number') return '10';
  if (kind === 'boolean') return 'true';
  if (kind === 'string[]') return "['item-1']";
  return "'ok'";
}

function generateTypesTs(candidate: PlannedModuleCandidate): string {
  const stateUnion = candidate.states.map((s) => `'${s}'`).join(' | ');
  const seenFields = new Set<string>(RESERVED_BASE_FIELDS);
  const fieldProps = candidate.primaryFields
    .map((f) => sanitizeFieldName(f))
    .filter((name) => {
      if (seenFields.has(name)) return false;
      seenFields.add(name);
      return true;
    })
    .map((name) => `  ${name}?: ${inferFieldTsType(name)};`)
    .join('\n');

  return `export type ${candidate.entityName}State = ${stateUnion};

export interface ${candidate.entityName}Payload {
  id: string;
  actorId: string;
  createdAtMs: number;
  status?: ${candidate.entityName}State;
${fieldProps}
}

export interface ModuleExecutionDecision {
  allowed: boolean;
  state: ${candidate.entityName}State;
  score: number;
  reasons: string[];
  normalizedAtMs: number;
}

export interface BatchEvaluationSummary {
  moduleKey: string;
  totalProcessed: number;
  acceptedCount: number;
  rejectedCount: number;
  averageScore: number;
}
`;
}

function generatePatternFeatureA(candidate: PlannedModuleCandidate): {
  slug: string;
  featureKey: string;
  name: string;
  description: string;
  acceptanceCriteria: string[];
  code: string;
  testImportSymbols: string[];
  testBody: string;
} {
  const baseName = toPascal(candidate.entityName);
  const fnPrefix = toCamel(candidate.moduleSlug);
  const statesLiteral = JSON.stringify(candidate.states);
  const firstState = candidate.states[0] || 'active';
  const lastState = candidate.states[candidate.states.length - 1] || firstState;
  const midState = candidate.states[Math.min(1, candidate.states.length - 1)] || firstState;
  const featureKey = `${candidate.module_key}.core_engine`;

  switch (candidate.pattern) {
    case 'validator': {
      const slug = `${fnPrefix}Validator`;
      const fnName = `validate${baseName}`;
      const requiredFields = candidate.primaryFields
        .map(sanitizeFieldName)
        .filter((rf) => !RESERVED_BASE_FIELDS.has(rf))
        .slice(0, 2);
      return {
        slug,
        featureKey,
        name: `Validação Estrita de ${candidate.entityName}`,
        description: `Verifica integridade estrutural, campos obrigatórios e limites seguros para ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload, ModuleExecutionDecision } from './types';

const ALLOWED_STATES = new Set<string>(${statesLiteral});

export function ${fnName}(input: ${candidate.entityName}Payload): ModuleExecutionDecision {
  const reasons: string[] = [];
  if (!input || typeof input.id !== 'string' || !input.id.trim()) {
    reasons.push('Identificador id é obrigatório.');
  }
  if (!input || typeof input.actorId !== 'string' || !input.actorId.trim()) {
    reasons.push('Identificador actorId é obrigatório.');
  }
  if (!Number.isFinite(input?.createdAtMs) || input.createdAtMs <= 0) {
    reasons.push('Marca temporal createdAtMs inválida.');
  }
  if (input?.status && !ALLOWED_STATES.has(input.status)) {
    reasons.push('Estado inicial não reconhecido.');
  }
  ${requiredFields
    .map(
      (rf) => `if ((input as unknown as Record<string, unknown>)['${rf}'] === undefined) {
    reasons.push('Campo obrigatório ausente: ${rf}');
  }`
    )
    .join('\n  ')}

  return {
    allowed: reasons.length === 0,
    state: reasons.length === 0 ? '${firstState}' : '${lastState}',
    score: reasons.length === 0 ? 100 : 0,
    reasons,
    normalizedAtMs: Number.isFinite(input?.createdAtMs) ? Math.floor(input.createdAtMs) : 0
  };
}
`,
        testImportSymbols: [fnName],
        testBody: `test('${fnName} aprova payload completo e rejeita entradas incompletas', () => {
  const valid = ${fnName}({
    id: 'ent-1',
    actorId: 'usr-1',
    createdAtMs: 1700000000000${requiredFields.length > 0 ? ',\n    ' + requiredFields.map((rf) => `${rf}: ${sampleValueForField(rf)}`).join(',\n    ') : ''}
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.score, 100);

  const invalid = ${fnName}({ id: '', actorId: 'usr-1', createdAtMs: -1 });
  assert.equal(invalid.allowed, false);
  assert.ok(invalid.reasons.length >= 2);
});`
      };
    }

    case 'state_machine': {
      const slug = `${fnPrefix}StateMachine`;
      const fnName = `transition${baseName}State`;
      return {
        slug,
        featureKey,
        name: `Máquina de Estados de ${candidate.entityName}`,
        description: `Executa transições determinísticas e auditáveis entre os estados permitidos de ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}State, ModuleExecutionDecision } from './types';

const ORDERED_STATES: readonly ${candidate.entityName}State[] = ${statesLiteral} as const;

export function canTransition${baseName}(
  from: ${candidate.entityName}State,
  to: ${candidate.entityName}State
): boolean {
  const fromIdx = ORDERED_STATES.indexOf(from);
  const toIdx = ORDERED_STATES.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  if (from === to) return false;
  return toIdx >= fromIdx || (from === '${midState}' && to === '${lastState}');
}

export function ${fnName}(
  from: ${candidate.entityName}State,
  to: ${candidate.entityName}State,
  timestampMs = Date.now()
): ModuleExecutionDecision {
  const valid = canTransition${baseName}(from, to);
  return {
    allowed: valid,
    state: valid ? to : from,
    score: valid ? 100 : 0,
    reasons: valid ? [] : [\`Transição inválida de \${from} para \${to}\`],
    normalizedAtMs: Math.floor(timestampMs)
  };
}
`,
        testImportSymbols: [fnName, `canTransition${baseName}`],
        testBody: `test('${fnName} aceita progressão válida e bloqueia transição inválida', () => {
  const forward = ${fnName}('${firstState}', '${midState}', 1700000000000);
  assert.equal(forward.allowed, true);
  assert.equal(forward.state, '${midState}');

  const same = canTransition${baseName}('${firstState}', '${firstState}');
  assert.equal(same, false);
});`
      };
    }

    case 'scorer': {
      const slug = `${fnPrefix}Scorer`;
      const fnName = `score${baseName}`;
      return {
        slug,
        featureKey,
        name: `Motor de Pontuação de ${candidate.entityName}`,
        description: `Calcula pontuação ponderada normalizada (0..100) para ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload, ModuleExecutionDecision } from './types';

export function ${fnName}(
  input: ${candidate.entityName}Payload,
  weightBoost = 1
): ModuleExecutionDecision {
  if (!input?.id || !Number.isFinite(input.createdAtMs)) {
    throw new Error('Entrada inválida para cálculo de pontuação.');
  }
  const safeWeight = Number.isFinite(weightBoost) ? Math.max(0.1, Math.min(3, weightBoost)) : 1;
  let numericSignal = 0;
  for (const val of Object.values(input)) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val !== input.createdAtMs) {
      numericSignal += Math.min(40, val);
    }
    if (typeof val === 'boolean' && val) {
      numericSignal += 15;
    }
  }
  const normalized = Math.max(0, Math.min(100, Math.round(numericSignal * safeWeight)));
  const resolvedState = normalized >= 60 ? '${firstState}' : normalized >= 25 ? '${midState}' : '${lastState}';

  return {
    allowed: normalized > 0,
    state: resolvedState,
    score: normalized,
    reasons: normalized > 0 ? [] : ['Sinal insuficiente para classificação positiva.'],
    normalizedAtMs: Math.floor(input.createdAtMs)
  };
}
`,
        testImportSymbols: [fnName],
        testBody: `test('${fnName} calcula pontuação normalizada entre 0 e 100', () => {
  const res = ${fnName}({ id: 's-1', actorId: 'u-1', createdAtMs: 1700000000000 });
  assert.ok(res.score >= 0 && res.score <= 100);
  assert.throws(() => ${fnName}({ id: '', actorId: 'u-1', createdAtMs: Number.NaN }));
});`
      };
    }

    case 'quota_buffer': {
      const slug = `${fnPrefix}Quota`;
      const clsName = `${baseName}QuotaController`;
      return {
        slug,
        featureKey,
        name: `Controlador de Quotas de ${candidate.entityName}`,
        description: `Aplica janelas temporais anti-rajada e deduplicação em memória para ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ModuleExecutionDecision } from './types';

export class ${clsName} {
  private readonly windows = new Map<string, number[]>();

  constructor(private readonly maxEvents: number, private readonly windowMs: number) {
    if (maxEvents < 1 || windowMs < 100) {
      throw new Error('Configuração de quota inválida.');
    }
  }

  consume(actorKey: string, nowMs = Date.now()): ModuleExecutionDecision {
    const cleanKey = actorKey.trim();
    if (!cleanKey) {
      return {
        allowed: false,
        state: '${lastState}',
        score: 0,
        reasons: ['Chave de ator obrigatória.'],
        normalizedAtMs: Math.floor(nowMs)
      };
    }
    const cutoff = nowMs - this.windowMs;
    const recent = (this.windows.get(cleanKey) || []).filter((t) => t > cutoff);
    if (recent.length >= this.maxEvents) {
      return {
        allowed: false,
        state: '${midState}',
        score: 0,
        reasons: ['Quota excedida na janela atual.'],
        normalizedAtMs: Math.floor(nowMs)
      };
    }
    recent.push(nowMs);
    this.windows.set(cleanKey, recent);
    const remainingRatio = Math.round(((this.maxEvents - recent.length) / this.maxEvents) * 100);
    return {
      allowed: true,
      state: '${firstState}',
      score: remainingRatio,
      reasons: [],
      normalizedAtMs: Math.floor(nowMs)
    };
  }
}
`,
        testImportSymbols: [clsName],
        testBody: `test('${clsName} bloqueia excesso dentro da janela e liberta após expiração', () => {
  const ctrl = new ${clsName}(2, 5000);
  assert.equal(ctrl.consume('actor-1', 1000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 2000).allowed, true);
  assert.equal(ctrl.consume('actor-1', 3000).allowed, false);
  assert.equal(ctrl.consume('actor-1', 7000).allowed, true);
});`
      };
    }

    case 'policy_matrix': {
      const slug = `${fnPrefix}Policy`;
      const fnName = `evaluate${baseName}Policy`;
      return {
        slug,
        featureKey,
        name: `Matriz de Políticas de ${candidate.entityName}`,
        description: `Avalia autorização, bloqueios e privilégios contextuais em ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload, ModuleExecutionDecision } from './types';

export function ${fnName}(
  context: Omit<${candidate.entityName}Payload, 'isBlocked' | 'isSuspended' | 'role'> & {
    isBlocked?: boolean;
    isSuspended?: boolean;
    role?: string;
  }
): ModuleExecutionDecision {
  const reasons: string[] = [];
  if (!context?.actorId) reasons.push('Ator não autenticado.');
  if (context?.isBlocked) reasons.push('Acesso negado por bloqueio ativo.');
  if (context?.isSuspended) reasons.push('Conta temporariamente suspensa.');

  const allowed = reasons.length === 0;
  return {
    allowed,
    state: allowed ? '${firstState}' : '${lastState}',
    score: allowed ? 100 : 0,
    reasons,
    normalizedAtMs: Number.isFinite(context?.createdAtMs) ? Math.floor(context.createdAtMs) : Date.now()
  };
}
`,
        testImportSymbols: [fnName],
        testBody: `test('${fnName} nega acesso quando há bloqueio ou suspensão', () => {
  assert.equal(${fnName}({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000 }).allowed, true);
  const blocked = ${fnName}({ id: 'p-1', actorId: 'u-1', createdAtMs: 1700000000000, isBlocked: true });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.reasons.length > 0);
});`
      };
    }

    case 'parser': {
      const slug = `${fnPrefix}Parser`;
      const fnName = `parse${baseName}`;
      return {
        slug,
        featureKey,
        name: `Normalizador e Analisador de ${candidate.entityName}`,
        description: `Extrai e sanitiza atributos estruturados com segurança em ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload, ModuleExecutionDecision } from './types';

export function ${fnName}(rawText: string, actorId: string, nowMs = Date.now()): {
  parsed: ${candidate.entityName}Payload;
  decision: ModuleExecutionDecision;
} {
  const clean = (typeof rawText === 'string' ? rawText : '')
    .replace(/[\\u0000-\\u001F\\u007F]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();

  const valid = clean.length >= 2 && Boolean(actorId?.trim());
  const parsed: ${candidate.entityName}Payload = {
    id: \`\${actorId || 'anon'}_\${Math.floor(nowMs)}\`,
    actorId: actorId?.trim() || '',
    createdAtMs: Math.floor(nowMs),
    status: valid ? '${firstState}' : '${lastState}'
  };

  return {
    parsed,
    decision: {
      allowed: valid,
      state: valid ? '${firstState}' : '${lastState}',
      score: valid ? Math.min(100, clean.length * 4) : 0,
      reasons: valid ? [] : ['Conteúdo insuficiente ou ator inválido.'],
      normalizedAtMs: Math.floor(nowMs)
    }
  };
}
`,
        testImportSymbols: [fnName],
        testBody: `test('${fnName} higieniza entrada e rejeita texto vazio', () => {
  const ok = ${fnName}('  Dados   válidos\\u0000  ', 'usr-9', 1700000000000);
  assert.equal(ok.decision.allowed, true);
  assert.equal(ok.parsed.actorId, 'usr-9');

  const bad = ${fnName}('   ', 'usr-9', 1700000000000);
  assert.equal(bad.decision.allowed, false);
});`
      };
    }

    case 'scheduler_queue': {
      const slug = `${fnPrefix}Scheduler`;
      const clsName = `${baseName}PriorityQueue`;
      return {
        slug,
        featureKey,
        name: `Fila Prioritária de ${candidate.entityName}`,
        description: `Agenda e ordena tarefas por prioridade e instante temporal em ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload } from './types';

export interface QueuedJob {
  payload: ${candidate.entityName}Payload;
  priority: number;
}

export class ${clsName} {
  private readonly items: QueuedJob[] = [];

  enqueue(payload: ${candidate.entityName}Payload, priority = 50): number {
    if (!payload?.id) throw new Error('Tarefa sem identificador.');
    const bounded = Math.max(0, Math.min(100, Math.floor(priority)));
    if (this.items.some((x) => x.payload.id === payload.id)) {
      return this.items.length;
    }
    this.items.push({ payload, priority: bounded });
    this.items.sort((a, b) => b.priority - a.priority || a.payload.createdAtMs - b.payload.createdAtMs);
    return this.items.length;
  }

  dequeue(): QueuedJob | undefined {
    return this.items.shift();
  }

  size(): number {
    return this.items.length;
  }
}
`,
        testImportSymbols: [clsName],
        testBody: `test('${clsName} ordena por prioridade e evita duplicação por ID', () => {
  const q = new ${clsName}();
  q.enqueue({ id: 'j1', actorId: 'u1', createdAtMs: 100 }, 20);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  q.enqueue({ id: 'j2', actorId: 'u1', createdAtMs: 200 }, 90);
  assert.equal(q.size(), 2);
  assert.equal(q.dequeue()?.payload.id, 'j2');
});`
      };
    }

    case 'analytics_rollup':
    default: {
      const slug = `${fnPrefix}Rollup`;
      const fnName = `aggregate${baseName}Metrics`;
      return {
        slug,
        featureKey,
        name: `Agregador de Métricas de ${candidate.entityName}`,
        description: `Consolida contagens reais e taxas normalizadas sem valores simulados para ${candidate.domain}.`,
        acceptanceCriteria: candidate.rules,
        code: `import type { ${candidate.entityName}Payload, ModuleExecutionDecision } from './types';

export function ${fnName}(samples: ${candidate.entityName}Payload[]): ModuleExecutionDecision {
  const valid = samples.filter((s) => Boolean(s?.id) && Number.isFinite(s?.createdAtMs));
  const score = valid.length === 0 ? 0 : Math.min(100, valid.length * 10);
  const latest = valid.reduce((max, cur) => Math.max(max, cur.createdAtMs), 0);

  return {
    allowed: valid.length > 0,
    state: valid.length > 0 ? '${firstState}' : '${lastState}',
    score,
    reasons: valid.length > 0 ? [] : ['Sem amostras válidas para consolidação.'],
    normalizedAtMs: latest
  };
}
`,
        testImportSymbols: [fnName],
        testBody: `test('${fnName} agrega amostras reais e sinaliza lista vazia', () => {
  const ok = ${fnName}([
    { id: 'a1', actorId: 'u1', createdAtMs: 1000 },
    { id: 'a2', actorId: 'u2', createdAtMs: 2000 }
  ]);
  assert.equal(ok.allowed, true);
  assert.equal(ok.normalizedAtMs, 2000);
  assert.equal(${fnName}([]).allowed, false);
});`
      };
    }
  }
}

function generateCompanionFeatureB(
  candidate: PlannedModuleCandidate,
  featureAExport: string
): {
  slug: string;
  featureKey: string;
  name: string;
  description: string;
  acceptanceCriteria: string[];
  code: string;
  testImportSymbol: string;
  testBody: string;
} {
  const fnPrefix = toCamel(candidate.moduleSlug);
  const baseName = toPascal(candidate.entityName);
  const slug = `${fnPrefix}BatchAudit`;
  const fnName = `summarize${baseName}Batch`;
  const featureKey = `${candidate.module_key}.batch_audit`;
  const firstState = candidate.states[0] || 'active';

  const code = `import type { ${candidate.entityName}Payload, BatchEvaluationSummary, ModuleExecutionDecision } from './types';

export function ${fnName}(
  items: ${candidate.entityName}Payload[],
  evaluator?: (item: ${candidate.entityName}Payload) => ModuleExecutionDecision
): BatchEvaluationSummary {
  if (!Array.isArray(items)) {
    throw new Error('Lista de registos inválida para auditoria em lote.');
  }

  let acceptedCount = 0;
  let rejectedCount = 0;
  let scoreTotal = 0;

  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) {
      rejectedCount++;
      continue;
    }
    if (evaluator) {
      const decision = evaluator(item);
      if (decision.allowed) acceptedCount++;
      else rejectedCount++;
      scoreTotal += decision.score;
    } else {
      const ok = Boolean(item.actorId?.trim()) && Number.isFinite(item.createdAtMs);
      if (ok) {
        acceptedCount++;
        scoreTotal += item.status === '${firstState}' ? 100 : 80;
      } else {
        rejectedCount++;
      }
    }
  }

  const totalProcessed = acceptedCount + rejectedCount;
  return {
    moduleKey: '${candidate.module_key}',
    totalProcessed,
    acceptedCount,
    rejectedCount,
    averageScore: totalProcessed > 0 ? Number((scoreTotal / totalProcessed).toFixed(2)) : 0
  };
}
`;

  const testBody = `test('${fnName} contabiliza aceites, rejeitados e média sem erros', () => {
  const summary = ${fnName}([
    { id: '1', actorId: 'u1', createdAtMs: 1700000000000, status: '${firstState}' },
    { id: '', actorId: 'u2', createdAtMs: 1700000000000 }
  ]);
  assert.equal(summary.moduleKey, '${candidate.module_key}');
  assert.equal(summary.totalProcessed, 2);
  assert.equal(summary.acceptedCount, 1);
  assert.equal(summary.rejectedCount, 1);
  assert.equal(summary.averageScore, 50);
  assert.ok('${featureAExport}'.length > 0);
});`;

  return {
    slug,
    featureKey,
    name: `Auditoria e Consolidação em Lote de ${candidate.entityName}`,
    description: `Processa conjuntos de registos de ${candidate.domain}, calcula taxa de aprovação e garante rastreabilidade do módulo.`,
    acceptanceCriteria: [
      `Processar lotes mantendo isolamento por module_key (${candidate.module_key})`,
      'Contabilizar separadamente itens aceites, rejeitados e pontuação média determinística'
    ],
    code,
    testImportSymbol: fnName,
    testBody
  };
}

export function writeCandidatePackage(
  rootDir: string,
  candidate: PlannedModuleCandidate
): {
  packageDir: string;
  createdFiles: string[];
  skipped: boolean;
  manifest: Record<string, unknown>;
} {
  const domainSpec = getEcosystemDomain(candidate.domain);
  if (!domainSpec) {
    throw new Error(`Domínio desconhecido: ${candidate.domain}`);
  }
  if (!validateModuleKey(candidate.module_key).valid) {
    throw new Error(`module_key inválido: ${candidate.module_key}`);
  }
  if (!validateSemver(candidate.version).valid) {
    throw new Error(`Versão inválida: ${candidate.version}`);
  }

  const packagesDir = path.join(rootDir, 'packages');
  const pkgDir = path.join(packagesDir, candidate.domain, candidate.moduleSlug);
  const manifestPath = path.join(pkgDir, 'module.manifest.json');

  if (fs.existsSync(manifestPath)) {
    const existing = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return { packageDir: pkgDir, createdFiles: [], skipped: true, manifest: existing };
  }

  const srcDir = path.join(pkgDir, 'src');
  const testsDir = path.join(pkgDir, 'tests');
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(testsDir, { recursive: true });

  const featureA = generatePatternFeatureA(candidate);
  const featureB = generateCompanionFeatureB(candidate, featureA.testImportSymbols[0]);

  if (!validateFeatureKey(featureA.featureKey).valid) {
    throw new Error(`feature_key inválido: ${featureA.featureKey}`);
  }
  if (!validateFeatureKey(featureB.featureKey).valid) {
    throw new Error(`feature_key inválido: ${featureB.featureKey}`);
  }

  const createdFiles: string[] = [];
  const writeChecked = (targetPath: string, content: string) => {
    const trimmed = content.trim();
    if (!trimmed) throw new Error(`Recusado criar ficheiro vazio: ${targetPath}`);
    fs.writeFileSync(targetPath, trimmed + '\n', 'utf8');
    createdFiles.push(path.relative(rootDir, targetPath));
  };

  // 1. package.json
  writeChecked(
    path.join(pkgDir, 'package.json'),
    JSON.stringify(
      {
        name: `@konecta/${candidate.domain}-${candidate.moduleSlug}`,
        version: candidate.version,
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

  // 2. tsconfig.json (composite / isolated)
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

  // 3. src/types.ts
  writeChecked(path.join(srcDir, 'types.ts'), generateTypesTs(candidate));

  // 4. src/<featureA>.service.ts
  const featARel = `src/${featureA.slug}.service.ts`;
  writeChecked(path.join(pkgDir, featARel), featureA.code);

  // 5. src/<featureB>.service.ts
  const featBRel = `src/${featureB.slug}.service.ts`;
  writeChecked(path.join(pkgDir, featBRel), featureB.code);

  // 6. src/index.ts
  writeChecked(
    path.join(srcDir, 'index.ts'),
    `export * from './types';\nexport * from './${featureA.slug}.service';\nexport * from './${featureB.slug}.service';`
  );

  // 7. tests/<moduleSlug>.test.ts
  const testRel = `tests/${candidate.moduleSlug}.test.ts`;
  const testCode = `import test from 'node:test';
import assert from 'node:assert/strict';
import { ${featureA.testImportSymbols.join(', ')} } from '../src/${featureA.slug}.service';
import { ${featureB.testImportSymbol} } from '../src/${featureB.slug}.service';

${featureA.testBody}

${featureB.testBody}
`;
  writeChecked(path.join(pkgDir, testRel), testCode);

  // 8. module.manifest.json
  const manifest = {
    module_key: candidate.module_key,
    name: candidate.name,
    description: candidate.description,
    domain: candidate.domain,
    supabaseDomain: candidate.supabaseDomain,
    version: candidate.version,
    status: candidate.status,
    priority: candidate.priority,
    createdAt: new Date().toISOString(),
    features: [
      {
        feature_key: featureA.featureKey,
        name: featureA.name,
        description: featureA.description,
        domain: candidate.domain,
        supabaseDomain: candidate.supabaseDomain,
        module_key: candidate.module_key,
        status: candidate.status,
        priority: candidate.priority,
        acceptance_criteria: featureA.acceptanceCriteria,
        dependencies: candidate.dependsOnFeatureKey ? [candidate.dependsOnFeatureKey] : [],
        entryPoint: featARel,
        testFile: testRel
      },
      {
        feature_key: featureB.featureKey,
        name: featureB.name,
        description: featureB.description,
        domain: candidate.domain,
        supabaseDomain: candidate.supabaseDomain,
        module_key: candidate.module_key,
        status: candidate.status,
        priority: Math.max(10, candidate.priority - 2),
        acceptance_criteria: featureB.acceptanceCriteria,
        dependencies: [featureA.featureKey],
        entryPoint: featBRel,
        testFile: testRel
      }
    ]
  };
  writeChecked(manifestPath, JSON.stringify(manifest, null, 2));

  // 9. README.md
  const readme = `# ${candidate.name} (\`${candidate.module_key}\`)

- **Domínio:** ${domainSpec.label} (\`${candidate.domain}\` → Supabase \`${candidate.supabaseDomain}\`)
- **Padrão Arquitetural:** \`${candidate.pattern}\`
- **Versão:** ${candidate.version} | **Prioridade:** ${candidate.priority}

${candidate.description}

## Funcionalidades Implementadas e Testadas
1. \`${featureA.featureKey}\` — ${featureA.name} (\`${featARel}\`)
2. \`${featureB.featureKey}\` — ${featureB.name} (\`${featBRel}\`)
- **Suíte de Testes:** \`${testRel}\`
`;
  writeChecked(path.join(pkgDir, 'README.md'), readme);

  return { packageDir: pkgDir, createdFiles, skipped: false, manifest };
}

/**
 * Mantém referências de projeto TypeScript isoladas por domínio (`packages/<domain>/tsconfig.json`)
 * sem sobrecarregar o `tsconfig.json` principal da aplicação React/Vite.
 */
export function syncDomainTypeScriptConfigs(rootDir: string): string[] {
  const packagesDir = path.join(rootDir, 'packages');
  if (!fs.existsSync(packagesDir)) return [];

  const domainEntries = fs
    .readdirSync(packagesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const updated: string[] = [];
  for (const domain of domainEntries) {
    const domainDir = path.join(packagesDir, domain);
    const domainTsconfig = path.join(domainDir, 'tsconfig.json');
    const desired = JSON.stringify(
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
        include: ['*/src/**/*.ts', '*/tests/**/*.ts']
      },
      null,
      2
    ) + '\n';

    const existing = fs.existsSync(domainTsconfig) ? fs.readFileSync(domainTsconfig, 'utf8') : '';
    if (existing !== desired) {
      fs.writeFileSync(domainTsconfig, desired, 'utf8');
      updated.push(path.relative(rootDir, domainTsconfig));
    }
  }

  return updated;
}
