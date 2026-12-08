# Deduplicador de Denúncias por Alvo — Agregação de Métricas (Núcleo Base) (`moderation.report_dedup_queue_rollup_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 94

Consolidação matemática de contadores reais para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_rollup_core_engine.core_engine` — Agregador de Métricas de ModerationReportKey (`src/reportDedupQueueRollupCoreEngineRollup.service.ts`)
2. `moderation.report_dedup_queue_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-rollup-core-engine.test.ts`
