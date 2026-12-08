# Sincronização de Guardados — Quotas e Anti-Abuso (Núcleo Base) (`feed.bookmark_sync_quota_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Controlo de capacidade e janela anti-rajada para sincronização de guardados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.bookmark_sync_quota_core_engine.core_engine` — Controlador de Quotas de SavedFeedEntry (`src/bookmarkSyncQuotaCoreEngineQuota.service.ts`)
2. `feed.bookmark_sync_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de SavedFeedEntry (`src/bookmarkSyncQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/bookmark-sync-quota-core-engine.test.ts`
