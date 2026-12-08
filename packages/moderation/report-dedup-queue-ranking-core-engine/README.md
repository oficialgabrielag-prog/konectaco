# Deduplicador de Denúncias por Alvo — Pontuação e Prioridade (Núcleo Base) (`moderation.report_dedup_queue_ranking_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Pontuação determinística baseada em sinais reais para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_ranking_core_engine.core_engine` — Motor de Pontuação de ModerationReportKey (`src/reportDedupQueueRankingCoreEngineScorer.service.ts`)
2. `moderation.report_dedup_queue_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-ranking-core-engine.test.ts`
