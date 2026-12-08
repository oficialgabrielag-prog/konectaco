# Tendências Locais Angola — Pontuação e Prioridade (Núcleo Base) (`feed.trending_angola_ranking_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Pontuação determinística baseada em sinais reais para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_ranking_core_engine.core_engine` — Motor de Pontuação de TrendingTopicWindow (`src/trendingAngolaRankingCoreEngineScorer.service.ts`)
2. `feed.trending_angola_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-ranking-core-engine.test.ts`
