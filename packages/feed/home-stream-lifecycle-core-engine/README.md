# Stream Principal — Ciclo de Estados (Núcleo Base) (`feed.home_stream_lifecycle_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 98

Transições auditáveis de estado sem regressões inválidas para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_lifecycle_core_engine.core_engine` — Máquina de Estados de HomeFeedEntry (`src/homeStreamLifecycleCoreEngineStateMachine.service.ts`)
2. `feed.home_stream_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-lifecycle-core-engine.test.ts`
