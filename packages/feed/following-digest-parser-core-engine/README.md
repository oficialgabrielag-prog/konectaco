# Resumo de Seguidos — Normalização e Análise (Núcleo Base) (`feed.following_digest_parser_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 98

Normalização determinística de formato e protocolo para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_parser_core_engine.core_engine` — Normalizador e Analisador de FollowingFeedSlice (`src/followingDigestParserCoreEngineParser.service.ts`)
2. `feed.following_digest_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-parser-core-engine.test.ts`
