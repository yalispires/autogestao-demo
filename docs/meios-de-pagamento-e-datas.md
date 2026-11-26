# Meios de pagamento, parcelas e datas (26/11/2026)

## Decisões do dono
- Reembolso só retira comissão e prêmio quando feito no **mesmo mês** do recebimento. Passado o mês, não há desconto (nem no mês do reembolso). O caixa registra a saída normalmente.
- Taxas do Detran **não entram** na comissão nem no prêmio por recebido: de cada recebimento conta a parte comercial da compra.
- Taxas como faturamento: **em aberto** (nada mudou). Recomendação: tratar como repasse, fora do faturamento; elas continuam no caixa.
- Pix normalmente é confirmado no dia: começa com baixa automática na hora.
- **Promissória e boleto são a própria dívida**: não aparecem como forma de pagamento na quitação, no recebimento nem na entrada (só dinheiro, Pix e cartão). Continuam sendo formas das parcelas a prazo. A forma de pagamento começa sempre em "Selecione".
- Datas passadas: só o gestor, e quem ele liberar em Configurações e permissões ("Lançar em datas passadas").

Interpretação a confirmar: "mesmo mês" é o mês do **recebimento** reembolsado, não o da venda.

## Tela Meios de pagamento (`/gestor/pagamentos`, `/gerente/pagamentos`)
- Baixa de Pix, débito, crédito à vista e parcelado: automática (0 a 60 dias) ou por autorização. A regra vale a partir do registro: o que já aguarda não muda.
- Quem paga a taxa de cada cartão (aluno ou empresa) e o valor das taxas (o editor saiu do Financeiro).
- Limite de parcelas de boleto e promissória por tipo de processo, e promissória com entrada obrigatória. Início: adição e mudança de categoria = entrada + 1x na promissória; os demais sem limite próprio.
- Só o gestor altera; o gerente altera apenas as taxas.

Baixa automática **não consulta o banco**: se o dinheiro não chegar, o gerente precisa estornar. A baixa com prazo roda quando o sistema é aberto ou usado.

## Ficha do aluno
- Parcela com pagamento registrado e sem baixa: **Aguardando baixa** (verde-limão claro), com "Dar baixa" e "Não caiu" para quem pode.
- **Quitar ou renegociar parcelas**: marcar na tabela e seguir para o Caixa do aluno. "Quitar tudo agora" (uma forma de pagamento; entram todas ou nenhuma) ou "Novo parcelamento" (gerente/gestor, com entrada e acordo assinado, uma compra por vez).
- **Imprimir todas as promissórias** (antes "Confissão de dívida", que deixou de existir): só do que está em aberto, uma nota por parcela. O texto é um modelo sem revisão jurídica.
- Parcela quitada: botão **Recibo** na coluna Documento. O modelo ainda será configurado.

## Datas passadas
Bloqueado sem a permissão: aula, exame, viagem (nova ou com saída alterada), conta a pagar e recorrente, vencimento combinado e de renegociação, abastecimento e data de contato comercial. A chave antiga das Regras (liberar atendente) foi retirada. O instrutor não recebe a permissão; o abastecimento aceita a data de hoje ou de ontem (decidido pelo dono), nada mais antigo.

Fora do bloqueio: nascimento, documentos, resultado de exame já realizado, data real do Pix na conferência de envelope e filtros de consulta.

## Pendências
- Cancelamento de venda inteira ainda não existe (créditos, repasse ao Detran e parcelas).
- Modelo do recibo.
- Limites de parcelas não se aplicam à renegociação.
- Se a folha do mês já foi paga e houver reembolso no mesmo mês, não há desconto automático depois.

## Avisos em balão
Todo resultado de ação aparece num balão flutuante (verde deu certo, vermelho deu erro). Some em 6 s (erro em 10 s), espera com o ponteiro em cima e fecha no X. Continuam no lugar as conferências que aparecem enquanto a pessoa preenche o formulário.

## Horários do aluno (encaixe)
- Quadro de segunda a sexta com os horários das grades dos veículos. Dá para marcar horários soltos, o dia inteiro, o mesmo horário em todos os dias ou qualquer horário. Respostas antigas (dia e período) continuam valendo e chegam marcadas no quadro.
- Só chama para o encaixe quando a aula inteira cabe no que foi marcado.
- O recado do aluno aparece em: ficha do aluno (aba Prática), Agenda ao escolher o aluno e gaveta "Quem quer encaixe".
- O quadro limita só o questionário. Os dias em que a agenda funciona continuam em Regras ("Dias de funcionamento").

## Verificação (26/11/2026)
534 testes de regras; montagem sem erros; lint 0 erros (93 avisos antigos). Navegador: rodada completa com 169 aprovados e 6 falhas por comportamento alterado; os testes foram atualizados e os 4 arquivos afetados passaram (37 de 37). Os demais arquivos não foram rodados de novo depois disso (só testes mudaram). 77 telas em 7 larguras sem achados.
