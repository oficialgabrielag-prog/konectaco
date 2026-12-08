# Controlador de Prazo de Recursos de Moderação — Normalização e Análise (Núcleo Base) (`moderation.appeal_sla_tracker_parser_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 94

Normalização determinística de formato e protocolo para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_parser_core_engine.core_engine` — Normalizador e Analisador de ModerationAppealTicket (`src/appealSlaTrackerParserCoreEngineParser.service.ts`)
2. `moderation.appeal_sla_tracker_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-parser-core-engine.test.ts`
