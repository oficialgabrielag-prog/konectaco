# Motor de Paginação e Deduplicação do Feed (`feed.cursor_pagination`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Versão:** 1.0.0
- **Estado:** active

Paginação baseada em cursor temporal, deduplicação por ID e limites seguros para redes móveis.

## Funcionalidades
### `feed.cursor_dedup_window` — Janela de Cursor e Deduplicação Cronológica
Mescla páginas do feed sem duplicar publicações nem perder a ordenação por data.
- **Implementação:** `src/cursorWindow.service.ts`
- **Testes:** `tests/cursorWindow.test.ts`
- **Critérios de aceitação:**
  - Limitar tamanho de página entre 1 e 50 registos
  - Mesclar páginas mantendo o primeiro registo único por id e ordenação decrescente
