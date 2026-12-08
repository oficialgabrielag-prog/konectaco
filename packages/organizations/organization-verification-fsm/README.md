# Ciclo de Verificação Institucional e NIF (`organizations.organization_verification_fsm`)

- **Domínio:** Organizações (`organizations` → Supabase `organizations`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 89

Controla estados de verificação de empresas, igrejas e movimentos desde submissão Didit até selo ativo.

## Funcionalidades Implementadas e Testadas
1. `organizations.organization_verification_fsm.core_engine` — Máquina de Estados de OrgVerificationWorkflow (`src/organizationVerificationFsmStateMachine.service.ts`)
2. `organizations.organization_verification_fsm.batch_audit` — Auditoria e Consolidação em Lote de OrgVerificationWorkflow (`src/organizationVerificationFsmBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/organization-verification-fsm.test.ts`
