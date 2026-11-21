# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Equipe de atendimento (atendentes), no computador do balcão.** Uso o dia inteiro, com o aluno na frente: orçamento, matrícula, venda rápida, agenda, receber pagamento, marcar exame. Precisam de velocidade e poucos cliques.
- **Gerente e gestor, no computador.** Conferem, aprovam, configuram (pacotes, preços, locais de prova, cidades, funcionários), acompanham financeiro, frota e pendências.
- **Instrutor e aluno, principalmente no celular.** Instrutor: aulas, presença, combustível, manutenção, indicações. Aluno: processo, aulas e exames, documentos, pagamentos.

## Product Purpose

AutoGestão é um sistema de gestão para autoescolas (CFC) com várias unidades: matrícula completa, venda rápida, orçamentos, agenda por veículo, frota e viagens, exames, financeiro e caixa, contratos, documentos e portais. O dono hoje usa um sistema antigo e engessado (InoveCFC) e quer algo **simples, atual e robusto**, que quem nunca usou consiga operar. Sucesso: a atendente faz o trabalho do dia sem se perder, e a gerência confia nos números.

## Positioning

Cópia do fluxo que a equipe já conhece (ficha do aluno em abas, Financeiro e Caixa do aluno, Prática, Exames, grade da agenda), com cidades, distâncias, deslocamento de instrutor e regras de pagamento próprias da operação regional do dono (João Pinheiro e região), numa interface moderna.

## Operating Context

- Unidades em João Pinheiro, Luizlândia do Oeste, São Gonçalo do Abaeté e Varjão de Minas; provas em Patos de Minas e Paracatu.
- Dados hoje salvos no navegador (sem servidor); login real e banco na nuvem vêm na Fase 7.
- Papéis: gestor, gerente, atendente, instrutor, aluno. Aluno e instrutor só veem os próprios dados.
- Documentos impressos (declaração, promissórias, confissão de dívida) são modelos simples sem validade jurídica até revisão.

## Capabilities and Constraints

- Next.js (App Router), React, TypeScript, Tailwind; sem backend ainda. Estado salvo em localStorage; arquivos em IndexedDB.
- Políticas ainda pendentes e NÃO inventadas: juros/multa, comissão por indicação, conteúdo de estudos e simulados, o aluno marcar/cancelar aula sozinho.
- Textos e rótulos em português do Brasil.
- Pix e cartão ficam "aguardando confirmação" até serem conferidos.

## Brand Commitments

- Laranja como cor principal (pedido do dono). Nome: AutoGestão.
- Menu lateral recolhido que abre ao passar o mouse (pedido do dono).
- Fluxos e organização copiados do sistema que o dono já conhece (preservar).

## Evidence on Hand

- Prints reais do sistema antigo (ficha do aluno, agenda, orçamento, caixa, lançamentos) e dados reais de cidades, instrutores e locais de prova cadastrados. Não há logotipo próprio nem fotos; não inventar.

## Product Principles

1. Poucos cliques para o que a atendente faz toda hora; o raro fica recolhido.
2. Nada de informação em excesso na tela: quem nunca usou precisa entender sozinho.
3. Familiar antes de original: manter a organização que a equipe já domina.
4. Dinheiro e prazos sempre claros e conferíveis; o sistema avisa, não esconde.
5. Celular para instrutor e aluno, computador para quem atende e gere.

## Accessibility & Inclusion

Equipe com pouca familiaridade com sistemas: texto legível, contraste suficiente, alvos de toque grandes no celular, nada que dependa só de cor.
