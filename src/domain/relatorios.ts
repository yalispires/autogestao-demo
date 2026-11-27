// Fase 6, bloco 5 — Relatórios financeiros. Cada relatório é uma tabela pura (colunas + linhas + totais + resumo),
// usada igualmente pela tela, pela exportação CSV e pela impressão em PDF. Dinheiro em centavos.
import { demandaPorModalidade } from "./demanda";
import { NOME_COMERCIAL, itemDaLinha } from "./linhas";
import { nomeModalidade } from "./modalidades";
import { nomeDaCategoria } from "./despesas";
import { diasNoPeriodo } from "./indicadores";
import { pagoAte } from "./painel";
import type { FormaPagamento, Movimento, State } from "./types";

export type TipoCelula = "texto" | "brl" | "data" | "num";
export type Celula = string | number | null;
export interface Coluna { id: string; rotulo: string; tipo: TipoCelula }
export interface Relatorio {
  id: RelatorioId | "propostas"; titulo: string; descricao: string;
  /** "Período: 01/11 a 21/11" ou "Posição em 21/11". */
  periodoTexto: string; filtrosTexto: string;
  colunas: Coluna[]; linhas: Celula[][]; totais?: Celula[];
  resumo: { rotulo: string; valor: string }[];
  observacao?: string;
}
export type RelatorioId = "vendas" | "recebimentos" | "despesas" | "a_receber" | "a_pagar" | "inadimplencia" | "saldos" | "repasses" | "aulas_tipo" | "aulas_frota";
export interface CatalogoRelatorio { id: RelatorioId; nome: string; descricao: string; tipo: "periodo" | "posicao" }
export const RELATORIOS: CatalogoRelatorio[] = [
  { id: "vendas", nome: "Vendas", tipo: "periodo", descricao: "Vendas comerciais do período, com as taxas estaduais à parte." },
  { id: "recebimentos", nome: "Recebimentos", tipo: "periodo", descricao: "Dinheiro que entrou (confirmado) por forma de pagamento e conta." },
  { id: "despesas", nome: "Despesas pagas", tipo: "periodo", descricao: "Contas pagas no período por categoria. Repasses ao Detran ficam fora." },
  { id: "a_receber", nome: "Contas a receber", tipo: "posicao", descricao: "Parcelas em aberto na data, a vencer e vencidas." },
  { id: "a_pagar", nome: "Contas a pagar", tipo: "posicao", descricao: "Contas em aberto na data, a vencer e vencidas." },
  { id: "inadimplencia", nome: "Inadimplência por faixa de atraso", tipo: "posicao", descricao: "Quanto cada aluno deve vencido, em faixas de dias de atraso." },
  { id: "saldos", nome: "Saldos das contas", tipo: "posicao", descricao: "Saldo confirmado de cada caixa, cofre e banco. Não é lucro." },
  { id: "repasses", nome: "Taxas a repassar (Detran)", tipo: "periodo", descricao: "Taxas estaduais das vendas do período: pagas e pendentes de repasse." },
  { id: "aulas_tipo", nome: "Aulas vendidas por tipo", tipo: "periodo", descricao: "Aulas vendidas por categoria, câmbio e modalidade (pacote inicial, simultâneo, avulsas...), com o valor e o recebido." },
  { id: "aulas_frota", nome: "Aulas a dar x vagas da frota", tipo: "posicao", descricao: "Créditos por tipo de aula comparados com os horários livres dos próximos 14 dias." },
];
export const FAIXAS_ATRASO: { id: string; rotulo: string; de: number; ate: number }[] = [
  { id: "f1", rotulo: "1 a 15 dias", de: 1, ate: 15 }, { id: "f2", rotulo: "16 a 30 dias", de: 16, ate: 30 }, { id: "f3", rotulo: "31 a 60 dias", de: 31, ate: 60 },
  { id: "f4", rotulo: "61 a 90 dias", de: 61, ate: 90 }, { id: "f5", rotulo: "Mais de 90 dias", de: 91, ate: Infinity },
];

export interface FiltroRelatorio { de: string; ate: string; unidade?: string; unidadeNome?: string }

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const dma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dentro = (d: string, f: { de: string; ate: string }) => d.slice(0, 10) >= f.de && d.slice(0, 10) <= f.ate;
const nomeAluno = (s: State, id?: string) => s.alunos.find((a) => a.id === id)?.nome ?? "—";
const nomeFunc = (s: State, id?: string) => s.funcionarios.find((f) => f.id === id)?.nome ?? "—";
const nomeConta = (s: State, id?: string) => s.fin.contas.find((c) => c.id === id)?.nome ?? "—";
const grupo = (categoria: string) => categoria === "repasse_detran" ? "repasse" : categoria === "recebimento" || categoria === "outra_entrada" || categoria === "acrescimo_cartao" ? "entrada" : "saida";
const NOME_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };
const unidadeCurta = (u: string) => u.replace("Unidade ", "");
const textoPeriodo = (f: FiltroRelatorio, posicao: boolean) => posicao ? `Posição em ${dma(f.ate)}` : f.de === f.ate ? `Dia ${dma(f.de)}` : `Período de ${dma(f.de)} a ${dma(f.ate)}`;
const textoFiltros = (f: FiltroRelatorio) => `Unidade: ${f.unidade ? (f.unidadeNome ?? unidadeCurta(f.unidade)) : "empresa toda"}`;
const base = (id: RelatorioId, f: FiltroRelatorio) => {
  const c = RELATORIOS.find((x) => x.id === id)!;
  return { id, titulo: c.nome, descricao: c.descricao, periodoTexto: textoPeriodo(f, c.tipo === "posicao"), filtrosTexto: textoFiltros(f) };
};
const un = (f: FiltroRelatorio, u: string) => !f.unidade || u === f.unidade;
const col = (id: string, rotulo: string, tipo: TipoCelula = "texto"): Coluna => ({ id, rotulo, tipo });

// ---------------- Período ----------------
function relVendas(s: State, f: FiltroRelatorio): Relatorio {
  const l = s.vendas.filter((v) => dentro(v.criadaEm, f) && un(f, v.unidade)).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
  const com = soma(l, (v) => v.comercialCents), tax = soma(l, (v) => v.taxasCents);
  return {
    ...base("vendas", f),
    colunas: [col("data", "Data", "data"), col("id", "Venda"), col("aluno", "Aluno"), col("tipo", "Tipo"), col("un", "Unidade"), col("neg", "Negociador"), col("com", "Comercial", "brl"), col("tax", "Taxas", "brl"), col("tot", "Total", "brl")],
    linhas: l.map((v) => [v.criadaEm.slice(0, 10), v.id, nomeAluno(s, v.alunoId), v.tipo === "matricula_completa" ? "Matrícula completa" : "Venda rápida", unidadeCurta(v.unidade), nomeFunc(s, v.negociadorId), v.comercialCents, v.taxasCents, v.comercialCents + v.taxasCents]),
    totais: ["Total", null, null, null, null, null, com, tax, com + tax],
    resumo: [{ rotulo: "Vendas", valor: String(l.length) }, { rotulo: "Comercial (com desconto)", valor: brl(com) }, { rotulo: "Taxas estaduais", valor: brl(tax) }, { rotulo: "Matrículas completas", valor: String(l.filter((v) => v.tipo === "matricula_completa").length) }],
    observacao: "O valor comercial é o que conta como venda. As taxas estaduais são repasse (dinheiro de terceiros).",
  };
}
const entradaLiquida = (m: Movimento) => (m.contaDestinoId ? 1 : -1) * m.valorCents;
function relRecebimentos(s: State, f: FiltroRelatorio): Relatorio {
  const l = s.fin.movimentos.filter((m) => m.confirmado && m.tipo !== "transferencia" && grupo(m.categoria) === "entrada" && dentro(m.data, f) && un(f, m.unidade)).sort((a, b) => a.data.localeCompare(b.data));
  const total = soma(l, entradaLiquida);
  const porForma = new Map<string, number>();
  for (const m of l) { const k = m.meio ? NOME_FORMA[m.meio] : "Outras"; porForma.set(k, (porForma.get(k) ?? 0) + entradaLiquida(m)); }
  return {
    ...base("recebimentos", f),
    colunas: [col("data", "Data", "data"), col("aluno", "Aluno"), col("desc", "Descrição"), col("forma", "Forma"), col("conta", "Conta"), col("un", "Unidade"), col("valor", "Valor", "brl")],
    linhas: l.map((m) => { const r = s.fin.recebiveis.find((x) => x.id === m.recebivelId); return [m.data, r ? nomeAluno(s, r.alunoId) : "—", m.descricao + (m.tipo === "estorno" ? " (estorno)" : ""), m.meio ? NOME_FORMA[m.meio] : "—", nomeConta(s, m.contaDestinoId ?? m.contaOrigemId), unidadeCurta(m.unidade), entradaLiquida(m)]; }),
    totais: ["Total", null, null, null, null, null, total],
    resumo: [{ rotulo: "Total recebido", valor: brl(total) }, { rotulo: "Lançamentos", valor: String(l.length) }, ...[...porForma].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ rotulo: k, valor: brl(v) }))],
    observacao: "Só valores confirmados. Pix e cartão aguardando confirmação, e transferências entre contas, ficam fora.",
  };
}
function relDespesas(s: State, f: FiltroRelatorio): Relatorio {
  const sinal = (m: Movimento) => (m.contaOrigemId ? 1 : -1) * m.valorCents;
  const l = s.fin.movimentos.filter((m) => m.confirmado && m.tipo !== "transferencia" && grupo(m.categoria) === "saida" && dentro(m.data, f) && un(f, m.unidade)).sort((a, b) => a.data.localeCompare(b.data));
  const catDe = (m: Movimento) => (m.contaPagarId ? s.fin.contasPagar.find((c) => c.id === m.contaPagarId)?.categoria : undefined) ?? m.categoria;
  const total = soma(l, sinal);
  const porCat = new Map<string, number>();
  for (const m of l) porCat.set(catDe(m), (porCat.get(catDe(m)) ?? 0) + sinal(m));
  return {
    ...base("despesas", f),
    colunas: [col("data", "Data", "data"), col("desc", "Descrição"), col("cat", "Categoria"), col("conta", "Conta"), col("un", "Unidade"), col("valor", "Valor", "brl")],
    linhas: l.map((m) => [m.data, m.descricao + (m.tipo === "estorno" ? " (estorno)" : ""), nomeDaCategoria(s, catDe(m)), nomeConta(s, m.contaOrigemId ?? m.contaDestinoId), unidadeCurta(m.unidade), sinal(m)]),
    totais: ["Total", null, null, null, null, total],
    resumo: [{ rotulo: "Total pago", valor: brl(total) }, { rotulo: "Lançamentos", valor: String(l.length) }, ...[...porCat].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ rotulo: nomeDaCategoria(s, k), valor: brl(v) }))],
    observacao: "Pela data do pagamento (caixa). Repasses ao Detran e transferências entre contas não são despesa.",
  };
}
function relRepasses(s: State, f: FiltroRelatorio): Relatorio {
  const vendaDe = (id: string) => s.vendas.find((v) => v.id === id);
  const l = s.fin.repasses.filter((r) => { const v = vendaDe(r.vendaId); return v && dentro(v.criadaEm, f) && un(f, r.unidade); });
  const dataPag = (id: string) => s.fin.movimentos.find((m) => m.repasseId === id && m.confirmado && m.tipo === "saida")?.data ?? null;
  const pend = soma(l.filter((r) => !r.pago), (r) => r.valorCents), pago = soma(l.filter((r) => r.pago), (r) => r.valorCents);
  return {
    ...base("repasses", f),
    colunas: [col("venda", "Venda"), col("data", "Data da venda", "data"), col("aluno", "Aluno"), col("un", "Unidade"), col("sit", "Situação"), col("pagoem", "Repassado em", "data"), col("valor", "Valor", "brl")],
    linhas: l.map((r) => [r.vendaId, vendaDe(r.vendaId)!.criadaEm.slice(0, 10), nomeAluno(s, vendaDe(r.vendaId)!.alunoId), unidadeCurta(r.unidade), r.pago ? "Repassado" : "Pendente", r.pago ? dataPag(r.id) : null, r.valorCents]),
    totais: ["Total", null, null, null, null, null, pend + pago],
    resumo: [{ rotulo: "Gerado no período", valor: brl(pend + pago) }, { rotulo: "Já repassado", valor: brl(pago) }, { rotulo: "Pendente", valor: brl(pend) }],
    observacao: "Taxas das vendas feitas no período. São dinheiro de terceiros: não entram em vendas nem em despesas.",
  };
}

// ---------------- Posição ----------------
function relAReceber(s: State, f: FiltroRelatorio): Relatorio {
  const l = s.fin.recebiveis.filter((r) => !r.cancelado && !r.substituidoPor && un(f, r.unidade))
    .map((r) => { const pago = Math.min(r.valorCents, pagoAte(s, r, f.ate)); return { r, pago, aberto: r.valorCents - pago }; })
    .filter((x) => x.aberto > 0).sort((a, b) => a.r.vencimento.localeCompare(b.r.vencimento));
  const dias = (v: string) => diasNoPeriodo(v, f.ate) - 1;
  const venc = soma(l.filter((x) => x.r.vencimento < f.ate), (x) => x.aberto), aberto = soma(l, (x) => x.aberto);
  return {
    ...base("a_receber", f),
    colunas: [col("aluno", "Aluno"), col("desc", "Parcela"), col("un", "Unidade"), col("venc", "Vencimento", "data"), col("sit", "Situação"), col("valor", "Valor", "brl"), col("pago", "Pago", "brl"), col("aberto", "Em aberto", "brl")],
    linhas: l.map(({ r, pago, aberto: a }) => [nomeAluno(s, r.alunoId), r.descricao, unidadeCurta(r.unidade), r.vencimento, r.vencimento < f.ate ? `Vencida há ${dias(r.vencimento)} dia(s)` : "A vencer", r.valorCents, pago, a]),
    totais: ["Total", null, null, null, null, soma(l, (x) => x.r.valorCents), soma(l, (x) => x.pago), aberto],
    resumo: [{ rotulo: "Total em aberto", valor: brl(aberto) }, { rotulo: "A vencer", valor: brl(aberto - venc) }, { rotulo: "Vencido", valor: brl(venc) }, { rotulo: "Parcelas", valor: String(l.length) }],
    observacao: "Valor a receber não é caixa. Parcelas renegociadas ou canceladas ficam fora.",
  };
}
function relAPagar(s: State, f: FiltroRelatorio): Relatorio {
  const pagoAtePagar = (id: string) => soma(s.fin.movimentos.filter((m) => m.contaPagarId === id && m.confirmado && m.data <= f.ate), (m) => (m.contaOrigemId ? 1 : -1) * m.valorCents);
  const l = s.fin.contasPagar.filter((c) => !c.cancelada && un(f, c.unidade)).map((c) => { const pago = Math.min(c.valorCents, pagoAtePagar(c.id)); return { c, pago, aberto: c.valorCents - pago }; })
    .filter((x) => x.aberto > 0).sort((a, b) => a.c.vencimento.localeCompare(b.c.vencimento));
  const venc = soma(l.filter((x) => x.c.vencimento < f.ate), (x) => x.aberto), aberto = soma(l, (x) => x.aberto);
  return {
    ...base("a_pagar", f),
    colunas: [col("forn", "Fornecedor"), col("desc", "Descrição"), col("cat", "Categoria"), col("un", "Unidade"), col("venc", "Vencimento", "data"), col("sit", "Situação"), col("valor", "Valor", "brl"), col("aberto", "Em aberto", "brl")],
    linhas: l.map(({ c, aberto: a }) => [c.fornecedor, c.descricao, nomeDaCategoria(s, c.categoria), unidadeCurta(c.unidade), c.vencimento, c.vencimento < f.ate ? `Vencida há ${diasNoPeriodo(c.vencimento, f.ate) - 1} dia(s)` : "A vencer", c.valorCents, a]),
    totais: ["Total", null, null, null, null, null, soma(l, (x) => x.c.valorCents), aberto],
    resumo: [{ rotulo: "Total em aberto", valor: brl(aberto) }, { rotulo: "A vencer", valor: brl(aberto - venc) }, { rotulo: "Vencido", valor: brl(venc) }, { rotulo: "Contas", valor: String(l.length) }],
  };
}
function relInadimplencia(s: State, f: FiltroRelatorio): Relatorio {
  const vencidas = s.fin.recebiveis.filter((r) => !r.cancelado && !r.substituidoPor && r.vencimento < f.ate && un(f, r.unidade))
    .map((r) => ({ r, aberto: r.valorCents - Math.min(r.valorCents, pagoAte(s, r, f.ate)), dias: diasNoPeriodo(r.vencimento, f.ate) - 1 })).filter((x) => x.aberto > 0);
  const porAluno = new Map<string, typeof vencidas>();
  for (const x of vencidas) porAluno.set(x.r.alunoId, [...(porAluno.get(x.r.alunoId) ?? []), x]);
  const faixaDe = (d: number) => FAIXAS_ATRASO.findIndex((x) => d >= x.de && d <= x.ate);
  const linhas = [...porAluno].map(([alunoId, xs]) => {
    const v = FAIXAS_ATRASO.map((_, i) => soma(xs.filter((x) => faixaDe(x.dias) === i), (x) => x.aberto));
    return { alunoId, xs, v, total: soma(v, (n) => n), maisAntiga: Math.max(...xs.map((x) => x.dias)) };
  }).sort((a, b) => b.total - a.total);
  const totFaixa = FAIXAS_ATRASO.map((_, i) => soma(linhas, (x) => x.v[i]));
  const total = soma(totFaixa, (n) => n);
  return {
    ...base("inadimplencia", f),
    colunas: [col("aluno", "Aluno"), col("un", "Unidade"), col("parc", "Parcelas", "num"), col("dias", "Mais antiga (dias)", "num"), ...FAIXAS_ATRASO.map((x) => col(x.id, x.rotulo, "brl")), col("total", "Total vencido", "brl")],
    linhas: linhas.map((x) => [nomeAluno(s, x.alunoId), unidadeCurta(s.alunos.find((a) => a.id === x.alunoId)?.unidade ?? "—"), x.xs.length, x.maisAntiga, ...x.v, x.total]),
    totais: ["Total", null, vencidas.length, null, ...totFaixa, total],
    resumo: [{ rotulo: "Total vencido", valor: brl(total) }, { rotulo: "Alunos em atraso", valor: String(linhas.length) }, ...FAIXAS_ATRASO.map((x, i) => ({ rotulo: x.rotulo, valor: brl(totFaixa[i]) }))],
    observacao: "Sem juros nem multa (a empresa não cobra). O atraso conta a partir do dia seguinte ao vencimento.",
  };
}
function relSaldos(s: State, f: FiltroRelatorio): Relatorio {
  const contas = s.fin.contas.filter((c) => !f.unidade || c.unidade === f.unidade);
  const saldo = (id: string, ini: number) => s.fin.movimentos.reduce((a, m) => !m.confirmado || m.data > f.ate ? a : a + (m.contaDestinoId === id ? m.valorCents : 0) - (m.contaOrigemId === id ? m.valorCents : 0), ini);
  const tipos: Record<string, string> = { caixa: "Caixa físico", cofre: "Cofre", banco: "Conta bancária", pix: "Recebimento Pix", cartao: "Liquidação de cartão" };
  const l = contas.map((c) => ({ c, v: saldo(c.id, c.saldoInicialCents) }));
  const total = soma(l, (x) => x.v);
  const aguardando = soma(s.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada" && m.data <= f.ate && un(f, m.unidade)), (m) => m.valorCents);
  return {
    ...base("saldos", f),
    colunas: [col("conta", "Conta"), col("tipo", "Tipo"), col("un", "Unidade"), col("sit", "Situação"), col("saldo", "Saldo", "brl")],
    linhas: l.map(({ c, v }) => [c.nome, tipos[c.tipo] ?? c.tipo, c.unidade ? unidadeCurta(c.unidade) : "Empresa", c.ativa === false ? "Inativa" : "Ativa", v]),
    totais: ["Total", null, null, null, total],
    resumo: [{ rotulo: "Saldo total confirmado", valor: brl(total) }, { rotulo: "Aguardando confirmação (fora do saldo)", valor: brl(aguardando) }],
    observacao: "Saldo não é lucro. Valores aguardando confirmação não entram. Com filtro de unidade, só aparecem as contas ligadas a ela.",
  };
}

// ---------------- Aulas por tipo ----------------
function relAulasPorTipo(s: State, f: FiltroRelatorio): Relatorio {
  const grupos = new Map<string, { tipo: string; comercial: string; aulas: number; vendas: Set<string>; valor: number; recebido: number }>();
  for (const v of s.vendas.filter((x) => dentro(x.criadaEm, f) && un(f, x.unidade))) {
    const bruto = v.comercialCents + v.descontoCents, total = v.comercialCents + v.taxasCents;
    const pago = soma(s.fin.recebiveis.filter((r) => r.vendaId === v.id && !r.extra), (r) => r.pagoCents);
    for (const l of v.itens) {
      const it = itemDaLinha(s, l);
      const aulas = it?.creditos?.filter((c) => c.servico === "aula_pratica") ?? [];
      const todas = soma(aulas, (c) => c.qtd);
      if (!it || todas === 0) continue;
      // o desconto da venda se reparte entre os itens; o valor da linha se divide entre os tipos de aula dela
      const liquido = bruto > 0 ? (it.precoCents * l.qtd * v.comercialCents) / bruto : 0;
      for (const c of aulas) {
        const tipo = nomeModalidade(c.categoria ?? "?", c.cambio);
        const comercial = l.aula ? NOME_COMERCIAL[l.aula.comercial] : it.grupo === "pacote" ? "Pacote cadastrado" : "Aulas avulsas";
        const k = `${tipo}|${comercial}`;
        const g = grupos.get(k) ?? { tipo, comercial, aulas: 0, vendas: new Set<string>(), valor: 0, recebido: 0 };
        const parte = (liquido * c.qtd) / todas;
        g.aulas += c.qtd * l.qtd; g.vendas.add(v.id); g.valor += parte; g.recebido += total > 0 ? (pago * parte) / total : 0;
        grupos.set(k, g);
      }
    }
  }
  const l = [...grupos.values()].sort((a, b) => a.tipo.localeCompare(b.tipo, "pt-BR") || a.comercial.localeCompare(b.comercial, "pt-BR"));
  const aulas = soma(l, (x) => x.aulas), valor = soma(l, (x) => Math.round(x.valor)), rec = soma(l, (x) => Math.round(x.recebido));
  const conv = (s.fin.conversoes ?? []).filter((c) => dentro(c.em, f));
  return {
    ...base("aulas_tipo", f),
    colunas: [col("tipo", "Tipo de aula"), col("com", "Modalidade"), col("aulas", "Aulas", "num"), col("vendas", "Vendas", "num"), col("valor", "Valor vendido", "brl"), col("rec", "Recebido relacionado", "brl")],
    linhas: l.map((x) => [x.tipo, x.comercial, x.aulas, x.vendas.size, Math.round(x.valor), Math.round(x.recebido)]),
    totais: ["Total", null, aulas, null, valor, rec],
    resumo: [{ rotulo: "Aulas vendidas", valor: String(aulas) }, { rotulo: "Valor das aulas", valor: brl(valor) }, { rotulo: "Recebido relacionado", valor: brl(rec) }, { rotulo: "Conversões no período", valor: `${conv.length} (${soma(conv, (c) => c.quantidade)} aulas)` }],
    observacao: "Valor e recebido de cada tipo são rateados pelo valor líquido do item. Pacote cadastrado com exames inclui os exames no valor.",
  };
}
function relAulasFrota(s: State, f: FiltroRelatorio): Relatorio {
  const l = demandaPorModalidade(s, { hoje: f.ate, unidade: f.unidade || undefined });
  const faltam = l.filter((x) => x.falta);
  return {
    ...base("aulas_frota", f),
    colunas: [col("tipo", "Tipo de aula"), col("ct", "Contratadas", "num"), col("lib", "Liberadas", "num"), col("res", "Reservadas", "num"), col("uso", "Utilizadas", "num"), col("disp", "Disponíveis para marcar", "num"), col("conv", "Convertidas", "num"), col("vei", "Veículos", "num"), col("vagas", "Vagas em 14 dias", "num"), col("sit", "Situação")],
    linhas: l.map((x) => [x.nome, x.contratadas, x.liberadas, x.reservadas, x.utilizadas, x.disponiveis, x.convertidas, x.veiculos, x.vagas, x.falta ? (x.veiculos === 0 ? "Sem veículo deste tipo" : "Faltam horários") : "Cabe na frota"]),
    resumo: [{ rotulo: "Aulas disponíveis para marcar", valor: String(soma(l, (x) => x.disponiveis)) }, { rotulo: "Tipos com falta de horário", valor: faltam.length ? faltam.map((x) => x.nome).join(", ") : "nenhum" }],
    observacao: "Vagas = horários livres dos veículos nos próximos 14 dias de funcionamento, sem considerar a agenda de cada instrutor. Créditos antigos a conferir ficam fora.",
  };
}

const GERADORES: Record<RelatorioId, (s: State, f: FiltroRelatorio) => Relatorio> = {
  vendas: relVendas, recebimentos: relRecebimentos, despesas: relDespesas, a_receber: relAReceber, a_pagar: relAPagar, inadimplencia: relInadimplencia, saldos: relSaldos, repasses: relRepasses, aulas_tipo: relAulasPorTipo, aulas_frota: relAulasFrota,
};
export function gerarRelatorio(s: State, id: RelatorioId, f: FiltroRelatorio): Relatorio {
  const de = f.de <= f.ate ? f.de : f.ate, ate = f.de <= f.ate ? f.ate : f.de;
  return GERADORES[id](s, { ...f, de, ate });
}

/** Texto de uma célula como aparece na tela e na impressão. */
export function textoCelula(c: Celula, tipo: TipoCelula): string {
  if (c === null || c === undefined || c === "") return "";
  if (tipo === "brl") return brl(Number(c));
  if (tipo === "data") return dma(String(c));
  return String(c);
}
