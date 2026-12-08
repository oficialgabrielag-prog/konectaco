# Filtro de Palavras e Perfis Silenciados — Fila e Agendamento (Núcleo Base) (`feed.mute_filter_scheduler_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 98

Agendamento priorizado e controlo de tentativas para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_scheduler_core_engine.core_engine` — Fila Prioritária de FeedMuteRule (`src/muteFilterSchedulerCoreEngineScheduler.service.ts`)
2. `feed.mute_filter_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-scheduler-core-engine.test.ts`
