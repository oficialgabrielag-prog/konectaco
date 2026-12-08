# Resumo de Seguidos — Quotas e Anti-Abuso (Núcleo Base) (`feed.following_digest_quota_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Controlo de capacidade e janela anti-rajada para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_quota_core_engine.core_engine` — Controlador de Quotas de FollowingFeedSlice (`src/followingDigestQuotaCoreEngineQuota.service.ts`)
2. `feed.following_digest_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-quota-core-engine.test.ts`
