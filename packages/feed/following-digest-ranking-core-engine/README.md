# Resumo de Seguidos — Pontuação e Prioridade (Núcleo Base) (`feed.following_digest_ranking_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Pontuação determinística baseada em sinais reais para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_ranking_core_engine.core_engine` — Motor de Pontuação de FollowingFeedSlice (`src/followingDigestRankingCoreEngineScorer.service.ts`)
2. `feed.following_digest_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-ranking-core-engine.test.ts`
