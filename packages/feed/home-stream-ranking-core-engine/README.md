# Stream Principal — Pontuação e Prioridade (Núcleo Base) (`feed.home_stream_ranking_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Pontuação determinística baseada em sinais reais para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_ranking_core_engine.core_engine` — Motor de Pontuação de HomeFeedEntry (`src/homeStreamRankingCoreEngineScorer.service.ts`)
2. `feed.home_stream_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-ranking-core-engine.test.ts`
