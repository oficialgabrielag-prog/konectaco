# KONECTA — correção do retorno PayPal

## Alterações

1. `src/App.tsx`: o `PayPalPromotionReturnHandler` continua montado no fluxo sem sessão e agora também é montado no fluxo autenticado. Assim, o retorno `/?promotion=success&token=...` é processado depois de o utilizador regressar do PayPal com sessão iniciada.
2. `src/components/PromotePostButton.tsx`: os parâmetros `promotion` e `token` deixam de ser removidos antes da captura. São removidos apenas depois de `capture` devolver `status === "succeeded"`. Se a captura falhar ou ficar pendente, o token permanece no URL para permitir nova tentativa ao recarregar a página.
3. Cancelamentos continuam a limpar os parâmetros sem tentar capturar.

## Limites da validação

- Foram feitas verificações estáticas dos pontos alterados.
- O projeto não tinha `node_modules` no ZIP recebido; por isso não foi possível executar `npm run build` neste ambiente.
- Esta alteração corrige o tratamento do retorno no frontend. A confirmação final ainda depende da resposta real do PayPal e do webhook ativo no Supabase.
- Não foram alteradas funções, tabelas, credenciais ou transações no Supabase.
