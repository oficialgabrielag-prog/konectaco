# KONECTA Angola — Arquitetura de Expansão Modular (Meta: 500.000 Ficheiros / 1.000.000 Funcionalidades)

## 1. Inventário e Histórico de Lotes
- **Pré-Lote 1**: `106` ficheiros no repositório
- **Após Lote 1**: `115` ficheiros (`platformRegistry`, `inputGuards`, `catalog`, `registryService`, `PlatformRegistryPanel`, `tests/`)
- **Após Lote-Piloto (`pilot-001`)**: `144` ficheiros (`ecosystem.ts`, `statsService`, `blocksService`, `konecta-expand.ts`, 3 pacotes em `packages/`, `checkpoints/`)
- **Pré-Lote 2 Checkpoint**: `checkpoints/pre-batch-002.json`
- **Stack Preservada**: Supabase (`rrczdshxyuamtomuswmv.supabase.co`), Cloudinary, React 19, TypeScript, Vite 8, Tailwind CSS v4, `@google/genai`, PWA (`src/sw.ts`). Sem Cloudflare ou D1.

---

## 2. Extração Progressiva do Cliente Central (`src/lib/d1Client.ts`)
Serviços já extraídos para `src/domains/` mantendo 100% de compatibilidade via delegação em `d1Client.ts`:
- `stats` → `src/domains/analytics/statsService.ts`
- `blocks` → `src/domains/security/blocksService.ts`
- `reports` → `src/domains/moderation/reportsService.ts`
- `notifications` → `src/domains/notifications/notificationsService.ts`
- `settings` → `src/domains/security/settingsService.ts`
- `search` → `src/domains/search/searchService.ts`

---

## 3. Pacotes Modulares Verificados (`packages/`)
- **Lote-Piloto (`pilot`)**:
  - `packages/payments/kwanzas-currency` (`payments.aoa_currency_engine`)
  - `packages/accessibility/a11y-preferences` (`accessibility.reading_profile`)
  - `packages/analytics/engagement-score` (`analytics.community_health_index`)
- **Lote 2 (`batch2`)**:
  - `packages/feed/cursor-pagination` (`feed.cursor_dedup_window`)
  - `packages/posts/mention-parser` (`posts.mention_and_hashtag_extractor`)
  - `packages/moderation/rate-guard` (`moderation.sliding_window_rate_limit`)
  - `packages/ai/prompt-budget` (`ai.prompt_cost_and_sanitization`)

---

## 4. Comandos de Automação e Auditoria
- `npm run expand -- audit` — Conta ficheiros físicos e deteta ficheiros vazios ou duplicados.
- `npm run expand -- checkpoint <nome>` — Grava snapshot de ficheiros antes/depois de lotes.
- `npm run expand -- pilot` — Executa o Lote-Piloto.
- `npm run expand -- batch2` — Executa o Lote 2 e gera checkpoint.
- `npm run expand -- verify` — Compila (`tsc -p`) e testa todos os pacotes isoladamente.
- `npm run expand -- report` — Gera relatório estruturado do ecossistema e pacotes.
- `npm test` — Executa a suíte principal em `tests/*.test.ts`.
