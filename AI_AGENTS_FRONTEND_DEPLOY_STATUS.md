# KONECTA — Estado da integração e Oficina dos Agentes

## Integração existente
- O painel administrativo mantém a área **Agentes Inteligentes** e o componente `KonectaAIAgentsPanel.tsx`.
- O serviço existente `konecta-ai-control-center` continua separado e não foi substituído.
- O centro de operações `konecta-ai-operations` também foi preservado.

## Oficina de Trabalho dos Agentes
- A área `AgentWorkspacePanel.tsx` foi ligada ao novo serviço Supabase `konecta-agent-workbench`, versão 3 ACTIVE.
- A função exige JWT (`verify_jwt = true`) e valida o papel administrativo no servidor.
- Foram acrescentadas duas tabelas para propostas e auditoria, com RLS activo e sem privilégios de leitura para `anon`/`authenticated`.
- Os agentes activos podem gerar propostas de patch a partir de ficheiros seleccionados; as propostas exigem revisão administrativa e apenas patches aprovados sem alertas podem ser exportados.
- O CYBER GUARD permanece pausado e é recusado pelo motor enquanto não estiver activado e autorizado.

## Limites actuais
- A função não executa código, comandos, lint, testes ou build.
- A função não aplica patches no servidor nem publica o frontend.
- O código-fonte seleccionado é enviado ao Cloudflare Workers AI para gerar a proposta; o original não é persistido, apenas patch e hashes.
- A publicação do frontend não foi iniciada nesta operação.

## Verificações
- A função está ACTIVE, versão 1, com `verify_jwt = true`.
- As duas tabelas novas foram confirmadas com RLS activo; `anon` e `authenticated` não têm SELECT; `service_role` tem o acesso necessário.
- Os 11 agentes regulares estão activos e com execução habilitada; `cyber_guard` está pausado/desabilitado.
- Os ficheiros TSX e Edge Function passaram verificação de sintaxe/transpilação TypeScript.
- O build integral Vite ainda não foi executado com sucesso porque as dependências não estão instaladas no ambiente de trabalho.
- O teste HTTP externo não pôde ser feito nesta sessão devido a falha de resolução DNS para o endpoint Supabase.
