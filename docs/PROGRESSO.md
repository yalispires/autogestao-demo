# Progresso e decisões

## Fases
- [x] **Fase 1 — Fundação visual** (aprovada)
- [x] **Fase 2 — Gestão e comercial** (aprovada)
- [x] **Fase 3 — Financeiro e contratos** (aprovada)
- [x] **Fase 4 — Operação** (aprovada)
- [x] **Fase 5 — Portais web por perfil** (aprovada em 21/11/2026)
- [ ] **Fase 6 — Financeiro, relatórios, indicadores e inteligência** (em planejamento: ver docs/FASE6-DIAGNOSTICO.md)
- [ ] Fase 7 — Preparação para produção SaaS

Regra: não avançar para a fase seguinte sem aprovação.

## Fase 1 — entregue
Projeto Next.js 16 + TypeScript + Tailwind; layout responsivo; 5 perfis demonstrativos; painéis simulados; utilitários de dinheiro em centavos e CPF; placeholders por módulo.

## Fase 2 — entregue
- **Regras** em `src/domain/engine.ts` (funções puras, testadas por `npm test`, 16 testes): cálculo em centavos (parcelas somam exato), taxas fora do valor comercial, desconto por alçada com aprovação registrada, orçamento com versões preservadas, envio só após confirmação, conversão idempotente (sem duplicar venda), bloqueio de matrícula ativa duplicada, identidade única do aluno por CPF, autoria separada (negociador / participantes / operador / caixa), alteração de autoria com justificativa + aprovador + trilha, relatório com funcionários inativos.
- **Telas**: CRM (funil + cadastro), Orçamentos (montagem, mensagem WhatsApp manual, versões, conversão), Alunos (ficha, CPF formatado + "Copiar sem pontuação"), Vendas e autoria, Comissões simuladas.
- **Simulado**: dados em memória (recarregar restaura o seed); alçadas de desconto (atendente 5%, gerente 15%) e percentuais de comissão (atendente 2%, instrutor 5%) são **ilustrativos** — decisões pendentes 1, 2 e 4. Recebimento/caixa só na Fase 3; comissão só "prevista".
- **Fora do escopo desta fase**: login real, banco, ZapSign, caixa, créditos, agenda.

### Fase 2 — ajustes pós-revisão
- **CRM**: cards rotulados (Quer / Origem + "indicado por" / Atende / WhatsApp / Orçamento / Retornar em); origem em lista; formulário com rótulos.
- **Assistente "Nova matrícula"** (roteiro 5.2 do documento): 7 passos — Dados pessoais → Endereço → Processo → Pacote e itens → Pagamento → Responsáveis → Revisão. Cada passo só avança com dados válidos (CPF com dígito verificador, CEP, UF, pacote obrigatório, alçada de desconto, entrada ≤ total). Pode começar de orçamento aprovado (itens/desconto/negociador travados), de interessado do CRM ou do zero. Regras em `src/domain/wizard.ts` (24 testes no total).
- Aluno já cadastrado (mesmo CPF): reaproveita a identidade e só completa campos vazios, sem sobrescrever.
- Condição de pagamento (entrada, forma, parcelas) é **registrada**, mas a confirmação do recebimento é Fase 3.
- Fora do assistente por ora: venda rápida guiada, busca de CEP, upload de documentos/foto, geração de recibo/contrato (Fase 3), pendências automáticas.

### Fase 2 — interface mais limpa e campos limitados
- Componentes de botão reutilizáveis em `src/components/ui.tsx`: `Chips` (opções em botão), `ItemTile` + `Stepper` (item clicável com +/−), `Secao` (passos numerados), `Mais` (detalhes recolhidos).
- Aplicados em Orçamentos (redesenhado: para quem → itens → condições, total fixo na base, cada orçamento com um botão da próxima ação), CRM, Vendas, Nova matrícula e Comissões. Informação secundária fica em "Detalhes"/"Mais".
- Máscaras em `src/lib/mask.ts`: CPF máx. 11 dígitos, telefone/WhatsApp máx. 11, CEP máx. 8, UF 2 letras; letras são ignoradas e texto colado é cortado. 28 testes no total.

## Fase 3 — Financeiro, créditos e contratos (entregue)
- **Regras** em `src/domain/finance.ts` (61 testes no total, incluindo os exemplos A–D do documento):
  - **Recebimentos**: Pix/cartão/boleto/comprovante nascem *pendentes* e só entram no caixa após confirmação por gerente/gestor ou dono do caixa; dinheiro em mãos entra confirmado. Pagamento parcial; "não caiu" rejeita sem apagar histórico.
  - **Caixa → envelope → cofre → banco**: fechamento com diferença exige justificativa; conferência por pessoa diferente de quem fechou; todo movimento é transferência (nunca receita; sem contagem dupla).
  - **Taxas estaduais**: obrigação de repasse separada; só paga o que o aluno já pagou (confirmado); pode sair de outra conta; não é despesa operacional.
  - **Contas a pagar**: previsto/vencido/parcial/pago/cancelado, recorrência mensal, pagamento parcial; só gerente/gestor paga.
  - **Estorno** por lançamento reverso ligado ao original (nada é apagado), com justificativa e alçada.
  - **Renegociação**: substitui parcelas vencidas, mantém o que já foi pago, sem dobrar cobrança; exige acordo formalizado e entrada.
  - **Créditos**: carteira por serviço (contratado/liberado/utilizado/disponível/bloqueado/estornado), simulação de liberação, exame só consome na marcação oficial, bloqueio por atraso (tolerância) e por contrato vencido sem cancelar aulas já marcadas.
  - **Contratos**: prazo inicial 12 meses; assinatura ZapSign **simulada**; prorrogação gratuita/paga sem criar créditos.
  - **Fluxo de caixa**: saldo inicial/final, entradas, saídas, repasses, a receber, a pagar, cofre, bancos e projeção 7/30/90 dias; filtro por unidade.
- **Telas** (botões, estilo limpo): Financeiro e caixa (visão geral, a receber, a pagar, taxas a repassar, contas e transferências, extrato), Caixas/Meu caixa, Créditos do aluno, Contratos. Toda venda nova já gera recebíveis, repasse, créditos e contrato.
- **Simulado / ilustrativo (decisões pendentes 1, 2, 3, 4, 7, 8 e 9)**: percentuais de liberação (aulas proporcionais, teórico ≥30%, prático só quitado), tolerância de atraso (5 dias), créditos por pacote (20/30/15 aulas), permissões por cargo (só gerente/gestor paga, estorna, transfere e confirma), ZapSign, ausência de juros/multa na renegociação, contas bancárias fictícias.
- **Fora desta fase**: boleto/Pix reais, conciliação bancária automática, comissão liberada/paga, upload de comprovantes, relatórios exportáveis, auditoria completa (Fase 6/7).
- Correção de segurança de demonstração: telas da equipe não abrem para os perfis Aluno e Instrutor, mesmo com nome de menu coincidente (o servidor real precisará checar permissão em toda consulta — Fase 7).

### Pesquisa nas listas e ID permanente do aluno (pós-Fase 3)
- **Pesquisa obrigatória** (`src/lib/busca.ts`, `src/components/Busca.tsx`): as telas abrem sem listar ninguém. A lista só aparece após **3+ caracteres** (ignora maiúsculas e acentos) ou com **`*`** (lista completa). Busca por nome, CPF (com/sem pontuação), telefone e ID do aluno; mostra 50 por vez com "Mostrar mais". Aplicada em: Alunos, CRM, Orçamentos, Vendas, Nova matrícula, Créditos, Contratos, Meu caixa e Financeiro (A receber e Taxas a repassar). No CRM os contadores por etapa continuam visíveis.
- **ID permanente** (`Aluno.codigo`, formato `AL-000001`): gerado pelo sistema, sequencial, único e nunca reutilizado. Não existe nenhum campo para editá-lo; quem cadastra não consegue escolher o ID; recadastrar o mesmo CPF mantém o mesmo ID (identidade única). Aparece na ficha, nas buscas e ao concluir a matrícula. 70 testes no total.
- No sistema real, a imutabilidade do ID também precisará ser garantida no banco (restrição de unicidade e bloqueio de UPDATE) — Fase 7.

### Ficha do aluno (pedido do usuário, baseado no sistema atual da autoescola)
- **Onde**: menu "Alunos e matrículas" → pesquisar (3+ letras ou `*`) → tocar no nome. Cabeçalho com iniciais, ID permanente, CPF (copiar sem pontuação), categoria/processo, início e vencimento do processo, situação do contrato e avisos de bloqueio; atalhos: Agendar aula, Marcar exame, Comprar serviço, Ver financeiro.
- **Abas** (espelham o sistema atual): Cadastro (nome, nome social, mãe, pai, nascimento, sexo, nacionalidade, naturalidade, documento, contato, endereço; editável, exceto ID e CPF), Prática (aulas e agendamento), Exames (marcação oficial com protocolo e resultado), Itens contratados (contrato, créditos, compras), Comprar serviços (avulsos e taxas, à vista ou parcelado), Financeiro (cobranças, receber, lançamentos) e WhatsApp (mensagens prontas, envio manual). A aba "Teórica" (cronograma de estudos e simulados) entra na Fase 5.
- **Regras novas** (`src/domain/agenda.ts`, 84 testes no total): aula padrão 50 min + 10 de intervalo ou corrido (50 em 50); conflito de instrutor e de aluno; consome 1 crédito de aula (respeitando atraso e contrato vencido); primeira habilitação só libera aulas após aprovação no teórico; cancelar devolve o crédito (política provisória — decisão 7); exame só marca com protocolo e consome o crédito apenas na marcação oficial; prático exige teórico aprovado; reprovado/ausente gera "nova tentativa pendente".
- **Adiantado da Fase 4, mas só o mínimo**: ficam para a Fase 4 cidades, frota, viagens, horário excepcional das 05:00, sugestões de alternativas, aluno rural e preferências.
- Ajuste técnico: `export const instant = false` na rota dos módulos para silenciar o aviso de navegação instantânea do Next 16 em desenvolvimento (rotas são finitas e pré-geradas).

## Fase 4 — Operação (entregue)
Baseada no levantamento do sistema atual (`docs/MAPA-INOVECFC.md`): **agenda por veículo** e tela de **regras configuráveis**.
- **Agenda** (`src/domain/agenda.ts`): quadro do dia por veículo (livre / aula / exame / em viagem / bloqueado), horários padrão (50+10) ou corrido (50 em 50), instrutor padrão do veículo trocável em cada aula, **agendamento rápido** (sugere horários viáveis; 1 ou 2 aulas seguidas; filtro por cidade e instrutor preferido). Regras aplicadas: categoria do veículo × matrícula (AB = A e B), janela da grade, veículo na cidade certa, conflito de veículo/instrutor/aluno, instrutor em viagem, simultâneas por categoria (ex.: moto), máx. aulas por dia, aulas seguidas, máx. por categoria, domingo, teórico antes da prática, crédito liberado, atraso e contrato vencido. Desmarcar respeita o prazo em horas (autorização de gerente/gestor), e devolve o crédito (política provisória).
- **Frota e viagens** (`src/domain/frota.ts`): veículos, grade por veículo (bloquear/liberar), KM (só sobe), cidade do veículo ao longo do tempo (cidade-base + viagens). Viagem: motorista que leva (pode ser diferente de quem dá a aula), quem busca, meio de retorno, motivo, chegada estimada (~60 km/h; distâncias ilustrativas). Recusa viagem que deixe aula/exame marcado impossível, motorista ocupado ou cadeia de viagens incoerente.
- **Exames** (tipos: médico, psicológico, teórico, prático, toxicológico): **pré-lista** com conferência de requisitos (sem consumir crédito) → marcação oficial com protocolo (consome crédito só teórico/prático). Prático exige veículo na cidade da banca. Toxicológico: coleta na marcação e validade automática de 2 anos e 6 meses. Reprovado/ausente gera "nova tentativa pendente"; alunos com parcela em atraso marcados com `***`.
- **Pendências** (`src/domain/pendencias.ts`): automáticas (retorno comercial, cobrança, confirmação de recebimento, contrato a assinar, resultado de exame, nova tentativa, orçamento perto de vencer, caixa a fechar, toxicológico vencendo) que somem quando o motivo é resolvido + manuais (iniciar, concluir, transferir, cancelar com justificativa, histórico). Painéis agora usam pendências reais.
- **Fluxo do aluno** (`src/domain/processo.ts`): 8 etapas calculadas do que aconteceu; conclusão só com todos os requisitos cumpridos (manual ou automática, se a empresa ligar).
- **Regras de agenda e exames** (tela, só gerente/gestor): prazo de desmarcar, aulas por dia/seguidas, simultâneas e máximo por categoria, aulas mínimas para o prático e chaves (exame só com protocolo, "indicado por" obrigatório, concluir automaticamente, mostrar domingo), com histórico de alterações.
- 119 testes no total. Simulado/ilustrativo: valores iniciais das regras (decisão 7 pendente), distâncias, políticas de cancelamento/reposição, normas por Detran.
- **Fora desta fase**: aula teórica (salas e cronograma), noturna mínima, horário excepcional das 05:00, preferência de aluno rural, portais do instrutor e do aluno (Fase 5), exames em lote por banca e impressão de comprovante.

## Passada de interface (pós-Fase 4, pedido do usuário: "menos informação, mais organizado e moderno")
- **Menu agrupado com ícones** (`src/lib/menu.ts`, biblioteca lucide-react): Atendimento, Alunos, Agenda e exames, Dinheiro, Gestão. Recolhe para só ícones; no celular vira gaveta. Telas de fases futuras aparecem como "em breve".
- **Barra superior** com pesquisa global e sino de pendências. **Pesquisa global (Ctrl+K)** abre a ficha de um aluno (nome, CPF ou ID), vai a qualquer tela ou dispara uma ação; navegação por setas e Enter.
- **Botões flutuantes**: pesquisa e "+" com as ações rápidas (novo interessado, nova matrícula, agendar aula, receber, marcar exame, nova pendência). As ações abrem direto o formulário certo (CRM, agendamento rápido, nova pendência).
- **Painel inicial "o que fazer agora"**: saudação, atalhos grandes, resumo de 4 números e fila de pendências; indicadores de vendas/financeiro ficam recolhidos. Instrutor e aluno ganham painéis simples.
- **Visual**: nova cor principal (índigo), cartões mais arejados, títulos consistentes, observações do protótipo recolhidas num selo "ⓘ" (antes eram faixas grandes), andamento do processo recolhido na ficha.
- Sem mudança nas regras de negócio: 119 testes seguem passando.

## Agenda no formato de uso da autoescola (a partir das telas do sistema atual)
- **Fluxo**: 1) buscar e escolher o aluno (já mostra **livres, utilizadas, bloqueadas e marcadas**, categoria e aviso `***` de atraso); 2) abrir a **grade do veículo**; 3) clicar no horário livre para **marcar**; 4) clicar na aula para **desmarcar com justificativa obrigatória**.
- **Lista de grades com "exibir" por pessoa**: cada usuário escolhe quais veículos aparecem na sua lista (gerência vê todos por padrão; atendente vê os da cidade da sua unidade).
- **Grade semanal por veículo**: navegação por mês e semanas (1ª a 6ª), horários 50+10, e três modos de clique — Marcar/desmarcar, Bloquear/liberar horário (só gerência) e Detalhes (explica o que há em cada célula).
- **Células**: ✔ livre, nome do aluno, "Instrutor ocupado" (mesma cidade), **"AULA EM {cidade}"** (instrutor dando aula em outra cidade), "Não atende em {cidade}", "Instrutor em viagem", "Deslocamento", exame, viagem do veículo, bloqueado.
- **Correção do problema do sistema atual** (marcar instrutor de outra cidade): cada instrutor tem as **cidades onde atende**; a lista de instrutores da grade mostra só os que atendem a cidade onde o veículo estará naquele dia, e o sistema recusa a marcação se o instrutor não atende ali ou se não houver **tempo de deslocamento** entre duas cidades (≈ 60 km/h).
- **Bloqueio de horário** por veículo (manutenção, feriado); não bloqueia horário com aula/exame/viagem. **Desmarcar** guarda quem cancelou, quando e por quê; o prazo em horas das Regras continua valendo (com autorização de gerente/gestor).
- 130 testes no total. Pendente de validação: cidades de atendimento reais de cada instrutor e se a lista padrão de veículos por unidade é a desejada.

### Agenda — correções pedidas após o uso
- **Clicar na grade não respondia**: a grade abria numa semana que já tinha passado (hoje no sistema é domingo 15/11), com todas as células desabilitadas. Agora abre na primeira semana que ainda tem dia útil pela frente, avisa quando a semana é passada, mostra "Marcando para {aluno}" (ou pede para escolher o aluno) e responde cada clique com um aviso visível.
- **Desmarcar numa minitela na frente da grade** (como a do sistema atual): clicar no nome do aluno abre uma janela com o nome no topo, uma lista de **motivos prontos** (a pedido do aluno/instrutor, conserto do veículo, desmarcar para exame, erro de biometria, erro na marcação, chuva, parcela em atraso, remanejamento, saúde) cada um com seu botão "Desmarcar", e um campo para digitar um motivo novo. Também registra presença/falta ali. O prazo em horas continua valendo, com "Autorizar e desmarcar" para gerência.
- **Saldo por categoria**: aulas agora são contratadas por categoria (ex.: Carro (B) 17 livres de 20; Moto (A) 10 livres de 10), com usadas, bloqueadas (aguardando pagamento) e marcadas. Aparece na agenda e na ficha. Pacotes de exemplo: B = 20 carro; AB = 20 carro + 10 moto; A = 15 moto; aula extra tem versão carro e moto (valores ilustrativos).
- **Categoria não cadastrada**: com o aluno escolhido, os veículos de categoria que ele não tem aparecem como "categoria não cadastrada" e as células mostram "Sem cat. X"; sem aulas liberadas naquela categoria aparece "Sem saldo X". O sistema também recusa a marcação por qualquer outro caminho (agendamento rápido, ficha). Desmarcar devolve o crédito na categoria certa.
- 136 testes no total.

### Planejamento de viagem — "de onde para onde"
- O formulário agora pede **De (saída)** e **Para (destino)** explicitamente e mostra um cartão com a **distância (km)**, o **tempo médio** e a **chegada prevista** (ex.: Norte → Vale · 100 km · 1h40 · chega às 08:40). A origem já vem marcada com a cidade onde o veículo estará naquele dia e hora, mas pode ser escolhida.
- **Conferência antes de finalizar**: uma faixa verde/vermelha logo acima do botão diz se está tudo certo ou o que impede (ex.: veículo já em viagem, origem diferente de onde ele estará, motorista ocupado, aula/exame que ficaria impossível, outra viagem planejada que sairia da cidade errada). O botão só habilita quando está tudo certo; o resultado aparece num aviso fixo na tela.
- Tabela "Distâncias e tempos médios entre as cidades" em Frota. Valores ainda ILUSTRATIVOS (≈ 60 km/h); aguardando as distâncias reais.
- 140 testes no total.

## Arquitetura (decisão provisória)
Next.js, TypeScript, API modular, PostgreSQL (a partir da Fase 2/7). Multi-tenancy e autorização no backend. Modelos separados: pessoa, matrícula, processo, orçamento, venda, recebimento, crédito, aula, exame, documento, comissão.

## Decisões pendentes (não presumir)
1. Base de comissão das atendentes (vendas atribuídas, recebimentos ou outro).
2. Percentuais, gatilhos e exceções de comissão.
3. ZapSign: conta por empresa ou integração centralizada; custos.
4. Regras de desconto, aprovação, bloqueio de crédito e extensão contratual.
5. Requisitos legais de renovação, exames e serviços por Detran.
6. Modelo de assinatura SaaS, planos e faturamento.
7. Política de cancelamento, faltas, reposição e estorno.
8. Regras de conclusão automática por processo/categoria.
9. Classificação contábil de despesas, tributos e repasses (com contador).

## Dados reais, salvamento automático e Cadastros

**O que mudou**
- **Salvamento automático**: tudo que você cadastra fica salvo no navegador (localStorage) e volta ao recarregar. É *neste computador/navegador*; o banco na nuvem vem na Fase 7. Em **Cadastros → Dados e backup** (só gestor): baixar backup, restaurar de arquivo, voltar à base inicial e carregar dados de exemplo.
- **Base inicial limpa** (`src/domain/seed-inicial.ts`): sem os dados de demonstração antigos. Contém as cidades-unidade (João Pinheiro, Luizlândia do Oeste, São Gonçalo do Abaeté, Varjão de Minas), cidades de destino (Patos de Minas, Paracatu), instrutores (Neuri Moura, Leonardo Nunes, Ozeias, Edmar, Wilhan, Jedson), Gestor/Gerente/Atendente **provisórios** (renomeie em Cadastros → Funcionários), locais de prova e **5 alunos fictícios** (CPFs inventados).
- **Cadastros** (só gestor e gerente; atendente não vê nem acessa): Locais de prova (UAI para prova escrita; bancas práticas por cidade), Cidades e distâncias (km entre cidades + velocidade média → tempo médio), Funcionários (cargo, unidade, cidades do instrutor, ativar/desativar), Dados e backup.
- Cidades, unidades e distâncias deixaram de ser fixas: todas as telas leem o cadastro. Viagem sem distância cadastrada pede o km na hora (e salva). Ao marcar exame, o local aparece como botões (UAI para teórico, bancas para prático).
- Atendente deixou de ver "Frota e viagens". Indicadores do painel agora são **reais** (calculados dos dados), não fictícios. O relógio usa a data de hoje do computador (nos testes é fixo).

**Suposições a confirmar**
- Motopista, Prado e Maia foram colocados como bancas práticas de **João Pinheiro**.
- Distâncias reais entre cidades ainda **não informadas** (campos em branco em Cadastros). Frota vazia: cadastre os veículos em "Frota e viagens".
- Pacotes e valores do catálogo continuam **ilustrativos**.

**Verificação**: tsc, lint, build ok; 148 testes passam (novos: base inicial, cadastro de cidades/distâncias/locais/funcionários, viagem sem distância). Salvamento conferido no navegador (cadastrar, recarregar, continua lá).

## Compra de serviços em 3 abas + Caixa do aluno

- **Cadastros → Pacotes e itens** (gestor/gerente): cadastra *pacotes de serviço* (com o que inclui: aulas por categoria, exame teórico, exame prático), *itens avulsos* e *taxas estaduais* (matrícula completa ou só avulsa). Editar e desativar (histórico preservado). Itens desativados somem das telas de venda.
- **Ficha do aluno → Comprar serviços**: 3 abas (Pacotes de serviço, Itens avulsos, Taxas estaduais), filtro por categoria, "Inclui: …" em cada item, resumo da compra, tipo de processo/categoria (quando há pacote) e "Contratado por". Botão **Cadastrar**.
- Ao cadastrar, vai direto para **Caixa do aluno** (antiga aba Financeiro): painel "Como vai ser pago?" (à vista/parcelado, formas, entrada, parcelas). Só depois de confirmar são geradas as cobranças. Créditos do pacote já ficam contratados (liberação segue a política de pagamento já existente).
- Tecnicamente: `Venda.pagamentoPendente`, `definirPagamento`, `src/domain/catalogo.ts`. 153 testes.
- Pendente: nada novo de política; valores e pacotes continuam ilustrativos até você cadastrar os reais.

## CRM oculto (evolução futura) e Orçamentos simplificados

- O **CRM saiu do menu, dos atalhos e do painel** (todos os perfis). O código e os dados continuam no sistema, só não aparecem; volta numa evolução futura.
- **Orçamentos** agora é um formulário único (nome, CPF, e-mail, celular, validade, serviço pretendido, como soube, observações) + aba Relatório. O orçamento ainda registra a pessoa internamente como interessado (reaproveitando pelo WhatsApp), para o CRM voltar já com histórico.
- Painel: "Interessados" virou "Orçamentos abertos"; "Funil comercial" virou "Orçamentos por situação".

## Cartão do aluno alinhado ao sistema antigo (prints enviados)

- **Caixa do aluno — negociação:** itens da compra, acréscimo/desconto (desconto respeita a alçada), e **várias linhas de recebimento** (dinheiro, cartão, Pix, promissória), cada uma com valor, vencimento e "Receber agora". Só confirma quando a soma fecha o total ("Tudo distribuído"). Modelos rápidos (à vista / promissória com entrada / promissória) e "Visualizar parcelas". Pix e cartão com baixa ficam aguardando confirmação (regra existente). Domínio: `negociacao.ts`.
- **Prática:** tabela da grade (Qtd, Cat, Sem, Data, Hora, Instrutor, Veículo, Presença, Desmarcar), filtro futuras/todas e separar por categoria, Imprimir/PDF e Declaração (modelo simples), **Anotações** com data e autor.
- **Exames:** tabela (descrição, data, hora, veículo, resultado, histórico "H", avisado, declaração) e botão Cadastrar exame.
- **Itens contratados:** taxas (com repasse), itens com Disp./Total, remover crédito não usado (gerente/gestor, com motivo), **Créditos removidos** com Devolver, e **protocolo de entrega de material didático** (itens marcados como material no cadastro).
- Pendente: "Emitir taxa via Detran" (integração real), plano de maquininha/operadora no cartão, aba Teórica e aba Lançamentos separadas. Declarações são modelos simples, sem validade oficial.

## Documentos do aluno (uploads)

- Botão **Documentos** no cartão do aluno (abre uma guia por cima da ficha; fecha com X, Esc ou clicando fora): envio por clique ou arrastar (vários arquivos), tipo (documento pessoal, declaração, contrato, comprovante, exame/laudo, outro), observação, lista com abrir/baixar e remover (só gerente/gestor). PDF, JPG, PNG, WEBP, Word, Excel, TXT até 10 MB.
- Os arquivos ficam no navegador (IndexedDB), **fora do backup de dados**; o registro (nome, tipo, data, quem enviou) fica nos dados do aluno.
- Preparado para a nuvem: todo acesso passa por `src/lib/arquivos.ts` (interface `ArmazenamentoArquivos`). Para integrar um drive, basta implementar essa interface (salvar/ler/apagar) e trocar `arquivos`.

## Lançamentos e Caixa do aluno no layout do sistema antigo

- **Aba Financeiro** (antes chamada Lançamentos; fica antes do Caixa do aluno): tabela com Pgto., Nº, Parcela, Em aberto, Lançamento, Tipo, Vencimento, Pagamento, Referente, Documento e Ação; linhas coloridas (verde quitado, vermelho atrasado, amarelo vence hoje, branco a vencer), totais "ABERTAS" e "QUITADAS", legenda. Botões: Confissão de dívida (imprime), Renegociar parcelas (gerência → Financeiro), Enviar cobrança (WhatsApp; SMS não existe), Contrato do aluno, Concluir processo. "Histórico com o aluno" = anotações. A palavra "Lançamentos" na aba fica vermelha com atraso e verde com tudo quitado. "Imprimir promissórias" e "Confissão de dívida" são modelos simples, sem validade jurídica até revisão do texto.
- **Caixa do aluno** agora no formato do seu sistema: faixa "Caixa do aluno", tabela de itens com Acréscimo e Desconto por item, "Total da compra … a receber depois" em destaque (vermelho enquanto falta, verde em 0,00), "Simulação de pagamento", "Negociação a ser recebida" (Entrada, Valor, Forma, Plano de pagamento, Primeiro venc.), Adicionar mais / Remover / Visualizar parcelas.
- "Em aberto" não tem juros: a política de juros/multa continua pendente (cap. 17).

- **WhatsApp na ficha:** a aba virou só o ícone oficial do WhatsApp ao lado das abas; ao clicar abre a conversa (wa.me) com o telefone principal cadastrado do aluno, sem mensagem pronta. Os modelos de mensagem (boas-vindas, parcela vencida, lembretes) continuam no código (`TabWhatsapp`) para a próxima versão.

## Matrícula completa: filiação, naturalidade e CEP automático

- Dados pessoais agora pedem **nome da mãe, nome do pai, nacionalidade e naturalidade** (UF + cidade). Ao escolher a UF, a lista de cidades mostra **só os municípios daquele estado** (IBGE; MG = 853). Se a lista não carregar, dá para digitar a cidade.
- **CEP**: ao digitar os 8 dígitos e o CEP existir (ViaCEP), preenche **cidade e UF** (e rua/bairro quando estavam vazios); avisa se não achar ou se estiver sem internet.
- O mesmo vale na edição do cadastro dentro da ficha do aluno. Para aluno já cadastrado, a matrícula só completa campos vazios (nunca sobrescreve).
- Só o CEP digitado ou a sigla do estado saem do computador nessas consultas públicas (precisam de internet).

## Painel da equipe (atendimento)

- Saudação menor e por horário: **Bom dia / Boa tarde / Boa noite** (hora do computador) + data, em uma faixa baixa.
- **Atalhos grandes** no topo (Novo orçamento, Matrícula completa, Venda rápida, Agendar aula, Receber pagamento, Marcar exame, Nova pendência), com ícone colorido e uma linha de explicação.
- **Hoje no atendimento**: aulas e exames de hoje, parcelas vencidas (valor e quantidade), vencem hoje, orçamentos abertos, pendências; e listas clicáveis: agenda de hoje, cobranças (vencidas e de hoje, com dias de atraso), orçamentos para acompanhar e compras aguardando a forma de pagamento (clique abre a ficha/orçamento). Vale para gestor, gerente e atendente; gerência mantém os indicadores de vendas e financeiro recolhidos.

## Pendências reorganizadas

- Cabeçalho com explicação e botão "+ Nova pendência"; quatro cartões-resumo clicáveis (Abertas, Urgentes, Vencidas, Em andamento) que também filtram a lista.
- Abas Minhas / Da empresa (gerência), filtros por tipo (automáticas/manuais) e prioridade, busca.
- Lista agrupada por prazo (Vencidas, Para hoje, Próximos dias), ordenada por prioridade; cada pendência mostra faixa colorida da prioridade, aluno (abre a ficha), responsável, prazo e ações (Resolver, Iniciar, Concluir, Transferir, Cancelar, Histórico).
- Formulário de nova pendência em campos (responsável, prazo e prioridade em listas).

## Ficha do aluno no celular

- Seções da ficha (Cadastro, Prática, Exames, Itens contratados, Comprar serviços, Financeiro, Caixa do aluno) viram uma **lista suspensa** no celular; no computador continuam as abas. O ícone do WhatsApp fica ao lado nos dois.
- Cartão do aluno compacto no celular: foto menor ao lado do nome, CPF menor com botão de copiar só com ícone, título e botões que quebram de linha, dados (categoria, processo, início, vencimento) em 2 colunas abaixo.

# FASE 5 — Portais do aluno e do instrutor (Fase 4 aprovada pelo usuário)

**O que é real / o que é simulado**
- REAL (com os dados do sistema): tudo que os portais mostram e gravam vem dos mesmos dados da equipe; cada pessoa só vê os próprios dados.
- SIMULADO: não há login. No topo do portal aparece **"Entrando como …"** para escolher qual instrutor/aluno está usando (o login real, com usuário e senha, vem na Fase 7).
- PENDENTE de decisão: conteúdo de estudos/simulados; regra de comissão por indicação; o aluno solicitar/cancelar aula pelo portal (hoje só consulta).

**Portal do aluno** (`/aluno/...`): Meu processo (cabeçalho com foto, barra de etapas, próxima aula, próximo exame, pagamentos, etapas), Aulas e exames (saldo por categoria, próximas aulas, exames com resultado, histórico), Documentos e contrato (contrato e arquivos para baixar), Créditos e pagamentos (parcelas com situação, o que foi contratado), Estudos e simulados (em preparação, avisado na tela).

**Portal do instrutor** (`/instrutor/...`): Início (atalhos, aulas de hoje, pendentes de presença), Minhas aulas (hoje/7/15 dias, com viagens), Presença e falta (só as próprias aulas, nunca antes do dia), Viagens (as suas), Combustível (litros, valor, KM; atualiza o KM do veículo), Manutenção (abre solicitação), Propostas comerciais (indicar alguém: vira interessado com origem "Instrutor" e pendência para o atendimento).

**Gerência** (Frota e viagens): novas abas **Combustível** (tabela, gasto, litros, consumo médio) e **Manutenção** (iniciar / marcar resolvida com observação que o instrutor enxerga).

**Técnico**: `src/domain/portal.ts` (+ `portal.test.ts`), tipos `Abastecimento`/`Manutencao`, ator de demonstração salvo à parte (`autogestao:ator:v1`). 174 testes passam.

## Refinamento visual: calmo e leve (princípios de Linear, Shopify Polaris e Stripe)

- Princípios aplicados: nem tudo tem o mesmo peso (menu e fundo recuam, o trabalho fica em primeiro plano); superfícies planas com borda fina em vez de sombras e degradês; um só tom de laranja para ação principal e seleção; números de tabela alinhados em coluna (tabular); destaque suave na linha da tabela ao passar o mouse; sem animação de entrada nas telas; contraste dos textos mantido.
- Sai: degradês e brilhos decorativos, texto em degradê, cartões com borda grossa colorida, atalhos coloridos diferentes (agora um só estilo com ícone laranja), animação ao abrir cada tela.
- Salvamento dos dados com pequeno atraso (menos trabalho a cada clique), gravando também ao fechar a aba.
- PRODUCT.md criado (usuários: atendimento no computador; gerência no computador; instrutor e aluno no celular).

## Câmbio (manual / automático) em veículos, aulas e exame prático
- **Veículo:** cada veículo (carro, moto…) mostra se é manual ou automático; o cadastro/edição tem a seção "Câmbio". O simulador não tem câmbio.
- **Crédito por categoria + câmbio:** pacotes, itens e a compra podem incluir "10 aulas de Carro (B) · automático". Aula prática e exame prático aceitam câmbio; o teórico não.
- **Regra de agenda:** o aluno só marca aula (ou exame prático) em veículo cujo categoria e câmbio ele contratou. Crédito sem câmbio serve para os dois — por isso os pacotes já existentes (P1/P2/P3) continuam valendo para manual e automático até serem editados.
- **Saldo e cancelamento:** o saldo é mostrado por categoria + câmbio; desmarcar devolve o crédito ao câmbio certo. Remover/devolver itens contratados também distingue o câmbio.
- **Testes:** `src/domain/cambio.test.ts` (bloqueio, saldo separado, devolução, exame automático).
- **Pendente (decisão sua):** se os pacotes atuais devem passar a exigir câmbio explícito.

## Exames no padrão do sistema antigo
- Aba **Cadastro**: escolhe o aluno, cadastra data, horário, tipo (lista), local, veículo (prático); ao lado, "Exames contratados pelo aluno"; embaixo, "Resultado de exames" (histórico, avisado, resultado, desmarcar). Saíram a pré-lista e os atalhos "em 7/14 dias".
- **Exame médico e psicológico** virou um só (resultado Apto/Inapto). O teórico exige só ele apto.
- **Protocolo** desligado por padrão (chave em Regras, para outras empresas).
- Chaves novas em Regras: "Marcar aulas só com teórico aprovado" e "Teórico só com médico e psicológico apto" (ligadas por padrão).

## Viagens programadas, bloqueios e agenda dinâmica
- **Programar viagem** (Frota → Nova viagem): tudo em listas suspensas. Ao escolher a cidade de destino o sistema pergunta o **km** (fica salvo). Prova: hora de início e fim; aulas em outra cidade: até quando o veículo fica lá. Mostra a linha do tempo (sai 07:30 → chega 09:10 → prova 09:30–10:30 → volta 10:30 → chega 12:10) e bloqueia o veículo na agenda da cidade de origem durante todo o período. Ida e volta são gravadas juntas (concluir/cancelar a viagem inteira).
- A agenda mostra **"Este veículo fica em Varjão de 10/11 a 20/11"** na grade e na lista de veículos.
- **Instrutor em lista suspensa** com todos os instrutores. De outra cidade (ou viajando): pede confirmação "Jedson é de Varjão de Minas e a aula é em João Pinheiro. Deseja prosseguir?".
- **Tipos de bloqueio** (Cadastros → Tipos de bloqueio, gestor/gerente): Feriado, Manutenção, Instrutor indisponível e os que a gerência criar (ex.: "Aula em VJ"). Na grade: bloquear veículo ou instrutor; clicar no nome do dia bloqueia o dia inteiro. O nome aparece dentro do horário.
- **Grade**: tamanho fixo das células; "Aluno ocupado" quando o aluno tem aula em outro veículo; caixinha de **presença** que só libera no horário da aula (dá para desfazer); **arrastar** o nome do aluno para remarcar (mantém o histórico); "Mudar horário" muda uma ou todas as próximas aulas do aluno naquele horário. Remarcar segue o mesmo prazo de desmarcar (gerência pode sempre).
- **Marcação inteligente** (substitui o agendamento rápido): veículo, dias da semana, faixa de horário, aulas por dia (1 ou 2 seguidas), quantidade e data de início. Mostra **quem pode** dar as aulas (pode todas / X de N / não pode, com o motivo) e a prévia antes de marcar tudo de uma vez.
- Testes: `src/domain/agenda-dinamica.test.ts`.
- **Não implementado (precisa da sua definição):** níveis de experiência do aluno (Baixa/Média/Alta) da marcação do sistema antigo.

## Ajustes da agenda (rodada 2)
- **Arrastar sem saldo:** quando o aluno já marcou todas as aulas e as células mostram "Sem saldo", ao começar a arrastar o nome dele as células livres voltam a aceitar soltar (remarcar não gasta crédito).
- **Cabeçalho da grade** mais destacado: faixa escura com dia e data, hoje em laranja, coluna de horários em negrito.
- **Horário corrido ou com intervalo, por veículo:** em Frota → veículo → "Grade de horários" (gerente/gestor): primeira aula, última termina às, duração e intervalo. Intervalo 0 = corrido (07:00, 07:50, 08:40…); 10 = 07:00, 08:00…. Mostra a prévia dos horários. Só deixa mudar se as aulas já marcadas continuarem existindo nos novos horários. A grade da agenda e a marcação inteligente seguem a configuração.

## Aulas retroativas (data que já passou)
- **Regra:** lançar, desmarcar, remarcar (arrastar/"Mudar horário") e desfazer presença de aula em data que já passou só gerente/gestor fazem. Atendente não faz, a menos que haja autorização de gerente/gestor numa ação (campo `autorizadoPorId` no domínio, para o login real da Fase 7) ou a chave **"Atendente pode lançar e alterar aulas retroativas"** esteja ligada em Regras (desligada por padrão).
- Registrar presença/falta (a caixinha da grade) continua livre para a atendente, inclusive em aula passada; só **desfazer** exige a permissão.
- Na grade, os dias que já passaram só ficam clicáveis para quem tem a permissão; os demais só consultam.
- A aula lançada em data passada guarda quem lançou e quem autorizou (`retroativo`).
- Hoje "retroativo" = dia anterior a hoje; horários de hoje que já passaram não contam.
- **Próximo:** tela de permissões por perfil/pessoa (a chave de Regras é a primeira peça).

## Viagem integrada ao portal do instrutor
- **Minha agenda** (ex-"Minhas aulas"): o dia do instrutor mostra aulas, ida e volta da viagem (com horário previsto de chegada), a prova/atividade no destino, os dias em que ele fica fora da cidade (aulas em outra cidade) e os horários bloqueados para ele. Cores e ícones por tipo; período de 1, 7, 15 ou 30 dias.
- **Início**: "Próximos compromissos" (aulas + viagens + provas) e aviso "Hoje você também tem viagem".
- **Viagens**: ida e volta juntas, linha do tempo e "você dirige".
- **Regra:** quem acompanha uma prova/treinamento/viagem fica sem aulas do início da ida até a chegada da volta (a agenda mostra "Instrutor em viagem" e recusa a marcação). Em "Aulas em outra cidade" ele pode dar aula no destino.
- Causa do relato: o portal listava só duas linhas soltas ("Viagem") e a tela inicial só aulas; a viagem programada não aparecia completa nem bloqueava o instrutor.

## Instrutor ocupado em qualquer veículo + conferência completa da agenda
- **Bug corrigido:** instrutor com viagem programada num carro continuava livre na agenda de outro veículo. Agora fica **"Instrutor ocupado"** em todos os veículos durante a viagem (e, nas "aulas em outra cidade", em qualquer lugar que não seja a cidade onde ele estará). Confirmar não libera.
- **Conferência completa** (`conferirAula` / `conferirMover`): ao marcar, remarcar ou arrastar, o sistema confere a agenda toda (aluno, instrutor em todos os veículos, veículo, bloqueios, viagens, exames do aluno, limites) e mostra **todos os impedimentos de uma vez** numa janela, não só o primeiro. A ficha do aluno também lista todos.
- Novo impedimento: aluno com exame marcado no mesmo horário não marca aula.
- Continua pedindo confirmação ("Jedson é de Varjão… deseja prosseguir?") só quando o instrutor mora em outra cidade e está livre.

## Janela de impedimentos ao programar viagem
- Ao programar uma viagem (Frota → Nova viagem), o sistema confere a agenda: aulas do instrutor que leva/traz (em qualquer carro) e aulas do próprio carro que vai viajar. Se houver, o painel avisa ("Neuri tem aula nesse período e não consegue ir") e o botão vira **"Ver impedimentos e resolver"**, que abre uma janela por cima.
- Para cada aula em conflito a janela oferece: **Remarcar** (próximos horários livres já calculados, considerando a viagem; ou escolher outro dia/horário e ver na hora se está livre), **Passar para outro instrutor** (mesmo dia e horário; mostra quem está livre e quem mora em outra cidade) e **Desmarcar** (com motivo; o crédito volta). Também dá para **trocar quem leva a viagem** por um instrutor livre.
- Quando não resta impedimento, "Programar viagem" libera na própria janela.
- Trocar só o instrutor de uma aula não pede o prazo de remarcar.
- Regra no domínio: `conflitosViagem` (motivo instrutor, veículo ou ambos); `programarViagem` recusa se ainda houver conflito.

## Impedimentos com saídas de um clique: aula e exame
- **Marcar ou arrastar aula** que não dá: a janela mostra todos os impedimentos e, abaixo, "Resolver com um clique": **outro instrutor** (mesmo dia e horário; avisa "mora em outra cidade"), **outros horários** livres (mesmo carro e instrutor, próximos 14 dias) e **outro carro** no mesmo horário. Clicar já marca (ou remarca, se for arrasto).
- **Cadastrar exame** que não dá: a mesma janela com todos os impedimentos (aluno com aula no horário, veículo com aula, veículo em outra cidade, crédito, requisitos…) e saídas: **outros dias/horários livres** e, no prático, **outro veículo**. Clicar cadastra.
- Novo impedimento do exame: aluno com aula ou outro exame no mesmo horário.
- Domínio: `conferirExame`, `alternativasAula`, `alternativasExame`; `marcarExame` usa o primeiro impedimento. Testes em `agenda-dinamica.test.ts`.
- **Ainda não tem:** para exame, desmarcar/remarcar a aula que atrapalha direto da janela (hoje ela só lista; resolver é pela agenda).

## Concluir e alterar viagem; exames no login do instrutor
- **Concluir viagem** só a partir do dia e horário da saída (botão bloqueado com "Libera em dd/mm às hh:mm" antes disso). Vale na gerência e no portal do instrutor.
- **Instrutor conclui a própria viagem** no login dele (Viagens → "Concluir viagem"), só as viagens em que é motorista.
- **Alterar viagem** (Frota → Viagens → Alterar): horário de saída e de volta, quem leva, quem traz de volta, atividade no destino e observação. Confere tudo como ao programar; se o novo horário bater com aulas, abre a janela de impedimentos (remarcar, outro instrutor, desmarcar). Só gerência/atendimento alteram; instrutor não.
- **Exames do dia** no portal do instrutor (novo item de menu e atalho no Início): ele vê os exames teórico/prático que acompanha (hoje, atrasados sem resultado e próximos 14 dias) e lança **Aprovado/Reprovado** ele mesmo, só a partir do horário do exame. O histórico registra "lançado pelo instrutor X". Os exames também aparecem na Minha agenda.
- Quais exames são "dele": o exame cadastrado com **instrutor que acompanha** (campo novo no cadastro de exame), ou prova do dia para a cidade onde ele foi em viagem de prova.
- Atenção: o texto "Prova 09:30–10:30" é só uma anotação; ao mudar o horário da viagem, ajuste também o campo "O que acontece no destino".

## App do instrutor repaginado (pensado para o celular)
- **Menu enxuto, com barra de abas embaixo no celular:** Meu dia · Agenda · Veículo · Indicar aluno. Presença, exames, viagens, combustível e manutenção deixaram de ser telas separadas.
- **Meu dia** (início): saudação, 3 atalhos grandes (Abastecer, Avisar problema, Indicar aluno) e a linha do tempo do dia com **botão na própria linha**:
  - aula → **Compareceu / Faltou**;
  - exame → **Aprovado / Reprovado / Ausente**;
  - viagem → **Concluir viagem** (na ida);
  - os botões liberam no horário ("Libera às 23:00"); depois de lançar, a linha mostra a situação.
  - Setas para ver ontem e amanhã (futuro só consulta) e um bloco "Esperando seu registro" com aulas e exames de dias anteriores sem lançamento.
- **Agenda:** próximos 1, 7, 15 ou 30 dias, na mesma linha do tempo, sem cartão por cima para aproveitar a largura.
- **Veículo:** escolhe o carro (o dele já vem marcado) e alterna entre **Abastecer** e **Avisar problema**; campos grandes, teclado numérico, data e observação opcionais escondidas; histórico junto (abastecimentos e avisos, com a resposta da gerência).
- Botões com altura mínima para o toque. As rotas antigas (presenca, viagens, exames, combustivel, manutencao) saíram do menu do instrutor.

## Exames: Resultados no padrão antigo e Relatório para imprimir
- A aba **Marcações** foi retirada (Exames agora tem Cadastro, Resultados e Relatório).
- **Resultados:** filtro por **período (de/até), tipo de exame** (teórico, prático, médico, toxicológico ou todos) e **unidade do aluno**. Cada exame tem a caixinha **Avisado** e as opções **Agendado / Apto / Inapto / Ausente**; dá para corrigir (Apto → Inapto) e voltar para Agendado, tudo no histórico. Aluno com parcela em atraso aparece com ***. O resultado libera a partir do dia e horário do exame.
- **Relatório:** período, tipo, unidade, resultado, avisados e "mostrar telefones". Prévia na tela igual ao papel e botão **Imprimir (A4)**. Duas linhas por aluno (matrícula, nome, RG, CPF, telefone, processo, resultado, avisado; abaixo horário, data, tipo, local, carro e instrutor) e o **Resumo geral** (exames, agendados, aptos, inaptos, ausentes, nova avaliação, aproveitamento = aptos ÷ aptos+inaptos). A letra diminui conforme a quantidade de exames para caber em uma folha A4 (até ~50 exames; acima disso passa para a segunda folha).
- "Unidade" aqui é a **unidade do aluno** (não a cidade da prova). Testes: `exames-relatorio.test.ts`.

## Cabeçalho do relatório impresso (logo e nome do sistema)
- **Cadastros → Empresa** (gestor/gerente): nome da empresa e **logo** (PNG/JPG/WebP; o sistema reduz para no máximo 360×140 para caber no armazenamento). Sem logo, o nome da empresa aparece no lugar.
- **Relatório de exames:** cabeçalho com a **logo no canto esquerdo** e **"Sistema AutoGestão" no direito**, na prévia e na impressão. O botão **Imprimir (A4)** agora **abre uma nova guia** e chama a impressão (como no sistema antigo); se o navegador bloquear a guia, avisa para permitir pop-ups.
- Falta você enviar a logo da empresa em Cadastros → Empresa (não tenho o arquivo). O nome do sistema no cabeçalho é fixo, "Sistema AutoGestão".

## Relatório de exames: visual moderno, filtros do prático e "Visualizar"
- **Só aparece depois de Visualizar:** ao abrir a aba ou mudar um filtro nada é listado; clique em **Visualizar** para ver os alunos (aviso "você mudou os filtros" quando precisa atualizar). **Imprimir (A4)** só aparece depois.
- **Exame prático:** novos filtros **Categoria** e **Filtrar por → Instrutores ou Veículos**, com botões de marcar (nenhum marcado = todos). O instrutor vem do cadastro do exame ou, na prova em viagem, de quem levou o veículo à cidade da prova.
- **Visual:** sem grade de planilha. Uma linha por aluno com horário e data, aluno (matrícula, CPF, RG), processo, telefone (opcional), local, **veículo e placa**, **instrutor**, resultado em selo colorido e aviso. Colunas de veículo/instrutor só entram quando há dados. Resumo em cartões (exames, agendados, aptos, inaptos, ausentes, nova avaliação, aproveitamento).
- **Uma folha A4:** a letra se ajusta pela quantidade e, ao imprimir, o conteúdo é reduzido automaticamente para caber (até ~50% do tamanho).
- Barra de resumo do relatório simplificada: **Exames, Aptos, Inaptos, Ausentes e Aproveitamento** (saíram "Agendados" e "Nova avaliação").
- O relatório já abre com **telefones ativos** (dá para desmarcar).
- Resumo do relatório: **Agendados** voltou (exames sem resultado lançado). Barra final: Exames, Agendados, Aptos, Inaptos, Ausentes e Aproveitamento.

# FASE 6 — Financeiro, relatórios, indicadores e inteligência (Fase 5 aprovada em 21/11/2026)
Planejamento, decisões e blocos: `docs/FASE6-DIAGNOSTICO.md`. Fórmulas: `docs/INDICADORES.md`.

## Bloco 1 — Base de indicadores, auditoria e qualidade dos dados
- **Indicadores (`src/domain/indicadores.ts`):** períodos (hoje, ontem, 7 dias, mês atual, mês anterior, 90 dias, ano, personalizado), período anterior **equivalente** para comparar, comparação com sentido (subir pode ser bom ou ruim) e tratamento de divisão por zero, estado "sem dados" (nunca "0%" sem base) e o **catálogo dos 12 indicadores** com origem, fórmula, uso do período e limitações.
- **Auditoria (`src/domain/auditoria.ts`):** ligada no caminho único de gravação (`run` do store). Compara antes × depois e registra operações financeiras, vendas, contratos, créditos, regras e restauração de backup, com quem fez, quando, valor e antes → depois. Só acrescenta.
- **Qualidade dos dados (`src/domain/qualidade.ts`):** 12 verificações automáticas (recebimento sem origem, parcela paga a mais, duplicidade, aula/exame sem lançamento, KM incoerente, venda sem responsável, taxa sem repasse, despesa sem categoria, registro sem unidade, caixa negativo, parcela sem aluno). Só aponta e diz o que fazer.
- **Tela nova "Auditoria e qualidade"** (gestor e gerente; atendente não acessa): registro com filtros de período, área, quem fez e busca, com link para a ficha do aluno; e a lista de inconsistências por gravidade.
- Testes: `src/domain/fase6-base.test.ts` (13). Total: 243.

## Bloco 2 — Complementos do financeiro
- **Contas financeiras:** novos tipos **Recebimento Pix** e **Liquidação de cartão**. Gestor/gerente cria conta (caixa exige responsável; só um cofre ativo) e desativa/reativa (só com saldo zero e nada pendente; o histórico continua). Contas inativas somem das seleções. Saíram os "BCO1/BCO2/CX1" fixos das telas.
- **Pix e cartão no recebimento:** Pix cai na conta de Pix, cartão na de liquidação (se existirem; senão, no banco). No cartão escolhe **Débito / Crédito à vista / Crédito parcelado (2x a 12x)**.
- **Taxas da maquininha** (Financeiro → Contas): débito e crédito à vista são **absorvidos** (despesa "Taxas de cartão" lançada quando o recebimento é confirmado); parcelado é **repassado ao aluno** (a tela mostra quanto cobrar na maquininha; a parcela baixa o valor dela e o acréscimo entra separado).
- **Parcelas a receber:** filtro por situação (em aberto, a vencer, vence hoje, vencidas, parcialmente pagas, pagas, renegociadas, canceladas, todas), com selo da situação e "pago X de Y" nas parciais.
- **Contas a pagar:** 19 categorias (obrigatória), vencimento por data, **competência** (mês da despesa), forma e conta previstas, e **Alterar** (valor não fica abaixo do já pago).
- **Despesas recorrentes:** "Repetir" todo mês / toda semana / todo ano, com data final opcional. O sistema gera as contas dos próximos **60 dias** ao abrir, sem duplicar e sem recriar as canceladas (dia 31 vira o último dia do mês). **Alterar série** muda as próximas em aberto a partir de uma data; **Encerrar** cancela as futuras. Pagas e anteriores não mudam.
- **Abertura de caixa:** conferência do troco no início do dia (diferença exige justificativa). Depois de fechado, só gerente/gestor **reabre**, com motivo. Recebimento em caixa fechado é bloqueado.
- **Auditoria** passou a registrar também contas financeiras, aberturas de caixa e recorrências.
- Verificado no navegador: conta Pix criada, taxas salvas, despesa recorrente (2 contas geradas), série alterada só a partir de dezembro, caixa aberto pelo atendente; tudo apareceu na auditoria com o autor certo.
- Testes: `src/domain/fase6-financeiro.test.ts` (12). Total: 255.

## Bloco 3 — Fluxo de caixa (realizado × projetado, com cenários)
- **Nova aba "Fluxo de caixa"** no Financeiro (gestor e gerente). A tabela antiga de projeção 7/30/90 saiu da Visão geral (lá ficou um atalho).
- **Projetado (`fluxoProjetado` em `src/domain/fluxo.ts`):** horizonte de 7, 30, 60, 90 dias ou até uma data. Três cenários: **conservador 70%, base 85%, otimista 100%** do que se espera receber das parcelas a vencer. Gestor/gerente pode mudar esses percentuais (ficam em ordem, 0 a 100, registrados na auditoria).
- **Premissas visíveis na tela:**
  - parte do saldo confirmado de hoje;
  - Pix/cartão aguardando confirmação entra hoje, 100%;
  - parcelas vencidas ficam fora, a menos que se marque "Contar parcelas vencidas";
  - contas a pagar saem 100% no vencimento, e as vencidas saem hoje;
  - recorrências além dos 60 dias já lançados entram como "estimado";
  - taxas do Detran a repassar saem hoje.
  - Nada conta duas vezes: parte já paga e Pix aguardando confirmação são descontados da parcela.
- **Resultado:** saldo final de cada cenário, menor saldo e o dia dele, **alerta de saldo negativo** com a data, gráfico do saldo dia a dia (passe o mouse para ver os valores; no celular o gráfico rola para o lado) e a lista de lançamentos previstos.
- **Realizado (`fluxoRealizado`):**
  - períodos: 7 dias, este mês, mês anterior, 90 dias ou personalizado;
  - entradas, saídas e repasses só dos movimentos confirmados (transferências entre contas não contam), mais saldo inicial e final;
  - **previsto × realizado:** quanto das parcelas que venciam foi recebido e quanto das contas foi pago (serve para calibrar os cenários);
  - saídas por categoria.
- Filtro por unidade nos dois. As contas da empresa sem unidade (banco geral) não entram no saldo de uma unidade.
- Testes: `src/domain/fase6-fluxo.test.ts` (8). Total: 263. Verificado no navegador com os dados de demonstração (computador e celular).

## Bloco 4 — Painel do gestor
- **Nova tela "Painel do gestor"** (menu Gestão; gestor e gerente; atendente não acessa). Na página inicial, o antigo "Ver indicadores" virou um atalho para o painel, com os alertas do mês.
- **Os 12 indicadores calculados** (`src/domain/painel.ts`, regras em `docs/INDICADORES.md`), em 4 grupos:
  - Financeiro: vendas comerciais, recebimentos confirmados, despesas pagas, saldo disponível, a receber vencido, a pagar nos próximos 7 dias.
  - Comercial: matrículas completas, conversão de orçamentos.
  - Pedagógico: aprovação teórica e prática na 1ª tentativa, alunos sem movimentação.
  - Operacional: ocupação da frota.
- **Filtros:** período (hoje, ontem, 7 dias, mês atual, mês anterior, 90 dias, ano, personalizado) e unidade.
- **Comparação:** cada cartão compara com o período anterior equivalente, com cor pelo sentido (verde quando a mudança é boa, vermelho quando é ruim). Sem base, mostra o motivo, nunca "0%".
- **Clique no cartão:** abre o painel lateral com o valor de antes, "Como é calculado", a lista dos registros que formam o número, botão **Ficha** do aluno e atalho para a tela onde se age (cobrar, pagar, marcar aulas...).
- **Alertas no topo:** parcelas vencidas para cobrar, contas a pagar vencidas e alunos sem movimentação. Ao clicar, abrem a lista.
- **Escolhas feitas no cálculo:**
  - "A receber vencido" de uma data passada usa o que estava pago até aquela data.
  - Aluno parado: etapa teórica (sem teórico aprovado) 15 dias, prática 10 dias, aguardando exame (prático marcado) 20 dias. A última movimentação é a mais recente entre aula, falta, exame, pagamento e matrícula.
  - Ocupação da frota: aulas ÷ horários livres da grade (sem domingo). Bloqueio e viagem não contam como horário livre.
  - Aprovação: a 1ª tentativa é o primeiro exame com resultado. Ausência não conta.
- **Limitações:**
  - Ainda não existe cancelamento de venda no sistema, então a regra "venda cancelada desconta no mês do cancelamento" não tem efeito por enquanto.
  - Manutenção aberta só tira o veículo da ocupação se houver bloqueio na agenda.
- Testes: `src/domain/fase6-painel.test.ts` (8). Total: 271. Verificado no navegador com dados de demonstração (computador e celular), incluindo o clique até a ficha do aluno e o bloqueio para atendente.

## Bloco 5 — Relatórios financeiros e exportação
- **Nova tela "Relatórios"** (gestor e gerente; atendente não acessa), com 8 relatórios, filtro de período e de unidade:
  - Vendas (comercial e taxas separados), Recebimentos (só confirmados, por forma), Despesas pagas (por categoria; sem repasse), Taxas a repassar (Detran: geradas, repassadas, pendentes) — por período;
  - Contas a receber, Contas a pagar, Inadimplência por faixa de atraso (1–15, 16–30, 31–60, 61–90, mais de 90 dias, por aluno) e Saldos das contas — como **foto na data final** do período (o que estava pago até a data é descontado).
- **Cada relatório:** cartões de resumo, tabela com total, observação de como o número foi feito. A tela mostra 100 linhas por vez; o CSV e o PDF trazem todas.
- **CSV para Excel (`src/lib/csv.ts`):** separador ";", vírgula decimal, valores como número (o Excel soma), datas dd/mm/aaaa, acentos corretos (BOM). Textos que começariam com `=`, `+`, `-` ou `@` ganham uma aspa antes, para o Excel não executar como fórmula.
- **PDF (`src/lib/relatorioFinanceiro.ts`):** abre nova guia para imprimir ("Salvar como PDF"), A4 (paisagem quando há muitas colunas), logo da empresa à esquerda e "Sistema AutoGestão" à direita, cabeçalho repetido em cada página, rodapé com quem gerou e quando.
- **Auditoria:** cada exportação (CSV ou PDF) é registrada com quem, quando, qual relatório, período, unidade e quantas linhas.
- Não há juros nem multa nos relatórios (a empresa não cobra). Nada aqui é lucro.
- Testes: `src/domain/fase6-relatorios.test.ts` (8). Total: 279. Verificado no navegador: tela, CSV gerado, HTML do PDF, registro na auditoria e celular.
- Não testado: a janela de impressão do navegador em si (só o documento gerado) e a abertura do CSV no Excel real.

## Bloco 10 — Permissões
- **Nova tela "Configurações e permissões"** (só o gestor). Tem duas partes:
  - **O que cada cargo pode:** tabela com as 8 permissões e os cargos Gestor (sempre tudo, não muda), Gerente e Atendente.
  - **Ajustes por pessoa:** para cada gerente ou atendente, cada permissão pode "seguir o cargo", "permitir" ou "negar", e dá para restringir as **unidades** que a pessoa consulta.
- **As 8 permissões** (`src/domain/permissoes.ts`): Painel do gestor, Relatórios financeiros, Exportar relatórios (CSV e PDF), Fluxo de caixa, Auditoria e qualidade, Confirmar Pix e cartão, Pagar contas / repassar taxas / transferir, Aulas em datas passadas. Padrão: gestor e gerente têm todas; atendente nenhuma (exceto aulas passadas quando a chave de Regras está ligada).
- **Ordem de decisão:** gestor sempre pode → ajuste da pessoa → ajuste do cargo → padrão do cargo.
- **Onde vale:**
  - **Nas funções do sistema** (não só na tela): confirmar/rejeitar recebimentos, pagar contas, pagar repasses, transferir entre contas e aulas retroativas. Sem permissão, a operação é recusada com mensagem clara.
  - **No menu e na pesquisa:** as telas Painel do gestor, Relatórios e Auditoria somem de quem não tem a permissão. Abrindo pelo endereço, aparece "Você não tem permissão" (a tela só é mostrada depois de checar).
  - **Botões:** exportar CSV/PDF (sem a permissão a pessoa consulta, mas não exporta), pagar, transferir, confirmar e a aba Fluxo de caixa.
  - **Unidades:** a restrição vale no Painel do gestor, nos Relatórios, no Fluxo de caixa e no Financeiro (a pessoa só vê os botões das unidades liberadas, sem "empresa toda").
- **Auditoria:** cada mudança de permissão ou de unidade fica registrada como "Permissões alteradas", com quem mudou.
- **Aulas retroativas:** a chave de Regras ("Atendente pode lançar e alterar aulas retroativas") continua valendo como padrão do atendente; ligar ela ou a permissão libera.
- **Limites desta fase (sem servidor):** as demais telas ainda mostram todas as unidades; o isolamento completo entre unidades e entre empresas só existe com o servidor (Fase 7). As permissões ficam salvas junto dos dados neste navegador.
- Mensagens de erro de 4 operações do dinheiro mudaram para "Sem permissão para…"; os testes antigos foram ajustados.
- Testes: `src/domain/fase6-permissoes.test.ts` (11). Total: 290. Verificado no navegador: liberar Relatórios para atendente (menu muda, consulta sem exportar), restringir a gerente à unidade Norte (números mudam), registro na auditoria.

## Testes de ponta a ponta (Playwright)
- Comando: `npm run e2e` (sobe o sistema sozinho; usa dados de demonstração de 21/11/2026 em `e2e/fixtures/demo.json`). Resultado atual: **115 testes passando** (~4 min).
- `e2e/telas.spec.ts`: abre todas as telas de todos os perfis e vigia erros no navegador, mais 404s e página inicial.
- `e2e/sistema.spec.ts`: permissões, painel, Pix no Caixa, CSV, unidade restrita, celular.
- `e2e/vendas.spec.ts`: venda rápida, orçamento (CPF válido e inválido), alunos, matrícula, contratos.
- `e2e/financeiro.spec.ts`: despesa recorrente, pagar conta, conta Pix e taxas, receber, fluxo de caixa, repasse, transferência, abrir/fechar/reabrir caixa.
- `e2e/agenda.spec.ts`: bloqueio por atraso, marcar e desmarcar aula, presença no horário, exames, regras, pendências.
- `e2e/operacao.spec.ts`: viagem, veículo, portal do instrutor (abastecer, problema, indicar), portal do aluno, cadastros, backup e restauração.
- Correção encontrada pelos testes: o Caixa fixava o caixa escolhido antes de carregar os dados salvos (agora confere se ainda existe).

## Ajuste — Pagamento da matrícula em etapas, e ida ao contrato
- **Pagamento (matrícula completa, passo 5) agora aparece conforme a pessoa escolhe; nada vem preenchido.** Antes abria com Pix na entrada e promissória no restante, já prontos.
  1. **"Vai ter entrada?"** Sim / Não (nenhum marcado no início).
  2. **Sim:** aparece o valor da entrada (com atalhos de 30% e 50%) e, depois do valor, "Como a entrada será paga?" (Dinheiro, Pix ou Cartão).
  3. **Se sobrar valor:** "Como pagar o restante (R$ X)?". Cada parte tem **forma** (Dinheiro, Pix, Cartão, Boleto ou Promissória), **valor**, **parcelas** (à vista até 36x) e **vencimento** (da 1ª parcela; as demais a cada 30 dias). O botão **"+ Adicionar mais (falta R$ X)"** cria outra parte já com o que falta, até zerar o total. "Usar o que falta" ajusta uma parte e "Remover" tira.
  4. **Avançar só aparece quando o pagamento fecha o total** e todos os campos estão completos. Enquanto não, o lugar do botão mostra o que falta. A faixa no topo mostra "Falta distribuir", "Passou do total" ou "Pagamento completo ✓".
- **Cobranças:** cada parte gera as suas, na própria forma e vencimento (ex.: Entrada, Boleto 1/2 e 2/2, Promissória 1/3 a 3/3). A soma sempre fecha o total. O resumo antigo da venda (entrada, parcelas) continua preenchido para as outras telas e para dados antigos.
- **Vindo de orçamento:** vêm só o valor da entrada e as parcelas previstas; a forma de pagamento sempre é escolhida na matrícula.
- **Ao concluir a matrícula, vai direto para "Emitir contrato"**, já no contrato dessa matrícula, com o aviso "Matrícula concluída — ID do aluno…" e o botão Enviar para assinatura. "Ver todos os contratos" volta à lista. A antiga tela de "próximos passos" saiu.
- Testes: 8 novos em `src/domain/wizard.test.ts` (nada preenchido, entrada, fechar o total, campos de cada parte, cobranças geradas, orçamento). Total: 298. Verificado no navegador do começo ao fim, e o build de produção passa.
- A base inicial de demonstração (`seed-inicial`) continua com entrada de R$ 300 no Pix e o restante em 6 promissórias, agora escolhidas explicitamente no código.

## ZapSign (assinatura eletrônica) — integração com o sandbox
- **Contratos** agora podem ser criados de verdade no ZapSign. Guia completo e segurança: `docs/ZAPSIGN.md`. Sem token, tudo continua simulado.
- **Token só no servidor:** `ZAPSIGN_API_TOKEN` (e `ZAPSIGN_AMBIENTE`, padrão sandbox) no arquivo `.env.local`, ignorado pelo git. O navegador fala com rotas do próprio sistema (`/api/zapsign/config`, `/enviar`, `/status`); só elas falam com o ZapSign.
- **Fluxo na tela:** Enviar para assinatura (ZapSign) → link de assinatura (abrir ou copiar; e-mail opcional) → Atualizar situação → contrato assinado e link do arquivo assinado (60 min). Contrato real não aceita o botão manual de assinatura.
- **Texto do contrato** gerado com os dados do sistema (partes, objeto, valores, cada parte do pagamento, vigência). Modelo simples: as cláusulas jurídicas ainda precisam ser definidas e revisadas pela empresa.
- **Cuidados implementados:** o pedido do navegador é validado (tamanhos, e-mail, telefone, formato JSON); o código do documento é conferido (UUID) antes de montar o endereço; as respostas do ZapSign são reduzidas ao essencial; os erros viram mensagens claras sem vazar o token; ambiente padrão é sandbox e produção só por escolha explícita.
- **Limites:** sem login ainda, as rotas ficam abertas: não colocar o token na Vercel sem proteção de acesso. Sem webhook (a situação só atualiza no botão). Sem WhatsApp automático.
- Testes: 15 novos (`src/lib/zapsign.test.ts` com o ZapSign simulado, `src/domain/contrato-zapsign.test.ts`). Total: 313. Verificado no navegador: modo simulado sem token e o fluxo completo com as respostas do servidor simuladas na tela. **Ainda não testado com o ZapSign de verdade** (falta o token no `.env.local`).

## Ajuste — Listas suspensas e pagamento em etapas (venda rápida, caixa do aluno)
- **Escolhas viraram lista suspensa no sistema todo.** O componente de escolha (`Chips`, em `src/components/ui.tsx`) agora desenha uma lista com o rótulo ao lado, em vez de botões soltos. Sem escolha, mostra "Selecione…"; valor que não está nas opções também (nunca a 1ª opção por engano). As abas de navegação continuam botões.
- **Venda rápida em etapas:** abre só com "Quem está comprando?". Só depois de identificar a pessoa aparece "O que está vendendo?"; só depois de ter item aparecem "Contratado por" e "Desconto"; o total e o botão Registrar venda aparecem junto. Nada vem escolhido (a unidade de uma pessoa nova também é escolhida).
- **Caixa do aluno (depois da venda rápida, e na ficha do aluno):** deixa de abrir com a tabela pronta em "dinheiro à vista". Usa o mesmo **pagamento em etapas** da matrícula (`PagamentoEmEtapas`): entrada? → valor → como paga → o que falta, com "+ Adicionar mais" até fechar o total. Acréscimo e desconto ficam atrás de "Ajustar valores". O botão Confirmar só aparece com o total fechado.
- **Regras do pagamento em um lugar só** (`src/domain/pagamentoEtapas.ts`), usadas pela matrícula, pela venda rápida e pelo caixa do aluno. A negociação do caixa passou a aceitar parcelas em qualquer forma (boleto 3x, por exemplo) e boleto.
- Testes: `src/domain/pagamento-etapas.test.ts` (7).

## Ajuste — Aluno desmarca a própria aula pelo portal
- **Regra do prazo (vale para a secretaria também):** o prazo (ex.: 12 h) conta em horas corridas, mas **o limite nunca cai num dia sem expediente**: se cair, ele recua para o **fechamento do último dia de funcionamento**. Exemplo: aula de segunda 07:00 com prazo de 12 h só pode ser desmarcada até **sexta 18:00**. Durante a semana segue normal (aula de terça 07:00: até segunda 19:00).
- **Configurável (Regras de agenda → "Dias de funcionamento e desmarcar pelo aluno"):** dias da semana em que a empresa funciona (padrão segunda a sexta; quem abre no fim de semana marca os dias), horário de fechamento (padrão 18:00), chave "Aluno desmarca pelo portal" e limite de desmarcações por aluno por mês (0 = sem limite). Lembrete: o **prazo** em si (12 h) é o campo "Prazo mínimo para desmarcar" da mesma tela (o padrão do sistema ainda é 24 h).
- **Portal do aluno:** cada aula futura mostra "Você pode desmarcar até sexta 27/11 às 18:00" e o botão **Desmarcar** (motivo em lista + explicação opcional). Dentro do prazo: a aula é desmarcada na hora, o crédito volta, o horário fica livre e a secretaria recebe uma pendência. Fora do prazo: o botão vira **Pedir exceção**, que cria uma pendência de prioridade alta; se a secretaria aceitar, desmarca na agenda com autorização de gerente/gestor.
- **Chave desligada por padrão** (precisa de login real do aluno — Fase 7; hoje o aluno só "escolhe quem é"). Só a própria aula; não desmarca aula que já começou; mensagens claras de prazo vencido e de limite mensal.
- Quem decide o que acontece com o crédito quando a exceção é aceita ainda é política pendente (hoje o crédito volta, como na desmarcação normal).
- Arquivos: `src/domain/portalAluno.ts`, `prazoLimite` e `noPrazoDeDesmarcar` em `src/domain/agenda.ts`, `src/components/fase5/DesmarcarAula.tsx`, tela de Regras. Testes: `src/domain/desmarcar-aluno.test.ts` (13). Verificado no navegador (computador e celular).
- **Testes de tela (e2e):** ajustados para as listas suspensas (caixa, recebimento, frota, cadastros, venda rápida, contratos, regras, painel restrito). Seis testes dependem da data de 21/11/2026 dos dados de demonstração e falham em outros dias, sem relação com o sistema: `agenda` (marca aula e presença no horário), `financeiro` (despesa recorrente), `operacao` (instrutor navega entre dias; aluno com parcela em atraso) e `sistema` (nome do CSV de inadimplência). Travar só o relógio do navegador não resolve (o servidor usa a data real e a tela acusa erro de hidratação); a solução é uma data de teste que servidor e navegador respeitem. O desmarcar pelo aluno tem testes automáticos de regra (13) e foi conferido no navegador, mas não tem teste de tela.

## Painel do gestor com gráficos
- **Novo layout** (`src/components/fase6/PainelGestorView.tsx`): filtros e alertas (como antes) → **Principais indicadores** (matrículas, vendas, recebimentos, ocupação da frota, aprovação prática e parcelas vencidas) → **Evolução no período** (3 gráficos) → **Mais indicadores** (os demais, em Financeiro, Comercial e Pedagógico). Todos os cartões continuam clicáveis, com o detalhe, a ficha do aluno e os atalhos de antes. O detalhamento do dinheiro continua no **Fluxo de caixa** (há um atalho que abre direto nessa aba). Os rótulos dos cartões deixaram de ser em caixa alta.
- **Gráficos** (feitos à mão em SVG, como o do Fluxo de caixa; o projeto não usa biblioteca de gráficos): `src/components/fase6/graficos.tsx`.
  - **Matrículas ao longo do tempo:** barras por dia (até 31 dias), por semana (até 120) ou por mês, com o período anterior marcado em cinza e a frase-resumo ("8 matrículas completas, por dia · +33% sobre o período anterior").
  - **Ocupação da agenda:** mapa de calor com os dias da semana nas colunas e os horários nas linhas (a mesma forma da agenda), pintado pelo uso (0 a 100%). Aponta o horário mais cheio e o mais vazio.
  - **Aprovação nas provas:** teórica e prática lado a lado, barras empilhadas de aprovados e reprovados na 1ª tentativa, com o percentual do período.
- **Dados reais, mesmas regras dos cartões** (`src/domain/painelGraficos.ts`): o total de cada gráfico é igual ao número do cartão correspondente (há teste para isso). Respeitam o filtro de período, o de unidade e as permissões (a tela continua exigindo a permissão "Painel do gestor", e a restrição de unidades da pessoa vale nos gráficos).
- **Movimento:** as barras crescem e as células aparecem quando o filtro muda; quem pede "reduzir movimento" no sistema não vê animação. Cada gráfico tem "Ver os números" (tabela) e dica ao passar o mouse.
- **Celular:** os gráficos empilham e são desenhados no tamanho real da tela, sem encolher o texto; sem rolagem lateral.
- **Cores conferidas** (daltonismo e contraste): laranja da marca para volume, verde-água × vermelho para aprovado × reprovado, cinza para o período anterior.
- **A ocupação agora respeita os dias de funcionamento** (sábado fechado não conta como horário livre), também no cartão de ocupação da frota.
- **Correção de fundo:** as telas só são desenhadas depois que os dados salvos carregam (antes montavam com o padrão de fábrica por um instante, e formulários copiavam esse padrão). Dados salvos antes de uma configuração existir passam a receber o padrão dela (por exemplo, dias de funcionamento segunda a sexta), sem mexer no que já estava salvo.
- **Não existe vendas por atendente neste painel**, então a regra de crédito (quem conduziu a negociação) não foi alterada.
- Dados que **faltam** para ampliar o painel: motivo das reprovações (não é registrado), histórico da grade de horários (a ocupação usa a grade de hoje), e metas de matrículas (para mostrar "meta × realizado").
- Testes: `src/domain/fase6-graficos.test.ts` (16) e `src/lib/persistencia.test.ts` (3).
- **Carga dos dados e rotas inexistentes:** esconder o conteúdo até os dados carregarem fazia rotas que não existem responderem 200 em vez de 404. A solução final **remonta** o conteúdo quando os dados terminam de carregar (as telas nascem já com o que foi salvo) e o sinal de "pronto" dos testes só liga depois disso. Conferido: abrir Regras direto mostra o prazo salvo, e `/gestor/nao-existe` responde 404.

## Pendências mais dinâmicas (resolver sem peso)
- **Lead sem 404:** a pendência "Retornar contato" não aponta mais para uma tela inexistente. Ações na própria pendência: chamar no WhatsApp, "Já falei — agendar próximo contato" (grava no histórico do interessado e some da fila até lá), "Fazer orçamento" e "Não quer mais" (marca como perdido, com confirmação).
- **Cobrança direto na ficha:** "Abrir parcelas do aluno" abre a ficha já na seção Financeiro. A pendência agora lista cada parcela vencida (valor em aberto, vencimento, dias de atraso), para conferir na hora o que está sendo cobrado. Também tem botão de WhatsApp.
- **"Já cobrei / já avisei — aguardar retorno":** cobrança, contrato, orçamento, toxicológico e nova tentativa de exame. Escolhe 1 a 15 dias e uma observação; a pendência sai da fila e aparece em "Aguardando retorno" (com "Voltar para a fila"). Volta sozinha na data, ou antes se a situação mudar (ex.: outra parcela venceu). Registro em `State.tratativas` (opcional, dados antigos continuam valendo) e na auditoria.
- **"Nota vencida" que já estava quitada:** não foi possível reproduzir por código (a pendência e a ficha usam o mesmo cálculo de saldo em aberto). Agora a pendência mostra as parcelas exatas, então qualquer divergência aparece com valor e data. Se acontecer de novo, enviar o aluno/print para investigar.
- Testes: `src/domain/pendencias-tratativas.test.ts` (11). Total de unitários: 363.

## Contrato direto e telas que recomeçam do zero
- Pendência de contrato: "Abrir contrato do aluno" vai direto à tela de emissão daquele contrato (aluno já selecionado, sem digitar nome).
- Ao sair de uma tela e voltar, ela abre como na primeira vez: a ficha do aluno aberta e o rascunho de matrícula não ficam guardados na navegação (`store.tsx`). Os dados salvos (alunos, vendas, etc.) não são afetados.

## Cada tela abre como um F5
O conteúdo da tela é recriado a cada troca de página (`AppShell.tsx`, chave por caminho): busca digitada, formulário preenchido e filtros não sobrevivem à navegação. Os dados salvos continuam. Efeito colateral intencional: um formulário a meio é perdido ao sair da tela.

## Fase 6 · Bloco 6 — Comercial e comissões
- **Tela Comercial** (gestor/gerente, permissão "Comercial e comissões"): funil do período (interessados → orçamentos → enviados → aprovados → vendas, com % do passo anterior), ticket médio (geral e de matrícula), descontos (total, % sobre tabela, vendas com desconto, aprovados pelo gerente), vendas por quem negociou (com conversão), origem dos interessados e CAC. Filtros de período e unidade iguais aos do painel.
- **Limites honestos:** o sistema guarda a data em que o orçamento foi feito, não a de cada mudança de situação; por isso "aprovados" e "viraram venda" são os orçamentos feitos no período que estão assim hoje. CAC = despesas pagas na categoria Marketing ÷ matrículas completas; sem gasto lançado ou sem matrícula, mostra o que falta em vez de um número.
- **Comissões reais** (substitui a tela simulada), conforme as respostas de 21/11: atendente = % sobre o dinheiro CONFIRMADO das vendas que negociou (base 1%, estorno desconta, Pix/cartão só depois de confirmados) com faixas de bônus por meta; instrutor = valor fixo por pacote e por aula vendidos (valores começam em zero; o gestor define). Política editável só pelo gestor, com histórico em Regras/auditoria. Crédito sempre de quem conduziu a negociação.
- **Ainda sem resposta (escolhas provisórias, mudáveis na tela):** a meta do bônus é medida sobre a própria vendedora (opções: unidade ou empresa); o valor por pacote do instrutor só vale à vista (caixa de seleção).
- **Fora desta entrega:** pagar/liberar comissão; descontar venda cancelada (o sistema ainda não tem cancelamento de venda); comissão de gerente/gestor (sem regra definida).
- Testes: `fase6-comercial.test.ts` (18). Total de unitários: 381.

## Caixa diário simplificado, dinheiro com máscara e despesas do dia
- **Campo de dinheiro** (`components/Dinheiro.tsx`) em todos os valores em reais do sistema (caixa, recebimentos, orçamentos, venda rápida, matrícula, financeiro, catálogo, contratos, comissões, abastecimento, ficha financeira): digitar 1 mostra 0,01; 100 mostra 1,00; 123456 mostra 1.234,56. Percentuais e litros ficam como estavam.
- **Meu caixa** reorganizado: abrir o caixa (some depois de aberto) → **Hoje** (dinheiro, Pix, cartão, total do dia, dinheiro na gaveta e botão **Fazer sangria**) → **Despesas do dia** → receber de aluno → confirmações → envelopes/cofre (recolhido). A sangria usa o fechamento de caixa que já existia (conta o dinheiro, lacra o envelope, outra pessoa confere e leva ao cofre). A pendência automática passou a se chamar "Fazer a sangria do dia" e aparece todo dia enquanto houver dinheiro na gaveta.
- **Despesas do dia:** lanche, café e compras pequenas saem do dinheiro do caixa na hora (caixa precisa estar aberto; dono do caixa ou gerência). Entram nos relatórios de despesas e no fluxo de caixa.
- **Grupos e tipos de despesa personalizáveis** (gerente/gestor): criar, renomear, mover entre grupos e apagar; tipo que já tem lançamento só pode ser renomeado ou movido. Grupos de fábrica: Despesas do dia, Gastos com pessoal, Gastos com vendas, Impostos e taxas, Veículos, Estrutura e Compras. O cadastro de contas a pagar usa os mesmos grupos.
- **Ainda a definir:** abrir o caixa automaticamente conforme o horário de cada funcionário (não há escala de horários cadastrada); deixar troco na gaveta na sangria (hoje a sangria recolhe tudo o que está contado).
- Testes: `caixa-despesas.test.ts` (13). Total de unitários: 394.

## Meu caixa em ordem de conferência
Tela refeita como um extrato do dia, de cima para baixo: **Recebido hoje** (cada pagamento com nome do aluno, descrição e valor, agrupado em Dinheiro / Pix / Cartão / Boleto e outros, com subtotal e total do dia) → **Despesas do dia** (lista primeiro, formulário embaixo) → **Fechamento do dia** em passos: conferir o dinheiro (contado × esperado, justificativa se divergir), conferir o Pix, conferir o cartão (passo sem valor no dia é pulado) e, por fim, **Confirmar e fazer sangria**, que só libera com tudo conferido. A busca de aluno saiu da frente: "Receber de um aluno" ficou recolhido. "Aguardando confirmação" só aparece para quem pode confirmar. Testes: 395 unitários.

## Sangria sem bloquear o caixa e relatório do dia
- **Sangria não fecha mais o caixa.** A funcionária retira o valor que quiser (ou "Tudo") a qualquer hora, quantas vezes precisar no dia, e continua vendendo e recebendo. Cada sangria vira um envelope lacrado, conferido depois por outra pessoa. A gaveta passa a ser "saldo do caixa − envelopes ainda lacrados", então o mesmo dinheiro nunca é retirado duas vezes. A pendência "Fazer a sangria do dia" some quando a gaveta zera e volta se entrar mais dinheiro.
- **Meu caixa** agora tem dois botões: **Ver movimentações** e **Fazer sangria**, sobre um resumo (na gaveta, recebido, despesas, já retirado). O fechamento em passos (dinheiro, Pix, cartão) foi retirado: confirmado como "não gostei".
- **Relatório do dia** (em Ver movimentações), no desenho do relatório de fechamento que a equipe já usa, mais limpo: recebido em dinheiro / Pix e transferência / cartão (com débito ou crédito e conta) / boleto e outros, vendas de hoje para receber depois (promissórias e parcelas futuras), descontos liberados (e por quem), saídas do caixa por grupo de despesa, sangrias e o resumo até a gaveta. Botão Imprimir / PDF (imprime só o relatório).
- **Do relatório antigo que ainda não existe:** "itens gratuitos", "taxas pagas" (Detran) e "entradas em outras contas" — não há esses registros por funcionário. Posso incluir se me disser de onde sairiam.
- Testes: 403 unitários.

## Relatório do dia colorido, com logo e nome (modelo padrão)
- Tela e PDF do fechamento do dia: **Entradas em grupo verde**, **Saídas em grupo vermelho**, o que não é entrada nem saída (a receber depois, descontos, sangrias) em grupo cinza, e o **Resultado do dia** (entradas − saídas) em verde se positivo ou zero e vermelho se negativo. Sangria é transferência e não entra no resultado.
- O PDF usa o cabeçalho dos relatórios de exames: logo da empresa (ou o nome, se não houver logo) à esquerda e nome do sistema à direita, com a linha laranja, resumo em cartões e rodapé com quem gerou. Botão Imprimir / PDF abre a página já formatada em A4.
- **Skill do projeto** `.claude/skills/relatorio-padrao/SKILL.md` guarda o modelo (cabeçalho, cores, regras de conteúdo e onde está o código de referência) para qualquer relatório futuro seguir o mesmo desenho.
- A logo vem do Cadastro da empresa (`Cadastros › Empresa`); sem logo cadastrada, sai o nome.
- Testes: 406 unitários.

## Conferência do envelope (como o proprietário confere)
- Rotina da empresa: as atendentes vendem o dia todo e guardam no envelope o dinheiro, os comprovantes de cartão e de Pix, e os recibos das despesas. No fim, o gestor abre o relatório delas e o envelope e confere.
- **Despesa do dia** ganhou a caixa "Recibo no envelope" (marcada por padrão). O relatório mostra "com recibo" / "sem recibo".
- **Conferir envelope** (botão no Meu caixa, só gerente/gestor): escolhe o dia (hoje ou os 6 anteriores) e confere em passos: 1) dinheiro (esperado = dinheiro recebido − despesas pagas da gaveta, sem contar o troco de abertura), 2) cartão (com quantos comprovantes da maquininha), 3) Pix (com quantos comprovantes), 4) recibos das despesas (marca os que achou). Diferença ou recibo faltando exige explicação. Quem confere não pode ser a dona do caixa; cada conferência fica registrada (com a diferença) na auditoria e pode ser refeita.
- Limites: o troco de abertura e boletos não entram na conferência; a conferência não move o envelope ao cofre (isso continua em "Envelopes e cofre").
- Testes: 411 unitários.

## Conferência de envelopes de todas as unidades (substitui a planilha)
- **Nova tela "Conferência de envelopes"** (gestor/gerente; permissão "Confirmar Pix e cartão"): lista **todos os envelopes ainda sem conferir, de todas as unidades**, agrupados por unidade, do mais antigo ao mais novo, com filtro de unidade. Clicar em **Conferir** abre a conferência em passos (dinheiro, cartão, Pix, recibos).
- **Protocolo automático:** vendeu, recebeu ou pagou despesa da gaveta no dia → aparece o envelope daquele dia para conferir. Dia sem movimento não aparece (ex.: Laury vendeu dia 10 → aparece; não vendeu → não aparece). Venda a prazo (sem dinheiro entrando) também conta como dia com venda. O dia de hoje aparece como "em andamento".
- **Quadro do mês**, igual à planilha: uma coluna por atendente, uma linha por dia; verde = conferido, âmbar = conferido com diferença, vermelho = falta conferir (clicável), traço = sem movimento. Seletor dos últimos 6 meses.
- **Pendência automática** "Conferir N envelopes de NOME" para o gestor (um aviso por atendente, só com dias que já terminaram; fica alta com 3+ dias de atraso).
- **Observações:** na conferência do Pix, cada Pix tem campo de **data real do pagamento** e observação (caso de Pix baixado hoje mas pago dias antes); e a atendente pode deixar um **recado do dia** (Ver movimentações › Recado para quem vai conferir) que aparece para o gestor na conferência.
- Limite: a lista olha os últimos 60 dias; a pendência automática, os últimos 30.
- Testes: 417 unitários.

## Perfil Atendente selecionável (várias atendentes)
- No perfil **Atendente**, o topo ganhou o seletor **"Entrando como"** (igual ao do instrutor), com todas as atendentes ativas. A escolhida vale para o caixa, as vendas, as pendências e a auditoria. Sem escolha, continua a Carla.
- **Toda atendente tem o seu caixa:** ao cadastrar uma atendente o caixa dela nasce junto, e quem já estava cadastrada sem caixa ganha o dela ao abrir o sistema (`garantirCaixas`). Isso faz o "Meu caixa" e a conferência de envelopes funcionarem para a nova atendente.
- Testes: 420 unitários.

## Caixa já nasce aberto
Saiu do "Meu caixa" o cartão "Abrir o caixa de hoje" (e o de reabertura). O caixa é considerado aberto desde o login: receber, lançar despesa e fazer sangria funcionam direto. A conferência da gaveta fica por conta da sangria e da conferência do envelope. O domínio `abrirCaixa` continua existindo, mas a tela não usa mais. Testes: 420.

## Meu caixa mais enxuto
Saíram da tela do caixa as seções **"Envelopes e cofre"** e **"Receber de um aluno"**. Sobram: resumo do dia, Ver movimentações, Fazer sangria (e Conferir envelope para a gerência) e, quando há, "Aguardando confirmação" para quem pode confirmar. Receber de um aluno continua pela **ficha do aluno** (Financeiro). Atenção: a tela de levar o envelope ao cofre e depositar no banco foi retirada; as funções existem no sistema (`entregarCofre`, `depositarBanco`), mas hoje não há botão para elas.

## Sangria vai direto para o cofre
Fazer a sangria já significa que o envelope está no cofre, esperando a conferência do gestor: o dinheiro sai do caixa e entra no cofre na hora (transferência, não é receita) e o envelope fica "no cofre, aguardando conferência". Não existe mais o passo "levar ao cofre". Quando o gestor registra a **conferência do dia**, as sangrias daquele caixa e dia passam a constar como conferidas pelo gestor. O relatório do dia mostra o estado de cada envelope. Testes: 420.

## Conferência de envelopes: nova interface
- **Fila curta:** a tela mostra só os **3 envelopes mais antigos** para conferir; "Ver mais N" (discreto) revela mais 5 por vez e "Mostrar menos" volta. O título resume: quantos faltam, o mais antigo e quantos têm 3 dias ou mais.
- **Cada item** traz iniciais da atendente, unidade, dia da semana e data, quão atrasado está (hoje / ontem / há N dias, com cor) e uma **prévia do que deve ter no envelope** (total e quanto de dinheiro, cartão e Pix, e nº de despesas), para decidir por onde começar.
- **Conferência ao lado** (telas largas) ou logo abaixo (celular, com rolagem automática): ao conferir, o sistema **já abre o próximo envelope** da fila.
- **Quadro do mês** mais enxuto: colunas por atendente com contador de pendências, dia da semana, hoje destacado, células curtas (ok, diferença, conferir) clicáveis, últimos 10 dias com "Ver mais dias".
- Acessibilidade: itens da fila e células do quadro são botões com nome falado, foco visível, animação reduzida respeitada.

## Fase 6 · Bloco 7 — Pedagógico
- **Nova tela Pedagógico** (gestor/gerente, mesma permissão do Painel): filtros de período e unidade iguais aos do painel.
  - **Cartões:** aprovação teórica e prática na 1ª tentativa (ausência não conta; mesmos números do painel), **tempo médio até concluir** (dias entre a matrícula e a conclusão do processo) e **evasão** (matrículas do período que hoje estão canceladas ÷ matrículas do período).
  - **Alunos parados por etapa** (teórica, prática, aguardando exame): 3 primeiros de cada etapa e "Ver mais"; nome abre a ficha; vermelho = parado há mais que o dobro do limite (risco de abandono).
  - **Instrutores:** aulas no período, alunos em que é o principal / participante e aprovação prática (1ª vez) dos alunos em que é o principal. Principal = quem deu mais aulas realizadas ao aluno (empate: aula mais recente).
  - **Faltas e cancelamentos:** realizadas, faltas, cancelamentos (com % sobre aulas que já tiveram desfecho), motivos mais comuns e alunos com 2+ faltas.
- **Limites de "aluno parado" configuráveis** na própria tela (gerente/gestor), padrão 15 / 10 / 20 dias; o indicador do Painel passa a usar os mesmos limites. Mudança fica no histórico de regras.
- **Dado novo:** `concluidaEm` na matrícula, gravado ao concluir o processo. Processos concluídos antes disso entram no tempo médio com a última movimentação como data estimada (a tela avisa quantos).
- **Limites honestos:** o sistema não guarda a data do cancelamento da matrícula nem quem pediu o cancelamento da aula; por isso a evasão é por coorte de matrícula e os motivos vêm só da justificativa. "Instrutor principal" usa só aulas realizadas.
- Testes: `fase6-pedagogico.test.ts` (14). Total de unitários: 434.

## Correção: envelope sai no nome de quem vendeu
Causa: gerente e gestor não tinham caixa próprio; o recebimento caía no primeiro caixa da lista (o da atendente), e a matrícula nascia com "Quem recebe no caixa" = atendente. Por isso o envelope aparecia como "Atendente".
- Gerente e gestor agora também têm o **seu caixa** (criado junto com o cadastro, ao carregar dados antigos e no sistema novo). A tela "Caixas" já abre no caixa de quem entrou.
- A **matrícula** passa a nascer com quem está logado como negociador, operador e quem recebe no caixa (orçamento mantém o negociador original; dá para trocar no passo de responsáveis).
- Vendas e recebimentos já feitos antes da correção continuam no caixa em que foram lançados (não são movidos automaticamente).
- Testes: 436 unitários.

## Perfis de gerente e gestor com os nomes reais
- Os perfis **Gerente** e **Gestor** ganharam o seletor "Entrando como" (como atendente e instrutor), com as pessoas ativas de cada cargo. Mais gerentes/gestores se cadastram em Cadastros › Funcionários e aparecem na lista.
- Nomes: **Gerente = Yalis Petherson**, **Gestor = Agnaldo Galvao** (sistema novo). Dados já salvos que ainda tinham os nomes provisórios "Gerente" e "Gestor" são atualizados ao abrir; nomes já trocados por vocês não mudam. Cada um tem o seu caixa (o nome do caixa dos já existentes pode continuar com o nome antigo).
- Testes: 438 unitários.

## Painéis por perfil (branch feature/dashboards-role-based-experience)
Visão geral (gestor), Gestão da unidade (gerente) e Meu dia (atendente), com menus por responsabilidade. Detalhes, decisões, testes e pendências em `docs/role-based-dashboard-implementation.md`.

## Metas individuais, encaixe, permissões de conferência e salários
- **Metas** (nova tela, gestor e gerente; permissão "Metas individuais"): por vendedora, gerente e instrutor, mês a mês, **até 3 níveis**, cada um com alvo e prêmio opcional. Medidas: valor vendido, dinheiro recebido, matrículas, aulas vendidas, aulas dadas (instrutor começa em aulas dadas). "Copiar metas do mês anterior". O progresso é calculado dos registros reais. Vendedora (Meu dia) e instrutor (tela inicial) veem **quanto falta para bater o nível 1 / avançar para o próximo** e o prêmio já garantido (o do nível mais alto atingido, sem somar).
- **Interesse real e encaixe:** quando o aluno **passa na prova escrita**, o portal dele mostra o questionário (dias, período manhã/tarde/noite, topa em cima da hora, topa outra cidade, observação). A equipe também pode preencher na ficha (aba Prática). Botão discreto **"Quem quer encaixe"** (Meu dia, Gestão da unidade, Agenda; e clique num horário livre do mapa do gerente) abre uma gaveta lateral com os horários livres de hoje + 2 dias e quem se interessou. Só entra quem respondeu e pode: dia e período, aula a usar naquele tipo de veículo, sem atraso/contrato vencido, mesma unidade (ou aceita outra cidade), sem aula no mesmo horário; hoje/amanhã só quem aceita em cima da hora. Ordem: quem está há mais tempo sem aula. Tem WhatsApp com mensagem pronta e "Marcar na ficha" — **nada é agendado sozinho**.
- **Conferência de envelopes:** nova permissão **"Conferir envelopes do caixa"**, por padrão **só o gestor** (o gestor pode liberar para o gerente, por cargo ou pessoa, em Configurações e permissões). Sem ela somem o menu, o botão do caixa, os números de envelopes no painel do gerente e a tela.
- **Salários e pagamentos** (Financeiro, aba nova; permissão "Salários e pagamento de funcionários", por padrão só o gestor): salário base por funcionário (definido uma vez); o pagamento do mês aparece montado com **base + comissão + prêmio da meta**; **Dar baixa** em um clique (escolhe a conta, que fica lembrada), com ajuste (desconto/acréscimo) com motivo. Lança nas categorias Salários e Comissões; não deixa pagar duas vezes nem com saldo insuficiente. **Não calcula impostos nem encargos.**
- Testes: 468 unitários.

## Metas: tipo de pagamento do prêmio (valor fixo ou porcentagem)
Em cada nível da meta o gestor/gerente escolhe: **sem prêmio**, **valor fixo (R$)** ou **porcentagem (%)** sobre o **valor vendido no mês**, o **dinheiro recebido no mês** ou o **salário base** (nas metas em dinheiro a sugestão é a própria medida; nas de quantidade, o salário base). A porcentagem vale sobre o valor todo da base (não só sobre o que passou da meta); só o nível mais alto atingido paga. O quadro da pessoa mostra a regra do nível e o valor já garantido; o pagamento do mês usa o valor calculado. O texto do nível não mostra valores de salário (quem define metas sem permissão de salários não os vê). Metas antigas (só valor fixo) continuam valendo. Testes: 472 unitários.

## Financeiro em 4 abas (25/11/2026)

De 8 abas para 4, aprovado pelo dono. As regras de dinheiro não mudaram.

- **Resumo:** bloco "Precisa de atenção" (cada linha leva à lista certa), números do período, onde está o dinheiro conta por conta e o fluxo de caixa recolhido (abre no botão ou pelos atalhos que já levavam a ele).
- **A receber:** totais clicáveis (vencido, vence hoje, a vencer) acima das parcelas.
- **A pagar:** lista única em ordem de vencimento com contas, salários em aberto (mês passado e atual) e taxas do Detran, com filtro por tipo. Nova conta, despesas recorrentes, salários mês a mês, salários base e itens já pagos ficam recolhidos.
- **Contas:** saldos, transferência e extrato; cadastro de conta e taxas da maquininha recolhidos.
- Salários só aparecem para quem tem a permissão de folha.
- Salários não têm dia de pagamento cadastrado: entram no fim do mês a que se referem (não foi inventado vencimento).
- Corrigido: o período "Este mês" começava sempre em 01/11/2026.

Testes de navegador conhecidos por dependerem de data/horário e ainda falhando: presença da agenda só no horário; dia do instrutor.

## Painéis no estilo escuro de leitura rápida (25/11/2026)

Referência enviada pelo dono (painel de funil em fundo escuro). Vale só para os painéis iniciais do gestor, do gerente e do atendente; as outras telas continuam claras.

- Tema: a classe `.painel-escuro` (em `globals.css`) redefine as variáveis de cor dentro da área de conteúdo; o `AppShell` liga na rota `/<perfil>/painel`. Aumentou a largura útil dessas três telas.
- Cartões de número com anel colorido. Anel só quando há proporção real (ex.: % da meta, parcelas pagas, inadimplência); sem base, aparece o ícone. Nenhuma meta ou comparação foi inventada.
- Gestor: funil de vendas, gráfico de área (recebimentos × despesas), unidades em barras coloridas, tabela de vendas por responsável com situação da meta, alertas com ícone e faixa de destaques no fim.
- Gerente: mesmos cartões, pendências por área em barras e situação da equipe em selo.
- Atendente: meta, caixa em barras por forma de pagamento e resultados logo abaixo dos números.
- Novo cálculo testado: `proporcoesFinanceiras` em `domain/dashboards.ts`.

## Ajuste dos painéis: tema claro (25/11/2026)

Substitui o fundo escuro do registro anterior, a pedido do dono. O desenho dos blocos continua o mesmo.

- Fundo do sistema branco; cartões dos três painéis em off-white `#E1D8C4`. Textos e cores dos gráficos escurecidos para continuar legíveis. Classe `.painel-inicial` em `globals.css`.
- Cabeçalho do painel virou uma faixa laranja com o título e a saudação, nos mesmos tamanhos de letra.
- A fileira de atalhos saiu dos três painéis; as mesmas ações estão no botão flutuante (+), presente em todas as telas.
- Dica: se uma mudança em `globals.css` não aparecer no servidor local, pare o servidor, apague `.next/dev/cache` e inicie de novo.

## Mesmo visual em todas as telas e perfis (25/11/2026)

- O fundo branco com cartões em off-white passou a valer para todas as telas dos cinco perfis (classe `.tema-cartoes` no `main` do `AppShell`; substitui `.painel-inicial`).
- Campos de digitar e listas continuam brancos, para se destacarem dentro dos cartões; a aba selecionada também.
- Cartão do aluno e outros blocos escuros continuam no azul-marinho do menu. Na impressão, os fundos voltam a ser claros neutros.
- Menu lateral, barra do topo, botão flutuante, busca global e a tela inicial de escolha de perfil não mudaram.

## Central de Propostas e CRM integrado (25/11/2026)

Orçamentos, acompanhamento e CRM viraram uma jornada só. Detalhes, metodologias, testes e pendências em `docs/central-propostas-crm.md`.

## Consolidação e qualidade (26/11/2026)

Auditoria do sistema com correção de integridade dos dados e do dinheiro, destinos dos painéis, agenda, exames, frota e permissões. Detalhes e pendências em `docs/system-consolidation-audit.md`.

## Meios de pagamento, datas, balões e horários do aluno (26/11/2026)

Ver `docs/meios-de-pagamento-e-datas.md`.

## Pacotes flexíveis e venda rápida (27/11/2026)

Ver `docs/pacotes-flexiveis.md`.
