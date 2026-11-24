# Painéis por perfil: gestor, gerente e atendente

Branch: `feature/dashboards-role-based-experience` (local; nada foi enviado ao GitHub).
Documento de acompanhamento da missão. Atualizado a cada fase.

## Estado

| Fase | Situação |
|---|---|
| 1. Diagnóstico e proteção | feito |
| 2. Base compartilhada | feito (`domain/dashboards.ts`, `components/dash/blocos.tsx`) |
| 3. Gestor: Visão geral | feito |
| 4. Gerente: Gestão da unidade | feito |
| 5. Atendente: Meu dia | feito |
| 6. Menus por responsabilidade | feito |
| 7. Refinamento (skills + inspeção visual) | feito, ver "Revisões" |
| 8. Testes, build, documentação | ver "Testes" |

## Diagnóstico (fase 1)

- Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind 4, vitest, Playwright. Sem backend: estado no `localStorage` (`autogestao:dados:v1`).
- A página inicial dos três perfis era a mesma (`components/dashboards.tsx`: atalhos grandes + "Hoje no atendimento" + pendências) mais um atalho para "Painel do gestor" (`/indicadores`).
- O que já existia e foi **reaproveitado, não refeito**: os 12 indicadores do painel (`domain/painel.ts`) e o detalhe clicável (`Detalhe`), fluxo de caixa projetado (`domain/fluxo.ts`), comercial e comissões (`domain/comercial.ts`, `comissoes.ts`), pedagógico (`pedagogico.ts`), conferência de envelopes (`conferencia.ts`), pendências (`pendencias.ts`), permissões (`permissoes.ts`), ações rápidas (`lib/menu.ts › ACOES`, usadas também pelo botão flutuante e pela busca global).
- Botão flutuante, busca global, menu recolhível e seletor "Entrando como" ficaram como estavam.

## Decisões

- **Mesmo app, mesma base, mesmas regras.** Os três painéis só juntam e filtram o que as funções de domínio já calculam. Novo código de cálculo está em `src/domain/dashboards.ts` e tem testes (`dashboards.test.ts`).
- **Números**: a faixa financeira do gestor usa direto os indicadores existentes; a evolução financeira (`serieFinanceira`) tem a mesma regra e um teste confere que os totais batem com os cartões.
- **Vendas por responsável** seguem a regra do AutoGestão: crédito para quem conduziu a negociação (`negociadorId`). Há testes para os cenários "gerente negocia / atendente cadastra" e "atendente negocia com apoio da gerente".
- **Meta comercial**: não existia. Criada `config.metasVendas` (empresa e por unidade), editável só pelo gestor e registrada no histórico de regras. Sem meta cadastrada, os painéis dizem isso em vez de inventar. Meta individual **não** existe (ver pendências).
- **Projeção de caixa**: usa `fluxoProjetado` (cenário base). Nunca calcula por conta própria.
- **Conservador onde a regra é indefinida**: "muitas tarefas" na equipe só aparece com 3+ atrasadas ou bem acima da média; sem política de alçada para desconto/renegociação, a central de decisões mostra só o que já existe (pedidos de exceção de prazo e envelopes com diferença).
- **Skeleton** enquanto os dados salvos carregam; estados vazios curtos e com próxima ação.
- **Visual**: faixa de números em uma única moldura com linhas finas (em vez de seis cartões iguais), tipografia tabular, azul-marinho para dados e laranja só em ações e foco. Títulos em caixa normal, sem rótulos em caixa-alta.

## O que cada perfil vê

- **Gestor, Visão geral** (`/gestor/painel`): resumo financeiro (6 números com comparação e detalhe clicável), evolução de recebimentos × despesas (com tabela alternativa), meta comercial do mês, comparativo entre unidades (9 indicadores), "Depende de você", indicadores estratégicos (8), alertas (inclui saldo previsto negativo e envelopes atrasados), vendas por responsável e projeção de caixa 7/30/90 dias. Ações rápidas discretas no topo. Filtros de período e unidade (só unidades autorizadas).
- **Gerente, Gestão da unidade** (`/gerente/painel`): começa em "hoje" e na unidade do gerente; resumo do dia, meta da unidade (sempre do mês), solicitações, caixas da unidade, equipe (vendas por quem negociou, tarefas abertas/atrasadas), pendências por área (comercial, financeiro, operacional, pedagógico, documentação, aprovação), agenda de hoje com mapa veículo × horário, horários liberados por cancelamento e próximas bancas.
- **Atendente, Meu dia** (`/atendente/painel`): ações rápidas (as mesmas de antes), minhas atividades (cada número abre a lista), minha lista de trabalho com filtros, agenda de hoje, cobranças, orçamentos para acompanhar, alunos para agendar, próximas bancas, compras aguardando pagamento, meus resultados e comissão (só os dela) e meu caixa (dinheiro/Pix/cartão separados).

## Menus

`lib/menu.ts › AGRUPAMENTO` organiza só telas que já existem; o que não está listado cai em "Mais". Gestor: Gestão, Comercial, Financeiro, Operação, Administração. Gerente: Supervisão, Comercial, Operação, Financeiro, Controle. Atendente: Atendimento, Operação, Financeiro. Telas iniciais: Visão geral / Gestão da unidade / Meu dia.
Não foram criadas páginas vazias para itens do desejo que ainda não existem (Unidades, Equipe, Metas, Minhas comissões, Documentação, Solicitações...).

## Arquivos

Criados: `src/domain/dashboards.ts`, `src/domain/dashboards.test.ts`, `src/components/dash/{blocos,GraficoFinanceiro,DashGestor,DashGerente,DashAtendente}.tsx`, `src/components/fase3/ReceberDeAluno.tsx`.
Alterados: `components/dashboards.tsx` (agora só roteia), `lib/menu.ts`, `lib/profiles.ts`, `components/Icone.tsx`, `components/fase6/{FiltroPeriodo,PainelGestorView}.tsx` (exporta `Detalhe`/`fmt`; filtros compactos), `components/AppShell.tsx`, `components/fase3/CaixaView.tsx`, `domain/types.ts`, e2e/sistema.spec.ts.

## Revisões e testes

### Skills
Carregadas e usadas: **impeccable** (contexto do produto, regras do "craft floor": sem rótulos em caixa-alta, sem cartões iguais de ícone+título, sem borda lateral colorida, estados e foco), **frontend-design** (concepção e autocrítica: uma única moldura de números em vez de seis cartões; um elemento marcante por painel — gráfico no gestor, mapa de ocupação no gerente, lista de trabalho na atendente) e **web-design-guidelines** (checklist baixado da fonte oficial; aplicado a: nomes acessíveis em botões e gráfico, foco visível, `tabular-nums`, `text-balance`, sem `transition: all`, movimento reduzido, listas curtas em vez de listas longas, tooltip também para leitor de tela, alvos de toque de 40 px no celular).
Correções vindas da revisão: filtros do painel ficaram em uma linha (antes ocupavam um bloco), cabeçalho do celular não estoura mais com o seletor de usuário, linha final de números não deixa célula cinza vazia, mensagem da meta não some ao salvar, descrição "Como é calculado" acessível por teclado e leitor de tela.

### Testes
- Unitários (vitest): **455 passam** (inclui `dashboards.test.ts`: venda com entrada, transferência interna, pagamento, atribuição gerente/atendente, ausência em exame e "sem exames não é 0%", veículo bloqueado, aula cancelada, meta e comparativo por unidade).
- Navegador (Playwright), arquivo novo `e2e/paineis.spec.ts` (9 testes: entrada por perfil, ações rápidas nos três painéis, detalhe clicável, meta, atividades filtradas, escopo do atendente, celular sem rolagem lateral, instrutor e aluno). Últimas execuções: tudo passa, exceto 3 testes antigos que dependem da data do dia (veja abaixo).
- Typecheck limpo, lint sem erros (93 avisos antigos, de arquivos de ferramentas), **build de produção ok**.
- Testes antigos atualizados porque o comportamento mudou de propósito: título "Indicadores", botão "Confirmar", fluxo do caixa (agora sangria sem fechar), nome do CSV e dias de atraso (vinham de uma data fixa).
- **Ainda falham por data fixa (já eram assim, não vêm desta missão):** `agenda › presença só é liberada no horário da aula`, `financeiro › despesa recorrente gera as contas…`, `operacao › instrutor: o dia mostra o resumo…`. Precisam de uma data de teste que o servidor e o navegador respeitem.

## Pendências reais

- **Meta individual** por funcionário não existe (só empresa e unidade). A atendente vê a meta da unidade e as próprias vendas.
- **Sugestão de encaixe** para aula cancelada: o painel mostra o horário liberado, mas não sugere alunos (o motor de disponibilidade precisa de categoria, crédito e bloqueio financeiro juntos).
- **Central de decisões**: só pedidos de exceção de prazo e envelopes com diferença. Desconto acima da alçada, renegociação especial, devolução e despesa acima do limite não têm fila de aprovação própria; seguem as alçadas nas telas atuais.
- **Comissão paga** ("minhas comissões" pago/liberado) não é registrada no sistema; o painel mostra o valor calculado.
- **Presença/disponibilidade de funcionário** não existe e não foi inventada.
- **Exames**: "alunos aptos aguardando marcação" e "documentos pendentes por aluno" não têm origem de dados; não são exibidos. Nada aqui vem do DETRAN.
- **Segurança**: toda a demonstração roda no navegador, sem login e sem servidor. O seletor de perfil não é autorização. As permissões valem nas telas e nas funções de domínio, mas **não há isolamento entre empresas nem proteção contra acesso direto por URL a outro perfil** até a fase de login e banco.
- Menu do pedido com itens que ainda não existem como tela (Unidades, Equipe, Metas, Minhas comissões, Solicitações, Documentação): não foram criados vazios.

## Próximos passos sugeridos
1. Meta individual e política de alçada (desconto/renegociação/despesa) para alimentar a Central de decisões.
2. Data de teste controlada no servidor e no navegador, para fechar os 3 testes antigos.
3. Registrar o pagamento de comissão.
4. Login, banco e isolamento por empresa (fase 7).
