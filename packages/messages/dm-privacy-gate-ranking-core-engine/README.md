# Portão de Privacidade de Mensagens Diretas — Pontuação e Prioridade (Núcleo Base) (`messages.dm_privacy_gate_ranking_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Pontuação determinística baseada em sinais reais para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_ranking_core_engine.core_engine` — Motor de Pontuação de DmEligibilityCheck (`src/dmPrivacyGateRankingCoreEngineScorer.service.ts`)
2. `messages.dm_privacy_gate_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-ranking-core-engine.test.ts`
