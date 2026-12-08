# Filtro de Palavras e Perfis Silenciados — Pontuação e Prioridade (Núcleo Base) (`feed.mute_filter_ranking_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Pontuação determinística baseada em sinais reais para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_ranking_core_engine.core_engine` — Motor de Pontuação de FeedMuteRule (`src/muteFilterRankingCoreEngineScorer.service.ts`)
2. `feed.mute_filter_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-ranking-core-engine.test.ts`
