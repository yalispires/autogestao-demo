# Design system do AutoGestão (UI 2.0)

Regra permanente: **toda tela ou funcionalidade nova segue este documento.** Não criar cor, tamanho, espaçamento ou componente avulso quando já existe um aqui. Sistema inteligente por dentro, simples por fora.

Evidências: `docs/ui-2.0/` (antes e depois com os mesmos dados e larguras).

## 1. Direção
- **Laranja protagonista** (cor primária): ação principal, item ativo, abas, destaques comerciais, botões flutuantes, próximo passo.
- **Azul-marinho de sustentação** (cor secundária): títulos de página e de seção, blocos institucionais (cartão do aluno, cabeçalho de tabela escura).
- **Superfícies neutras**: fundo cinza muito claro, cartões brancos. O off-white antigo (`.tema-cartoes`) foi removido.
- Menu lateral **claro**, recolhido, que abre ao passar o mouse.

## 2. Tokens (`src/app/globals.css`)
| Finalidade | Token / classe | Padrão |
|---|---|---|
| Primária (11 tons) | `--marca-50…950` = classes `orange-*` | 500 `#F97316`, 600 `#EA580C`, 700 `#C2410C`, 100 `#FFF1E6` |
| Institucional (11 tons) | `--apoio-50…950` = classes `apoio-*` | 800 `#16324F` |
| Fundo / cartão / agrupamento | `--fundo` / `bg-white` / `bg-slate-50` ou `-100` | `#F5F6F8` / `#FFFFFF` / `#F0F3F7` |
| Texto / secundário | `slate-900` ou `-800` / `slate-500` | `#1E293B` / `#556275` |
| Borda | `border-slate-200` | `#E2E8F0` |

As classes `orange-*` **são** a cor da empresa. Nunca escrever o laranja em código de cor (`#ea580c`) numa tela: use `orange-*` ou `var(--marca-*)`. O mesmo vale para o azul (`apoio-*`).

### Uso da primária
- `700`: botão principal (texto branco), textos coloridos e links.
- `600`: ícones, gráficos, anel de foco, indicador do menu e das abas.
- `100`: fundo do item ativo, atalhos e próximo passo. Texto sobre ele: `800`.
- `500` e `400`: só detalhes sem texto por cima.

## 3. Cores de situação (iguais em todas as empresas)
| Sentido | Cor | Selo (`Badge tom`) |
|---|---|---|
| Pago, aprovado, concluído, disponível | verde | `ok` |
| Aguardando, pendência, vence em breve | âmbar | `media` |
| Vencido, erro, bloqueio por dívida, destrutivo | vermelho | `alta` |
| Em andamento, informação | azul claro (`sky`) | `info` |
| Neutro, inativo | cinza | `baixa` |
| Escolhido, próximo passo | primária | `marca` |

Nunca só a cor: sempre texto ou ícone junto. Despesa normal não é vermelha. Valor não confirmado nunca é verde.

## 4. Tipografia
Fonte mantida: Segoe UI Variable (já boa no Windows, sem download).
| Elemento | Tamanho / peso |
|---|---|
| Título de página (`PageHeader`) | 26–30 px, 700, `apoio-800` |
| Título de seção (`Card`, `Secao`) | 18 px, 600, `apoio-800` |
| Indicador principal (`Metrica`) | 30 px, 700 |
| Indicador compacto (`Metrica compacto`) | 22 px, 700 |
| Texto | 14 px |
| Rótulo de número | 13,5 px, 600, `slate-600` |
| Complemento | 12 px, `slate-500` |

Sem caixa alta espaçada em rótulos. Números em colunas com `tabular-nums` (tabelas já têm por padrão).

## 5. Espaçamento, forma e elevação
Escala 4, 8, 12, 16, 24, 32. Cartão: `rounded-xl`, borda, **sem sombra**. Controles: `rounded-lg`, altura mínima 40 px. Sombra só no que flutua (janelas, gavetas, botões flutuantes, menu aberto). Não colocar cartão dentro de cartão: separe com linha ou fundo `slate-50`.

## 6. Componentes (use estes)
| Precisa de | Componente |
|---|---|
| Botão principal / secundário | `btnCls` / `btn2Cls` (`fase2/store`). Um principal por contexto. Terciário: link `text-orange-700 underline`. Destrutivo: vermelho, com confirmação. |
| Campo | `inputCls`; escolha: `Chips` (começa em "Selecione…") |
| Cabeçalho, cartão, abas, selo | `PageHeader`, `Card`, `Abas`, `Badge` (`components/ui`) |
| Painel | `CabecalhoPainel` (faixa compacta), `Secao`, `Metrica` (principal ou `compacto`, `tom="alerta"`), `ListaCurta`, `LinhaItem`, `BarrasCor` (`dash/blocos`) |
| Lista sobre a página | `JanelaDoPainel` |
| Aviso de ação | `Aviso` / `avisar` (balão) |
| Situação do aluno | `ResumoDaFicha` |
| Identidade da empresa | `identidade/IdentidadeVisual` |

### Cartões
Principal (valor grande, ícone em fundo suave), compacto (complementar), de atenção (borda e valor vermelhos, ícone de sino), de oportunidade (fundo primário suave, ex.: aprovadas sem venda), de ação (branco com ícone primário). Cartão com cara de clicável precisa ter ação.

## 7. Agenda
Livre verde claro; aula marcada azul; realizada verde cheio; falta vermelho; exame violeta; viagem e deslocamento âmbar; bloqueado cinza **riscado**. Sempre com a legenda. O laranja fica para a escolha e a ação.

## 8. Gráficos
Série comercial na primária (`--serie-laranja`), comparação na institucional (`--serie-azul`), estados nas cores de situação. O valor escrito fica na cor de texto. Sem 3D, sem pizza com muitas fatias; animação curta, desligada com "reduzir movimento".

## 9. Identidade visual por empresa
- Onde: **Configurações e permissões > Empresa** (e Cadastros > Empresa, mesma tela, para quem for autorizado).
- Guardado em `config.identidades[<id da empresa>]`; o id é `cadastro.empresa.id` (padrão `empresa-1`). Sem entrada = padrão AutoGestão.
- `domain/identidade.ts` gera os 22 tons a partir de duas cores e garante: botão (700) ≥ 4,5:1 com branco; texto sobre o suave ≥ 4,4:1; ícones (600) ≥ 3:1; institucional (800) ≥ 9:1 quando personalizada.
- `components/TemaDaEmpresa.tsx` é a única ponte: grava as variáveis no documento. Nada de folha de estilo ou componente por empresa.
- Permissão `identidade_visual` (padrão: só gestor).
- Sugestão de cores: lida da logomarca no navegador (ignora branco, preto, cinza e transparência).
- Relatórios impressos usam a cor primária da empresa na linha do topo.
- **Limite do protótipo:** há uma empresa por navegador e não há login. A separação entre empresas está no formato dos dados e coberta por teste; o isolamento real depende do servidor.

## 10. Acessibilidade (referência WCAG 2.2 AA)
Texto ≥ 4,5:1 (grande ≥ 3:1); foco visível na cor da empresa; "Pular para o conteúdo"; rótulo em todo campo; nome em todo botão de ícone; alvo de toque de 40 px ou mais nos controles principais; movimento reduzido respeitado.

## 11. Responsividade
Conferir em 360, 390, 768, 1024, 1280, 1366, 1440 e 1920 px sem rolagem lateral. Tabelas largas rolam dentro da própria caixa. Celular é prioridade para instrutor e aluno.

## 12. Proibido
Código de cor solto em tela; verde/vermelho/âmbar com outro sentido; texto branco sobre primária clara (`500`/`600`); cinza mais claro que `slate-400` em texto; rótulo em caixa alta espaçada; emoji como ícone de interface nova; cartão dentro de cartão; barra colorida lateral; degradê em texto; mais de um botão principal disputando o mesmo contexto.

## 13. Critério de qualidade antes de entregar
Quem nunca viu entende onde está, o que é mais importante e o que fazer? O título aparece primeiro? Há uma ação principal? A tela funciona num notebook de 1366 px e no celular? Os testes (`npm test`, `npm run build`, `npm run e2e`) passam?

## Ícones de veículo
Os emojis de veículo foram trocados por desenhos próprios em `components/IconeVeiculo.tsx` (moto, carro, caminhão, ônibus, carreta, ciclomotor e simulador): mesma grade 48×32, mesmo traço, na cor da empresa. Use `SeloVeiculo` em listas e `IconeVeiculo` junto ao texto. Em lista suspensa vai o nome do tipo. Ver `docs/ui-2.0/icones-veiculos.png`.

## Andamento do aluno
`EtapasAluno` (em `fase4/Resumos.tsx`) é uma trilha: em linha na tela larga, em coluna no celular, sempre à vista na ficha e no portal do aluno. Cada etapa tem um desenho próprio (`ficha/IconeEtapa.tsx`, grade 32×32, mesma família dos veículos). Situação por cor, selo e texto: concluída (verde com marca), próximo passo (primária), pendente (cinza), não se aplica (tracejado). Etapa nova precisa de desenho próprio.
