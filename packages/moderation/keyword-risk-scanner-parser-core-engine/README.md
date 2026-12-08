# Classificador Léxico de Risco Preventivo — Normalização e Análise (Núcleo Base) (`moderation.keyword_risk_scanner_parser_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 94

Normalização determinística de formato e protocolo para classificador léxico de risco preventivo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.keyword_risk_scanner_parser_core_engine.core_engine` — Normalizador e Analisador de ContentTextSample (`src/keywordRiskScannerParserCoreEngineParser.service.ts`)
2. `moderation.keyword_risk_scanner_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ContentTextSample (`src/keywordRiskScannerParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/keyword-risk-scanner-parser-core-engine.test.ts`
