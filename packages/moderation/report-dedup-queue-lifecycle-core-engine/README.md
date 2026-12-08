# Deduplicador de Denúncias por Alvo — Ciclo de Estados (Núcleo Base) (`moderation.report_dedup_queue_lifecycle_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 94

Transições auditáveis de estado sem regressões inválidas para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_lifecycle_core_engine.core_engine` — Máquina de Estados de ModerationReportKey (`src/reportDedupQueueLifecycleCoreEngineStateMachine.service.ts`)
2. `moderation.report_dedup_queue_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-lifecycle-core-engine.test.ts`
