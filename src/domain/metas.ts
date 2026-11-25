// Metas individuais por mês, com até 3 níveis, para vendedoras e instrutores. O progresso é sempre calculado dos registros reais
// (vendas por quem negociou, dinheiro confirmado, aulas dadas) — nada é digitado à mão.
import { temPermissao, unidadesPermitidas } from "./permissoes";
import type { MetaPessoal, MetricaMeta, NivelMeta, Resultado, State } from "./types";

export const MAX_NIVEIS = 3;
export const METRICAS_META: { id: MetricaMeta; nome: string; dinheiro: boolean; ajuda: string }[] = [
  { id: "vendido", nome: "Valor vendido", dinheiro: true, ajuda: "Valor das vendas que a pessoa negociou no mês." },
  { id: "recebido", nome: "Dinheiro recebido", dinheiro: true, ajuda: "Pagamentos já confirmados no mês, das vendas que a pessoa negociou." },
  { id: "matriculas", nome: "Matrículas", dinheiro: false, ajuda: "Matrículas completas que a pessoa negociou no mês." },
  { id: "aulas_vendidas", nome: "Aulas vendidas", dinheiro: false, ajuda: "Aulas práticas vendidas em negociações da pessoa no mês." },
  { id: "aulas_dadas", nome: "Aulas dadas", dinheiro: false, ajuda: "Aulas realizadas pelo instrutor no mês." },
];
export const nomeMetrica = (m: MetricaMeta) => METRICAS_META.find((x) => x.id === m)!.nome;
export const metricaPadrao = (cargo: string): MetricaMeta => (cargo === "instrutor" ? "aulas_dadas" : "vendido");

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const noMes = (d: string, mes: string) => d.slice(0, 7) === mes;

/** Quanto a pessoa já fez no mês, na medida escolhida. */
export function valorDaMetrica(s: State, funcionarioId: string, mes: string, metrica: MetricaMeta): number {
  const minhas = s.vendas.filter((v) => v.negociadorId === funcionarioId && noMes(v.criadaEm, mes));
  if (metrica === "vendido") return soma(minhas, (v) => v.comercialCents);
  if (metrica === "matriculas") return minhas.filter((v) => v.tipo === "matricula_completa").length;
  if (metrica === "aulas_vendidas") return soma(minhas, (v) => soma(v.itens, (li) => soma(s.catalogo.find((c) => c.id === li.itemId)?.creditos?.filter((c) => c.servico === "aula_pratica") ?? [], (c) => c.qtd * li.qtd)));
  if (metrica === "aulas_dadas") return s.agenda.aulas.filter((a) => a.instrutorId === funcionarioId && a.status === "realizada" && noMes(a.data, mes)).length;
  const meus = new Set(s.fin.recebiveis.filter((r) => s.vendas.some((v) => v.id === r.vendaId && v.negociadorId === funcionarioId)).map((r) => r.id));
  return Math.max(0, soma(s.fin.movimentos.filter((m) => m.recebivelId && meus.has(m.recebivelId) && m.confirmado && !m.rejeitado && noMes(m.data, mes) && (m.categoria === "recebimento" || m.tipo === "estorno")), (m) => (m.tipo === "estorno" ? -1 : 1) * m.valorCents));
}

export const metaDe = (s: State, funcionarioId: string, mes: string): MetaPessoal | undefined => (s.metasPessoais ?? []).find((m) => m.funcionarioId === funcionarioId && m.mes === mes);

export interface ProgressoPessoal {
  meta: MetaPessoal; atual: number;
  niveis: (NivelMeta & { numero: number; atingido: boolean; pct: number })[];
  /** Nível mais alto já atingido (0 = nenhum). */
  nivelAtual: number;
  /** Próximo nível a alcançar e quanto falta. Ausente quando todos já foram batidos. */
  proximo?: NivelMeta & { numero: number; falta: number; pct: number };
  /** Prêmio do nível mais alto já atingido (não soma os anteriores). */
  premioCents: number;
}
export function progressoPessoal(s: State, funcionarioId: string, mes: string): ProgressoPessoal | null {
  const meta = metaDe(s, funcionarioId, mes);
  if (!meta) return null;
  const atual = valorDaMetrica(s, funcionarioId, mes, meta.metrica);
  const niveis = meta.niveis.map((n, i) => ({ ...n, numero: i + 1, atingido: atual >= n.alvo, pct: Math.min(100, Math.round((atual / n.alvo) * 1000) / 10) }));
  const batidos = niveis.filter((n) => n.atingido);
  const prox = niveis.find((n) => !n.atingido);
  return { meta, atual, niveis, nivelAtual: batidos.length, proximo: prox ? { alvo: prox.alvo, premioCents: prox.premioCents, numero: prox.numero, falta: prox.alvo - atual, pct: prox.pct } : undefined, premioCents: batidos.at(-1)?.premioCents ?? 0 };
}

/** Quem pode ter meta: quem vende (atendente, gerente) e instrutores. */
export const elegiveisAMeta = (s: State, unidades?: string[]) => s.funcionarios.filter((f) => f.ativo && (f.cargo === "atendente" || f.cargo === "instrutor" || f.cargo === "gerente") && (!unidades || unidades.includes(f.unidade)));

const podeDefinir = (s: State, usuarioId: string, alvoId: string): string | null => {
  if (!temPermissao(s, usuarioId, "metas")) return "Sem permissão para definir metas (peça ao gestor).";
  const alvo = s.funcionarios.find((f) => f.id === alvoId && f.ativo);
  if (!alvo || !elegiveisAMeta(s).some((f) => f.id === alvoId)) return "Escolha uma vendedora ou um instrutor ativo.";
  const permit = unidadesPermitidas(s, usuarioId);
  if (permit && !permit.includes(alvo.unidade)) return "Esta pessoa é de uma unidade que você não acompanha.";
  return null;
};

/** Salva (ou, com a lista de níveis vazia, remove) a meta da pessoa no mês. */
export function definirMeta(s: State, d: { funcionarioId: string; mes: string; metrica: MetricaMeta; niveis: NivelMeta[]; usuarioId: string; hoje: string }): Resultado {
  const bloqueio = podeDefinir(s, d.usuarioId, d.funcionarioId);
  if (bloqueio) return { ok: false, erro: bloqueio };
  if (!/^\d{4}-\d{2}$/.test(d.mes)) return { ok: false, erro: "Escolha o mês." };
  if (d.niveis.length > MAX_NIVEIS) return { ok: false, erro: `São no máximo ${MAX_NIVEIS} níveis por mês.` };
  for (const [i, n] of d.niveis.entries()) {
    if (!Number.isInteger(n.alvo) || n.alvo <= 0) return { ok: false, erro: `Informe o alvo do nível ${i + 1}.` };
    if (n.premioCents !== undefined && (!Number.isInteger(n.premioCents) || n.premioCents < 0)) return { ok: false, erro: "O prêmio não pode ser negativo." };
    if (i > 0 && n.alvo <= d.niveis[i - 1].alvo) return { ok: false, erro: `O nível ${i + 1} precisa ser maior que o nível ${i}.` };
  }
  const resto = (s.metasPessoais ?? []).filter((m) => !(m.funcionarioId === d.funcionarioId && m.mes === d.mes));
  const nova: MetaPessoal = { funcionarioId: d.funcionarioId, mes: d.mes, metrica: d.metrica, niveis: d.niveis.map((n) => ({ alvo: n.alvo, ...(n.premioCents ? { premioCents: n.premioCents } : {}) })), definidaPorId: d.usuarioId, em: d.hoje };
  const nome = s.funcionarios.find((f) => f.id === d.funcionarioId)!.nome;
  return { ok: true, state: { ...s, metasPessoais: d.niveis.length ? [...resto, nova] : resto, config: { ...s.config, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: d.niveis.length ? `Meta de ${nome} em ${d.mes}: ${d.niveis.length} nível(is) de ${nomeMetrica(d.metrica).toLowerCase()}` : `Meta de ${nome} em ${d.mes} removida` }] } } };
}

/** Leva as metas de um mês para outro (só para quem ainda não tem meta no mês de destino). */
export function copiarMetas(s: State, d: { deMes: string; paraMes: string; usuarioId: string; hoje: string }): Resultado {
  const permit = unidadesPermitidas(s, d.usuarioId);
  if (!temPermissao(s, d.usuarioId, "metas")) return { ok: false, erro: "Sem permissão para definir metas (peça ao gestor)." };
  const origem = (s.metasPessoais ?? []).filter((m) => m.mes === d.deMes && !metaDe(s, m.funcionarioId, d.paraMes) && elegiveisAMeta(s, permit ?? undefined).some((f) => f.id === m.funcionarioId));
  if (origem.length === 0) return { ok: false, erro: "Não há metas do mês anterior para copiar." };
  return { ok: true, state: { ...s, metasPessoais: [...(s.metasPessoais ?? []), ...origem.map((m) => ({ ...m, mes: d.paraMes, definidaPorId: d.usuarioId, em: d.hoje }))], config: { ...s.config, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `Metas de ${d.deMes} copiadas para ${d.paraMes} (${origem.length})` }] } } };
}
