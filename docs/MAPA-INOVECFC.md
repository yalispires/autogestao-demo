# Mapa do sistema atual (InoveCFC) e ideias para o AutoGestão

> Levantamento **somente leitura** feito com a conta do usuário. Nada foi alterado, lançado ou enviado.
> Este documento registra **estrutura** (menus, campos, regras, fluxos). Não contém dados de alunos, valores financeiros nem saldos.
> O AutoGestão deve aproveitar as **ideias e a organização**, com visual e código próprios (o sistema atual é um produto de terceiros).

## 1. Como o sistema atual é organizado

Menu superior com 8 grupos, tudo em páginas separadas (PHP), com atalhos de teclado (F1 alunos, F2 grade, F4 retirada de caixa):

| Grupo | O que reúne |
|---|---|
| **Cadastro** | Alunos, Orçamentos, Edição de Texto (modelos de documentos), Planos de Pagamento, Sala Teórica, Veículos, Funcionários, Horário de Funcionário, Permissão de Acesso, Indicações, Itens de Serviço, Pacotes de Serviços, Itens de Fluxo de Caixa, Material Didático (estoque), Definição de Aulas/Exames, Configuração do Sistema |
| **Exames** | Cadastrar, Solicitar exame, Relatório de solicitação, Relatório de exames, Lançar resultados |
| **Grade Horária** | Prática (Convencional, Inteligente, Vincular grade e instrutor, Cadastrar/Editar grade, Informar KM, Bloquear grades) e Teórica (Consultar/Montar cronograma) |
| **Relatório** | 15 relatórios (diário do instrutor, teórica, exames, instrutores, funcionários, veículos, alunos, aulas, material didático, aulas vendidas, início de curso teórico, aula prática desmarcada, indicação, pacotes) |
| **Caixa** | Relatórios de caixa e operações: retirada do caixa do funcionário, entrada de caixa, baixar taxas Detran, lançar créditos, renegociação, deletar títulos abertos, buscar cheque, retiradas automáticas |
| **Financeiro** | Movimentações, posições de saldos, caixa completo, fluxo de caixa, contas a pagar (cadastrar, editar, baixar), outras entradas, transferência entre contas, contas, dados de conta para boleto e Pix, NFS-e |
| **I9Whats** | Integração de WhatsApp: exportar contatos, aniversariantes, mensagens de exames, financeiro e processos |
| **Utilidades** | Nuvem, vídeos de treinamento, QR Code do portal e dos apps (aluno e instrutor), avaliação de automotores, liberação para exames, capa para boleto, ordem de abastecimento, modelo para apropriação, benefícios e parceiros |

A tela inicial é um painel com 4 gráficos: cadastros (matrículas × orçamentos) dos últimos 12 meses, receita prevista dos próximos 12 meses (por promissórias), entradas × saídas dos últimos 12 meses e inadimplência dos últimos 12 meses.

## 2. Achados por área

### 2.1 Ficha do aluno
- Abas: **Cadastro, Prática, Teórica, Exames, Itens Contratados, Comprar Serviços, Lançamentos, Caixa Aluno, WhatsApp** (o AutoGestão já tem equivalentes, exceto Teórica e Caixa Aluno separado).
- Cabeçalho: busca do aluno com navegação (« ‹ › ») e filtro, "Vcto. Processo", "Nº Processo", foto (captura), botão "Acompanhar solicitação".
- Busca avançada por: nome, nome da mãe, nome do pai, celular, telefone de contato, processo, CPF e matrícula. Também busca por nome social.
- Campos do cadastro: nome, nome social, mãe, pai, nascimento, sexo, RG, CPF, tipo de documento (identidade, carteira profissional, reservista, passaporte, RNE), número, órgão, UF, expedição, nacionalidade (brasileiro, naturalizado, estrangeiro), estado, país, naturalidade; CEP, estado, cidade, logradouro, número, complemento, bairro; telefones residencial, comercial, celular (com **operadora**), contato e nome do contato; e-mail e **senha do portal do aluno** (enviada por e-mail).
- Informações adicionais: estado civil, profissão, empresa, escolaridade, **coleta e vencimento do toxicológico**, **apropriação Detran**, início e término do processo, número e período do processo, **dados da CNH** (número, categoria, data da 1ª habilitação, vencimento), início do curso teórico, turno, sala teórica, **cartão de aprendizagem (L.A.D.V.)** com data de emissão, **indicado por (obrigatório, configurável)**, observação, **matrícula efetuada por** e **última alteração feita por**.
- Aba WhatsApp: **conversa dentro da ficha** (como um chat, com emojis, anexos e "telefone avulso").
- Ações que existem nos bastidores: ativar/desativar aluno, foto, desmarcar aula, presença na prática, avisar/desavisar aluno do exame, recibo de itens, compras lançadas, compra avulsa, consultar SMS do aluno, gravar carros do aluno.

### 2.2 Orçamento, itens e pacotes
- Orçamento: nome, CPF, e-mail, vários telefones (residencial, celular para SMS, comercial, recado com "falar com"), **data de validade**, **serviço pretendido** (lista de pacotes), **como soube do CFC**, observações internas com **histórico de observações**.
- **Itens de serviço** têm tipo: aula prática, aula teórica, foto, exame médico, psicotécnico 1 e 2, toxicológico, exame teórico, exame prático, curso, matrícula, renovação de CNH, serviços Detran, taxa Detran, material didático, simulado, outros. Cada item tem **custo**, categoria, "automático", e pode ser **ocultado** (nunca apagado). Há coluna para **NFS-e**.
- **Pacotes** = composição de itens com quantidade (marca o item e informa a quantidade), mais taxas e serviços, por **categoria**. Os pacotes reais variam por **unidade/filial** e por **à vista × a prazo** (ex.: "pacote inicial moto, unidade X, a prazo").
- Aviso e configuração: **bloquear itens/serviços com mais de 1 ano**; crédito de migração bloqueável.

### 2.3 Formas e planos de pagamento
- Formas oferecidas ligáveis/desligáveis: dinheiro, cartões, cheques, boleto, carnê, promissórias, Pix, DOC, TED, TEF, depósito.
- **Plano de promissória**: nome, nº de parcelas, necessita entrada, intervalo (mensal, quinzenal, semanal, outros), **juros a.m., multa por atraso, juros de mora e comissão de permanência**. Existem planos "0 entrada +N" e "1 entrada +N" prontos. Há planos separados de boleto, cheque, maquineta (cartão) e carnê.

### 2.4 Caixa
- **Caixa por funcionário**, com "retirada do caixa em aberto" (fechamento), opção de **agrupar vendas em cartão** e retiradas automáticas.
- Relatórios: diário do funcionário, meu caixa diário, recibos em aberto, caixa em aberto, taxas Detran, **títulos deletados**, controle de vendas, alunos em débito, retirada do caixa, **histórico de alteração**.
- **Taxas Detran** têm ciclo próprio: contratadas em aberto → agendadas em aberto → pagas → estornadas, com baixa de taxas.
- Renegociação de parcelas por aluno; lançar créditos para conta; buscar cheque.

### 2.5 Financeiro
- Várias **contas** (a empresa tem mais de uma razão social/conta + o caixa) com **saldo por conta** e **transferência entre contas**.
- **Contas a pagar** por "fluxo de saída" com categorias: amortização de empréstimos e veículos, compra de imobilizado, despesas administrativas, bancárias e financeiras, manutenção, veículos, fornecedores, pessoal, vendas, guias Detran, impostos, **movimento entre caixa e bancos**, outros, pró-labore. Cadastro de **valores fixos** com parcela, primeira parcela e nº de parcelas (recorrência).
- Relatórios: movimentações, posições de saldos, caixa completo, fluxo de caixa, saídas discriminadas, contas a pagar.
- Dados de conta para **boleto** e para **Pix**; **NFS-e nacional**.
- Relatório de vendas com 10 visões: itens avulsos e pacotes contratados, conferência, **descontos**, serviços vendidos por funcionário, vendas/lançamento do aluno, **controle geral de créditos práticos/teóricos e taxas**, gráfico de matrículas e de entradas × saídas.

### 2.6 Exames
- Tipos: foto e biometria, aptidão física e mental, psicotécnico 1 e 2 (ou E.A.R.), teórico (prova eletrônica), prático, toxicológico.
- Regras: ao marcar o toxicológico, a **coleta** é registrada no cadastro; ao desmarcar, zera; quando "apto", o **vencimento é calculado automaticamente (2 anos e 6 meses)**.
- "Lançar resultados" é filtrado por período e tipo; alunos com **parcelas em atraso aparecem marcados com asterisco**.
- Configuração: **não permitir marcação de exame sem número do processo**.
- Impressão de comprovante de exame em impressora térmica.

### 2.7 Grade e agenda
- A **grade prática é por veículo** (não por instrutor): cada veículo/grade tem categoria, hora inicial e final (ex.: 06:00–23:00), **tempo de aula (50 min)**, **intervalo (10 min)**, "automático (câmbio)" e **bloqueio automático**. Depois se **vincula grade e instrutor**.
- **Marcação convencional** (visão da grade) e **marcação inteligente** (busca o aluno por nome, processo, CPF ou matrícula e sugere).
- Opções: mostrar domingo (prática e teórica), **bloquear grades**, **informar KM** do veículo, aula prática por categoria/aluno.
- **Definições por categoria** (a parte mais valiosa):
  - prazo mínimo (horas) para **desmarcar** aula prática;
  - quantas aulas de moto, simulador e ACC o **instrutor** pode dar **ao mesmo tempo**;
  - quantos exames o instrutor pode **liberar ao mesmo tempo** por categoria (A, B, C, D, E, ACC);
  - máximo de aulas por dia e quantidade **consecutiva** por dia para o aluno; limite de simulador por dia;
  - quantidade mínima de **aulas noturnas** por categoria;
  - quantidade máxima de aulas por categoria por aluno.
- **Sala teórica**: nome, capacidade, horário inicial e final, tempo de aula, intervalo e pausas. **Cronograma teórico** para montar e consultar. "Controlar horário das salas teóricas" é opcional.
- Instrutor tem **horário de trabalho** próprio e funcionário tem **função** (instrutor teórico, instrutor prático, opera o sistema), licença/crachá, CNH, toxicológico e curso/atualização com vencimentos.

### 2.8 Permissões e configuração
- Permissões por funcionário em **22 grupos**: Acesso Perigoso, Apps, Cadastro, Caixa CFC, Chat, Exames, Financeiro, Funcionalidades do Aluno, Grade Prática, Grade Teórica, Gráficos, I9Whats, Impressão, Cloud, Orçamento, Planos de Pagamentos, Relatório Caixa, Relatório Financeiro, Relatórios, SMS, Utilidades, Veículos; com "permitir/negar todas".
- Configurações liga/desliga do sistema: bloquear itens com mais de 1 ano, **concluir processos automaticamente**, controlar horário das salas, inserir automaticamente a data da 1ª habilitação, mostrar domingo (prática/teórica), **não marcar exame sem número do processo**, **permitir crédito pago por Pix sem confirmação do recebimento**, **permitir novo cadastro só pelo orçamento**, **um CPF por orçamento / por processo**, **"indicado por" obrigatório**, usar assistente.
- **Integrações** com sistemas de terceiros (monitoramento, aula garantida, simuladores etc.).

### 2.9 Comunicação e aplicativos
- QR Code do **portal do aluno**, do **app do aluno** e do **app do instrutor**.
- WhatsApp (I9Whats), SMS (consulta por aluno e envio por atraso), e-mail com senha do portal.
- **Modelos de documentos editáveis**: notificação de cobrança, contrato, controle de aula, recibos de aula prática e teórica, solicitação de exame, declaração, orçamento.

## 3. Comparativo com o AutoGestão

| Tema | AutoGestão hoje | Sistema atual | Ação sugerida |
|---|---|---|---|
| Ficha com abas | Tem (sem Teórica e Caixa Aluno) | Tem 9 abas | Fase 5: aba Teórica; "Caixa Aluno" já cabe em Financeiro |
| Busca do aluno | Nome/CPF/ID, 3 letras | Também mãe, pai, celular, processo, matrícula | **Adicionar** processo, matrícula, celular, mãe |
| Cadastro | Campos principais | + operadora, estado civil, profissão, escolaridade, CNH, toxicológico, L.A.D.V., apropriação | **Adicionar** campos de processo/CNH |
| Pacotes | Fixos no catálogo | Composição por itens, categoria, unidade, à vista × a prazo, ocultar | **Fase 6**: cadastro de itens e pacotes |
| Planos de pagamento | Entrada + N parcelas | Planos com juros, multa, mora, intervalo | **Adicionar** planos configuráveis (valores = decisão pendente) |
| Caixa | Envelope, cofre, banco, conferência independente | Caixa por funcionário e retirada | AutoGestão já é mais rígido; manter |
| Taxas Detran | Obrigação de repasse | 4 estágios (contratada, agendada, paga, estornada) | **Adicionar** estágio "agendada" |
| Exames | 2 tipos | 7 tipos, toxicológico com validade automática | **Adicionar** tipos e validade do toxicológico |
| Agenda | Por instrutor, mínima | **Por veículo** + vincular instrutor, regras por categoria | **Fase 4**: modelar por veículo/grade |
| Regras de agenda | Conflito e teórico antes da prática | Prazo de desmarcar, limites por dia/consecutivas/noturnas/por categoria | **Fase 4**: tela "Definição de aulas/exames" |
| Permissões | 4 perfis fixos | 22 grupos por funcionário | **Fase 6**: permissões granulares |
| Configurações | Nenhuma tela | ~14 chaves liga/desliga | **Fase 6**: tela de configuração por empresa |
| Documentos | Texto fixo | Modelos editáveis | **Fase 3/6**: modelos de contrato e recibo |
| Relatórios | 2 painéis | ~40 relatórios com filtros | **Fase 6**: priorizar os 10 mais usados |
| WhatsApp | Mensagem pronta manual | Chat na ficha + automações | Manter manual agora; integração depois |
| Auditoria | Estorno e autoria | "Histórico de alteração", "títulos deletados", "última alteração por" | **Adicionar** auditoria visível |
| Aviso de inadimplência | Bloqueio de agendamento | Asterisco em listas de exames | **Adicionar** marca visual nas listas |

## 4. Ideias de maior valor (ordem sugerida)
1. **Definição de aulas/exames** (prazo de desmarcar, máximos por dia, consecutivas, noturnas, por categoria, simultâneas por instrutor): entra na Fase 4 junto com a agenda.
2. **Agenda por veículo (grade)** com horário inicial/final, 50+10 e vínculo ao instrutor: base da Fase 4.
3. **Tela de configuração por empresa** com chaves liga/desliga (ex.: "indicado por obrigatório", "um CPF por processo", "exame só com nº do processo", "Pix sem confirmação"). Resolve vários itens pendentes do documento.
4. **Itens e pacotes cadastráveis**, com tipo de item, categoria, unidade, à vista × a prazo e ocultar.
5. **Planos de pagamento** (entrada, parcelas, intervalo, juros/multa/mora).
6. **Auditoria visível**: quem matriculou, última alteração, títulos excluídos, histórico.
7. **Exames**: mais tipos, toxicológico com validade de 2 anos e 6 meses, aviso ao aluno e marca de inadimplente.
8. **Relatórios** essenciais: alunos em débito, aulas vendidas, aula desmarcada, controle de vendas, fluxo de caixa, taxas Detran.
9. **Modelos de documentos** editáveis (contrato, recibo, declaração, cobrança).
10. **QR Code** do portal e do app (Fase 5).

## 5. O que NÃO copiar
- Visual, textos, nomes de telas e marcas do fornecedor.
- Estrutura de dados que misture venda, caixa e crédito sem separação (o documento do AutoGestão pede separação).
- Excluir títulos: no AutoGestão, estorno e cancelamento nunca apagam histórico.
- Crédito liberado por Pix sem confirmação (existe como opção no sistema atual; no AutoGestão é regra de segurança manter a confirmação).

## 6. Cuidados deste levantamento
- Foram abertas telas de consulta e formulários vazios. Foi aberta a busca do aluno (e a "busca avançada") com o nome de um aluno que o próprio usuário já havia mostrado, apenas para entender a navegação; nenhum dado foi gravado neste projeto.
- As telas mostram dados reais (saldos, listas de alunos, nomes de funcionários). Nada disso foi copiado para o AutoGestão.
