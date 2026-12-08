# Tendências Locais Angola — Agregação de Métricas (Núcleo Base) (`feed.trending_angola_rollup_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 98

Consolidação matemática de contadores reais para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_rollup_core_engine.core_engine` — Agregador de Métricas de TrendingTopicWindow (`src/trendingAngolaRollupCoreEngineRollup.service.ts`)
2. `feed.trending_angola_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-rollup-core-engine.test.ts`
