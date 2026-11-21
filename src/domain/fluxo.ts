// Fase 6, bloco 3 — Fluxo de caixa: realizado (o que aconteceu) × projetado (o que deve acontecer), com cenários.
// Funções puras. Valores em centavos. Nada aqui é lucro: é dinheiro entrando e saindo das contas.
import { addDays } from "../lib/money";
import { abertoPagar, abertoRecebivel, saldoConta, vencimentosRecorrencia } from "./finance";
import type { Resultado, State } from "./types";

export type CenarioId = "conservador" | "base" | "otimista";
export const NOME_CENARIO: Record<CenarioId, string> = { conservador: "Conservador", base: "Base", otimista: "Otimista" };
/** Quanto das parcelas a vencer se espera receber em cada cenário (%). Decisão 9: 70 / 85 / 100, editáveis. */
export const CENARIOS_PADRAO: Record<CenarioId, number> = { conservador: 70, base: 85, otimista: 100 };
export const cenariosDe = (s: State): Record<CenarioId, number> => ({ ...CENARIOS_PADRAO, ...(s.config.cenariosFluxo ?? {}) });

export function definirCenarios(s: State, d: { conservador: number; base: number; otimista: number; usuarioId: string; hoje: string }): Resultado {
  const f = s.funcionarios.find((x) => x.id === d.usuarioId && x.ativo);
  if (!f || (f.cargo !== "gestor" && f.cargo !== "gerente")) return { ok: false, erro: "Alterar os cenários exige gerente/gestor." };
  const v = [d.conservador, d.base, d.otimista];
  if (v.some((x) => !Number.isInteger(x) || x < 0 || x > 100)) return { ok: false, erro: "Use percentuais inteiros de 0 a 100." };
  if (!(d.conservador <= d.base && d.base <= d.otimista)) return { ok: false, erro: "O conservador não pode ser maior que o base, nem o base maior que o otimista." };
  return { ok: true, state: { ...s, config: { ...s.config, cenariosFluxo: { conservador: d.conservador, base: d.base, otimista: d.otimista }, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `Cenários do fluxo: ${d.conservador}% / ${d.base}% / ${d.otimista}%` }] } } };
}

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const pct = (v: number, p: number) => Math.round((v * p) / 100);

// ---------------- Realizado ----------------
export interface DiaRealizado { data: string; entradas: number; saidas: number; repasses: number; saldo: number }
export interface Realizado {
  de: string; ate: string; saldoInicial: number; entradas: number; saidas: number; repasses: number; saldoFinal: number;
  dias: DiaRealizado[];
  /** Saídas por categoria de despesa (maior primeiro). */
  saidasPorCategoria: { categoria: string; valor: number }[];
  /** Comparação com o que estava previsto para o período. */
  previstoReceber: number; recebidoDoPrevisto: number; previstoPagar: number; pagoDoPrevisto: number;
}

const grupo = (categoria: string) => categoria === "repasse_detran" ? "repasse" : categoria === "recebimento" || categoria === "outra_entrada" || categoria === "acrescimo_cartao" ? "entrada" : "saida";

/** O que aconteceu de fato no período: só movimentos CONFIRMADOS; transferências entre contas não contam. */
export function fluxoRealizado(s: State, f: { de: string; ate: string; unidade?: string }): Realizado {
  const un = (u: string) => !f.unidade || u === f.unidade;
  const contas = f.unidade ? s.fin.contas.filter((c) => c.unidade === f.unidade) : s.fin.contas;
  const saldoAte = (d: string) => soma(contas, (c) => saldoConta(s, c.id, d));
  const saldoInicial = saldoAte(addDays(f.de, -1));
  const porDia = new Map<string, { entradas: number; saidas: number; repasses: number }>();
  const porCat = new Map<string, number>();
  for (const m of s.fin.movimentos) {
    if (!m.confirmado || m.tipo === "transferencia" || m.data < f.de || m.data > f.ate || !un(m.unidade)) continue;
    const v = (m.contaDestinoId ? 1 : -1) * m.valorCents; // estorno de entrada fica negativo; de saída, positivo
    const d = porDia.get(m.data) ?? { entradas: 0, saidas: 0, repasses: 0 };
    const g = grupo(m.categoria);
    if (g === "entrada") d.entradas += v;
    else if (g === "repasse") d.repasses -= v;
    else {
      d.saidas -= v;
      const cat = m.categoria;
      porCat.set(cat, (porCat.get(cat) ?? 0) - v);
    }
    porDia.set(m.data, d);
  }
  const dias: DiaRealizado[] = [];
  let saldo = saldoInicial, entradas = 0, saidas = 0, repasses = 0;
  for (let d = f.de; d <= f.ate; d = addDays(d, 1)) {
    const x = porDia.get(d) ?? { entradas: 0, saidas: 0, repasses: 0 };
    saldo += x.entradas - x.saidas - x.repasses; entradas += x.entradas; saidas += x.saidas; repasses += x.repasses;
    dias.push({ data: d, ...x, saldo });
  }
  // Previsto × realizado: parcelas que venciam no período (não canceladas/renegociadas) e quanto delas foi pago.
  const rec = s.fin.recebiveis.filter((r) => un(r.unidade) && !r.cancelado && !r.substituidoPor && r.vencimento >= f.de && r.vencimento <= f.ate);
  const pag = s.fin.contasPagar.filter((c) => un(c.unidade) && !c.cancelada && c.vencimento >= f.de && c.vencimento <= f.ate);
  return {
    de: f.de, ate: f.ate, saldoInicial, entradas, saidas, repasses, saldoFinal: saldo, dias,
    saidasPorCategoria: [...porCat].map(([categoria, valor]) => ({ categoria, valor })).filter((x) => x.valor !== 0).sort((a, b) => b.valor - a.valor),
    previstoReceber: soma(rec, (r) => r.valorCents), recebidoDoPrevisto: soma(rec, (r) => Math.min(r.pagoCents, r.valorCents)),
    previstoPagar: soma(pag, (c) => c.valorCents), pagoDoPrevisto: soma(pag, (c) => Math.min(c.pagoCents, c.valorCents)),
  };
}

// ---------------- Projetado ----------------
export interface ItemPrevisto { data: string; tipo: "receber" | "pagar" | "repasse" | "pendente"; descricao: string; valor: number; origem: string; estimado?: boolean }
export interface DiaProjetado { data: string; entradas: number; saidas: number; saldo: Record<CenarioId, number> }
export interface Projetado {
  hoje: string; ate: string; cenarios: Record<CenarioId, number>; incluiVencidas: boolean;
  saldoAtual: number;
  /** Premissas, todas visíveis na tela. */
  pendentesConfirmacao: number; receberNoPeriodo: number; receberVencido: number; pagarNoPeriodo: number; pagarVencido: number;
  recorrenciasEstimadas: number; repassesPendentes: number;
  resultado: Record<CenarioId, { entradas: number; saidas: number; saldoFinal: number; menorSaldo: number; diaMenorSaldo: string; primeiroNegativo?: string }>;
  dias: DiaProjetado[];
  itens: ItemPrevisto[];
}

/**
 * Projeção de hoje até "ate", com três cenários. Premissas:
 * - parte do saldo CONFIRMADO de hoje;
 * - Pix/cartão aguardando confirmação entram hoje, 100% (o dinheiro já foi enviado);
 * - parcelas a vencer entram no vencimento, aplicando o % do cenário (o que já foi pago em parte não conta de novo);
 * - parcelas vencidas: fora por padrão; se incluídas, entram hoje com o mesmo % do cenário;
 * - contas a pagar entram 100% no vencimento; vencidas e não pagas entram hoje;
 * - despesas recorrentes ainda não geradas (além dos 60 dias) são estimadas pelo valor da série;
 * - taxas do Detran a repassar saem hoje, 100% (são dinheiro de terceiros).
 */
export function fluxoProjetado(s: State, f: { hoje: string; ate: string; unidade?: string; incluirVencidas?: boolean; cenarios?: Record<CenarioId, number> }): Projetado {
  const un = (u: string) => !f.unidade || u === f.unidade;
  const cen = f.cenarios ?? cenariosDe(s);
  const ate = f.ate < f.hoje ? f.hoje : f.ate;
  const contas = f.unidade ? s.fin.contas.filter((c) => c.unidade === f.unidade) : s.fin.contas;
  const saldoAtual = soma(contas, (c) => saldoConta(s, c.id, f.hoje));
  const nomeAluno = (id?: string) => s.alunos.find((a) => a.id === id)?.nome ?? "—";
  const itens: ItemPrevisto[] = [];

  const pend = s.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada" && un(m.unidade) && (!f.unidade || contas.some((c) => c.id === m.contaDestinoId)));
  for (const m of pend) itens.push({ data: f.hoje, tipo: "pendente", descricao: `Aguardando confirmação — ${m.descricao}`, valor: m.valorCents, origem: m.id });
  // Pendente de confirmação já desconta do "a receber" da parcela (não conta duas vezes).
  const pendDe = (rid: string) => soma(pend.filter((m) => m.recebivelId === rid), (m) => m.valorCents);
  const rec = s.fin.recebiveis.filter((r) => un(r.unidade)).map((r) => ({ r, livre: Math.max(0, abertoRecebivel(r) - pendDe(r.id)) })).filter((x) => x.livre > 0);
  let receberVencido = 0, receberNoPeriodo = 0;
  for (const { r, livre } of rec) {
    if (r.vencimento < f.hoje) { receberVencido += livre; if (f.incluirVencidas) itens.push({ data: f.hoje, tipo: "receber", descricao: `${nomeAluno(r.alunoId)} — ${r.descricao} (vencida em ${r.vencimento.split("-").reverse().join("/")})`, valor: livre, origem: r.id }); }
    else if (r.vencimento <= ate) { receberNoPeriodo += livre; itens.push({ data: r.vencimento, tipo: "receber", descricao: `${nomeAluno(r.alunoId)} — ${r.descricao}`, valor: livre, origem: r.id }); }
  }
  let pagarVencido = 0, pagarNoPeriodo = 0;
  for (const c of s.fin.contasPagar.filter((x) => un(x.unidade) && abertoPagar(x) > 0)) {
    const v = abertoPagar(c);
    if (c.vencimento < f.hoje) { pagarVencido += v; itens.push({ data: f.hoje, tipo: "pagar", descricao: `${c.fornecedor} — ${c.descricao} (vencida)`, valor: v, origem: c.id }); }
    else if (c.vencimento <= ate) { pagarNoPeriodo += v; itens.push({ data: c.vencimento, tipo: "pagar", descricao: `${c.fornecedor} — ${c.descricao}`, valor: v, origem: c.id }); }
  }
  // Recorrências: ocorrências futuras que ainda não viraram conta a pagar (nem foram canceladas) entram como estimativa.
  let recorrenciasEstimadas = 0;
  for (const x of (s.fin.recorrencias ?? []).filter((y) => y.ativa && un(y.unidade))) {
    const ja = new Set(s.fin.contasPagar.filter((c) => c.recorrenciaId === x.id).map((c) => c.vencimento));
    for (const d of vencimentosRecorrencia(x, ate)) {
      if (d < f.hoje || ja.has(d)) continue;
      recorrenciasEstimadas += x.valorCents;
      itens.push({ data: d, tipo: "pagar", descricao: `${x.fornecedor} — ${x.descricao} (recorrente, estimado)`, valor: x.valorCents, origem: x.id, estimado: true });
    }
  }
  const repassesPendentes = soma(s.fin.repasses.filter((p) => !p.pago && un(p.unidade)), (p) => p.valorCents);
  if (repassesPendentes > 0) itens.push({ data: f.hoje, tipo: "repasse", descricao: "Taxas do Detran a repassar", valor: repassesPendentes, origem: "repasses" });
  itens.sort((a, b) => a.data.localeCompare(b.data) || a.tipo.localeCompare(b.tipo));

  const ids: CenarioId[] = ["conservador", "base", "otimista"];
  const saldo = Object.fromEntries(ids.map((c) => [c, saldoAtual])) as Record<CenarioId, number>;
  const res = Object.fromEntries(ids.map((c) => [c, { entradas: 0, saidas: 0, saldoFinal: saldoAtual, menorSaldo: saldoAtual, diaMenorSaldo: f.hoje } as Projetado["resultado"][CenarioId]])) as Projetado["resultado"];
  const dias: DiaProjetado[] = [];
  let i = 0;
  for (let d = f.hoje; d <= ate; d = addDays(d, 1)) {
    let ent = 0, sai = 0;
    const entC = { conservador: 0, base: 0, otimista: 0 } as Record<CenarioId, number>;
    for (; i < itens.length && itens[i].data === d; i++) {
      const it = itens[i];
      if (it.tipo === "pagar" || it.tipo === "repasse") sai += it.valor;
      else { ent += it.valor; for (const c of ids) entC[c] += it.tipo === "pendente" ? it.valor : pct(it.valor, cen[c]); }
    }
    for (const c of ids) {
      saldo[c] += entC[c] - sai;
      const r = res[c];
      r.entradas += entC[c]; r.saidas += sai; r.saldoFinal = saldo[c];
      if (saldo[c] < r.menorSaldo) { r.menorSaldo = saldo[c]; r.diaMenorSaldo = d; }
      if (saldo[c] < 0 && !r.primeiroNegativo) r.primeiroNegativo = d;
    }
    dias.push({ data: d, entradas: ent, saidas: sai, saldo: { ...saldo } });
  }
  return {
    hoje: f.hoje, ate, cenarios: cen, incluiVencidas: !!f.incluirVencidas, saldoAtual,
    pendentesConfirmacao: soma(pend, (m) => m.valorCents), receberNoPeriodo, receberVencido, pagarNoPeriodo, pagarVencido, recorrenciasEstimadas, repassesPendentes,
    resultado: res, dias, itens,
  };
}
