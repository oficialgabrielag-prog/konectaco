# Filtro de Palavras e Perfis Silenciados — Ciclo de Estados (Núcleo Base) (`feed.mute_filter_lifecycle_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 98

Transições auditáveis de estado sem regressões inválidas para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_lifecycle_core_engine.core_engine` — Máquina de Estados de FeedMuteRule (`src/muteFilterLifecycleCoreEngineStateMachine.service.ts`)
2. `feed.mute_filter_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-lifecycle-core-engine.test.ts`
