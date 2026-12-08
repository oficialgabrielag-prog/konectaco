# Gestor de Marcos e Candidaturas de Projetos (`projects.project_milestone_fsm`)

- **Domínio:** Projetos (`projects` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 84

Controla estados de candidatura, aprovação em equipa e entrega verificável de marcos em projetos.

## Funcionalidades Implementadas e Testadas
1. `projects.project_milestone_fsm.core_engine` — Máquina de Estados de ProjectMilestoneItem (`src/projectMilestoneFsmStateMachine.service.ts`)
2. `projects.project_milestone_fsm.batch_audit` — Auditoria e Consolidação em Lote de ProjectMilestoneItem (`src/projectMilestoneFsmBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/project-milestone-fsm.test.ts`
