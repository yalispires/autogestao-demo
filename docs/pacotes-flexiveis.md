# Pacotes flexíveis, créditos por tipo de aula e venda rápida (27/11/2026)

Ramo `feature/flexible-packages-quick-sales`, a partir de `feature/pagamentos-e-datas` (b27a6fe, versão anterior recuperável). Local, sem envio ao GitHub.

## Como era e o que foi corrigido
- Crédito de aula sem câmbio valia em qualquer veículo; os pacotes padrão não diziam o câmbio.
- A aula não guardava qual crédito usou: o cancelamento devolvia na primeira compra compatível.
- Algumas telas mostravam o preço atual do catálogo no lugar do vendido.
- A venda rápida registrava e pedia o pagamento em outra etapa, com a entrada vazia.

## Arquitetura
| Parte | Arquivo |
|---|---|
| Tipo de aula (categoria + câmbio, id estável, vindo do veículo) | `domain/modalidades.ts` |
| Linha de venda: item do catálogo ou bloco montado, com retrato do preço | `domain/linhas.ts` |
| Tabela de preços, modelos, precedência e conferência do preço | `domain/precos.ts` |
| Composição editada pelo montador | `domain/composicao.ts` |
| Venda + pagamento atômicos, chave contra envio repetido | `domain/vendaCompleta.ts` |
| Conversão manual/automático e conferência de crédito antigo | `domain/conversao.ts` |
| Saldo por tipo / demanda x frota | `domain/creditos.ts`, `domain/demanda.ts` |
| Montador e pagamento (telas) | `components/vendas/` |

O montador é um só: venda rápida, compra na ficha, matrícula completa e orçamento. A conversão de proposta de serviço usa a mesma tela de pagamento.

## Preços (precedência)
1. preço fechado do modelo (só com os blocos do modelo); 2. promoção vigente na quantidade exata; 3. tabela na quantidade exata (unidade vale mais que geral, modalidade mais que "Todas"); 4. quantidade sem preço: política escolhida (padrão: aula avulsa × quantidade); 5. preço digitado por gerente/gestor, registrado. Desconto uma vez, sobre os serviços; taxas sem desconto.
**A tabela inicial só tem a aula avulsa de carro (R$ 90) e moto (R$ 70)**, valores que já existiam, para os dois câmbios. Não há desconto por quantidade. C, D, E e simulador exigem preço autorizado.

## Créditos
- Só o mesmo tipo de aula. Compra mais antiga primeiro. A aula guarda o crédito e devolve na mesma linha.
- Liberação: regra já existente, proporcional ao pago confirmado, sem arredondar para cima; a parte das taxas não libera aula.
- Crédito antigo sem câmbio fica **a conferir** (bloqueado) até a gerência conferir na ficha. Antes de gravar no formato novo, o sistema guarda cópia em `autogestao:dados:v1:antes-dos-pacotes` (sem tela para restaurar).
- Aulas usadas ou marcadas acima do liberado (ex.: estorno) geram pendência; nada é desmarcado.
- Conversão: só mesma categoria, só aulas não usadas nem marcadas, gerente/gestor, com motivo. Origem: valor líquido proporcional do bloco (compra sem bloco: preço de tabela). Diferença a pagar vira cobrança à parte e o destino só libera paga; a favor do aluno vira pendência.

## Venda rápida: cliques (medidos no navegador, mesma venda de 1 serviço, à vista em dinheiro)
| | Cliques | Ações | Financeiro do aluno |
|---|---:|---:|---|
| Antes | 20 | 13 | navegar à parte |
| Depois | 9 | 7 | abre sozinho |

(Lista suspensa conta 2 cliques; campo de texto, 1.)

## Verificação
- `tsc` sem erros; lint 0 erros (93 avisos antigos); montagem do sistema concluída.
- Testes de regras: 576 aprovados.
- Navegador: 188 aprovados em três partes; depois foi acrescentado o teste da matrícula completa até o fim, aprovado.
- 79 telas em 7 larguras (360 a 1920) sem rolagem lateral, campo sem rótulo ou botão sem nome.
- Testes antigos alterados porque a regra mudou: veículo manual onde as aulas são manuais; fluxo novo de venda e conversão; 10 relatórios em vez de 8. `e2e/fixtures/demo.json` passou a informar o câmbio.

## Skills
`frontend-design` e `impeccable` carregadas (contexto do produto e piso de qualidade lidos; o verificador automático rodou nos arquivos novos). Regras de `web-design-guidelines` buscadas na fonte e usadas na construção; **não houve auditoria formal linha a linha**. Revisão visual por capturas corrigiu: resumo de pagamento enganoso, atalhos vazios e categoria pré-marcada. `relatorio-padrao` seguido nos dois relatórios novos (usam o modelo financeiro existente).

## Não feito ou parcial
- **Matrícula completa** usa o montador e abre o financeiro, mas o passo de pagamento é o antigo (combina a condição; o recebimento é feito depois no financeiro do aluno).
- Pagamento direcionado a um item específico (§15.2): não implementado.
- Bloqueio de fechamento de caixa com Pix pendente (§11.2, "preservar"): **não existe no código**; nada foi criado.
- Comprovante anexado ao Pix/cartão e recibo: não há (modelo do recibo pendente).
- Configurações comerciais em telas separadas (Preços e modelos; Meios de pagamento); as regras de liberação e conversão são fixas, sem configuração.
- Uma empresa só. Concorrência entre computadores e idempotência real dependem de servidor; a proteção vale neste navegador. A reserva do último crédito foi testada em sequência.
- Atalhos de agendamento passam todos pela mesma regra do domínio, mas nem cada botão tem teste de navegador. O teste da agenda pelo veículo cobre a lista vazia (carro automático).
- Cancelamento de venda inteira continua inexistente.

## Decisões pendentes
- Preços reais por quantidade, modalidade e câmbio.
- Taxas na liberação: manter proporcional ou quitar taxas primeiro.
- Pix com baixa automática (escolha anterior do dono) libera aula na hora, apesar de o pedido dizer para não confirmar só por escolher Pix: segue a regra de Meios de pagamento.
- Valor de origem na conversão de pacotes antigos.

## Ajustes do dono (27/11/2026, à tarde)
Substituem o que está acima onde houver diferença.
- **Comprar serviços** (ficha): sem botões de atalho e **sem pagamento**. "Concluir compra" registra com pagamento pendente e abre o **Caixa do aluno**; ao definir o pagamento lá, abre o Financeiro com a compra em destaque. "Como está contratando?" começa em Selecione.
- A categoria é perguntada antes do câmbio e da quantidade. Primeira habilitação (antes "Pacote inicial") e adição: A ou B. Mudança: D ou E. Matrícula completa pergunta o tipo de processo antes da categoria (primeira habilitação também aceita AB).
- **Standby:** caminhão (C), ACC e simulador. O gestor liga em Configurações e permissões > Categorias que a empresa trabalha. Não aparecem em vendas, propostas, preços nem nas listas de interesse. Veículos e cadastros existentes não mudam.
- **Exames:** primeira habilitação e simultâneo trazem teórico e prático; adição e mudança, só prático; avulsa, nenhum. O crédito do prático guarda categoria e câmbio: a marcação só lista veículos autorizados. Teórico aprovado é exigido para o prático apenas na primeira habilitação (antes travava adição e mudança). Em compra com os dois câmbios da mesma categoria, o prático fica no câmbio do primeiro bloco.
- **Dados antigos:** aulas sem câmbio passam a **manuais**, uma vez só, ao abrir o sistema; cópia anterior em `autogestao:dados:v1:antes-das-aulas-manuais`. Créditos sem categoria continuam a conferir. Itens de catálogo antigos não são alterados.

Verificação: 584 testes de regras, montagem e lint sem erros, 191 testes de navegador (três partes, todos os 14 arquivos), 79 telas em 7 larguras sem achados.

## Ajustes finos (27/11/2026)
- **A frota define o que se vende:** categoria e câmbio só aparecem se houver veículo ativo. Com um câmbio só, ele já vem marcado. Vale para todas as contratações, vendas e propostas. Categoria em standby continua escondida mesmo com veículo; categoria liberada sem veículo também.
- **Remover item no Caixa do aluno:** só em compra com pagamento pendente, sem cobranças, que não veio de proposta, sem crédito usado ou convertido, sem taxa já repassada e sem contrato assinado. Pede confirmação, recalcula valores e créditos e anota na ficha. Removendo o último item, a compra é cancelada.
- **Pagamento em carrinho (Caixa do aluno):** substitui a pergunta da entrada. Tocar em uma forma a adiciona com o valor que falta; dinheiro, Pix e cartão são pagos agora (a soma é a entrada), promissória e boleto são parcelas futuras, com os limites de Meios de pagamento. A matrícula completa continua com o passo antigo.
- Boleto passou a ser sempre cobrança futura (nome "Boleto 1/1", nunca recebe baixa na venda).

Verificação: 590 testes de regras, tipos, lint e montagem sem erros, testes de navegador em três partes (novo arquivo `e2e/caixa-do-aluno.spec.ts`), 79 telas em 7 larguras sem achados.

## Venda, matrícula e promissória (27/11/2026)
- **Toda venda termina no Caixa do aluno:** venda rápida, matrícula completa (sem o passo de pagamento, agora 6 passos), conversão de proposta e compra pela ficha registram a venda como pagamento pendente. `PagamentoDireto` e `PagamentoEmEtapas` (telas antigas) foram removidos; as regras antigas seguem no domínio para os dados de exemplo e testes.
- **Matrícula "aguardando pagamento":** fica ativa quando o pagamento é definido e a entrada tem baixa (`ativarMatriculasPagas`). Enquanto aguarda, não marca aula nem exame teórico ou prático, e não conta como aluno ativo. Matrículas que já existiam continuam ativas.
- **Promissória e boleto:** exigem algum pagamento agora em dinheiro, Pix ou cartão. Em Meios de pagamento o gestor define a entrada mínima em % por tipo de compra (0 = qualquer valor); substitui a opção "Promissória exige entrada". Não vale para renegociação de parcelas.
- **Desconto e acréscimo por item** na própria linha do Caixa do aluno. O limite de desconto de cada cargo continua valendo. A venda guarda os totais, não o valor por item.
- **Horário de hoje que já passou:** aula e exame só com a permissão de datas passadas; a grade trava a célula.
- **Aluno de teste:** botão na venda rápida e na matrícula (`domain/alunoTeste.ts`). **Tirar antes do uso real.**
- A entrada e as parcelas previstas no orçamento não são mais preenchidas sozinhas: o pagamento é montado no Caixa do aluno.

Verificação: 601 testes de regras, tipos, lint (0 erros) e montagem; testes de navegador em três partes; 79 telas em 7 larguras sem achados. Testes alterados porque a regra mudou: fluxo da venda rápida, matrícula e conversão, e venda toda na promissória (agora recusada).

## Cartões do "Meu dia" abrem em janela (27/11/2026)
Os cinco cartões do topo do painel da atendente abrem a lista numa janela sobre a página, com o fundo desfocado (`components/dash/JanelaDoPainel.tsx`, `<dialog>` do navegador). Fecha no X, no Esc ou tocando fora. Tocar em um item leva à tarefa ou à ficha. As listas da própria página continuam.

## Janelas nos painéis do gestor e do gerente (27/11/2026)
Todos os cartões do topo dos dois painéis abrem a janela central com fundo desfocado. Os números calculados, que abriam uma gaveta lateral, usam a mesma janela (vale também para a tela de indicadores). Ticket médio, faltas e cancelamentos e os cartões do gerente, que trocavam de tela, agora mostram a lista, com um botão no rodapé para a tela completa. "Envelopes a conferir" continua só para quem tem a permissão. Verificação: 601 testes de regras e 203 de navegador.
