// Dashboards por perfil (gestor, gerente, atendente). Nada aqui recalcula regra de negócio: tudo parte das funções que
// o sistema já tem (painel, fluxo, comercial, conferência, pendências). Este arquivo só junta, filtra por unidade e organiza.
import { addDays } from "../lib/money";
import { diaSemana } from "../lib/tempo";
import { horariosDaGrade } from "./agenda";
import { nomeUnidade, unidadesLista } from "./cadastro";
import { envelopesPendentes, situacaoDoEnvelope, diasComMovimento } from "./conferencia";
import { abertoRecebivel } from "./finance";
import { localizacaoVeiculo } from "./frota";
import { percentual, type Periodo } from "./indicadores";
import { calcularPainel, diasAbertos, type ResultadoIndicador } from "./painel";
import { baldes, granularidade, type Granularidade } from "./painelGraficos";
import { todasPendencias, type Pendencia } from "./pendencias";
import type { Resultado, State } from "./types";

const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
const dentro = (d: string, de: string, ate: string) => d.slice(0, 10) >= de && d.slice(0, 10) <= ate;
const GRUPO_ENTRADA = new Set(["recebimento", "outra_entrada", "acrescimo_cartao"]);
const grupoMov = (c: string) => (c === "repasse_detran" ? "repasse" : GRUPO_ENTRADA.has(c) ? "entrada" : "saida");

// ---------------- Evolução financeira (recebimentos × despesas pagas) ----------------
export interface PontoFinanceiro { rotulo: string; rotuloLongo: string; recebimentos: number; despesas: number }
export interface SerieFinanceira { gran: Granularidade; pontos: PontoFinanceiro[]; recebimentos: number; despesas: number }
/** Mesma regra dos cartões do painel: só movimento confirmado, sem transferência nem repasse ao Detran. O total bate com os cartões. */
export function serieFinanceira(s: State, p: { de: string; ate: string }, unidade?: string): SerieFinanceira {
  const gran = granularidade(p.de, p.ate);
  const movs = s.fin.movimentos.filter((m) => m.confirmado && m.tipo !== "transferencia" && (!unidade || m.unidade === unidade));
  const pontos = baldes(p.de, p.ate, gran).map((b) => {
    const l = movs.filter((m) => dentro(m.data, b.de, b.ate));
    return {
      rotulo: b.rotulo, rotuloLongo: b.rotuloLongo,
      recebimentos: soma(l.filter((m) => grupoMov(m.categoria) === "entrada"), (m) => (m.contaDestinoId ? 1 : -1) * m.valorCents),
      despesas: soma(l.filter((m) => grupoMov(m.categoria) === "saida"), (m) => (m.contaOrigemId ? 1 : -1) * m.valorCents),
    };
  });
  return { gran, pontos, recebimentos: soma(pontos, (x) => x.recebimentos), despesas: soma(pontos, (x) => x.despesas) };
}

// ---------------- Proporções dos anéis ----------------
export interface Proporcoes {
  /** Das parcelas que venceram no período (até hoje), quanto já foi pago. */
  parcelasPagasPct: number | null;
  /** Do que está em aberto a receber, quanto já venceu. */
  vencidoPct: number | null;
  /** Do que entrou no período, quanto saiu em despesas. */
  despesasSobreEntradasPct: number | null;
}
/** Só proporções com numerador e denominador reais; sem base devolve null (a tela não desenha o anel). */
export function proporcoesFinanceiras(s: State, p: { de: string; ate: string }, hoje: string, unidade?: string): Proporcoes {
  const validos = s.fin.recebiveis.filter((x) => !x.cancelado && !x.substituidoPor && (!unidade || x.unidade === unidade));
  const doPeriodo = validos.filter((x) => dentro(x.vencimento, p.de, p.ate < hoje ? p.ate : hoje));
  const abertos = validos.filter((x) => abertoRecebivel(x) > 0);
  const serie = serieFinanceira(s, p, unidade);
  return {
    parcelasPagasPct: percentual(soma(doPeriodo, (x) => Math.min(x.pagoCents, x.valorCents)), soma(doPeriodo, (x) => x.valorCents)),
    vencidoPct: percentual(soma(abertos.filter((x) => x.vencimento < hoje), abertoRecebivel), soma(abertos, abertoRecebivel)),
    despesasSobreEntradasPct: serie.recebimentos > 0 ? percentual(Math.max(0, serie.despesas), serie.recebimentos) : null,
  };
}

// ---------------- Comparativo entre unidades ----------------
export type MetricaUnidade = "vendas" | "recebimentos" | "matriculas" | "inadimplencia" | "despesas" | "aprovacao" | "ocupacao" | "conversao" | "ticket";
export const METRICAS_UNIDADE: { id: MetricaUnidade; nome: string; medida: "brl" | "qtd" | "pct"; maiorMelhor: boolean | null }[] = [
  { id: "vendas", nome: "Vendas", medida: "brl", maiorMelhor: true }, { id: "recebimentos", nome: "Recebimentos", medida: "brl", maiorMelhor: true },
  { id: "matriculas", nome: "Matrículas", medida: "qtd", maiorMelhor: true }, { id: "inadimplencia", nome: "Inadimplência", medida: "pct", maiorMelhor: false },
  { id: "despesas", nome: "Despesas", medida: "brl", maiorMelhor: null }, { id: "aprovacao", nome: "Aprovação prática (1ª vez)", medida: "pct", maiorMelhor: true },
  { id: "ocupacao", nome: "Ocupação da frota", medida: "pct", maiorMelhor: true }, { id: "conversao", nome: "Conversão comercial", medida: "pct", maiorMelhor: true },
  { id: "ticket", nome: "Ticket médio", medida: "brl", maiorMelhor: true },
];
export interface LinhaUnidade { unidade: string; nome: string; valores: Record<MetricaUnidade, number | null> }
const valorDe = (r: ResultadoIndicador[], id: string) => { const x = r.find((i) => i.def.id === id)?.valor; return x && x.tipo === "ok" ? x.valor : null; };
/**
 * Cada unidade com os seus números. Percentuais saem de numerador e denominador da própria unidade
 * (nunca média de percentuais). Sem dados suficientes, o valor é null (a tela mostra "sem dados", não 0).
 */
export function comparativoUnidades(s: State, per: Periodo, hoje: string, unidades?: string[]): LinhaUnidade[] {
  return unidadesLista(s).filter((u) => !unidades || unidades.includes(u.id)).map((u) => {
    const r = calcularPainel(s, per, { hoje, unidade: u.id });
    const vendas = s.vendas.filter((v) => dentro(v.criadaEm, per.de, per.ate) && v.unidade === u.id);
    const abertos = s.fin.recebiveis.filter((x) => !x.cancelado && !x.substituidoPor && x.unidade === u.id && abertoRecebivel(x) > 0);
    const total = soma(abertos, abertoRecebivel), vencido = soma(abertos.filter((x) => x.vencimento < hoje), abertoRecebivel);
    return { unidade: u.id, nome: u.label, valores: {
      vendas: valorDe(r, "vendas"), recebimentos: valorDe(r, "recebimentos"), matriculas: valorDe(r, "matriculas"), despesas: valorDe(r, "despesas_pagas"),
      inadimplencia: percentual(vencido, total), aprovacao: valorDe(r, "aprov_pratica"), ocupacao: valorDe(r, "ocupacao_frota"), conversao: valorDe(r, "conversao"),
      ticket: vendas.length ? Math.round(soma(vendas, (v) => v.comercialCents) / vendas.length) : null,
    } };
  });
}

// ---------------- Meta comercial ----------------
export interface ProgressoMeta {
  metaCents: number; vendidoCents: number; pct: number; restanteCents: number;
  diasUteisRestantes: number; diasUteisPassados: number; diasUteisTotal: number;
  /** Quanto precisa vender por dia útil restante para fechar a meta. */
  ritmoNecessarioCents: number | null;
  /** Projeção pelo ritmo atual; só com 5 ou mais dias úteis já passados (antes disso não há base). */
  projecaoCents: number | null;
  mes: string;
}
const diasUteisEntre = (s: State, de: string, ate: string) => { const abertos = diasAbertos(s); let n = 0; for (let d = de; d <= ate; d = addDays(d, 1)) if (abertos.includes(diaSemana(d))) n++; return n; };
export const metaDoEscopo = (s: State, unidade?: string): number | null => {
  const m = s.config.metasVendas;
  if (!m) return null;
  if (unidade) return m.porUnidade?.[unidade] ?? null;
  return m.empresaCents ?? (m.porUnidade && Object.keys(m.porUnidade).length ? soma(Object.values(m.porUnidade), (v) => v) : null);
};
/** Meta do MÊS de "hoje", seja qual for o período filtrado no resto da tela. Sem meta cadastrada, devolve null. */
export function progressoMeta(s: State, o: { hoje: string; unidade?: string }): ProgressoMeta | null {
  const meta = metaDoEscopo(s, o.unidade);
  if (!meta || meta <= 0) return null;
  const mes = o.hoje.slice(0, 7), ini = `${mes}-01`;
  const fim = addDays(`${new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 1)).toISOString().slice(0, 7)}-01`, -1);
  const vendido = soma(s.vendas.filter((v) => dentro(v.criadaEm, ini, o.hoje) && (!o.unidade || v.unidade === o.unidade)), (v) => v.comercialCents);
  const total = diasUteisEntre(s, ini, fim), passados = diasUteisEntre(s, ini, o.hoje), restantes = diasUteisEntre(s, o.hoje, fim);
  const falta = Math.max(0, meta - vendido);
  return {
    metaCents: meta, vendidoCents: vendido, pct: Math.round((vendido / meta) * 1000) / 10, restanteCents: falta, mes,
    diasUteisRestantes: restantes, diasUteisPassados: passados, diasUteisTotal: total,
    ritmoNecessarioCents: falta > 0 && restantes > 0 ? Math.ceil(falta / restantes) : null,
    projecaoCents: passados >= 5 ? Math.round((vendido / passados) * total) : null,
  };
}
export function definirMetaVendas(s: State, d: { unidade?: string; valorCents: number; usuarioId: string; hoje: string }): Resultado {
  const u = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!u || u.cargo !== "gestor") return { ok: false, erro: "Só o gestor define a meta comercial." };
  if (!Number.isInteger(d.valorCents) || d.valorCents < 0) return { ok: false, erro: "Informe um valor válido (zero remove a meta)." };
  if (d.unidade && !unidadesLista(s).some((x) => x.id === d.unidade)) return { ok: false, erro: "Unidade não encontrada." };
  const atual = s.config.metasVendas ?? {};
  const novo = d.unidade ? { ...atual, porUnidade: { ...(atual.porUnidade ?? {}), [d.unidade]: d.valorCents } } : { ...atual, empresaCents: d.valorCents };
  if (d.unidade && d.valorCents === 0) delete (novo.porUnidade as Record<string, number>)[d.unidade];
  if (!d.unidade && d.valorCents === 0) delete novo.empresaCents;
  return { ok: true, state: { ...s, config: { ...s.config, metasVendas: novo, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `Meta mensal de vendas${d.unidade ? ` (${d.unidade})` : " (empresa)"}: ${(d.valorCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` }] } } };
}

// ---------------- Central de decisões ----------------
export interface Decisao { id: string; tipo: string; titulo: string; detalhe: string; unidade: string; data: string; prioridade: "alta" | "media"; destino: { slug: string; intencao?: string } }
/** Itens que esperam decisão do gestor/gerente, vindos de mecanismos que já existem (pedidos de exceção e envelopes com diferença). */
export function decisoesPendentes(s: State, o: { hoje: string; unidades?: string[] }): Decisao[] {
  const r: Decisao[] = [];
  for (const p of s.pendencias) {
    if (p.status !== "aberta" && p.status !== "em_andamento") continue;
    if (!p.titulo.startsWith("Pedido de exceção")) continue;
    if (o.unidades && !o.unidades.includes(p.unidade)) continue;
    r.push({ id: p.id, tipo: "Exceção de prazo", titulo: p.titulo.replace("Pedido de exceção: ", ""), detalhe: p.descricao ?? "", unidade: p.unidade, data: p.prazo, prioridade: p.prazo < o.hoje ? "alta" : "media", destino: { slug: "pendencias" } });
  }
  for (const c of s.conferencias ?? []) {
    if (c.diferencaCents === 0 && c.recibosFaltando.length === 0) continue;
    if (c.em < addDays(o.hoje, -14)) continue;
    const conta = s.fin.contas.find((x) => x.id === c.contaId);
    if (o.unidades && !(conta?.unidade && o.unidades.includes(conta.unidade))) continue;
    const dono = s.funcionarios.find((f) => f.id === conta?.donoId)?.nome ?? "—";
    r.push({ id: c.id, tipo: "Divergência de caixa", titulo: `Envelope de ${dono}, dia ${c.data.split("-").reverse().join("/")}`, detalhe: `${c.diferencaCents !== 0 ? `diferença de ${(Math.abs(c.diferencaCents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""}${c.recibosFaltando.length ? ` · ${c.recibosFaltando.length} recibo(s) faltando` : ""}${c.observacao ? ` · “${c.observacao}”` : ""}`.replace(/^ · /, ""), unidade: conta?.unidade ?? "Empresa", data: c.data, prioridade: "alta", destino: { slug: "conferencia" } });
  }
  return r.sort((a, b) => a.data.localeCompare(b.data));
}

// ---------------- Supervisão da equipe (gerente) ----------------
export interface LinhaEquipe { funcionarioId: string; nome: string; cargo: string; vendas: number; vendidoCents: number; abertas: number; atrasadas: number; urgentes: number }
/** Quem trabalha na unidade, com vendas atribuídas a quem negociou e tarefas abertas/atrasadas. Não mede presença nem "produtividade". */
export function supervisaoEquipe(s: State, o: { hoje: string; de: string; ate: string; unidade?: string; pendencias?: Pendencia[] }): LinhaEquipe[] {
  const tarefas = o.pendencias ?? todasPendencias(s, o.hoje);
  return s.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor" && (!o.unidade || f.unidade === o.unidade)).map((f) => {
    const v = s.vendas.filter((x) => x.negociadorId === f.id && dentro(x.criadaEm, o.de, o.ate) && (!o.unidade || x.unidade === o.unidade));
    const t = tarefas.filter((p) => p.responsavelId === f.id);
    return { funcionarioId: f.id, nome: f.nome, cargo: f.cargo, vendas: v.length, vendidoCents: soma(v, (x) => x.comercialCents), abertas: t.length, atrasadas: t.filter((p) => p.prazo < o.hoje).length, urgentes: t.filter((p) => p.prioridade === "alta").length };
  });
}

// ---------------- Agenda operacional do dia ----------------
export type EstadoHorario = "livre" | "agendado" | "realizado" | "falta" | "bloqueado" | "deslocamento";
export interface AgendaOperacional {
  data: string; aulas: number; realizadas: number; restantes: number; canceladas: number; faltas: number;
  horariosLivres: number; veiculosAtivos: number;
  mapa: { veiculoId: string; nome: string; horarios: { hora: string; estado: EstadoHorario }[] }[];
  /** Aulas canceladas hoje: o horário que ficou livre. */
  liberados: { aulaId: string; hora: string; veiculo: string; alunoId: string }[];
}
export function agendaOperacional(s: State, o: { data: string; unidade?: string }): AgendaOperacional {
  const aulas = s.agenda.aulas.filter((a) => a.data === o.data && (!o.unidade || s.alunos.find((x) => x.id === a.alunoId)?.unidade === o.unidade));
  const veiculos = s.frota.veiculos.filter((v) => v.ativo && (!o.unidade || nomeUnidade(v.cidadeBase) === o.unidade));
  const aberto = diasAbertos(s).includes(diaSemana(o.data));
  const mapa = veiculos.map((v) => {
    const g = s.frota.grades.find((x) => x.veiculoId === v.id);
    const horas = aberto && g && !g.bloqueada ? horariosDaGrade(s, v.id, "padrao") : [];
    return { veiculoId: v.id, nome: `${v.modelo} ${v.placa}`, horarios: horas.map((hora) => {
      const a = s.agenda.aulas.find((x) => x.veiculoId === v.id && x.data === o.data && x.hora === hora && x.status !== "cancelada");
      const estado: EstadoHorario = a ? (a.status === "realizada" ? "realizado" : a.status === "falta" ? "falta" : "agendado")
        : s.agenda.bloqueios.some((b) => b.veiculoId === v.id && b.data === o.data && b.hora === hora) ? "bloqueado"
        : localizacaoVeiculo(s, v.id, o.data, hora).emTransito ? "deslocamento" : "livre";
      return { hora, estado };
    }) };
  });
  return {
    data: o.data, aulas: aulas.filter((a) => a.status !== "cancelada").length, realizadas: aulas.filter((a) => a.status === "realizada").length,
    restantes: aulas.filter((a) => a.status === "agendada").length, canceladas: aulas.filter((a) => a.status === "cancelada").length, faltas: aulas.filter((a) => a.status === "falta").length,
    horariosLivres: soma(mapa, (m) => m.horarios.filter((h) => h.estado === "livre").length), veiculosAtivos: veiculos.length, mapa,
    liberados: aulas.filter((a) => a.status === "cancelada").map((a) => ({ aulaId: a.id, hora: a.hora, veiculo: veiculos.find((v) => v.id === a.veiculoId)?.placa ?? "—", alunoId: a.alunoId })).sort((a, b) => a.hora.localeCompare(b.hora)),
  };
}

// ---------------- Exames e bancas ----------------
export interface ResumoBancas {
  proximas: { data: string; local: string; tipo: string; categoria: string; alunos: number }[];
  resultadosARegistrar: number; reprovadosAcompanhar: number;
}
export function resumoBancas(s: State, o: { hoje: string; dias?: number; unidade?: string }): ResumoBancas {
  const doAluno = (id: string) => !o.unidade || s.alunos.find((a) => a.id === id)?.unidade === o.unidade;
  const limite = addDays(o.hoje, o.dias ?? 21);
  const futuros = s.agenda.exames.filter((e) => e.status === "marcado" && e.data >= o.hoje && e.data <= limite && doAluno(e.alunoId));
  const grupos = new Map<string, ResumoBancas["proximas"][number]>();
  for (const e of futuros) { const k = `${e.data}|${e.local || e.cidade}|${e.tipo}|${e.categoria ?? ""}`; const x = grupos.get(k) ?? { data: e.data, local: e.local || e.cidade, tipo: e.tipo, categoria: e.categoria ?? "", alunos: 0 }; x.alunos++; grupos.set(k, x); }
  return {
    proximas: [...grupos.values()].sort((a, b) => a.data.localeCompare(b.data) || a.local.localeCompare(b.local)),
    resultadosARegistrar: s.agenda.exames.filter((e) => e.status === "marcado" && e.data < o.hoje && doAluno(e.alunoId)).length,
    reprovadosAcompanhar: s.agenda.exames.filter((e) => e.novaTentativaPendente && doAluno(e.alunoId) && !s.agenda.exames.some((x) => x.alunoId === e.alunoId && x.tipo === e.tipo && x.id !== e.id && x.data > e.data && x.status !== "desmarcado")).length,
  };
}

// ---------------- Controle dos caixas da unidade ----------------
export interface ResumoCaixasUnidade { caixas: number; comMovimentoHoje: number; envelopesPendentes: number; envelopesAtrasados: number; comDiferenca: number }
export function resumoCaixasUnidade(s: State, o: { hoje: string; unidade?: string }): ResumoCaixasUnidade {
  const contas = s.fin.contas.filter((c) => c.tipo === "caixa" && c.ativa !== false && (!o.unidade || c.unidade === o.unidade));
  const pend = envelopesPendentes(s, { hoje: o.hoje, dias: 60, // a mesma janela da tela de conferência
    unidades: o.unidade ? [o.unidade] : undefined });
  return {
    caixas: contas.length, comMovimentoHoje: contas.filter((c) => diasComMovimento(s, c).has(o.hoje)).length, envelopesPendentes: pend.length,
    envelopesAtrasados: pend.filter((p) => !p.emAndamento && p.data < addDays(o.hoje, -2)).length,
    comDiferenca: contas.filter((c) => [...diasComMovimento(s, c)].some((d) => d >= addDays(o.hoje, -14) && situacaoDoEnvelope(s, c, d, o.hoje) === "com_diferenca")).length,
  };
}

// ---------------- Pendências agrupadas por área (central de supervisão) ----------------
export type AreaPend = "Comercial" | "Financeiro" | "Operacional" | "Pedagógico" | "Documentação" | "Aprovação";
const AREA: Record<string, AreaPend> = { lead: "Comercial", orc: "Comercial", cobranca: "Financeiro", confirma: "Financeiro", caixa: "Financeiro", conferencia: "Financeiro", contrato: "Documentação", tox: "Documentação", resultado: "Pedagógico", novatentativa: "Pedagógico" };
export const areaDaPendencia = (p: Pendencia): AreaPend => (p.origem === "manual" ? (p.titulo.startsWith("Pedido de exceção") ? "Aprovação" : "Operacional") : AREA[p.tipo ?? ""] ?? "Operacional");
export function pendenciasPorArea(s: State, o: { hoje: string; unidade?: string; responsavelId?: string }) {
  const l = todasPendencias(s, o.hoje).filter((p) => (!o.unidade || p.unidade === o.unidade) && (!o.responsavelId || p.responsavelId === o.responsavelId));
  const areas: AreaPend[] = ["Comercial", "Financeiro", "Operacional", "Pedagógico", "Documentação", "Aprovação"];
  return areas.map((a) => { const x = l.filter((p) => areaDaPendencia(p) === a); return { area: a, total: x.length, atrasadas: x.filter((p) => p.prazo < o.hoje).length, itens: x }; }).filter((g) => g.total > 0);
}


// ---------------- Atendente: quem precisa agendar aula ----------------
/** Alunos com matrícula ativa que ainda têm aula prática a usar (crédito) e nenhuma aula marcada daqui para frente. */
export function alunosParaAgendar(s: State, o: { hoje: string; unidade?: string }): { alunoId: string; nome: string; creditos: number }[] {
  const ativos = [...new Set(s.matriculas.filter((m) => m.status === "ativa").map((m) => m.alunoId))];
  return ativos.flatMap((id) => {
    const a = s.alunos.find((x) => x.id === id);
    if (!a || (o.unidade && a.unidade !== o.unidade)) return [];
    const creditos = soma(s.fin.creditos.filter((c) => c.alunoId === id && c.servico === "aula_pratica"), (c) => c.contratado - c.utilizado);
    if (creditos <= 0 || s.agenda.aulas.some((x) => x.alunoId === id && x.status === "agendada" && x.data >= o.hoje)) return [];
    return [{ alunoId: id, nome: a.nome, creditos }];
  }).sort((a, b) => a.nome.localeCompare(b.nome));
}
