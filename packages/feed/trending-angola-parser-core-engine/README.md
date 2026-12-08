# Tendências Locais Angola — Normalização e Análise (Núcleo Base) (`feed.trending_angola_parser_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 98

Normalização determinística de formato e protocolo para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_parser_core_engine.core_engine` — Normalizador e Analisador de TrendingTopicWindow (`src/trendingAngolaParserCoreEngineParser.service.ts`)
2. `feed.trending_angola_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-parser-core-engine.test.ts`
