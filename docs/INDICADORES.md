# Indicadores do AutoGestão: origem e fórmulas

Fonte única no código: `src/domain/indicadores.ts` (catálogo `INDICADORES`). Este documento repete o catálogo para leitura; se os dois divergirem, vale o código.

## Regras gerais

- **Dinheiro em centavos inteiros.** Nenhum cálculo financeiro usa número quebrado.
- **Sem dados ≠ zero.** Quando não há base (ex.: nenhum exame no período), o indicador mostra o motivo ("Sem exames realizados"), nunca "0%".
- **Comparação com período equivalente** (`periodoAnterior`):
  - Mês atual (1º até hoje) → o mesmo trecho do mês anterior (1º até o mesmo dia, limitado ao último dia daquele mês).
  - Mês anterior → o mês antes dele, inteiro.
  - Ano atual → o mesmo trecho do ano anterior.
  - Hoje, ontem, 7 dias, 90 dias e personalizado → o mesmo número de dias logo antes.
- **Divisão por zero:** se o período anterior é zero, não existe variação %; a tela mostra "Sem movimento no período anterior" e a diferença absoluta.
- **Sentido de cada indicador:** subir é bom (vendas), ruim (inadimplência) ou neutro (contas a pagar). As cores seguem o sentido, não a direção da seta.
- **Filtro de unidade:** usa a unidade do registro (venda, parcela, movimentação, conta).
- **Venda cancelada:** descontada no mês do cancelamento; o mês já fechado não muda.
- **Não existe "lucro" nesta fase:** só caixa (dinheiro que entrou e saiu) e competência.

## Os 12 indicadores do painel

| # | Indicador | Origem | Fórmula | Período | Bom quando |
|---|---|---|---|---|---|
| 1 | Vendas comerciais | Vendas | Soma do valor comercial (com desconto) das vendas do período. Taxas estaduais fora. | Soma | Sobe |
| 2 | Recebimentos confirmados | Entradas confirmadas | Entradas confirmadas no período − estornos de recebimento. Pix pendente e transferência fora. | Soma | Sobe |
| 3 | Despesas pagas | Saídas confirmadas | Saídas pagas no período. Repasse ao Detran e transferências fora. | Soma | Cai |
| 4 | Saldo disponível | Contas financeiras | Saldo inicial + entradas − saídas confirmadas até a data final. Não é lucro. | Posição | Sobe |
| 5 | A receber vencido | Parcelas | Saldo aberto das parcelas vencidas até a data final, sem renegociadas e sem pagamentos aguardando confirmação. | Posição | Cai |
| 6 | A pagar (7 dias) | Contas a pagar | Aberto que vence de hoje a +7 dias; vencidas mostradas à parte. | Janela fixa | — |
| 7 | Matrículas completas | Vendas tipo matrícula | Quantidade no período. Venda rápida não conta. | Soma | Sobe |
| 8 | Conversão de orçamentos | Orçamentos (1 orçamento com versões = 1 oportunidade) | Criados no período que viraram venda ÷ criados no período enviados/aprovados × 100. | Turma do período | Sobe |
| 9 | Aprovação teórica 1ª tentativa | Exames teóricos | Aprovados na 1ª tentativa ÷ alunos na 1ª tentativa × 100. Ausência não é tentativa. | Soma | Sobe |
| 10 | Aprovação prática 1ª tentativa | Exames práticos | Mesma regra, por categoria quando filtrado. | Soma | Sobe |
| 11 | Alunos sem movimentação | Matrículas ativas, aulas, exames, pagamentos | Última movimentação acima do limite da etapa (teórica 15, prática 10, aguardando exame 20 dias). Não marca desistente. | Posição | Cai |
| 12 | Ocupação da frota | Grade, aulas, bloqueios, viagens, manutenção | Tempo em aulas ÷ tempo disponível × 100. Bloqueio, viagem e manutenção não são horário livre. | Soma | Sobe |

Os cálculos (números de cada cartão, lista de registros ao clicar e ações) entram no **bloco 4 — Painel do gestor**.

## Auditoria (bloco 1)

Toda operação passa pelo mesmo caminho de gravação. Ali o sistema compara o estado **antes** e **depois** e registra o que mudou. Ninguém edita nem apaga esses registros. Cada registro guarda quem fez, quando, a área, a ação, o código do registro, o resumo, o valor e o antes → depois.

São registradas estas operações:

- recebimentos registrados, confirmados e rejeitados;
- estornos;
- baixa, renegociação, cancelamento e alteração de parcelas;
- contas a pagar lançadas, pagas, canceladas e alteradas;
- repasses ao Detran;
- fechamento de caixa, envelope no cofre e depósito;
- contas financeiras criadas e saldo inicial alterado;
- transferências;
- vendas, mudança de autoria e forma de pagamento;
- prorrogação e assinatura de contrato;
- créditos removidos e devolvidos;
- mudanças nas regras;
- restauração de backup.

## Qualidade dos dados (bloco 1)

O sistema confere automaticamente os pontos abaixo. Ele só aponta o problema e não corrige nada sozinho. O id de cada item é estável, então a mesma situação não aparece duplicada.

- Recebimento sem parcela de origem.
- Parcela paga a mais do que o valor.
- Recebimento possivelmente duplicado (mesma parcela, valor, dia e conta).
- Aula que já passou sem presença nem falta (há mais de 2 dias).
- Exame que já passou sem resultado.
- Abastecimento sem KM, ou com KM menor que um registro anterior do mesmo veículo.
- Venda sem responsável comercial.
- Taxa de venda sem o repasse correspondente.
- Despesa sem categoria.
- Venda, parcela ou conta a pagar sem unidade.
- Caixa ou cofre com saldo negativo.
- Parcela apontando para um aluno inexistente.
