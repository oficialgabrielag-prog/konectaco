# Validador Estrito de Claims e Sessão Supabase (`auth.auth_token_claims_validator`)

- **Domínio:** Autenticação (`auth` → Supabase `core`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 87

Verifica expiração temporal, UUID de utilizador e papel administrativo antes de ações sensíveis.

## Funcionalidades Implementadas e Testadas
1. `auth.auth_token_claims_validator.core_engine` — Validação Estrita de AuthSessionClaim (`src/authTokenClaimsValidatorValidator.service.ts`)
2. `auth.auth_token_claims_validator.batch_audit` — Auditoria e Consolidação em Lote de AuthSessionClaim (`src/authTokenClaimsValidatorBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/auth-token-claims-validator.test.ts`
