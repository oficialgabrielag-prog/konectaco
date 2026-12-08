# Classificador Léxico de Risco Preventivo — Validação Estrita (Núcleo Base) (`moderation.keyword_risk_scanner_validation_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 94

Validação estrutural e rejeição segura de entradas inválidas para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_validation_core_engine.core_engine` — Validação Estrita de ContentTextSample (`src/keywordRiskScannerValidationCoreEngineValidator.service.ts`)
2. `moderation.keyword_risk_scanner_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-validation-core-engine.test.ts`
