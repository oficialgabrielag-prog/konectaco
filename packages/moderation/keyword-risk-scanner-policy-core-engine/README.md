# Classificador Léxico de Risco Preventivo — Políticas de Acesso (Núcleo Base) (`moderation.keyword_risk_scanner_policy_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 94

Matriz de permissões e privacidade verificável para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_policy_core_engine.core_engine` — Matriz de Políticas de ContentTextSample (`src/keywordRiskScannerPolicyCoreEnginePolicy.service.ts`)
2. `moderation.keyword_risk_scanner_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-policy-core-engine.test.ts`
