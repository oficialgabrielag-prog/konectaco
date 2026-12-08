# Normalizador e Guardião de Webhooks Externos (`integrations.integrations_webhook_verifier`)

- **Domínio:** Integrações (`integrations` → Supabase `infrastructure`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 75

Valida janela anti-replay, idempotência por chave de evento e assinatura em integrações externas.

## Funcionalidades Implementadas e Testadas
1. `integrations.integrations_webhook_verifier.core_engine` — Validação Estrita de WebhookEnvelope (`src/integrationsWebhookVerifierValidator.service.ts`)
2. `integrations.integrations_webhook_verifier.batch_audit` — Auditoria e Consolidação em Lote de WebhookEnvelope (`src/integrationsWebhookVerifierBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/integrations-webhook-verifier.test.ts`
