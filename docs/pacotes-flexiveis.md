# Pacotes flexíveis, créditos por modalidade e venda rápida

Ramo `feature/flexible-packages-quick-sales`, a partir de `feature/pagamentos-e-datas` (b27a6fe, versão anterior recuperável).

## ESTADO: INTERROMPIDO NO MEIO (limite de uso). Só as regras; as telas novas NÃO existem.

Feito (regras): `modalidades.ts`, crédito de aula só no mesmo câmbio, aula guarda o crédito reservado e devolve na mesma linha;
`linhas.ts` e `precos.ts` (tabela, modelos, precedência, conferência do preço no domínio, retrato do preço na venda);
`vendaCompleta.ts` (venda + pagamento atômicos, chave contra envio repetido); `conversao.ts` (conversão e conferência de crédito antigo);
alerta de aulas sem pagamento que as cubra.

Verificado: `tsc` sem erros; 536 testes de regras aprovados. Os arquivos novos `precos.ts`, `vendaCompleta.ts` e `conversao.ts` AINDA NÃO TÊM TESTES PRÓPRIOS.
Lint, build e testes de navegador não foram rodados depois destas mudanças.

ATENÇÃO: neste ramo, crédito de aula antigo sem câmbio fica bloqueado e ainda não há tela para conferir.

Falta: testes das regras novas; montador de pacotes; telas de preços e modelos; venda rápida com pagamento na mesma tela;
ir ao financeiro do aluno após vender; ficha por modalidade, conferência e conversão; agenda começando pelo veículo; relatórios;
dados de demonstração; revisão visual; testes completos.

Decisões e achados:
- Taxas na liberação: mantida a regra existente (pagamento dividido na proporção; a parte das taxas não libera aula). Alternativa a decidir: quitar as taxas primeiro (libera menos e afetava o crédito de exame).
- Catálogo ilustrativo: aulas dos pacotes padrão declaradas manuais. Tabela inicial só com a aula avulsa A e B, com os valores que já existiam.
- O bloqueio de fechamento de caixa com Pix pendente, citado no pedido, não existe no código.
- Pagamento direcionado a um item específico (§15.2) não foi implementado.
- Cliques da venda rápida ANTES: 20 cliques em 13 interações (à vista em dinheiro), sem contar a navegação até o financeiro.
