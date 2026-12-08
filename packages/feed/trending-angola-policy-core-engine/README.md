# Tendências Locais Angola — Políticas de Acesso (Núcleo Base) (`feed.trending_angola_policy_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 98

Matriz de permissões e privacidade verificável para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_policy_core_engine.core_engine` — Matriz de Políticas de TrendingTopicWindow (`src/trendingAngolaPolicyCoreEnginePolicy.service.ts`)
2. `feed.trending_angola_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-policy-core-engine.test.ts`
