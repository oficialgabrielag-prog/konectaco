# Stream Principal — Agregação de Métricas (Núcleo Base) (`feed.home_stream_rollup_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 98

Consolidação matemática de contadores reais para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_rollup_core_engine.core_engine` — Agregador de Métricas de HomeFeedEntry (`src/homeStreamRollupCoreEngineRollup.service.ts`)
2. `feed.home_stream_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-rollup-core-engine.test.ts`
