# Máquina de Estados de Entrega e Leitura de Mensagens (`messages.message_delivery_fsm`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Garante progressão monotónica de estados de mensagem: enviada, entregue e lida em tempo real.

## Funcionalidades Implementadas e Testadas
1. `messages.message_delivery_fsm.core_engine` — Máquina de Estados de MessageReceiptState (`src/messageDeliveryFsmStateMachine.service.ts`)
2. `messages.message_delivery_fsm.batch_audit` — Auditoria e Consolidação em Lote de MessageReceiptState (`src/messageDeliveryFsmBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/message-delivery-fsm.test.ts`
