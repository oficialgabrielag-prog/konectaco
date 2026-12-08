# Stream Principal — Quotas e Anti-Abuso (Núcleo Base) (`feed.home_stream_quota_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Controlo de capacidade e janela anti-rajada para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_quota_core_engine.core_engine` — Controlador de Quotas de HomeFeedEntry (`src/homeStreamQuotaCoreEngineQuota.service.ts`)
2. `feed.home_stream_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-quota-core-engine.test.ts`
