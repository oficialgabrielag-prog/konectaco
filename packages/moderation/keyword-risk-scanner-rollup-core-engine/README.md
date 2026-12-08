# Classificador Léxico de Risco Preventivo — Agregação de Métricas (Núcleo Base) (`moderation.keyword_risk_scanner_rollup_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 94

Consolidação matemática de contadores reais para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_rollup_core_engine.core_engine` — Agregador de Métricas de ContentTextSample (`src/keywordRiskScannerRollupCoreEngineRollup.service.ts`)
2. `moderation.keyword_risk_scanner_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-rollup-core-engine.test.ts`
