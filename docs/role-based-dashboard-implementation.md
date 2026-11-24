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

(preenchido ao final)

## Pendências reais

(preenchido ao final)
