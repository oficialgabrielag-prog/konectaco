# Controlador de Prazo de Recursos de Moderação — Pontuação e Prioridade (Núcleo Base) (`moderation.appeal_sla_tracker_ranking_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Pontuação determinística baseada em sinais reais para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_ranking_core_engine.core_engine` — Motor de Pontuação de ModerationAppealTicket (`src/appealSlaTrackerRankingCoreEngineScorer.service.ts`)
2. `moderation.appeal_sla_tracker_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-ranking-core-engine.test.ts`
