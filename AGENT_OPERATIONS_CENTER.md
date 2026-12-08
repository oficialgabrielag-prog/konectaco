# KONECTA — Centro de Operações dos Agentes

## O que foi acrescentado

- Novo separador **Centro de Operações dos Agentes** no Painel de Administração.
- Cartões para os agentes configurados, com o último relatório, métricas, recomendações, estado e permissões.
- Histórico dos ciclos e das entregas guardadas no Supabase.
- Atualização automática da vista a cada 60 segundos.
- Botão administrativo para executar um ciclo de observação imediatamente.

## Backend publicado

- Supabase Edge Function: `konecta-ai-operations`.
- Esquema isolado: `konecta_ops`.
- Ciclo automático: a cada 5 minutos.
- Relatórios e métricas são armazenados apenas nas tabelas do novo esquema.
- O acesso ao painel é validado pela sessão Supabase e pelo papel `admin` ou `super_admin`.

## Limites atuais

Este primeiro centro operacional executa consultas agregadas e verificáveis ao banco de dados e grava relatórios para os agentes mapeados no serviço operacional. Não executa alterações gerais à aplicação, não publica conteúdos, não envia mensagens, não altera pagamentos, verificações, utilizadores, permissões ou código.

A moderação de publicações e comentários permanece no processo separado já existente, com permissão limitada à alteração do estado desses conteúdos.

Os relatórios concluídos representam consultas e processamento de métricas com sucesso; não significam que o agente tenha feito uma alteração na aplicação.

## Construção e publicação do frontend

Este pacote contém o código-fonte atualizado. Para gerar os ficheiros estáticos de produção, usar no diretório `konecta_src`:

```bash
npm install
npm run build
```

A pasta de saída é a configurada em `vite.config.ts`. O deploy atual da Netlify é do tipo manual/drop; o pacote-fonte não deve ser enviado como se fosse a pasta de saída já compilada.

## Verificação realizada

- A função operacional respondeu HTTP 200.
- O primeiro ciclo guardou 11 entregas: 9 concluídas, 2 a necessitar de atenção e 0 falhas.
- O ciclo agendado seguinte também guardou 11 entregas.
- As quatro tabelas do esquema `konecta_ops` têm RLS ativo.
- `anon` e `authenticated` não têm acesso direto às tabelas; o acesso de serviço é restrito ao backend.
- Os dois ficheiros TypeScript/TSX alterados passaram a verificação de sintaxe por transpilation TypeScript.
- A compilação Vite completa não foi executada neste ambiente porque as dependências npm não estavam disponíveis em cache e a instalação de dependências excedeu o tempo de execução.
