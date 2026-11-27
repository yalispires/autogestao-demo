# AutoGestão UI 2.0 e identidade visual por empresa: relatório (27/11/2026)

Ramo `feature/ui-2.0`, criado a partir de `a26eec5` (versão anterior, recuperável). Só local: nada enviado ao GitHub nem publicado.

## Resumo
O sistema deixou o off-white em todos os cartões e passou a ter fundo neutro, cartões brancos, menu claro, laranja nas ações e no que está selecionado, azul-marinho nos títulos e blocos institucionais e uma escala de textos. Cada empresa pode usar as próprias cores, logomarca e nome. Regras de negócio, valores e fórmulas não mudaram.

## Diagnóstico inicial (capturas de 20 telas antes)
1. Off-white (`.tema-cartoes`) em fundo, cartões, listas e campos: tudo no mesmo plano.
2. Todos os números dos painéis no mesmo cartão, com anel grande; nada se destacava.
3. Títulos de seção do tamanho do texto; rótulos em caixa alta pequena.
4. Menu escuro competindo com o laranja.
5. Painel da atendente sem atalhos visíveis (só o botão flutuante) e com resultados antes do trabalho do dia.
6. Cores de marca escritas direto em várias telas (impedia personalizar).
7. Agenda com aula marcada em laranja e bloqueio parecido com outros estados.

## O que foi feito
**Base:** tokens em `globals.css` (22 tons dinâmicos + neutros), classes `orange-*` apontando para a cor da empresa, botões, campos, cabeçalho, cartão, número, selo, abas e menu refeitos. 40 telas ajustadas por varredura (caixa alta removida, texto branco só em laranja escuro, blocos escuros na cor institucional).

| Área | Melhorias |
|---|---|
| Gestor | Cartões brancos com valor maior; barra de proporção no lugar do anel; decisões e alertas antes dos indicadores estratégicos, agora compactos |
| Gerente | Segunda faixa compacta; mesmos componentes |
| Atendente | Faixa compacta, 7 atalhos no topo (Novo orçamento em destaque), atividades, lista e agenda antes do quadro comercial e dos resultados |
| Instrutor | Faixa em laranja escuro (contraste); restante pelos componentes comuns |
| Aluno | "Seu próximo passo" no topo; etapas com ícones e nomes de situação |
| Ficha | Cartão mais baixo; resumo com dinheiro, aulas disponíveis, próxima aula, próximo exame e próximo passo |
| Propostas | Aprovadas sem venda em laranja (oportunidade), atrasos em vermelho; cor por etapa no quadro |
| Agenda | Cores por situação, bloqueio riscado e legenda |
| Configurações | Aba Empresa com Identidade visual |
| Demais telas | Receberam o design system (cores, componentes, superfícies, contraste), sem redesenho individual |

## Identidade por empresa
Logomarca, nome comercial, cor primária e secundária (seletor e HEX), cores sugeridas pela logomarca, pré-visualização na miniatura e no sistema inteiro, salvar, descartar e restaurar. Variações geradas com contraste garantido; verde, vermelho e âmbar não mudam; relatórios impressos usam a cor da empresa. Detalhes no `docs/autogestao-design-system.md`, seção 9.

**Mudança de regra pedida:** logomarca e nome agora exigem a permissão "Identidade visual da empresa" (padrão: só gestor). Antes o gerente também alterava.

## Paleta
Antes: off-white `#E1D8C4`/`#ECE6D7`, laranja `#EA580C`, menu `#0F172A`. Depois: fundo `#F5F6F8`, cartão `#FFFFFF`, laranja `#F97316`/`#EA580C`/`#C2410C`/`#FFF1E6`, institucional `#16324F`, texto `#1E293B`/`#556275`, borda `#E2E8F0`.

## Evidências
`antes-depois-paineis.jpg`, `antes-depois-modulos.jpg`, `antes-depois-celular.jpg` (mesmos dados e larguras), `identidade.png` e `violeta-atendente.png`.

## Skills
- **frontend-design**: carregada; usada na direção (o pedido fixa a direção, que prevaleceu).
- **impeccable**: carregada; rodados `context` e o detector em `src` (1 achado: cinza no botão desabilitado, intencional e com contraste medido); seguidos `reference/audit.md` e `craft-floor.md`. Não foram rodados os outros comandos nem gerada a nota formal de auditoria.
- **web-design-guidelines**: carregada; regras buscadas na fonte (resumidas por um agente de leitura). Verificação por buscas no código e pelas medições abaixo; foram acrescentados link "Pular para o conteúdo", `theme-color`, `touch-action` e cor de toque. **Não houve revisão formal arquivo:linha.**

## Testes
| Verificação | Resultado |
|---|---|
| Tipos (`tsc`) | sem erros |
| Lint | 0 erros, 93 avisos que já existiam |
| Regras (`vitest`) | 622 aprovados (21 novos de identidade) |
| Montagem (`build`) | concluída |
| Navegador, versão montada | 210: 204 aprovados, 6 falham |
| Os 6 no modo de desenvolvimento | aprovados |
| Larguras | 79 telas × 8 (360 a 1920): sem rolagem lateral, campo sem rótulo ou botão sem nome |
| Contraste | 79 telas, cerca de 4.870 textos: 0 abaixo do mínimo no padrão, em violeta/verde e em amarelo/preto |

Os 6 conferem que um endereço proibido responde **404**; na versão montada o navegador recebe 200. Não conferi se isso já acontecia antes desta mudança (os testes sempre rodaram no modo de desenvolvimento). **Conferir antes de publicar.**

Limites das medições: tela como abre (sem janelas e abas internas); o contraste ignora texto desabilitado, oculto ou sobre degradê.

Testes alterados porque a regra ou a tela mudou: mensagem e lista de permissões da empresa, nome da empresa agora com botão Salvar.

Durante o trabalho, um servidor de desenvolvimento aberto por outra conversa servia o estilo antigo; as capturas e testes usaram a versão montada. **Para ver o novo visual, reinicie o `npm run dev`.**

## Arquivos
Novos: `domain/identidade.ts` (+ teste), `components/TemaDaEmpresa.tsx`, `components/identidade/IdentidadeVisual.tsx`, `components/ficha/ResumoDaFicha.tsx`, `e2e/identidade-visual.spec.ts`, `docs/autogestao-design-system.md`, `docs/ui-2.0/`. Alterados: `globals.css`, componentes compartilhados, painéis, menu, ficha, agenda, propostas, portais, configurações, cadastros, `lib/logo.ts`, `lib/impressao.ts`, `AGENTS.md` (regra permanente). Dependências novas: nenhuma.

## Limitações e o que falta da missão
- **Empresa única e sem login:** a separação entre empresas está no formato dos dados e testada; o isolamento real e "aplicar após o login" dependem do servidor.
- **Referências externas** (site atual publicado, CFC Produtivo, Instagram, Stripe, Pipedrive, Monday, Linear): não foram acessadas nem analisadas.
- **Sem redesenho individual:** financeiro e contas, caixa e envelopes, comissões, exames, frota, relatórios, cadastros, venda rápida, matrícula, montador, linha do tempo de propostas.
- **Tabelas:** padronizado o cabeçalho; ações pouco usadas não foram movidas para menu.
- **Formulários e janelas:** seguem com várias implementações de janela; não foram unificadas.
- **Financeiro do aluno:** o resumo fica no topo da ficha; não há ainda a faixa "contratado, recebido, a receber, vencido" dentro da aba.
- **Instrutor:** sem revisão específica dos estados de aula no portal.
- **Revisão visual:** feita por capturas das telas principais, não de todas as abas.

## Decisões pendentes
Entrada mínima para promissória (hoje qualquer valor). Origem das empresas quando houver servidor e login.
