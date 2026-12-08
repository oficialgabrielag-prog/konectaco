# Guarda de Segurança e Custo de Prompts de IA (`ai.prompt_budget_guard`)

- **Domínio:** Inteligência Artificial (`ai` → Supabase `ai`)
- **Versão:** 1.0.0
- **Estado:** active

Higieniza texto enviado a modelos de IA, estima tokens aproximados e aplica limites de orçamento por pedido.

## Funcionalidades
### `ai.prompt_cost_and_sanitization` — Sanitização e Orçamento de Tokens IA
Remove caracteres de controlo, trunca entradas excessivas e verifica teto máximo de tokens por chamada.
- **Implementação:** `src/promptBudget.service.ts`
- **Testes:** `tests/promptBudget.test.ts`
- **Critérios de aceitação:**
  - Truncar texto ao limite máximo de caracteres definido
  - Rejeitar pedidos quando a estimativa de tokens ultrapassar o orçamento máximo
