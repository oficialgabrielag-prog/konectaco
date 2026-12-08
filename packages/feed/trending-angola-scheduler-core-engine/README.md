# Tendências Locais Angola — Fila e Agendamento (Núcleo Base) (`feed.trending_angola_scheduler_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 98

Agendamento priorizado e controlo de tentativas para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_scheduler_core_engine.core_engine` — Fila Prioritária de TrendingTopicWindow (`src/trendingAngolaSchedulerCoreEngineScheduler.service.ts`)
2. `feed.trending_angola_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-scheduler-core-engine.test.ts`
