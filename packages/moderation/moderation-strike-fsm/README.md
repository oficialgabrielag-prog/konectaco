# Escalonamento de Penalizações e Recursos de Moderação (`moderation.moderation_strike_fsm`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 94

Processa alertas, suspensões temporárias, revisões de apelo e reposição de conta de forma auditável.

## Funcionalidades Implementadas e Testadas
1. `moderation.moderation_strike_fsm.core_engine` — Máquina de Estados de ModerationCaseWorkflow (`src/moderationStrikeFsmStateMachine.service.ts`)
2. `moderation.moderation_strike_fsm.batch_audit` — Auditoria e Consolidação em Lote de ModerationCaseWorkflow (`src/moderationStrikeFsmBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/moderation-strike-fsm.test.ts`
