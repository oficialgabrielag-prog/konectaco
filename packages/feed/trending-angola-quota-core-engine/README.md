# Tendências Locais Angola — Quotas e Anti-Abuso (Núcleo Base) (`feed.trending_angola_quota_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Controlo de capacidade e janela anti-rajada para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_quota_core_engine.core_engine` — Controlador de Quotas de TrendingTopicWindow (`src/trendingAngolaQuotaCoreEngineQuota.service.ts`)
2. `feed.trending_angola_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-quota-core-engine.test.ts`
