# Classificador Léxico de Risco Preventivo — Quotas e Anti-Abuso (Núcleo Base) (`moderation.keyword_risk_scanner_quota_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Controlo de capacidade e janela anti-rajada para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_quota_core_engine.core_engine` — Controlador de Quotas de ContentTextSample (`src/keywordRiskScannerQuotaCoreEngineQuota.service.ts`)
2. `moderation.keyword_risk_scanner_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-quota-core-engine.test.ts`
