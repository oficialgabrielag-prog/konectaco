# Sincronizador de Progresso e Marcadores de Leitura (`book_reader.book_reader_bookmark_rollup`)

- **Domínio:** Leitor de Livros (`book_reader` → Supabase `library`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 84

Calcula percentagem real de leitura por capítulo/página e consolida marcadores do leitor online.

## Funcionalidades Implementadas e Testadas
1. `book_reader.book_reader_bookmark_rollup.core_engine` — Agregador de Métricas de ReadingProgressMetric (`src/bookReaderBookmarkRollupRollup.service.ts`)
2. `book_reader.book_reader_bookmark_rollup.batch_audit` — Auditoria e Consolidação em Lote de ReadingProgressMetric (`src/bookReaderBookmarkRollupBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/book-reader-bookmark-rollup.test.ts`
