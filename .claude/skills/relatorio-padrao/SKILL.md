---
name: relatorio-padrao
description: Modelo obrigatório para qualquer relatório do AutoGestão (tela, PDF e CSV). Use sempre que o pedido envolver criar, mudar ou imprimir um relatório, fechamento, extrato ou resumo em papel/PDF.
---

# Modelo de relatórios do AutoGestão

Todo relatório do sistema segue o mesmo desenho, o mesmo do relatório de **Exames**. As atendentes já conhecem esse formato: não invente outro.

## Cabeçalho (sempre)
- À esquerda: **logo da empresa** (`state.cadastro.empresa.logo`, imagem `data:image/png|jpeg|webp;base64`). Sem logo, o **nome da empresa** (`empresa.nome`) em negrito. Nunca deixe o canto vazio sem tentar o nome.
- À direita: **nome do sistema** ("Sistema AutoGestão"), grande, e logo abaixo o tipo do relatório em cinza pequeno.
- Linha laranja de 3 px (`#ea580c`) embaixo do cabeçalho.
- Depois: título (h1), uma linha com período/filtros/pessoa, e cartões de resumo (`.card`) com os números principais.
- Rodapé: "Gerado em DD/MM/AAAA HH:MM por NOME" à esquerda e uma observação honesta à direita (ex.: "Indicadores financeiros: não é lucro contábil").

## Cores (sempre que houver dinheiro entrando e saindo)
- **Entradas**: grupo em **verde** (`#ecfdf5` fundo, borda `#6ee7b7`, título `#047857`).
- **Saídas**: grupo em **vermelho** (`#fef2f2`, borda `#fca5a5`, título `#b91c1c`).
- **Total / resultado**: verde (`#d1fae5`, texto `#065f46`) se **positivo ou zero**, vermelho (`#fee2e2`, texto `#991b1b`) se **negativo**. Negativo mostra "− R$ x".
- O que não é entrada nem saída (a receber depois, descontos, transferências/sangrias) fica num grupo **neutro** cinza. Transferência entre contas nunca entra no resultado.

## Regras de conteúdo
- Dinheiro é sempre `R$ 1.234,56`, em centavos inteiros no domínio.
- Linguagem simples, sem sigla que a funcionária não use. Nomes de pessoas e alunos por extenso.
- Dados reais do sistema; se faltar uma fonte, diga na tela o que falta em vez de mostrar zero.
- Exportação CSV com `;` e BOM (`src/lib/csv.ts`). Cada exportação/impressão fica na auditoria.
- A4, `@page` com margem de 10 mm; linhas de tabela não quebram no meio (`page-break-inside: avoid`).
- Na tela, o mesmo relatório usa as mesmas cores e a mesma ordem.

## Onde está o código de referência
- Financeiro (tabelas): `src/lib/relatorioFinanceiro.ts`
- Exames: `src/lib/relatorioExames.ts`
- Fechamento do dia (com grupos verde/vermelho e total): `src/lib/relatorioDoDia.ts` e `RelatorioDoDia` em `src/components/fase3/CaixaDia.tsx`
- Abrir impressão/PDF: `abrirImpressao` em `src/lib/impressao.ts`

Ao criar um relatório novo: gere o HTML numa função em `src/lib/relatorio*.ts` com este cabeçalho, mostre a mesma coisa na tela, e acrescente um teste que confira o cabeçalho (logo/nome), as cores e o sinal do total.
