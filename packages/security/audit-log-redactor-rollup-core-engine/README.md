# Redator de Segredos em Registos Técnicos — Agregação de Métricas (Núcleo Base) (`security.audit_log_redactor_rollup_core_engine`)

- **Domínio:** Segurança (`security` → Supabase `security`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 94

Consolidação matemática de contadores reais para redator de segredos em registos técnicos no domínio security.

## Funcionalidades Implementadas e Testadas
1. `security.audit_log_redactor_rollup_core_engine.core_engine` — Agregador de Métricas de LogRedactionSample (`src/auditLogRedactorRollupCoreEngineRollup.service.ts`)
2. `security.audit_log_redactor_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de LogRedactionSample (`src/auditLogRedactorRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/audit-log-redactor-rollup-core-engine.test.ts`
