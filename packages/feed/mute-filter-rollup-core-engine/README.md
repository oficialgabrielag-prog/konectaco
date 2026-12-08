# Filtro de Palavras e Perfis Silenciados — Agregação de Métricas (Núcleo Base) (`feed.mute_filter_rollup_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 98

Consolidação matemática de contadores reais para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_rollup_core_engine.core_engine` — Agregador de Métricas de FeedMuteRule (`src/muteFilterRollupCoreEngineRollup.service.ts`)
2. `feed.mute_filter_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-rollup-core-engine.test.ts`
