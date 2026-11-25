# Central de Propostas e CRM integrado

Branch `feature/central-propostas-crm-integrado` (criada a partir de `feature/dashboards-role-based-experience`). Data: 25/11/2026. Nada foi publicado.

## 1. Auditoria (antes da mudança)

| Recurso | Situação encontrada | O que foi feito |
|---|---|---|
| Orçamento (itens, desconto, alçada, versões) | Pronto e funcional | Preservado; preços passaram a ser gravados em cada versão |
| Relatório de orçamentos | Dependia de pesquisar nome | Substituído pela listagem automática |
| CRM (`CrmView`, rota `crm`) | Desativado (fora do menu), aproveitável. Usava o mesmo cadastro de interessados do orçamento, mas era outra tela e outro funil | Dados e funções reaproveitados (`Lead`, `addLead`, `moverLead`, cadastro rápido, funil); a tela separada foi removida |
| Interessado (`Lead`) | Pronto, precisava de integração | Virou a **oportunidade** |
| Central de pendências | Pronta, precisava de integração | Continua sendo a única central de tarefas |
| Matrícula completa e venda rápida | Prontas | A conversão usa as mesmas funções (`rascunhoDeOrcamento` + matrícula; `converterOrcamento` + `DefinirPagamento`) |
| Conversão de serviço avulso | Precisava de correção: gerava cobrança sem perguntar a forma de pagamento | Agora registra a venda e pede o pagamento no mesmo passo da venda rápida |
| Preço de proposta antiga | Precisava de correção: mudar o catálogo mudava o valor já apresentado | Versões novas gravam o preço |
| Cancelamento de venda | **Ausente** no sistema | Não foi criado (regra de negócio não definida) |
| Comissões e metas | Prontas | Regras sem mudança |

Arquivos centrais: `domain/types.ts`, `domain/engine.ts`, `domain/orcamento.ts`, `domain/wizard.ts`, `domain/pendencias.ts`, `domain/painel.ts`, `lib/menu.ts`, `lib/profiles.ts`, `lib/persistencia.ts`.

## 2. Arquitetura (uma fonte de verdade)

- **Pessoa**: identificada por WhatsApp/CPF (e o aluno, quando existe). Não há tabela nova.
- **Oportunidade**: o `Lead`. Uma pessoa pode ter várias ao longo do tempo (e duas abertas só se forem categorias diferentes, marcando "é outra contratação").
- **Proposta**: o `Orcamento`, com `versoes`. Várias propostas na mesma oportunidade são opções alternativas; só uma pode ser aprovada e convertida.
- **Acompanhamento**: o histórico único do `Lead` (`historico`, agora com tipo, autor, canal e resultado).
- **Venda**: a `Venda` que já existia.
- Regras, transições, permissões e contas: `domain/propostas.ts`.

A etapa da oportunidade é **calculada**, nunca um segundo status independente: venda vinculada → Ganha; desfecho → Perdida / Sem resposta / Arquivada; senão, pela proposta viva mais avançada (Aprovada, Em negociação, Aguardando resposta, Aguardando proposta); sem proposta → Novo / Em atendimento. O campo antigo `etapa` é mantido sincronizado por compatibilidade.

Status da proposta: Rascunho, Aguardando resposta, Em negociação, Aprovado, Convertido (só com venda), Recusado, Cancelado (com justificativa), Necessita classificação (legado sem situação). "Substituído" são as versões anteriores. Validade é separada do status.

"Proposta vigente" (usada em valores e potencial): a convertida; senão a aprovada; senão a viva mexida por último. Versões e alternativas nunca são somadas.

## 3. Automações (determinísticas)

1. Apresentar proposta agenda o 1º retorno em dias úteis.
2. A tarefa de retorno é calculada de `proximoContato`: uma por oportunidade, sem duplicar.
3. Contato registrado sugere o próximo prazo (1, 3, 7 dias úteis, configurável); esgotados, para de sugerir.
4. Pedir desconto, nova proposta ou demonstrar interesse leva a proposta para negociação.
5. Aprovada: a tarefa vira "Converter em venda".
6. Venda, recusa, sem resposta ou arquivamento encerram as tarefas.
7. Proposta perto do vencimento vira pendência (3 dias na central de pendências; 5 dias, configurável, no aviso da Central).
8. Sem responsável ativo, sem próximo passo, parada e possíveis duplicadas aparecem na Visão geral.
9. Pessoa conhecida é avisada no formulário, com o histórico.

Não há disparo de mensagem: abrir o WhatsApp não registra envio; a pessoa confirma "Já enviei ao cliente".

## 4. Metodologia dos indicadores

- **Taxa de conversão (coorte)**: oportunidades criadas no período que já viraram venda ÷ oportunidades criadas no período. Períodos recentes são sinalizados.
- **Vendas no período**: pela data da venda, qualquer que seja a criação da oportunidade.
- **Potencial em aberto**: valor comercial (sem taxas) da proposta vigente das abertas; vencidas em separado.
- **Valor vendido**: valor comercial das vendas ligadas a oportunidades.
- **Tempo de fechamento**: criação da oportunidade até a venda; média, mediana e quantidade.
- **Por responsável, unidade, categoria e origem**: numerador e denominador do próprio grupo; nada de média de percentuais. Conversões são creditadas ao responsável comercial.
- Na tabela e na ficha o valor é o **total** da proposta (com taxas).

**Mudança em indicador existente**: "Conversão de orçamentos" do painel do gestor virou **"Conversão de oportunidades"**, com a mesma conta da Central (antes contava orçamentos, e alternativas distorciam a taxa). O teste correspondente foi atualizado. A tela "Comercial" continua com o funil por orçamento, com esse nome.

## 5. Permissões

| Quem | Vê | Pode |
|---|---|---|
| Gestor | Tudo | Redistribuir, mudar responsável comercial, configurar |
| Gerente | Todas as unidades, ou só as liberadas para a pessoa em Permissões | O mesmo, no que vê |
| Atendente | As próprias e as da unidade dela (ou só as próprias, configurável); restrições de unidade valem | Criar, contatar, aprovar, converter |
| Instrutor e aluno | Nada | — |

Relatórios: sem a permissão "Comercial e comissões", a pessoa vê só os próprios números. Exportação exige "Exportar relatórios" e fica na auditoria.

**Limitação real**: não há login nem servidor. As verificações estão no domínio, mas os dados ficam no navegador e qualquer pessoa pode trocar o perfil de demonstração. **Não é segurança de produção nem isolamento entre empresas** (o sistema atual tem uma empresa só).

## 6. Dados antigos

- Nenhum registro é apagado ou reescrito; os campos novos são opcionais.
- Orçamento sem situação conhecida vira "Necessita classificação"; com venda vinculada, "Convertido". Nada é deduzido por nome.
- Versões antigas não têm preço gravado e usam o preço atual do catálogo. **Não é possível recuperar o preço da época.**
- Possíveis duplicidades são apenas apontadas.

## 7. Testes

- Unidade: `domain/propostas.test.ts` (18 cenários). Total do projeto: 492 aprovados.
- Navegador: `e2e/propostas.spec.ts` (jornada, matrícula preenchida, contato/recusa/reabertura, versões, interessado, painéis, 5 larguras). Suíte completa: 149 aprovados, 2 falhas que já existiam antes e dependem de data/horário (presença na agenda; dia do instrutor).
- `tsc` e `npm run build` sem erros.

Dos 25 cenários pedidos: 1–21, 23 e 25 têm teste automatizado (domínio e/ou navegador). O 24 cobre as 5 abas em 360–1280 px (1440 e 1920 conferidos por captura); ficha, formulários e conversão no celular foram conferidos por captura, em parte. **O 22 (cancelamento de venda) não foi executado: o sistema não tem cancelamento de venda.** O 9 (R$ 500 confirmados) está no domínio; na tela, o pagamento é o componente já existente.

## 8. Skills usadas

- `frontend-design`: estrutura da Central, densidade dos seis indicadores, quadro, ficha lateral, mantendo a identidade aprovada (branco, off-white, laranja, azul-marinho).
- `impeccable`: verificador automático nos arquivos novos (sem achados determinísticos; ele só lê o código, então a conferência visual foi por capturas) e roteiro de auditoria.
- `web-design-guidelines`: regras atuais buscadas na fonte e aplicadas. Correções: foco preso na ficha, clique fora não descarta formulário, filtros em 2 colunas no celular, quadro sem papéis ARIA postiços, texto não selecionável ao arrastar, índice para evitar contas repetidas. Não aplicado de propósito: guardar filtros na URL, porque o dono pediu que cada tela abra do zero.

## 9. Pendências e decisões em aberto

- Cancelamento e estorno de venda: definir a regra antes de criar.
- Regra de distribuição automática de interessados: não definida (hoje é manual).
- Alcance do gerente sem unidades restritas: vê todas (comportamento anterior). Confirmar.
- Horário preferido de contato do cliente não é guardado.
- Conversão simultânea em duas abas ou computadores: o bloqueio de venda dupla vale no mesmo navegador; garantir entre usuários exige servidor (Fase 7).
- Conversão por categoria, unidade, responsável e origem aparece em tabela, não em gráfico.

- CPF passou a ser opcional no orçamento (pedido do dono, 25/11/2026). Se informado, precisa ser válido. Continua obrigatório na venda e na matrícula.

- Unidade e "Como soube do CFC" obrigatórias no orçamento, começando em "Selecione" (quando o orçamento sai de uma negociação, vêm dela). Validade padrão: 3 dias, editável. O aviso de vencimento passou de 5 para 1 dia antes, para propostas novas não nascerem avisando.

- Ficha da negociação simplificada (pedido do dono): um bloco "O que fazer agora" com um botão principal e até duas alternativas; as demais ações em "Mais opções"; com um formulário aberto, só ele aparece; outras opções, dados e histórico recolhidos. Corrigido: proposta ainda em rascunho aparecia como atual no lugar da já enviada quando as duas eram do mesmo dia.
