# Deduplicador de Denúncias por Alvo — Normalização e Análise (Núcleo Base) (`moderation.report_dedup_queue_parser_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 94

Normalização determinística de formato e protocolo para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_parser_core_engine.core_engine` — Normalizador e Analisador de ModerationReportKey (`src/reportDedupQueueParserCoreEngineParser.service.ts`)
2. `moderation.report_dedup_queue_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-parser-core-engine.test.ts`
