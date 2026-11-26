// Fase 6, bloco 6 — Comissões configuráveis. Regras decididas em 21/11/2026:
// • Taxas oficiais não entram; reembolso só desconta no mesmo mês do recebimento (decidido em 26/11/2026).
// • Atendente/vendedora: percentual sobre o RECEBIDO (confirmado) das vendas que ela negociou, acumulando conforme o dinheiro entra; base de 1% ao mês, com faixas de bônus por meta.
// • Instrutor: valor fixo por pacote vendido e por aula vendida (os valores são do gestor; começam em zero).
// O crédito vai para quem conduziu a negociação (negociadorId). Quem cadastrou, recebeu ou apoiou o fechamento não recebe por isso.
import { abertoRecebivel , cobrancaExtra } from "./finance";
import { percentual } from "./indicadores";
import type { ConfigComissao, Resultado, State, Venda } from "./types";

export const COMISSAO_PADRAO: ConfigComissao = { atendentePct: 1, faixas: [], escopoMeta: "vendedora", instrutorPorPacoteCents: 0, instrutorPorAulaCents: 0, pacoteSoAVista: true };
export const configComissao = (s: State): ConfigComissao => ({ ...COMISSAO_PADRAO, ...(s.config.comissao ?? {}) });

export function definirComissao(s: State, cfg: ConfigComissao, o: { usuarioId: string; hoje: string }): Resultado {
  const u = s.funcionarios.find((f) => f.id === o.usuarioId && f.ativo);
  if (!u || u.cargo !== "gestor") return { ok: false, erro: "Só o gestor define a política de comissão." };
  const pct = (x: number) => Number.isFinite(x) && x >= 0 && x <= 100;
  if (!pct(cfg.atendentePct)) return { ok: false, erro: "O percentual base deve estar entre 0 e 100." };
  if (![cfg.instrutorPorPacoteCents, cfg.instrutorPorAulaCents].every((x) => Number.isInteger(x) && x >= 0)) return { ok: false, erro: "Os valores do instrutor não podem ser negativos." };
  const faixas = [...cfg.faixas].sort((a, b) => a.metaCents - b.metaCents);
  for (const [i, f] of faixas.entries()) {
    if (!Number.isInteger(f.metaCents) || f.metaCents <= 0) return { ok: false, erro: "Cada faixa precisa de uma meta maior que zero." };
    if (!pct(f.pct)) return { ok: false, erro: "O percentual de cada faixa deve estar entre 0 e 100." };
    if (f.pct <= (i === 0 ? cfg.atendentePct : faixas[i - 1].pct)) return { ok: false, erro: "Cada faixa deve pagar mais que a anterior (e mais que a base)." };
    if (i > 0 && f.metaCents === faixas[i - 1].metaCents) return { ok: false, erro: "Duas faixas não podem ter a mesma meta." };
  }
  return { ok: true, state: { ...s, config: { ...s.config, comissao: { ...cfg, faixas }, alteracoes: [...s.config.alteracoes, { em: o.hoje, porId: o.usuarioId, texto: `Política de comissão: base ${cfg.atendentePct}%, ${faixas.length} faixa(s), meta por ${cfg.escopoMeta}` }] } } };
}

// ---------------- Cálculo ----------------
export interface FiltroComissao { de: string; ate: string; unidade?: string }
export interface LinhaComissao {
  funcionarioId: string; cargo: string; tipo: "percentual" | "fixo" | "sem_regra";
  vendas: number; comercialCents: number;
  /** Atendente: dinheiro confirmado no período das vendas que negociou. */
  recebidoCents: number; baseMetaCents: number; pctAplicado: number | null; proximaFaixa?: { metaCents: number; pct: number; faltaCents: number };
  /** Instrutor: pacotes e aulas vendidos que contam. */
  pacotes: number; aulas: number;
  comissaoCents: number;
  /** Só instrutor: quanto dessa comissão já pode ser paga (venda quitada). */
  liberadaCents?: number;
}

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const dentro = (d: string, f: FiltroComissao) => d.slice(0, 10) >= f.de && d.slice(0, 10) <= f.ate;
const ENTRADA = new Set(["recebimento", "outra_entrada"]);

/**
 * Dinheiro confirmado no período que vale para comissão e prêmio, de cada recebível. Regras da empresa:
 * • taxas oficiais (Detran) ficam de fora: de cada recebimento conta só a parte comercial da compra;
 * • reembolso (estorno) só desconta quando é feito no MESMO MÊS do recebimento; passado o mês, a comissão não volta;
 * • acréscimo de cartão não conta.
 * Os valores saem sem arredondar: arredonde só a soma.
 */
export function recebidoComissionavel(s: State, vale: (data: string) => boolean, categorias: ReadonlySet<string> = ENTRADA) {
  const porRecebivel = new Map<string, number>();
  const porId = new Map(s.fin.movimentos.map((m) => [m.id, m]));
  const parte = new Map(s.fin.recebiveis.map((r) => {
    const v = s.vendas.find((x) => x.id === r.vendaId);
    const total = v ? v.comercialCents + v.taxasCents : 0;
    return [r.id, !v || cobrancaExtra(r) || total <= 0 ? 1 : v.comercialCents / total];
  }));
  for (const m of s.fin.movimentos) {
    if (!m.recebivelId || !m.confirmado || m.rejeitado || !vale(m.data)) continue;
    if (!categorias.has(m.categoria)) continue; // o estorno guarda a categoria do original: acréscimo estornado não desconta comissão
    const original = m.estornoDe ? porId.get(m.estornoDe) : undefined;
    if (m.tipo === "estorno" && original && original.data.slice(0, 7) !== m.data.slice(0, 7)) continue;
    porRecebivel.set(m.recebivelId, (porRecebivel.get(m.recebivelId) ?? 0) + (m.tipo === "estorno" ? -1 : 1) * m.valorCents * (parte.get(m.recebivelId) ?? 1));
  }
  return porRecebivel;
}

const pagoAVista = (v: Venda) => {
  const p = v.pagamento; if (!p) return false;
  const total = v.comercialCents + v.taxasCents;
  if (p.entradaCents >= total) return true;
  return !!p.linhas?.length && p.linhas.every((l) => l.parcelas <= 1 && l.vencimento <= v.criadaEm.slice(0, 10));
};
const quitada = (s: State, v: Venda) => { const r = s.fin.recebiveis.filter((x) => x.vendaId === v.id && !x.cancelado && !x.substituidoPor && !cobrancaExtra(x)); return r.length > 0 && r.every((x) => abertoRecebivel(x) === 0); };

export function calcularComissoes(s: State, f: FiltroComissao): LinhaComissao[] {
  const cfg = configComissao(s);
  const faixas = [...cfg.faixas].sort((a, b) => a.metaCents - b.metaCents);
  const recebido = recebidoComissionavel(s, (d) => dentro(d, f));
  const vendasPer = s.vendas.filter((v) => dentro(v.criadaEm, f) && (!f.unidade || v.unidade === f.unidade));
  const recebidoDe = (negociadorId?: string, unidade?: string, semFiltroDaTela = false) => {
    let t = 0;
    for (const r of s.fin.recebiveis) {
      const v = s.vendas.find((x) => x.id === r.vendaId); if (!v) continue;
      if (!semFiltroDaTela && f.unidade && v.unidade !== f.unidade) continue;
      if (negociadorId && v.negociadorId !== negociadorId) continue;
      if (unidade && v.unidade !== unidade) continue;
      t += recebido.get(r.id) ?? 0;
    }
    return Math.round(t);
  };
  return s.funcionarios.map((fu): LinhaComissao => {
    const minhas = vendasPer.filter((v) => v.negociadorId === fu.id);
    const base = { funcionarioId: fu.id, cargo: fu.cargo, vendas: minhas.length, comercialCents: soma(minhas, (v) => v.comercialCents), recebidoCents: 0, baseMetaCents: 0, pctAplicado: null as number | null, pacotes: 0, aulas: 0, comissaoCents: 0 };
    if (fu.cargo === "atendente") {
      const meu = recebidoDe(fu.id);
      const baseMeta = cfg.escopoMeta === "vendedora" ? recebidoDe(fu.id, undefined, true) : cfg.escopoMeta === "unidade" ? recebidoDe(undefined, fu.unidade, true) : recebidoDe(undefined, undefined, true);
      const faixa = [...faixas].reverse().find((x) => baseMeta >= x.metaCents);
      const pct = faixa?.pct ?? cfg.atendentePct;
      const prox = faixas.find((x) => baseMeta < x.metaCents);
      return { ...base, tipo: "percentual", recebidoCents: meu, baseMetaCents: baseMeta, pctAplicado: pct, comissaoCents: Math.round((Math.max(0, meu) * pct) / 100), ...(prox ? { proximaFaixa: { ...prox, faltaCents: prox.metaCents - baseMeta } } : {}) };
    }
    if (fu.cargo === "instrutor") {
      let pacotes = 0, aulas = 0, comissao = 0, liberada = 0;
      for (const v of minhas) {
        const pacs = soma(v.itens, (li) => (s.catalogo.find((c) => c.id === li.itemId)?.grupo === "pacote" ? li.qtd : 0));
        const aul = soma(v.itens, (li) => { const it = s.catalogo.find((c) => c.id === li.itemId); return soma(it?.creditos?.filter((c) => c.servico === "aula_pratica") ?? [], (c) => c.qtd * li.qtd); });
        const contaPacote = !cfg.pacoteSoAVista || pagoAVista(v);
        const c = (contaPacote ? pacs * cfg.instrutorPorPacoteCents : 0) + aul * cfg.instrutorPorAulaCents;
        pacotes += contaPacote ? pacs : 0; aulas += aul; comissao += c; if (quitada(s, v)) liberada += c;
      }
      return { ...base, tipo: "fixo", pacotes, aulas, comissaoCents: comissao, liberadaCents: liberada };
    }
    return { ...base, tipo: "sem_regra" };
  }).filter((l) => l.vendas > 0 || l.recebidoCents !== 0 || l.comissaoCents !== 0);
}

export const totalComissoes = (l: LinhaComissao[]) => soma(l, (x) => x.comissaoCents);
export const pctDaMeta = (l: LinhaComissao) => (l.proximaFaixa ? percentual(l.baseMetaCents, l.proximaFaixa.metaCents) : null);
