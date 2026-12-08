# Sincronização de Guardados — Pontuação e Prioridade (Núcleo Base) (`feed.bookmark_sync_ranking_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Pontuação determinística baseada em sinais reais para sincronização de guardados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.bookmark_sync_ranking_core_engine.core_engine` — Motor de Pontuação de SavedFeedEntry (`src/bookmarkSyncRankingCoreEngineScorer.service.ts`)
2. `feed.bookmark_sync_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de SavedFeedEntry (`src/bookmarkSyncRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/bookmark-sync-ranking-core-engine.test.ts`
