# KONECTA — Auditoria da integração dos agentes com o frontend

Data da análise: 07/12/2026
Base: código-fonte incluído em `KONECTA-notificacoes-links-diretos.zip`.

## O que o frontend já faz

- `src/pages/Admin.tsx` apresenta duas áreas distintas: **Agentes Inteligentes** e **Centro de Operações dos Agentes**.
- `KonectaAIAgentsPanel.tsx` consulta estado, agentes, tarefas e aprovações através de `konecta-ai-control-center`.
- O painel permite pedir uma pré-visualização (`draft`), registar uma tarefa na fila (`enqueue`) e cancelar tarefas pendentes.
- `AgentOperationsCenter.tsx` consulta métricas e relatórios através de `konecta-ai-operations`; o botão de ciclo imediato pede uma recolha operacional.
- A interface informa que as pré-visualizações não publicam conteúdos nem alteram contas ou dados.

## Limite importante encontrado

A integração existente **não dá aos agentes acesso ao código-fonte do frontend**. As operações `draft` e `enqueue` enviam instruções ao serviço remoto, mas o código deste ZIP não inclui os handlers Supabase `konecta-ai-control-center` nem `konecta-ai-operations`. Também não existe neste pacote um editor de código, leitor de ficheiros para os agentes, mecanismo de patch, execução de testes por agente ou publicação de alterações.

Por isso, a existência dos dois painéis não prova que os agentes conseguem abrir, corrigir, testar ou publicar ficheiros React/TypeScript. Não foi feita qualquer alteração no site publicado nem no backend remoto.

## Ajustes aplicados neste pacote

- Acrescentado o rótulo visual `cyber_guard` → **Protecção cibernética**, caso o serviço remoto devolva esse agente.
- Removidas referências fixas a “11 agentes” na interface e na documentação operacional; os totais devem vir dos dados devolvidos pelo serviço.
- Removido o valor predefinido fictício `11` quando o backend não fornece a contagem de agentes; a interface mostra `—` em vez de inventar um número.
- Mantidos os fluxos de pré-visualização, fila e observação existentes. Não foram concedidas permissões novas aos agentes.

## Validação

- Os três ficheiros TypeScript/TSX alterados passaram a transpilation TypeScript sem diagnósticos de sintaxe.
- `npm run build` não pôde ser concluído: o pacote não inclui `node_modules` e o executável `vite` não está instalado neste ambiente (`vite: not found`).
- O pacote contém `bun.lock`, mas não contém `package-lock.json`.
- Não foi feito deploy nem alterado qualquer serviço remoto.

## O que falta para os agentes trabalharem realmente no código

É necessário um serviço de trabalho de frontend, com acesso controlado aos ficheiros do pacote e operações separadas:
1. ler e indexar os ficheiros autorizados;
2. receber uma tarefa e devolver análise com caminhos e linhas concretas;
3. propor patches em formato diff, sem os aplicar automaticamente;
4. executar lint, testes e build numa cópia isolada;
5. apresentar o diff e os resultados para aprovação administrativa;
6. só depois da aprovação, exportar o pacote corrigido ou publicar através de um canal autorizado.

Até essa camada existir e ser testada, os agentes podem receber tarefas e produzir propostas, mas não devem ser descritos como editores autónomos do frontend.


## Implementação adicional: Oficina de Trabalho dos Agentes

A página administrativa `Oficina de Trabalho dos Agentes` foi ligada ao novo serviço servidor `konecta-agent-workbench` (versão 3 ACTIVE, `verify_jwt = true`). A interface envia ficheiros seleccionados para geração de propostas, lista propostas guardadas, apresenta diffs, permite aprovação/rejeição administrativa e exporta apenas patches aprovados sem alertas. O servidor valida o utilizador e a função administrativa, valida caminhos e conteúdo, guarda apenas o patch e os hashes do código de origem e regista eventos de auditoria.

A função não executa o patch, não corre testes/build e não publica alterações. O conteúdo seleccionado é enviado ao Cloudflare Workers AI para gerar a proposta; não devem ser enviados segredos nem dados pessoais. As tabelas novas têm RLS activo e não concedem acesso a `anon`/`authenticated`. O CYBER GUARD continua pausado, pelo que não pode gerar propostas. Ver `AGENT_WORKSPACE_IMPLEMENTATION.md` para os limites completos.
