# Portão de Privacidade de Mensagens Diretas — Normalização e Análise (Núcleo Base) (`messages.dm_privacy_gate_parser_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 95

Normalização determinística de formato e protocolo para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_parser_core_engine.core_engine` — Normalizador e Analisador de DmEligibilityCheck (`src/dmPrivacyGateParserCoreEngineParser.service.ts`)
2. `messages.dm_privacy_gate_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-parser-core-engine.test.ts`
