# Classificador Léxico de Risco Preventivo — Ciclo de Estados (Núcleo Base) (`moderation.keyword_risk_scanner_lifecycle_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 94

Transições auditáveis de estado sem regressões inválidas para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_lifecycle_core_engine.core_engine` — Máquina de Estados de ContentTextSample (`src/keywordRiskScannerLifecycleCoreEngineStateMachine.service.ts`)
2. `moderation.keyword_risk_scanner_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-lifecycle-core-engine.test.ts`
