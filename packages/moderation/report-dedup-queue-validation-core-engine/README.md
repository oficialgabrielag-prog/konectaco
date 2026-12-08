# Deduplicador de Denúncias por Alvo — Validação Estrita (Núcleo Base) (`moderation.report_dedup_queue_validation_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 94

Validação estrutural e rejeição segura de entradas inválidas para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_validation_core_engine.core_engine` — Validação Estrita de ModerationReportKey (`src/reportDedupQueueValidationCoreEngineValidator.service.ts`)
2. `moderation.report_dedup_queue_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-validation-core-engine.test.ts`
