# Calculadora de Suspensão Progressiva — Pontuação e Prioridade (Núcleo Base) (`moderation.cooldown_penalty_calc_ranking_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Pontuação determinística baseada em sinais reais para calculadora de suspensão progressiva no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.cooldown_penalty_calc_ranking_core_engine.core_engine` — Motor de Pontuação de StrikePenaltyInput (`src/cooldownPenaltyCalcRankingCoreEngineScorer.service.ts`)
2. `moderation.cooldown_penalty_calc_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de StrikePenaltyInput (`src/cooldownPenaltyCalcRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/cooldown-penalty-calc-ranking-core-engine.test.ts`
