// Fase 6, bloco 6 — Comercial: funil, conversão, ticket médio, descontos, origem, vendas por responsável e CAC.
// Só calcula do que o sistema já registra. O crédito de cada venda vai para quem conduziu a negociação (negociadorId);
// quem cadastrou, quem recebeu e quem deu apoio no fechamento seguem como registros próprios.
import { percentual } from "./indicadores";
import type { Lead, Orcamento, State } from "./types";

export interface Intervalo { de: string; ate: string }
export interface FiltroComercial extends Intervalo { unidade?: string }

const dentro = (d: string | undefined, p: Intervalo) => !!d && d.slice(0, 10) >= p.de && d.slice(0, 10) <= p.ate;
const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const media = (total: number, n: number) => (n > 0 ? Math.round(total / n) : null);

/** Data de entrada do interessado: o primeiro registro do histórico. */
export const entradaDoLead = (l: Lead) => l.historico[0]?.em;
const primeiraVersao = (o: Orcamento) => o.versoes[0];
const leadDe = (s: State, o: Orcamento) => s.leads.find((l) => l.id === o.leadId);
export const vendasDoPeriodo = (s: State, f: FiltroComercial) => s.vendas.filter((v) => dentro(v.criadaEm, f) && (!f.unidade || v.unidade === f.unidade));

// ---------------- Funil ----------------
export interface PassoFunil { id: string; rotulo: string; valor: number; /** % em relação ao passo anterior (null = sem base). */ pctDoAnterior: number | null }
export interface Funil { passos: PassoFunil[]; /** Orçamentos que viraram venda ÷ orçamentos feitos no período. */ conversaoOrcamentos: number | null; perdidos: number; ativosAgora: number }

/**
 * Funil do período. Cada passo conta o que aconteceu NO período (interessados que entraram, orçamentos feitos, aprovados, vendas).
 * O sistema só guarda a data de criação do orçamento, não a de cada mudança de situação: por isso "aprovados" e "vendas" são
 * os orçamentos feitos no período que hoje estão nessa situação.
 */
export function funilComercial(s: State, f: FiltroComercial): Funil {
  const leads = s.leads.filter((l) => dentro(entradaDoLead(l), f) && (!f.unidade || l.unidade === f.unidade));
  const orcs = s.orcamentos.filter((o) => { const l = leadDe(s, o); return dentro(primeiraVersao(o)?.criadoEm, f) && (!f.unidade || l?.unidade === f.unidade); });
  const enviados = orcs.filter((o) => o.status !== "rascunho" && o.status !== "indefinido" && o.status !== "cancelado");
  const aprovados = orcs.filter((o) => o.status === "aprovado" || o.status === "convertido");
  const convertidos = orcs.filter((o) => o.status === "convertido");
  const base = [
    { id: "leads", rotulo: "Interessados novos", valor: leads.length },
    { id: "orcamentos", rotulo: "Orçamentos feitos", valor: orcs.length },
    { id: "enviados", rotulo: "Enviados ao cliente", valor: enviados.length },
    { id: "aprovados", rotulo: "Aprovados", valor: aprovados.length },
    { id: "vendas", rotulo: "Viraram venda", valor: convertidos.length },
  ];
  const passos = base.map((p, i) => ({ ...p, pctDoAnterior: i === 0 ? null : percentual(p.valor, base[i - 1].valor) }));
  const daUnidade = (l: Lead) => !f.unidade || l.unidade === f.unidade;
  return {
    passos, conversaoOrcamentos: percentual(convertidos.length, orcs.length),
    perdidos: s.leads.filter((l) => l.etapa === "perdido" && daUnidade(l)).length,
    ativosAgora: s.leads.filter((l) => l.etapa !== "perdido" && l.etapa !== "convertido" && daUnidade(l)).length,
  };
}

// ---------------- Vendas, ticket e descontos ----------------
export interface ResumoVendas {
  vendas: number; matriculas: number; vendasRapidas: number; comercialCents: number;
  ticketMedioCents: number | null; ticketMatriculaCents: number | null;
  descontoCents: number; /** Desconto ÷ valor antes do desconto. */ descontoPct: number | null; vendasComDesconto: number; descontosAprovados: number;
}
export function resumoVendas(s: State, f: FiltroComercial): ResumoVendas {
  const l = vendasDoPeriodo(s, f);
  const mat = l.filter((v) => v.tipo === "matricula_completa");
  const comercial = soma(l, (v) => v.comercialCents), desc = soma(l, (v) => v.descontoCents);
  const orcDoPeriodo = s.orcamentos.filter((o) => o.vendaId && l.some((v) => v.id === o.vendaId));
  return {
    vendas: l.length, matriculas: mat.length, vendasRapidas: l.length - mat.length, comercialCents: comercial,
    ticketMedioCents: media(comercial, l.length), ticketMatriculaCents: media(soma(mat, (v) => v.comercialCents), mat.length),
    descontoCents: desc, descontoPct: percentual(desc, comercial + desc), vendasComDesconto: l.filter((v) => v.descontoCents > 0).length,
    descontosAprovados: orcDoPeriodo.filter((o) => o.versoes.some((v) => v.aprovacaoDesconto)).length,
  };
}

// ---------------- Por responsável ----------------
export interface LinhaResponsavel { funcionarioId: string; vendas: number; comercialCents: number; ticketMedioCents: number | null; descontoPct: number | null; orcamentos: number; conversaoPct: number | null }
/** Vendas por quem conduziu a negociação. Inativos continuam aparecendo se venderam no período. */
export function vendasPorResponsavel(s: State, f: FiltroComercial): LinhaResponsavel[] {
  const vendas = vendasDoPeriodo(s, f);
  const orcs = s.orcamentos.filter((o) => { const l = leadDe(s, o); return dentro(primeiraVersao(o)?.criadoEm, f) && (!f.unidade || l?.unidade === f.unidade); });
  return s.funcionarios.map((fu) => {
    const v = vendas.filter((x) => x.negociadorId === fu.id), o = orcs.filter((x) => x.responsavelId === fu.id);
    const com = soma(v, (x) => x.comercialCents), desc = soma(v, (x) => x.descontoCents);
    return { funcionarioId: fu.id, vendas: v.length, comercialCents: com, ticketMedioCents: media(com, v.length), descontoPct: percentual(desc, com + desc), orcamentos: o.length, conversaoPct: percentual(o.filter((x) => x.status === "convertido").length, o.length) };
  }).filter((l) => l.vendas > 0 || l.orcamentos > 0).sort((a, b) => b.comercialCents - a.comercialCents);
}

// ---------------- Origem dos interessados ----------------
export interface LinhaOrigem { origem: string; leads: number; convertidos: number; conversaoPct: number | null; comercialCents: number; perdidos: number }
/** Interessados que entraram no período, por de onde vieram, e quanto viraram em venda (valor das vendas dos seus orçamentos). */
export function porOrigem(s: State, f: FiltroComercial): LinhaOrigem[] {
  const leads = s.leads.filter((l) => dentro(entradaDoLead(l), f) && (!f.unidade || l.unidade === f.unidade));
  const origens = [...new Set(leads.map((l) => l.origem || "Sem origem"))];
  return origens.map((origem) => {
    const l = leads.filter((x) => (x.origem || "Sem origem") === origem);
    const conv = l.filter((x) => x.etapa === "convertido");
    const valor = soma(s.orcamentos.filter((o) => o.vendaId && l.some((x) => x.id === o.leadId)), (o) => s.vendas.find((v) => v.id === o.vendaId)?.comercialCents ?? 0);
    return { origem, leads: l.length, convertidos: conv.length, conversaoPct: percentual(conv.length, l.length), comercialCents: valor, perdidos: l.filter((x) => x.etapa === "perdido").length };
  }).sort((a, b) => b.leads - a.leads);
}

// ---------------- CAC ----------------
export type Cac = { tipo: "ok"; cents: number; marketingCents: number; matriculas: number } | { tipo: "sem_dado"; motivo: string; marketingCents: number; matriculas: number };
/**
 * Custo de aquisição por matrícula = despesas de marketing PAGAS no período ÷ matrículas completas do período.
 * Só entra o que foi lançado na categoria "Marketing" (salário de vendedora, comissão e brindes não entram).
 */
export function calcularCac(s: State, f: FiltroComercial): Cac {
  const pagas = s.fin.movimentos.filter((m) => m.tipo === "saida" && m.confirmado && !m.rejeitado && !!m.contaPagarId && dentro(m.data, f) && (!f.unidade || m.unidade === f.unidade)
    && s.fin.contasPagar.find((c) => c.id === m.contaPagarId)?.categoria === "marketing");
  const marketing = soma(pagas, (m) => m.valorCents - soma(s.fin.movimentos.filter((x) => x.estornoDe === m.id), (x) => x.valorCents));
  const matriculas = vendasDoPeriodo(s, f).filter((v) => v.tipo === "matricula_completa").length;
  if (matriculas === 0) return { tipo: "sem_dado", motivo: "Nenhuma matrícula no período.", marketingCents: marketing, matriculas };
  if (marketing === 0) return { tipo: "sem_dado", motivo: "Nenhum gasto de marketing pago no período. Lance as despesas na categoria Marketing para calcular.", marketingCents: 0, matriculas };
  return { tipo: "ok", cents: Math.round(marketing / matriculas), marketingCents: marketing, matriculas };
}

