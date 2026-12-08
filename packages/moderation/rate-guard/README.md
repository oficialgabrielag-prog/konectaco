# Controlo de Frequência Anti-Spam (`moderation.client_rate_guard`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Versão:** 1.0.0
- **Estado:** active

Limitador de janela deslizante em memória para prevenir rajadas de publicações, comentários e denúncias.

## Funcionalidades
### `moderation.sliding_window_rate_limit` — Limitador de Taxa por Janela Deslizante
Bloqueia ações repetitivas acima do limite configurado dentro de uma janela temporal em memória.
- **Implementação:** `src/rateGuard.service.ts`
- **Testes:** `tests/rateGuard.test.ts`
- **Critérios de aceitação:**
  - Permitir ações até ao limite máximo dentro da janela temporal
  - Bloquear excedentes indicando tempo restante até à próxima tentativa
