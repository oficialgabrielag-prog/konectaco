# Compositor de Carrossel Multimédia — Normalização e Análise (Núcleo Base) (`posts.carousel_composer_parser_core_engine`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 97

Normalização determinística de formato e protocolo para compositor de carrossel multimédia no domínio posts.

## Funcionalidades Implementadas e Testadas
1. `posts.carousel_composer_parser_core_engine.core_engine` — Normalizador e Analisador de PostCarouselSlide (`src/carouselComposerParserCoreEngineParser.service.ts`)
2. `posts.carousel_composer_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de PostCarouselSlide (`src/carouselComposerParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/carousel-composer-parser-core-engine.test.ts`
