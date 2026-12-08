# Controlador de Sessão e Sinalização de Chamadas (`calls.call_webrtc_signaling_fsm`)

- **Domínio:** Chamadas (`calls` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 93

Gere estados de chamada áudio/vídeo WebRTC, toques, aceitação, reconexão e encerramento limpo.

## Funcionalidades Implementadas e Testadas
1. `calls.call_webrtc_signaling_fsm.core_engine` — Máquina de Estados de CallSessionState (`src/callWebrtcSignalingFsmStateMachine.service.ts`)
2. `calls.call_webrtc_signaling_fsm.batch_audit` — Auditoria e Consolidação em Lote de CallSessionState (`src/callWebrtcSignalingFsmBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/call-webrtc-signaling-fsm.test.ts`
