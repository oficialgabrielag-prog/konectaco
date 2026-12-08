# Formatador Regional e Pluralizador PT-AO (`i18n.i18n_pt_ao_formatter`)

- **Domínio:** Internacionalização (`i18n` → Supabase `core`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 74

Normaliza datas relativas, numerais e flexões de plural em Português de Angola e Inglês.

## Funcionalidades Implementadas e Testadas
1. `i18n.i18n_pt_ao_formatter.core_engine` — Normalizador e Analisador de LocaleMessageSpec (`src/i18nPtAoFormatterParser.service.ts`)
2. `i18n.i18n_pt_ao_formatter.batch_audit` — Auditoria e Consolidação em Lote de LocaleMessageSpec (`src/i18nPtAoFormatterBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/i18n-pt-ao-formatter.test.ts`
