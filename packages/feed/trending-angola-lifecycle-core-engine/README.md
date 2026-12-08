# Tendências Locais Angola — Ciclo de Estados (Núcleo Base) (`feed.trending_angola_lifecycle_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 98

Transições auditáveis de estado sem regressões inválidas para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_lifecycle_core_engine.core_engine` — Máquina de Estados de TrendingTopicWindow (`src/trendingAngolaLifecycleCoreEngineStateMachine.service.ts`)
2. `feed.trending_angola_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-lifecycle-core-engine.test.ts`
