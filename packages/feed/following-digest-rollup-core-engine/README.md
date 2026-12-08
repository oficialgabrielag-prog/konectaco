# Resumo de Seguidos — Agregação de Métricas (Núcleo Base) (`feed.following_digest_rollup_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 98

Consolidação matemática de contadores reais para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_rollup_core_engine.core_engine` — Agregador de Métricas de FollowingFeedSlice (`src/followingDigestRollupCoreEngineRollup.service.ts`)
2. `feed.following_digest_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-rollup-core-engine.test.ts`
