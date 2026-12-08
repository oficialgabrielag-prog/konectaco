# Portão de Privacidade de Mensagens Diretas — Quotas e Anti-Abuso (Núcleo Base) (`messages.dm_privacy_gate_quota_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Controlo de capacidade e janela anti-rajada para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_quota_core_engine.core_engine` — Controlador de Quotas de DmEligibilityCheck (`src/dmPrivacyGateQuotaCoreEngineQuota.service.ts`)
2. `messages.dm_privacy_gate_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-quota-core-engine.test.ts`
