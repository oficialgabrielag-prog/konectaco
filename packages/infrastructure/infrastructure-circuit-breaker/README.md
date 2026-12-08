# Disjuntor de Resiliência para Serviços Externos (`infrastructure.infrastructure_circuit_breaker`)

- **Domínio:** Infraestrutura (`infrastructure` → Supabase `infrastructure`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 80

Isola falhas consecutivas em serviços externos abrindo circuito temporário e permitindo meia-abertura segura.

## Funcionalidades Implementadas e Testadas
1. `infrastructure.infrastructure_circuit_breaker.core_engine` — Máquina de Estados de CircuitBreakerState (`src/infrastructureCircuitBreakerStateMachine.service.ts`)
2. `infrastructure.infrastructure_circuit_breaker.batch_audit` — Auditoria e Consolidação em Lote de CircuitBreakerState (`src/infrastructureCircuitBreakerBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/infrastructure-circuit-breaker.test.ts`
