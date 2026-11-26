// Fase 6, bloco 4 — Painel do gestor: calcula os 12 indicadores do catálogo (indicadores.ts) para um período e unidade,
// compara com o período anterior equivalente e devolve os registros de origem (clique no cartão → lista → ação).
import { addDays } from "../lib/money";
import { NOME_ETAPA as NOME_ETAPA_COMERCIAL, criadaEm, etapaDaOportunidade } from "./propostas";
import { diaSemana } from "../lib/tempo";
import { horariosDaGrade } from "./agenda";
import { nomeUnidade } from "./cadastro";
import { abertoPagar } from "./finance";
import { localizacaoVeiculo } from "./frota";
import { INDICADORES, comValor, comparar, diasNoPeriodo, percentual, periodoAnterior, semDados, type Comparacao, type DefinicaoIndicador, type Periodo, type Valor } from "./indicadores";
import type { Recebivel, State, TipoExame } from "./types";

/** Limites de "aluno sem movimentação" por etapa (decisão 6). */
export const LIMITE_PARADO = { teorica: 15, pratica: 10, aguardando_exame: 20 } as const;
export type EtapaAluno = keyof typeof LIMITE_PARADO;
/** Limites de "aluno parado" da empresa (configuráveis); sem configuração valem os padrões. */
export const limitesParado = (s: State): Record<EtapaAluno, number> => ({ ...LIMITE_PARADO, ...(s.config.limitesParado ?? {}) });
export const NOME_ETAPA: Record<EtapaAluno, string> = { teorica: "Teórica", pratica: "Prática", aguardando_exame: "Aguardando exame" };

/** Um registro que compõe o indicador (aparece ao clicar no cartão). */
export interface RegistroOrigem {
  id: string; titulo: string; detalhe: string; data?: string;
  /** Valor em centavos (dinheiro) ou número simples, conforme o indicador. */
  valor?: number;
  alunoId?: string;
  /** Situação curta para o selo (ex.: "aprovado", "12 dias"). */
  selo?: { texto: string; tom: "ok" | "alta" | "media" | "baixa" | "info" };
}
export interface ResultadoIndicador {
  def: DefinicaoIndicador; valor: Valor; anterior: Valor; comparacao: Comparacao;
  /** Linha extra do cartão (ex.: "R$ 300 já vencidos", "12 de 15 alunos"). */
  nota?: string;
  /** Limitação que vale para este filtro (ex.: unidade não se aplica). */
  aviso?: string;
  registros: RegistroOrigem[];
}

interface Filtro { de: string; ate: string; unidade?: string; hoje: string }
type Calc = { valor: Valor; nota?: string; aviso?: string; registros: RegistroOrigem[] };

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const dentro = (d: string, f: { de: string; ate: string }) => d.slice(0, 10) >= f.de && d.slice(0, 10) <= f.ate;
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const nomeAluno = (s: State, id?: string) => s.alunos.find((a) => a.id === id)?.nome ?? "—";
const unAluno = (s: State, alunoId: string) => s.alunos.find((a) => a.id === alunoId)?.unidade ?? "";
const diasEntre = (de: string, ate: string) => diasNoPeriodo(de, ate) - 1;

// Grupo das movimentações (igual ao fluxo de caixa).
const grupo = (categoria: string) => categoria === "repasse_detran" ? "repasse" : categoria === "recebimento" || categoria === "outra_entrada" || categoria === "acrescimo_cartao" ? "entrada" : "saida";

/** Quanto de uma parcela estava pago (confirmado) até uma data, pelas movimentações. */
export function pagoAte(s: State, r: Recebivel, data: string): number {
  return soma(s.fin.movimentos.filter((m) => m.recebivelId === r.id && m.confirmado && m.data <= data && grupo(m.categoria) === "entrada" && m.categoria !== "acrescimo_cartao"), (m) => (m.contaDestinoId ? 1 : -1) * m.valorCents);
}

// ---------------- Financeiro ----------------
function vendas(s: State, f: Filtro): Calc {
  const l = s.vendas.filter((v) => dentro(v.criadaEm, f) && (!f.unidade || v.unidade === f.unidade));
  return {
    valor: comValor(soma(l, (v) => v.comercialCents)), nota: `${l.length} venda(s); taxas estaduais fora`,
    registros: l.map((v) => ({ id: v.id, titulo: nomeAluno(s, v.alunoId), detalhe: `${v.tipo === "matricula_completa" ? "Matrícula completa" : "Venda rápida"} · ${v.id}`, data: v.criadaEm, valor: v.comercialCents, alunoId: v.alunoId })),
  };
}
function movimentosDo(s: State, f: Filtro, g: "entrada" | "saida") {
  return s.fin.movimentos.filter((m) => m.confirmado && m.tipo !== "transferencia" && grupo(m.categoria) === g && dentro(m.data, f) && (!f.unidade || m.unidade === f.unidade));
}
function recebimentos(s: State, f: Filtro): Calc {
  const l = movimentosDo(s, f, "entrada");
  const pend = s.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada" && dentro(m.data, f) && (!f.unidade || m.unidade === f.unidade));
  return {
    valor: comValor(soma(l, (m) => (m.contaDestinoId ? 1 : -1) * m.valorCents)),
    nota: pend.length ? `+ ${(soma(pend, (m) => m.valorCents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} aguardando confirmação (fora)` : undefined,
    registros: l.map((m) => { const r = s.fin.recebiveis.find((x) => x.id === m.recebivelId); return { id: m.id, titulo: r ? nomeAluno(s, r.alunoId) : m.descricao, detalhe: m.descricao, data: m.data, valor: (m.contaDestinoId ? 1 : -1) * m.valorCents, alunoId: r?.alunoId, ...(m.tipo === "estorno" ? { selo: { texto: "estorno", tom: "alta" as const } } : {}) }; }),
  };
}
function despesas(s: State, f: Filtro): Calc {
  const l = movimentosDo(s, f, "saida");
  return {
    valor: comValor(soma(l, (m) => (m.contaOrigemId ? 1 : -1) * m.valorCents)), nota: "Repasses ao Detran fora",
    registros: l.map((m) => ({ id: m.id, titulo: m.descricao, detalhe: m.categoria, data: m.data, valor: (m.contaOrigemId ? 1 : -1) * m.valorCents })),
  };
}
function saldo(s: State, f: Filtro): Calc {
  const contas = f.unidade ? s.fin.contas.filter((c) => c.unidade === f.unidade) : s.fin.contas;
  const saldoDe = (id: string) => s.fin.movimentos.reduce((a, m) => !m.confirmado || m.data > f.ate ? a : a + (m.contaDestinoId === id ? m.valorCents : 0) - (m.contaOrigemId === id ? m.valorCents : 0), contas.find((c) => c.id === id)!.saldoInicialCents);
  const regs = contas.map((c) => ({ id: c.id, titulo: c.nome, detalhe: c.tipo, valor: saldoDe(c.id) }));
  return {
    valor: comValor(soma(regs, (r) => r.valor)), nota: `Em ${dm(f.ate)}; não é lucro`,
    aviso: f.unidade && contas.length === 0 ? "Esta unidade não tem conta própria: o dinheiro fica nas contas da empresa." : undefined,
    registros: regs,
  };
}
function receberVencido(s: State, f: Filtro): Calc {
  const pend = (rid: string) => soma(s.fin.movimentos.filter((m) => m.recebivelId === rid && !m.confirmado && !m.rejeitado && m.tipo === "entrada" && m.data <= f.ate), (m) => m.valorCents);
  const l = s.fin.recebiveis.filter((r) => !r.cancelado && !r.substituidoPor && r.vencimento < f.ate && (!f.unidade || r.unidade === f.unidade))
    .map((r) => ({ r, aberto: Math.max(0, r.valorCents - pagoAte(s, r, f.ate) - pend(r.id)) })).filter((x) => x.aberto > 0)
    .sort((a, b) => a.r.vencimento.localeCompare(b.r.vencimento));
  const alunos = new Set(l.map((x) => x.r.alunoId)).size;
  return {
    valor: comValor(soma(l, (x) => x.aberto)), nota: `${l.length} parcela(s) de ${alunos} aluno(s)`,
    registros: l.map(({ r, aberto }) => { const d = diasEntre(r.vencimento, f.ate); return { id: r.id, titulo: nomeAluno(s, r.alunoId), detalhe: `${r.descricao} (vencimento)`, data: r.vencimento, valor: aberto, alunoId: r.alunoId, selo: { texto: `${d} dia(s)`, tom: d > 30 ? "alta" as const : "media" as const } }; }),
  };
}
function pagar7d(s: State, f: Filtro): Calc {
  const lim = addDays(f.hoje, 7);
  const l = s.fin.contasPagar.filter((c) => abertoPagar(c) > 0 && c.vencimento <= lim && (!f.unidade || c.unidade === f.unidade)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const venc = l.filter((c) => c.vencimento < f.hoje);
  return {
    valor: comValor(soma(l.filter((c) => c.vencimento >= f.hoje), abertoPagar)),
    nota: venc.length ? `+ ${(soma(venc, abertoPagar) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} já vencidos (${venc.length})` : "Nenhuma conta vencida",
    aviso: "Sempre os próximos 7 dias a partir de hoje (o período escolhido não muda este número).",
    registros: l.map((c) => ({ id: c.id, titulo: `${c.fornecedor} — ${c.descricao}`, detalhe: c.categoria, data: c.vencimento, valor: abertoPagar(c), selo: c.vencimento < f.hoje ? { texto: "vencida", tom: "alta" as const } : { texto: `vence ${dm(c.vencimento)}`, tom: "info" as const } })),
  };
}

// ---------------- Comercial ----------------
function matriculas(s: State, f: Filtro): Calc {
  const l = s.vendas.filter((v) => v.tipo === "matricula_completa" && dentro(v.criadaEm, f) && (!f.unidade || v.unidade === f.unidade));
  const rapidas = s.vendas.filter((v) => v.tipo === "venda_rapida" && dentro(v.criadaEm, f) && (!f.unidade || v.unidade === f.unidade)).length;
  return {
    valor: comValor(l.length), nota: `${rapidas} venda(s) rápida(s) não contam`,
    registros: l.map((v) => { const m = s.matriculas.find((x) => x.id === v.matriculaId); return { id: v.id, titulo: nomeAluno(s, v.alunoId), detalhe: m ? `Categoria ${m.categoria} · ${m.tipoProcesso}` : v.id, data: v.criadaEm, alunoId: v.alunoId }; }),
  };
}
function conversao(s: State, f: Filtro): Calc {
  // mesma conta da Central de Propostas: oportunidades criadas no período (versões e opções não contam de novo)
  const turma = s.leads.filter((l) => dentro(criadaEm(s, l), f) && (!f.unidade || l.unidade === f.unidade)).map((l) => ({ l, etapa: etapaDaOportunidade(s, l) }));
  const conv = turma.filter((x) => x.etapa === "ganha");
  const p = percentual(conv.length, turma.length);
  return {
    valor: p === null ? semDados("Nenhuma oportunidade criada no período") : comValor(p), nota: `${conv.length} de ${turma.length} oportunidade(s) viraram venda`,
    registros: turma.map(({ l, etapa }) => ({ id: l.id, titulo: l.nome, detalhe: `Categoria ${l.categoria} · ${l.origem}`, data: criadaEm(s, l), selo: etapa === "ganha" ? { texto: "virou venda", tom: "ok" as const } : { texto: NOME_ETAPA_COMERCIAL[etapa].toLowerCase(), tom: "baixa" as const } })),
  };
}

// ---------------- Pedagógico ----------------
/** 1ª tentativa de cada aluno: o primeiro exame do tipo com resultado (aprovado/reprovado). Ausência não é tentativa. */
export function primeirasTentativas(s: State, tipo: TipoExame) {
  const porAluno = new Map<string, (typeof s.agenda.exames)[number]>();
  for (const e of [...s.agenda.exames].filter((x) => x.tipo === tipo && (x.status === "aprovado" || x.status === "reprovado")).sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`))) {
    const k = tipo === "pratico" ? `${e.alunoId}|${e.categoria ?? ""}` : e.alunoId;
    if (!porAluno.has(k)) porAluno.set(k, e);
  }
  return [...porAluno.values()];
}
function aprovacao(tipo: "teorico" | "pratico") {
  return (s: State, f: Filtro): Calc => {
    const l = primeirasTentativas(s, tipo).filter((e) => dentro(e.data, f) && (!f.unidade || unAluno(s, e.alunoId) === f.unidade));
    const ok = l.filter((e) => e.status === "aprovado");
    const p = percentual(ok.length, l.length);
    return {
      valor: p === null ? semDados(`Nenhum exame ${tipo === "teorico" ? "teórico" : "prático"} de 1ª tentativa no período`) : comValor(p), nota: `${ok.length} de ${l.length} aluno(s) na 1ª tentativa`,
      registros: l.map((e) => ({ id: e.id, titulo: nomeAluno(s, e.alunoId), detalhe: `${tipo === "teorico" ? "Teórico" : `Prático ${e.categoria ?? ""}`} · ${e.local || e.cidade}`, data: e.data, alunoId: e.alunoId, selo: e.status === "aprovado" ? { texto: "aprovado", tom: "ok" as const } : { texto: "reprovado", tom: "alta" as const } })),
    };
  };
}

/** Etapa do aluno e a última movimentação (aula, exame, pagamento ou a própria matrícula) até a data. */
export function situacaoAluno(s: State, alunoId: string, ate: string): { etapa: EtapaAluno; ultima: string; ultimaTexto: string } {
  const datas: { d: string; t: string }[] = [];
  for (const a of s.agenda.aulas) if (a.alunoId === alunoId && (a.status === "realizada" || a.status === "falta") && a.data <= ate) datas.push({ d: a.data, t: a.status === "realizada" ? "aula" : "falta em aula" });
  for (const e of s.agenda.exames) if (e.alunoId === alunoId && e.status !== "desmarcado" && e.data <= ate) datas.push({ d: e.data, t: `exame ${e.tipo}` });
  const recs = new Set(s.fin.recebiveis.filter((r) => r.alunoId === alunoId).map((r) => r.id));
  for (const m of s.fin.movimentos) if (m.recebivelId && recs.has(m.recebivelId) && m.confirmado && m.data <= ate) datas.push({ d: m.data, t: "pagamento" });
  for (const v of s.vendas) if (v.alunoId === alunoId && v.criadaEm.slice(0, 10) <= ate) datas.push({ d: v.criadaEm.slice(0, 10), t: "matrícula/compra" });
  datas.sort((a, b) => b.d.localeCompare(a.d));
  const teoricoOk = s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === "teorico" && e.status === "aprovado" && e.data <= ate);
  const praticoMarcado = s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === "pratico" && e.status === "marcado" && e.data > ate);
  return { etapa: !teoricoOk ? "teorica" : praticoMarcado ? "aguardando_exame" : "pratica", ultima: datas[0]?.d ?? ate, ultimaTexto: datas[0]?.t ?? "—" };
}
function parados(s: State, f: Filtro): Calc {
  const ativos = [...new Set(s.matriculas.filter((m) => m.status === "ativa").map((m) => m.alunoId))].filter((id) => !f.unidade || unAluno(s, id) === f.unidade);
  const l = ativos.map((id) => ({ id, ...situacaoAluno(s, id, f.ate) })).map((x) => ({ ...x, dias: diasEntre(x.ultima, f.ate) })).filter((x) => x.dias > limitesParado(s)[x.etapa]).sort((a, b) => b.dias - a.dias);
  return {
    valor: comValor(l.length), nota: `de ${ativos.length} aluno(s) com matrícula ativa`,
    aviso: `Situação em ${dm(f.ate)}. Limites: teórica ${limitesParado(s).teorica}, prática ${limitesParado(s).pratica}, aguardando exame ${limitesParado(s).aguardando_exame} dias.`,
    registros: l.map((x) => ({ id: x.id, titulo: nomeAluno(s, x.id), detalhe: `${NOME_ETAPA[x.etapa]} · última: ${x.ultimaTexto} em ${dm(x.ultima)}`, data: x.ultima, alunoId: x.id, selo: { texto: `${x.dias} dias`, tom: x.dias > limitesParado(s)[x.etapa] * 2 ? "alta" as const : "media" as const } })),
  };
}

// ---------------- Operacional ----------------
/** Ocupação da frota: aulas ÷ horários disponíveis. Domingo não conta; bloqueio e viagem não são horário livre. */
/** Dias da semana em que a empresa funciona (0 = domingo). Sem configuração: segunda a sábado, como sempre foi. */
export const diasAbertos = (s: State) => s.config.diasFuncionamento ?? [1, 2, 3, 4, 5, 6];

export function ocupacaoFrota(s: State, f: { de: string; ate: string; unidade?: string }) {
  const abertos = diasAbertos(s);
  const dias = diasNoPeriodo(f.de, f.ate) > 400 ? [] : Array.from({ length: diasNoPeriodo(f.de, f.ate) }, (_, i) => addDays(f.de, i)).filter((d) => abertos.includes(diaSemana(d)));
  return s.frota.veiculos.filter((v) => v.ativo && (!f.unidade || nomeUnidade(v.cidadeBase) === f.unidade)).map((v) => {
    const g = s.frota.grades.find((x) => x.veiculoId === v.id);
    const horas = g && !g.bloqueada ? horariosDaGrade(s, v.id, "padrao") : [];
    let disponivel = 0, indisponivel = 0;
    for (const d of dias) for (const h of horas) {
      if (s.agenda.bloqueios.some((b) => b.veiculoId === v.id && b.data === d && b.hora === h) || localizacaoVeiculo(s, v.id, d, h).emTransito) indisponivel++;
      else disponivel++;
    }
    const aulas = s.agenda.aulas.filter((a) => a.veiculoId === v.id && a.status !== "cancelada" && dentro(a.data, f)).length;
    return { veiculo: v, disponivel, indisponivel, aulas, pct: percentual(aulas, disponivel) };
  });
}
function frota(s: State, f: Filtro): Calc {
  const l = ocupacaoFrota(s, f);
  const disp = soma(l, (x) => x.disponivel), aulas = soma(l, (x) => x.aulas);
  const p = percentual(aulas, disp);
  return {
    valor: p === null ? semDados("Nenhum horário de grade disponível no período") : comValor(p), nota: `${aulas} aula(s) em ${disp} horário(s) disponíveis`,
    registros: [...l].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1)).map((x) => ({ id: x.veiculo.id, titulo: `${x.veiculo.modelo} ${x.veiculo.placa}`, detalhe: `${x.aulas} aula(s) · ${x.disponivel} horário(s) livres de grade${x.indisponivel ? ` · ${x.indisponivel} bloqueado(s)/em viagem` : ""}`, valor: x.pct ?? undefined, selo: x.pct === null ? { texto: "sem grade", tom: "baixa" as const } : { texto: `${String(x.pct).replace(".", ",")}%`, tom: x.pct >= 70 ? "ok" as const : x.pct >= 40 ? "media" as const : "alta" as const } })),
  };
}

const CALCULOS: Record<string, (s: State, f: Filtro) => Calc> = {
  vendas, recebimentos, despesas_pagas: despesas, saldo, receber_vencido: receberVencido, pagar_7d: pagar7d,
  matriculas, conversao, aprov_teorica: aprovacao("teorico"), aprov_pratica: aprovacao("pratico"), parados, ocupacao_frota: frota,
};

/** Calcula os 12 indicadores para o período e a unidade, com a comparação ao período anterior equivalente. */
export function calcularPainel(s: State, p: Periodo, o: { hoje: string; unidade?: string }): ResultadoIndicador[] {
  const ant = periodoAnterior(p);
  return INDICADORES.map((def) => {
    const fn = CALCULOS[def.id];
    const atual = fn(s, { de: p.de, ate: p.ate, unidade: o.unidade, hoje: o.hoje });
    // Janela fixa (contas a pagar 7 dias) não tem período anterior comparável.
    const anterior: Valor = def.usoPeriodo === "fixo" ? semDados("Janela fixa") : fn(s, { de: ant.de, ate: ant.ate, unidade: o.unidade, hoje: o.hoje }).valor;
    const comparacao = def.usoPeriodo === "fixo" ? { ...comparar(atual.valor, anterior, def.sentido), texto: "Janela fixa: de hoje a +7 dias" } : comparar(atual.valor, anterior, def.sentido);
    // Sem dados: o motivo já aparece no cartão; a nota ("0 de 0") não acrescenta nada.
    return { def, valor: atual.valor, anterior, comparacao, nota: atual.valor.tipo === "ok" ? atual.nota : undefined, aviso: atual.aviso, registros: atual.registros };
  });
}

/** Alertas do dia para o gestor, a partir dos indicadores (só o que pede ação). */
export function alertasPainel(r: ResultadoIndicador[]): { id: string; texto: string; tom: "alta" | "media" }[] {
  const by = (id: string) => r.find((x) => x.def.id === id)!;
  const out: { id: string; texto: string; tom: "alta" | "media" }[] = [];
  const venc = by("receber_vencido"); if (venc.valor.tipo === "ok" && venc.valor.valor > 0) out.push({ id: "receber_vencido", texto: `${venc.registros.length} parcela(s) vencida(s) para cobrar`, tom: "alta" });
  const pag = by("pagar_7d"); const pagV = pag.registros.filter((x) => x.selo?.texto === "vencida").length; if (pagV) out.push({ id: "pagar_7d", texto: `${pagV} conta(s) a pagar vencida(s)`, tom: "alta" });
  const par = by("parados"); if (par.valor.tipo === "ok" && par.valor.valor > 0) out.push({ id: "parados", texto: `${par.valor.valor} aluno(s) sem movimentação`, tom: "media" });
  return out;
}
