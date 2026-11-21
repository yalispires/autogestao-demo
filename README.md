# AutoGestão

SaaS de gestão de autoescolas (CFCs). Plataforma web responsiva, multiempresa, com portais por perfil no mesmo site.

> **Estado atual: Fase 4 — Operação (protótipo; inclui Fases 1 a 3).** Regras de negócio reais e testadas (`npm test`), mas dados fictícios em memória, sem login, sem banco, sem integrações. Veja `docs/PROGRESSO.md`.

## Como rodar

Requer Node.js LTS.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # build de produção
npm run lint
```

## Real × simulado (Fase 1)

| Item | Estado |
|---|---|
| Layout, navegação lateral/mobile, componentes (Card, StatCard, Badge) | Real |
| Perfis demonstrativos (gestor, gerente, atendente, instrutor, aluno) via seletor na página inicial | Simulado (no sistema real não haverá seletor — SEG-004) |
| Painéis (indicadores, funil, pendências, aulas, etapas do aluno) | Simulado, dados fictícios em `src/lib/mock.ts` |
| Módulos além do painel | Apenas placeholder indicando a fase prevista |
| Autenticação, autorização no servidor, multi-tenant, banco | Não implementado (Fase 7) |

## Estrutura

- `src/lib/money.ts` — valores em **centavos inteiros**; CPF formatado e sem pontuação.
- `src/lib/profiles.ts` — perfis e menus por perfil (cada item indica a fase de entrega).
- `src/lib/mock.ts` — dados fictícios coerentes entre telas.
- `src/components/` — `AppShell` (layout), `ui` (componentes), `dashboards` (painéis por perfil).
- `src/app/[perfil]/[modulo]` — rotas de demonstração.
- `docs/` — requisitos, arquitetura, progresso e decisões pendentes.

## Notas

Next.js 16 com Cache Components: rotas dinâmicas finitas exigem `generateStaticParams`. Consulte `node_modules/next/dist/docs/` antes de alterar convenções.
