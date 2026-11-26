# Consolidação, integração e qualidade

Branch `feature/system-consolidation-and-quality`, a partir de `feature/central-propostas-crm-integrado` (f0d2011). 26/11/2026. Nada foi publicado nem enviado ao GitHub.

## Situação atual

Concluída a rodada de auditoria e correção. **A missão não está integralmente fechada**: os itens da seção 7 continuam pendentes.

## Próxima etapa

Decidir as regras da seção 7.2 e, depois, tratar os itens da 7.1.

## 1. Verificações

| Verificação | Antes | Depois |
|---|---|---|
| `tsc --noEmit` | sem erros | sem erros |
| `npm run lint` | 0 erros, 93 avisos | 0 erros, 93 avisos (os mesmos, de arquivos de ferramentas) |
| `npm run build` | compila | compila |
| `vitest run src` | 495 aprovados | 515 aprovados |
| Playwright | 150 aprovados, 2 falhas por data | **164 aprovados, 0 falhas** |

## 2. Método

1. Três agentes só de leitura (navegação e indicadores; dinheiro e vendas; agenda, exames, frota e permissões): cerca de 70 apontamentos. Cada grupo corrigido foi conferido no código.
2. Robô de cliques nos 5 perfis, com dados fictícios, um elemento de cada rótulo por tela (limite de 45 por tela). 1ª rodada: 175 cliques com destino e 20 casos. 2ª: 184 e 15. Dos casos restantes, 7 foram testados um a um e funcionam; os outros são controles dentro de áreas recolhidas e o botão "−" no zero (agora desativado). O robô não cobre combinações de várias etapas.
3. Varredura de 75 telas em 360, 390, 768, 1024, 1280, 1440 e 1920 px: rolagem lateral, campos sem rótulo, botões sem nome e título. Achados: 1 rolagem (Regras, 360 px) e 4 telas sem título; corrigidos, nova varredura com 0. Não é uma auditoria completa de acessibilidade: contraste e teclado não foram medidos tela a tela.

## 3. Matriz de problemas corrigidos

P0 = perda de dados, duplicidade financeira ou acesso indevido. P1 = fluxo quebrado ou número errado. P2 = contexto ou usabilidade.

| P | Problema | Correção | Evidência |
|---|---|---|---|
| P0 | Trocar de aluno pela busca mantinha o formulário do anterior; salvar gravaria no outro | Ficha recriada por aluno; navegação sempre remonta a tela | `e2e/integridade` |
| P0 | Duas abas sobrescreviam lançamentos uma da outra | Gravação imediata; antes de gravar, parte do que está salvo; aba escuta a outra | `e2e/integridade` |
| P0 | Resposta atrasada (ZapSign, arquivo) desfazia operações feitas no meio | `run` aplica sempre sobre os dados mais novos | pelo mesmo mecanismo; sem teste específico da espera |
| P0 | Dados ilegíveis eram substituídos pela base inicial; falha ao salvar era silenciosa | Não grava por cima, guarda cópia e avisa; aviso quando não salva | `e2e/integridade` |
| P0 | Renegociar com Pix pendente permitia cobrar duas vezes | Renegociação recusada; parcela substituída não recebe confirmação | `integridade.test` |
| P0 | Mudar o vencimento de uma conta recorrente recriava a conta | A conta guarda a data da série | `integridade.test` |
| P1 | Um acordo juntando compras jogava a dívida na primeira | Um acordo por compra (tela e regra) | `integridade.test` |
| P1 | Estorno apagava dívida renegociada, reabria parcela pelo acréscimo do cartão ou deixava conta negativa | Bloqueios; cartão estorna principal, acréscimo e taxa juntos; confere saldo | `integridade.test` |
| P1 | Caixa do dia errava após estorno | Estorno mantém a forma de pagamento e o caixa do original | `integridade.test` |
| P1 | Relatórios contavam o acréscimo do cartão como pagamento da parcela | Excluído | `integridade.test` |
| P1 | Prorrogação de contrato rebloqueava créditos | Cobrança à parte | `integridade.test` |
| P1 | Escolher o gestor como vendedor liberava qualquer desconto; descontos somavam além da alçada | Alçada de quem registra; soma dos descontos | `integridade.test` |
| P1 | Boleto único para depois contava como pago à vista | Entrada é só o que vence hoje | revisão de código |
| P1 | Folha pagava comissão de instrutor não liberada; estornar salário deixava o mês pago | Paga a liberada, mostra a retida, permite complemento; estorno reabre o mês | `integridade.test` (estorno) |
| P2 | CAC ignorava estorno; faixa de comissão mudava com filtro; crédito estornado descontado duas vezes | Corrigidos | testes existentes |
| P1 | Presença em aula futura e resultado antes do exame | Só a partir do horário | `operacao-consolidada.test` |
| P1 | Instrutor de exame podia receber aula no mesmo horário | Conferência nos dois sentidos | idem |
| P1 | Exame prático ignorava bloqueio do veículo | Respeita bloqueio de horário e de grade | idem |
| P1 | Veículo podia sair antes de voltar da viagem anterior | Cadeia confere a chegada | idem |
| P1 | Bloquear grade escondia aulas já marcadas | Continuam visíveis (bloquear segue permitido) | idem |
| P1 | Desativar veículo ou instrutor deixava compromissos órfãos | Recusa e diz quantos | idem |
| P1 | Trocar só o instrutor era barrado por atraso financeiro | A trava não vale para a troca | testes existentes |
| P2 | Pré-lista de exame nunca fechava; correção de resultado duplicava exame; agendamento manual com instrutor de outra cidade sem como confirmar | Corrigidos | parte em teste |
| P0 | Gerente podia criar ou desativar gestor | Só gestor; o último gestor não é desativado | `operacao-consolidada.test` |
| P1 | Restrição de unidade não valia no caixa, extrato, contas e auditoria | Filtro nas telas; confirmar ou rejeitar confere a unidade | idem |
| P1 | Cards, alertas e pendências abriam tela, aba ou registro errado | Uma regra única (`lib/destinos.ts`) | `e2e/destinos` |
| P1 | Ações rápidas não faziam nada na própria tela; ações antigas reabriam depois | Cada navegação remonta a tela; a ação vale só no destino | `e2e/destinos` |
| P1 | Botões levavam a telas que o perfil não pode abrir | Escondidos | `e2e/destinos` (conferência) |
| P2 | Filtros se perdiam ao navegar, atualizar ou voltar | Filtro no endereço (`?ir=`) | `e2e/destinos` |
| P2 | Pendências acima de 50 inacessíveis | "Ver mais" | revisão de código |
| P2 | Explicação da conversão no painel descrevia a conta antiga (a troca feita na missão anterior não tinha sido aplicada ao texto) | Texto corrigido | revisão de código |

## 4. Navegação: para onde cada coisa leva

| Origem | Elemento | Destino | Filtro enviado |
|---|---|---|---|
| Gestor | Alerta de parcelas vencidas | Financeiro, A receber | Vencidas, unidade |
| Gestor | Alerta de contas vencidas | Financeiro, A pagar, Contas | unidade |
| Gestor | Alunos parados | Pedagógico | unidade |
| Gestor | Barra de unidade | Indicadores | unidade, período |
| Gestor | Comercial, Pedagógico | mesma tela | unidade, período |
| Gestor e gerente | Painel de registros de um indicador | tela de ação, se o perfil puder abrir | unidade e aba |
| Gerente | Negociações em aberto | Central, Acompanhamento | em aberto, unidade (a contagem bate com a lista) |
| Gerente | Pendências urgentes | Pendências | prioridade alta |
| Gerente | Exames a registrar | Exames, Resultados | marcados dos últimos 90 dias, unidade |
| Gerente | Cobranças em atraso | Financeiro, A receber | vencidas, unidade |
| Painéis comerciais | Números | Central | recorte, unidade, pessoa |
| Pendências e listas de trabalho | Item | registro: negociação, ficha na aba certa, contrato, caixa, resultados | identificador |
| Qualquer | `/perfil/crm` (antigo) | Central de Propostas | — |

**Parcela "para cobrar"** (painéis, Financeiro e pendências): vencida, não cancelada nem renegociada, descontado o que aguarda confirmação. Os indicadores e suas fórmulas estão em `docs/INDICADORES.md`; os comerciais em `docs/central-propostas-crm.md`. O contrato de 15 itens por indicador pedido na missão **não** foi escrito um a um.

## 5. Eventos e consequências

| Evento | O que atualiza (tudo calculado da mesma base) |
|---|---|
| Pagamento confirmado | parcela, extrato e saldo, inadimplência, créditos liberados, comissão, pendências, painéis, auditoria |
| Estorno | os mesmos, mais acréscimo e taxa do cartão e o registro da folha |
| Proposta convertida | venda, oportunidade, metas, comissão, pendências comerciais, painéis |
| Aula desmarcada | agenda, disponibilidade, crédito devolvido, indicadores |
| Exame marcado | agenda do veículo e do instrutor, crédito, pré-lista |
| Veículo com grade bloqueada | novos horários indisponíveis; o já marcado continua visível. **Não gera alerta** (7.1) |

## 6. Segurança

Conferido: endereço digitado fora do perfil responde 404; telas por permissão têm guarda; aluno e instrutor veem só o próprio nas telas auditadas; filtros no endereço não ampliam acesso (as telas filtram por permissão).

**Limitação real**: não há login nem servidor. Qualquer pessoa troca o perfil de demonstração e os dados ficam no navegador. Isso não é segurança de produção. O sistema tem uma empresa só: não há isolamento entre empresas. A proteção entre abas vale no mesmo navegador, não entre computadores. Várias ações do domínio ainda não recebem quem está agindo (cancelar aula, cidades e locais, KM, viagens).

## 7. Pendências

### 7.1 Falta fazer
- Instrutor fora em viagem de vários dias ainda pode dirigir outro veículo; exame e deslocamento entre cidades não entram nessa conferência.
- Mudar a categoria do veículo não confere exames marcados.
- Cidades, locais, distâncias e tipos de bloqueio não conferem o cargo de quem altera.
- Restrição de unidade não vale em Pendências, busca de alunos e "Receber pagamento".
- Preservação de contexto parcial: abas internas trocadas na própria tela, filtros de listas, ordenação e página não vão para o endereço. Os painéis comerciais não levam o período; fluxo de caixa e o alerta de envelopes não levam a unidade; "Renegociar parcelas" não leva o aluno.
- "Solicitações" e "Depende de você" abrem a tela, não o registro.
- "Marcar como cobrado" (atendente) abre as pendências dela, que podem não incluir a linha de outra pessoa.
- Relatório de inadimplência ainda inclui parcela com pagamento aguardando confirmação (posição contábil).
- Permissões liberadas para atendente em telas fora do menu dela continuam sem tela (agora sem botão quebrado).
- Bloqueio ou manutenção de veículo não gera alerta.
- A ficha do aluno não ganhou a visão resumida nova pedida na seção 11: não foi redesenhada nesta rodada.
- Revisão visual com as skills limitada à varredura automática e aos pontos acima; não houve redesenho nem auditoria manual de todas as telas.

### 7.2 Depende de decisão do dono
- Cancelamento de venda e estorno de comissão, créditos e repasse (não existe).
- Comissão da atendente inclui taxas do Detran recebidas?
- Pix registrado num mês e confirmado no outro, depois da folha paga: em que mês entra a comissão e o prêmio?
- Concluir a viagem na ida encerra também a volta (regra atual mantida).
- Atraso financeiro deve impedir remarcar? Manutenção aberta deve bloquear o veículo?
- Fila de aprovação de desconto: hoje o aprovador é escolhido na própria tela; não há pedido, decisão e retorno.
- Estorno depois do repasse pago ao Detran; mês com comissão negativa; salário sem data de início.

## 8. Cenários de ponta a ponta

| # | Cenário | Cobertura |
|---|---|---|
| 1 | Orçamento até venda | navegador (`propostas`) e domínio; pagamento parcial no domínio |
| 2 | Venda e recebimento | domínio |
| 3 | Parcela vencida | domínio (geração, contato, Pix, confirmação) e navegador (alerta até a lista) |
| 4 | Agenda | testes existentes e novos |
| 5 | Cancelamento de aula | testes existentes |
| 6 | Frota compartilhada | domínio |
| 7 | Exames | domínio e navegador |
| 8 | Aprovação comercial | **parcial**: alçada testada; não existe fila de decisão |
| 9 | Fechamento de caixa | navegador (sangria) e domínio (conferência). A abertura manual foi retirada antes a pedido do dono |
| 10 | Dashboards e filtros | navegador (`destinos`) |
| 11 | Atribuição comercial | domínio |
| 12 | Isolamento | **parcial**: unidade e perfil; não há várias empresas |
| 13 | Falhas e interrupções | navegador: duas abas, dados ilegíveis; conversão duplicada |
| 14 | Navegação antiga | navegador |
| 15 | Atualização automática | navegador (jornada comercial e painéis) |

## 9. Skills

`frontend-design`, `impeccable` e `web-design-guidelines` foram carregadas mais cedo nesta sessão, na missão da Central de Propostas. **Não foram invocadas de novo nesta missão** e não houve uma revisão própria de cada uma sobre o sistema todo. A verificação visual daqui foi a varredura automática da seção 2 (rótulos, nomes de botões, rolagem lateral e títulos).

## 10. Arquivos

Novos: `src/lib/destinos.ts`, `src/components/navegacao.ts`, `src/domain/integridade.test.ts`, `src/domain/operacao-consolidada.test.ts`, `e2e/integridade.spec.ts`, `e2e/destinos.spec.ts`. Alterados: ver `git diff f0d2011`. Nenhuma dependência nova.
