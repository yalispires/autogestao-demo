# Consolidação, integração e qualidade

Branch `feature/system-consolidation-and-quality` (a partir de `feature/central-propostas-crm-integrado`, commit f0d2011). Início: 26/11/2026. Nada é publicado.

Este arquivo permite retomar a missão: leia "Situação atual" e "Próxima etapa".

## Base antes de mudar

| Verificação | Resultado |
|---|---|
| Git | Limpo, fora `.gitattributes` (não rastreado, não é desta missão; fica de fora dos commits) |
| `tsc --noEmit` | Sem erros |
| `npm run lint` | 0 erros, 93 avisos (arquivos de ferramentas) |
| `vitest run src` | 495 aprovados |
| `npm run build` | Compila |
| Playwright (última execução, 25/11) | 150 aprovados; 2 falham por data/horário (presença na agenda; dia do instrutor) |

## Método

1. Três auditorias de leitura em paralelo (navegação e indicadores; dinheiro e vendas; operação e permissões).
2. Robô de cliques no navegador, nos 5 perfis, com dados fictícios e contexto isolado.
3. Cada apontamento é conferido no código antes de corrigir.

## Situação atual

Auditoria em andamento.

## Próxima etapa

Consolidar os apontamentos e corrigir P0, depois P1.
