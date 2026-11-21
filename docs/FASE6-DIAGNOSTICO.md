# Fase 6 — Diagnóstico e plano (Financeiro, relatórios, indicadores e inteligência operacional)

Documento de planejamento. **Nada foi programado ainda**: cada bloco abaixo só começa com aprovação.
Princípio: *sistema inteligente por dentro, simples por fora.*

---

## 1. Diagnóstico da estrutura atual

**Tecnologia.** Next.js 16 + React 19 + TypeScript + Tailwind. As regras de negócio ficam em funções puras em `src/domain/*.ts` (recebem o estado, devolvem o novo estado ou o erro), testadas com Vitest (230 testes hoje). As telas ficam em `src/components/*`.

**Dados.** Um único objeto `State` salvo **no navegador** (localStorage), com backup em arquivo (Cadastros → Dados e backup). Dinheiro sempre em **centavos inteiros**. Não há servidor nem banco de dados. O login é simulado (seletor de perfil).

**Consequência importante para esta fase.** O planejamento pede isolamento entre empresas, permissões e validação **no servidor**. Hoje não existe servidor: isso é a **Fase 7** (login real, banco de dados, várias empresas). Proposta:
- Na Fase 6, toda regra de permissão e de cálculo continua **dentro das funções de domínio** (não só na tela), do jeito que já fazemos: por exemplo, `alterarPrograma` recusa instrutor, `definirEmpresa` exige gerente/gestor. Na Fase 7 essas mesmas funções passam a rodar no servidor, sem reescrever as regras.
- Os campos de **empresa** (`empresaId`) e a tela de **permissões por usuário e por unidade** entram já na Fase 6, prontos para a Fase 7. O isolamento real (um cliente do SaaS não enxergar o outro) só existe de fato com servidor.

---

## 2. Mapa dos módulos existentes e integrações

| Módulo | Onde | Situação |
|---|---|---|
| CRM / interessados (`leads`) | `engine.ts`, `CrmView` | Pronto, **oculto** no menu por decisão sua |
| Orçamentos com versões | `engine.ts`, `orcamento.ts`, `OrcamentosView` | Pronto (versões contam como 1 orçamento) |
| Venda / matrícula / venda rápida | `engine.ts`, `wizard.ts`, `MatriculaWizard`, `VendaRapidaView` | Pronto. Venda guarda **negociador, participantes, operador e caixa** separados |
| Autoria das vendas | `alterarAutoria`, `VendasView` | Pronto, com aprovação e histórico |
| Alunos e ficha | `AlunosView`, `ficha/*` | Pronto |
| Contratos (assinatura simulada, prorrogação) | `finance.ts`, `ContratosView` | Pronto |
| Contas a receber (parcelas, promissórias, parcial, renegociação) | `finance.ts`, `negociacao.ts`, `FinanceiroView` | Pronto. Renegociação preserva histórico (`substituidoPor`) |
| Recebimentos (Pix/comprovante nasce **pendente**, confirmação, rejeição, estorno) | `finance.ts` | Pronto |
| Contas financeiras (caixa, cofre, banco), saldo por movimentação | `finance.ts` | Pronto. Saldo sempre calculado das movimentações |
| Transferência interna (não vira receita) | `transferir` | Pronto |
| Caixa da atendente: fechamento, envelope, cofre, depósito | `fecharCaixa`, `entregarCofre`, `depositarBanco`, `CaixaView` | Pronto (sem "abertura" formal) |
| Taxas estaduais = repasse (fora das vendas) | `Repasse`, `pagarRepasse` | Pronto |
| Contas a pagar (parcial, recorrente simples) | `criarContaPagar`, `pagarConta` | Parcial: recorrência só mensal e gerada ao pagar |
| Fluxo de caixa (realizado + projeção 7/30/90) | `fluxoCaixa`, aba Visão geral | Parcial |
| Créditos (contratado/liberado/usado/bloqueado, por categoria e câmbio) | `finance.ts`, `cambio.ts` | Pronto |
| Comissões | `relatorioComercial`, `ComissoesView` | **Simulado** (política não definida) |
| Agenda (grade, regras, impedimentos, arrastar, marcação inteligente) | `agenda.ts`, `GradeSemanal`, `AgendaView` | Pronto |
| Frota (veículos, grade, viagens ida+volta, bloqueios, KM) | `frota.ts`, `FrotaView` | Pronto |
| Abastecimento e manutenção (pelo instrutor) | `portal.ts`, `FrotaPortal` | Pronto, mas **manutenção não tem custo nem dias parados** |
| Exames (cadastro, resultados, relatório A4) | `agenda.ts`, `ExamesView` | Pronto. Ausente não é reprovação |
| Processo do aluno (etapas, conclusão) | `processo.ts` | Pronto (sem datas oficiais do Detran) |
| Pendências (automáticas + manuais, sem duplicar) | `pendencias.ts`, `PendenciasView` | Pronto. IDs fixos por regra evitam duplicidade |
| Portais aluno e instrutor | `fase5/*` | Pronto (Fase 5 aprovada) |
| Painel do gestor | `dashboards.tsx` | Parcial: 8 cartões do mês, **sem filtro, comparação nem detalhamento** |
| Relatórios | menu "Relatórios" | **Não existe** (só o de exames) |
| Configurações e permissões | menu existe | **Não existe** |
| Auditoria | só em regras, autoria, renegociação e exames | **Não existe um registro geral** |

**Integrações que já funcionam**: venda → parcelas → recebimento → conta → fluxo → liberação de créditos → agenda; exame → crédito → resultado → pendência de nova tentativa; viagem → agenda do veículo e do instrutor → portal do instrutor.

---

## 3. O que já atende ao planejamento (reaproveitar, não refazer)

- Separação **venda × recebimento × a receber × repasse × despesa** (exemplo dos R$ 2.000 com entrada de R$ 500 já funciona assim).
- Saldo por movimentação, transferência interna sem receita, estorno com histórico, Pix pendente até confirmar.
- Renegociação sem apagar pagamentos e sem cobrança duplicada.
- Crédito de venda para quem negociou; quem cadastra/recebe fica separado; funcionário inativo mantém histórico.
- Créditos liberados só com pagamento confirmado; bloqueio por atraso sem cancelar aulas já marcadas.
- Crédito de exame consumido só na marcação oficial.
- Ausente ≠ reprovado.
- Pendências automáticas sem duplicar.

## 4. O que falta (por assunto)

**Financeiro**: tipos de conta Pix e cartão; conta ativa/inativa; filtros de parcelas (vencendo hoje, parcial, renegociada); contas a pagar com competência, forma e conta prevista e histórico; recorrência configurável (semanal/anual) gerada com antecedência e sem duplicar; abertura de caixa; fluxo projetado de 60 dias e personalizado, com cenários; **registro geral de auditoria**; verificação automática de inconsistências.
**Painel**: os 12 indicadores, filtros globais, comparação com o período anterior, **clique para ver os registros** e ação a partir deles.
**Relatórios**: área "Relatórios" por assunto, com metodologia visível, detalhamento e exportação (Excel e PDF).
**Comercial**: funil, conversão de orçamentos, ticket médio, descontos, origem dos interessados, CAC.
**Pedagógico**: aprovação na 1ª tentativa (teórica e prática), instrutor principal e participantes, tempo de conclusão, alunos parados por etapa, evasão, faltas e cancelamentos.
**Frota**: ocupação dos veículos e instrutores, consumo km/l, CPK, custo de manutenção e dias parados, custo por aula.
**Inteligência**: regras configuráveis (limites, prazos, responsáveis), novos alertas (aluno parado, revisão vencida, queda de aprovação), status "aguardando terceiro".
**Satisfação**: pesquisas, NPS e indicações (não existe nada).
**Permissões**: tela de permissões por usuário e unidade.

## 5. Dependências técnicas

1. Um **módulo de indicadores** com período, filtros e comparação, usado por painel e relatórios (evita cada tela calcular de um jeito).
2. **Custos** de manutenção e uma **categoria por veículo** nas despesas, antes de CPK e custo por aula.
3. **Registro de auditoria** antes de ampliar operações financeiras.
4. **Permissões** antes da área de relatórios ficar visível para atendentes.
5. Servidor e banco (**Fase 7**) para isolamento real entre empresas, exportação controlada e login.

## 6. Regras de negócio que precisam da sua definição

| # | Assunto | Pergunta | Sugestão |
|---|---|---|---|
| 1 | Unidades | Hoje temos João Pinheiro, **Luizlândia do Oeste**, São Gonçalo do Abaeté e Varjão de Minas. O planejamento cita **JK**. JK substitui Luizlândia ou é uma 5ª unidade? | — |
| 2 | Vendas canceladas | Venda cancelada sai do mês em que foi feita ou é descontada no mês do cancelamento? | Descontar no mês do cancelamento (o mês fechado não muda) |
| 3 | Receita reconhecida / resultado operacional | Como reconhecer a receita: na venda, no recebimento ou conforme as aulas são dadas? | Mostrar por enquanto só **caixa** e **competência**, sem "lucro"; definir o método antes |
| 4 | Comissões | Percentual, quando libera (venda, recebimento, quitação) e quem recebe | Continua simulado até você definir |
| 5 | Juros e multa | Cobra? Quanto? | Pendente desde a Fase 3 |
| 6 | Aluno parado | Quantos dias sem movimentação em cada etapa? | Teórica 15 dias, prática 10, aguardando exame 20 |
| 7 | Instrutor principal | Quem fica com o crédito pedagógico do aluno? | Quem deu mais aulas; os outros como participantes |
| 8 | Custo por aula / CPK | Custo do instrutor (salário? valor por aula?), depreciação do veículo, seguro e licenciamento | Começar só com combustível + manutenção, deixando o resto configurável |
| 9 | Cenários do fluxo | Conservador / base / otimista: quanto se espera receber das parcelas? | Conservador 70%, base 85%, otimista 100% (editáveis) |
| 10 | Conversão | Com o CRM oculto, a conversão será **orçamento → venda**? | Sim, contando o orçamento (com versões) como uma oportunidade |
| 11 | CAC | Despesas de marketing ligadas a campanhas/origem? | Categoria "marketing" + origem do interessado |
| 12 | NPS | Onde o aluno responde (portal) e em quais momentos? | Portal do aluno, após exame prático e na conclusão |
| 13 | Exportação | Excel (.xlsx) ou planilha CSV que abre no Excel serve? PDF pela impressão? | CSV + PDF pela impressão nesta fase |
| 14 | Taxa de cartão | Registrar o desconto da maquininha como despesa? | Sim, como despesa "taxas de cartão" ao liquidar |

---

## 7. Plano em blocos pequenos e testáveis

Cada bloco termina com: o que mudou, arquivos, regras, testes e o que depende de você. Não avanço de bloco sem aprovação.

| Bloco | Entrega | Por que nesta ordem |
|---|---|---|
| **1 — Base de indicadores e auditoria** | Módulo de período, filtros (hoje… ano, personalizado, unidade) e comparação com o período anterior equivalente, com estado "sem dados" (nada de "0%" quando não há base); documento de fórmulas; registro geral de auditoria das operações financeiras; verificações de inconsistência | Tudo o que vem depois usa isso |
| **2 — Financeiro: complementos** | Contas Pix/cartão e ativa/inativa; filtros de parcelas; contas a pagar completas (competência, forma, conta prevista, histórico); recorrência configurável sem duplicar; abertura de caixa | Fecha as lacunas antes dos relatórios |
| **3 — Fluxo de caixa** | Tela realizado × projetado (7/30/60/90/personalizado), cenários com premissas visíveis | Depende do bloco 2 |
| **4 — Painel do gestor** | Os 12 indicadores em 5 blocos, filtros globais, comparação, **clique → lista de origem → ação** (abrir aluno, cobrar, renegociar) | Depende de 1–3 |
| **5 — Relatórios financeiros + exportação** | Área "Relatórios": vendas, recebimentos, despesas, a receber/pagar, inadimplência por faixa de atraso, saldos, repasses; CSV e PDF | Reaproveita o painel |
| **6 — Comercial** | Funil de orçamentos, conversão, vendas por responsável, ticket médio, descontos, origem, CAC | Depende das respostas 10 e 11 |
| **7 — Pedagógico** | Aprovação na 1ª tentativa, instrutor principal/participantes, alunos parados por etapa, tempo de conclusão, evasão, faltas e cancelamentos | Depende das respostas 6 e 7 |
| **8 — Frota e operação** | Ocupação de veículos e instrutores (grade, viagens, bloqueios, manutenção), consumo, CPK, custo de manutenção e dias parados, custo por aula | Depende da resposta 8 |
| **9 — Central de inteligência** | Regras de alerta configuráveis, novos alertas, "aguardando terceiro", indicadores de resolução | Usa os cálculos de 4–8 |
| **10 — Permissões** | Tela de permissões por usuário e unidade, aplicada nas funções de domínio e no menu | Antes de abrir relatórios a outros perfis |
| **11 — Satisfação e NPS** | Pesquisas, NPS, indicações | Depende da resposta 12; pode ficar por último |
| **12 — Validação final** | Bateria de testes do planejamento (financeiro, comercial, pedagógico, operacional, permissões), conferência dos números, celular | Encerramento |

**Ordem recomendada para evitar retrabalho:** 1 → 2 → 3 → 4 → 5 → 10 → 6 → 7 → 8 → 9 → 11 → 12.
Permissões (10) vem antes dos relatórios comerciais e pedagógicos porque eles mostram dados de outros funcionários.

**Fica para a Fase 7:** servidor, banco de dados, login real, isolamento entre empresas clientes, exportação controlada no servidor, perfil "administrador da plataforma".

---

## 8. Decisões tomadas (respostas de 21/11/2026)

1. **Unidades:** JK é a abreviação de **Luizlândia do Oeste** (mesma unidade). Unidades: João Pinheiro, Luizlândia do Oeste (JK), São Gonçalo do Abaeté e Varjão de Minas.
2. **Venda cancelada:** desconta **no mês do cancelamento**; o mês já fechado não muda (fica auditável).
3. **Resultado:** por enquanto só **caixa** e **competência**, sem chamar nada de "lucro".
4. **Comissões** (configurável; entra no bloco Comercial):
   - **Atendentes/vendedoras:** percentual sobre o **faturamento recebido** (recebimentos confirmados), acumulando conforme entra o dinheiro. Base de **1% ao mês**, com **faixas de bônus** por meta de faturamento (percentual maior ao atingir a meta).
   - **Instrutores:** valor fixo **por pacote vendido** (ex.: pacote de 10 aulas à vista = R$ 50) e **por aula vendida** (ex.: R$ 5 por aula).
   - A confirmar no bloco Comercial: a meta do bônus é do faturamento da empresa, da unidade ou da vendedora? A comissão do pacote do instrutor só vale à vista?
5. **Juros e multa:** **não cobra**. Contrato de 1 ano; vencido, aplica um **reajuste com valor definido na hora** (ex.: R$ 300), sem fórmula. Já existe a prorrogação paga no contrato.
6. **Aluno parado:** teórica 15 dias, prática 10, aguardando exame 20 (configuráveis).
7. **Instrutor principal:** quem deu mais aulas; os demais como participantes.
8. **Custos (proposta, para aprovar no bloco Frota):**
   - **Instrutor:** cadastro da forma de pagamento de cada um, que pode ser **fixo mensal + comissão** ou **só comissão** (por aula dada e por exame). Custo do instrutor por aula = parte do fixo do mês dividida pelas aulas dadas no mês + o valor pago por aula + as comissões.
   - **Veículo, custo direto:** combustível + manutenção (o que já é lançado). Dá o **CPK** (custo por km) e o **custo direto por aula**.
   - **Veículo, custo de ter o carro** (opcional, por veículo): valor de compra, valor estimado de revenda e tempo de uso (**depreciação** mensal = (compra − revenda) ÷ meses), parcela de **financiamento**, **seguro** e **IPVA/licenciamento** (anuais ÷ 12). Somado ao custo direto, dá o **custo total por aula**.
   - **Sugestões do sistema:** (a) **preço mínimo da aula** para não perder dinheiro = custo total por aula (instrutor + veículo) + margem que você definir; (b) **ponto de troca do veículo**: alerta quando a manutenção dos últimos 12 meses passa de um limite do valor de mercado, ou quando o CPK sobe de forma contínua.
   - Tudo marcado como **estimativa**, mostrando as premissas.
9. **Cenários do fluxo:** conservador 70%, base 85%, otimista 100% (editáveis).
10. **Conversão:** orçamento → venda; um orçamento (com todas as versões) = uma oportunidade.
11. **CAC:** despesas da categoria "marketing" + origem do interessado.
12. **NPS:** no portal do aluno, após o exame prático e na conclusão.
13. **Exportação:** CSV (abre no Excel) + PDF pela impressão.
14. **Taxa de cartão:**
    - **Débito e crédito à vista:** a empresa **absorve** a taxa, que é registrada como despesa "taxas de cartão" ao receber.
    - **Crédito parcelado:** a taxa é **repassada ao aluno**, com acréscimo configurável por número de parcelas. Para a empresa, o valor líquido fica igual ao da venda.
