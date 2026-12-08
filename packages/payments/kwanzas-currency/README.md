# Motor de Moeda Kwanza (AOA) e IBAN Angola (`payments.kwanzas_currency`)

- **Domínio:** Pagamentos (`payments` → Supabase `commerce`)
- **Versão:** 1.0.0
- **Estado:** active

Formatação, aritmética exata em cêntimos e validação estrutural de IBAN angolano (AO06) para planos e verificações.

## Funcionalidades
### `payments.aoa_currency_engine` — Formatação AOA e Validação IBAN AO06
Converte valores entre Kwanzas e cêntimos sem erros de ponto flutuante, formata em PT-AO e valida IBAN de Angola.
- **Implementação:** `src/aoaCurrency.service.ts`
- **Testes:** `tests/aoaCurrency.test.ts`
- **Critérios de aceitação:**
  - Formatar valores positivos em Kwanzas (Kz) de forma determinística
  - Converter AOA <-> cêntimos sem perda de precisão decimal
  - Validar prefixo AO06 e comprimento de 25 caracteres no IBAN angolano
