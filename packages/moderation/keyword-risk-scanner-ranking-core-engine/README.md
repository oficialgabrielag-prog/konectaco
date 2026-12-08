# Classificador Léxico de Risco Preventivo — Pontuação e Prioridade (Núcleo Base) (`moderation.keyword_risk_scanner_ranking_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Pontuação determinística baseada em sinais reais para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_ranking_core_engine.core_engine` — Motor de Pontuação de ContentTextSample (`src/keywordRiskScannerRankingCoreEngineScorer.service.ts`)
2. `moderation.keyword_risk_scanner_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-ranking-core-engine.test.ts`
