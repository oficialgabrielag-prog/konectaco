# Oficina de Trabalho dos Agentes — motor servidor v1

## Estado da implementação

A Oficina está ligada a um novo serviço Supabase Edge Function `konecta-agent-workbench`, versão 3, publicado com `verify_jwt = true`. O serviço é adicional e não substitui nem modifica `konecta-ai-control-center`, `konecta-ai-operations` ou o worker actual dos agentes.

## Capacidades activas

1. A interface administrativa permite seleccionar um dos agentes activos e enviar até oito ficheiros de código para análise.
2. O servidor volta a validar a sessão Supabase e a função administrativa (`is_konecta_admin()` ou `user_roles`); não confia numa flag enviada pelo browser.
3. O servidor valida extensão, caminho relativo (apenas `src/`), tamanho e padrões de credenciais. Limites: 60 KB por ficheiro, 200 KB no conjunto e oito propostas por hora por administrador.
4. O conteúdo seleccionado é enviado ao Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) para gerar um diff mínimo. O código-fonte é tratado como conteúdo não confiável, não como instruções.
5. O servidor verifica se o diff só altera ficheiros fornecidos, sem criação, remoção, renomeação ou path traversal.
6. O servidor guarda o patch, o agente, o objectivo, a lista de ficheiros, os tamanhos e hashes SHA-256. O conteúdo original dos ficheiros não é persistido.
7. As propostas ficam pendentes de revisão. O administrador pode aprovar ou rejeitar; propostas com alertas de risco não podem ser aprovadas neste fluxo.
8. Só uma proposta aprovada e sem alertas pode ser exportada. A exportação devolve o patch para tratamento manual.
9. Eventos de criação, decisão e exportação ficam registados na tabela de auditoria.

## Segurança e isolamento

- A função exige JWT válido (`verify_jwt = true`) e autorização administrativa verificada no servidor.
- As tabelas `public.konecta_agent_workspace_proposals` e `public.konecta_agent_workspace_events` têm RLS activo e não concedem SELECT/INSERT/UPDATE a `anon` ou `authenticated`; apenas `service_role` tem os privilégios usados pela Edge Function.
- O serviço não recebe nem expõe a chave service_role no frontend.
- Não executa comandos, scripts, npm, bun, testes, lint ou build.
- Não aplica patches em ficheiros do servidor, não altera o frontend publicado e não faz deploy.
- A aprovação é para exportação do patch, não para aplicação automática em produção.
- O código seleccionado é transmitido ao serviço Supabase e ao Cloudflare Workers AI para geração da proposta. Não anexar segredos, dados pessoais ou ficheiros `.env`.
- O CYBER GUARD continua pausado e, por isso, o servidor recusa pedidos de proposta por esse agente até ser activado e autorizado separadamente.

## Limitações ainda existentes

Esta versão é um motor de leitura contextual e geração/revisão de propostas, não um executor autónomo completo. O executor de build/testes descartável ainda não existe. Para essa etapa será necessário um serviço separado com contentor efémero, sem segredos de produção, sem acesso de rede por defeito, limites de CPU/memória/tempo e recolha de logs. A aprovação deverá ficar vinculada ao hash exacto do patch antes de qualquer canal de aplicação.

## Ficheiros e serviços adicionados

- `src/domains/ai/components/AgentWorkspacePanel.tsx` — interface ligada ao serviço servidor.
- `supabase/functions/konecta-agent-workbench/index.ts` — Edge Function administrativa.
- `supabase/functions/konecta-agent-workbench/README.md` — contrato e limites do serviço.
- `supabase/migrations/202612070001_create_private_agent_workspace.sql` — tabelas e auditoria iniciais.
- `supabase/migrations/202612070002_expose_agent_workspace_tables_privately.sql` — tabelas movidas para `public`, com RLS e privilégios restritos ao service role.

## Validação efectuada

- Edge Function publicada como versão 3, estado ACTIVE, `verify_jwt = true`.
- Confirmado no PostgreSQL que as duas tabelas novas têm RLS activo, sem SELECT para `anon` e `authenticated`, com SELECT para `service_role`.
- Confirmado que existem 11 agentes activos com execução habilitada e que `cyber_guard` permanece pausado/desabilitado.
- Ficheiro TSX da interface e fonte da Edge Function passaram a verificação de sintaxe/transpilação TypeScript.
- O teste HTTP externo não pôde ser executado neste ambiente porque a resolução DNS para o endpoint Supabase não está disponível.
- O build integral Vite continua por validar porque o ZIP não contém `node_modules`.
