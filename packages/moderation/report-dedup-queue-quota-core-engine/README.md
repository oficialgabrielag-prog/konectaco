# Deduplicador de Denúncias por Alvo — Quotas e Anti-Abuso (Núcleo Base) (`moderation.report_dedup_queue_quota_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Controlo de capacidade e janela anti-rajada para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_quota_core_engine.core_engine` — Controlador de Quotas de ModerationReportKey (`src/reportDedupQueueQuotaCoreEngineQuota.service.ts`)
2. `moderation.report_dedup_queue_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-quota-core-engine.test.ts`
