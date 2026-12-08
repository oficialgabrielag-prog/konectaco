# Agregador de Presenças e Lotação de Eventos (`events.event_attendance_rollup`)

- **Domínio:** Eventos (`events` → Supabase `social`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 88

Calcula confirmações válidas, lista de espera e taxa de ocupação real de eventos comunitários.

## Funcionalidades Implementadas e Testadas
1. `events.event_attendance_rollup.core_engine` — Agregador de Métricas de EventAttendanceSnapshot (`src/eventAttendanceRollupRollup.service.ts`)
2. `events.event_attendance_rollup.batch_audit` — Auditoria e Consolidação em Lote de EventAttendanceSnapshot (`src/eventAttendanceRollupBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/event-attendance-rollup.test.ts`
