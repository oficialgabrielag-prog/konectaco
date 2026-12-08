# Filtro de Palavras e Perfis Silenciados — Normalização e Análise (Núcleo Base) (`feed.mute_filter_parser_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 98

Normalização determinística de formato e protocolo para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_parser_core_engine.core_engine` — Normalizador e Analisador de FeedMuteRule (`src/muteFilterParserCoreEngineParser.service.ts`)
2. `feed.mute_filter_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-parser-core-engine.test.ts`
