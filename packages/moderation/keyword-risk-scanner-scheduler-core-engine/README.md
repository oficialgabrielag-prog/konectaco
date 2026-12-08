# Classificador Léxico de Risco Preventivo — Fila e Agendamento (Núcleo Base) (`moderation.keyword_risk_scanner_scheduler_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 94

Agendamento priorizado e controlo de tentativas para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_scheduler_core_engine.core_engine` — Fila Prioritária de ContentTextSample (`src/keywordRiskScannerSchedulerCoreEngineScheduler.service.ts`)
2. `moderation.keyword_risk_scanner_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-scheduler-core-engine.test.ts`
