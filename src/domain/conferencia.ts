// Conferência do envelope do dia. No fim do expediente o gerente/gestor abre o relatório da funcionária e o envelope e confere:
// quanto tem de dinheiro, de cartão (com os comprovantes), de Pix, e se o dinheiro bate com o que foi gasto de despesa
// quando a despesa saiu da gaveta. Quem confere não pode ser a dona do caixa.
import { despesasDoDia, resumoDoCaixa } from "./despesas";
import { addDays } from "../lib/money";
import { temPermissao } from "./permissoes";
import type { ConferenciaEnvelope, Conta, Movimento, NotaDia, Resultado, State } from "./types";

const erro = (e: string): Resultado => ({ ok: false, erro: e });

export interface EsperadoDoEnvelope {
  dinheiroCents: number; cartaoCents: number; pixCents: number;
  /** Dinheiro recebido − despesas pagas da gaveta (o troco de abertura não entra). */
  dinheiroRecebidoCents: number; despesasCents: number;
  despesas: Movimento[]; qtdCartao: number; qtdPix: number;
}

/** O que deveria estar no envelope: é o que o sistema registrou naquele dia para aquele caixa. */
export function esperadoDoEnvelope(s: State, contaId: string, data: string): EsperadoDoEnvelope {
  const r = resumoDoCaixa(s, contaId, data);
  const despesas = despesasDoDia(s, contaId, data);
  const linhas = s.fin.movimentos.filter((m) => m.data === data && m.categoria === "recebimento" && !m.rejeitado && m.tipo === "entrada" && (m.contaDestinoId === contaId || m.usuarioId === s.fin.contas.find((c) => c.id === contaId)?.donoId));
  return {
    dinheiroCents: r.dinheiroCents - r.despesasCents, cartaoCents: r.cartaoCents, pixCents: r.pixCents,
    dinheiroRecebidoCents: r.dinheiroCents, despesasCents: r.despesasCents, despesas,
    qtdCartao: linhas.filter((m) => m.meio === "cartao").length, qtdPix: linhas.filter((m) => m.meio === "pix").length,
  };
}

export const conferenciasDoDia = (s: State, contaId: string, data: string) => (s.conferencias ?? []).filter((c) => c.contaId === contaId && c.data === data);
export const ultimaConferencia = (s: State, contaId: string, data: string) => conferenciasDoDia(s, contaId, data).at(-1);

export function registrarConferencia(s: State, d: { contaId: string; data: string; hoje: string; usuarioId: string; dinheiroCents: number; cartaoCents: number; pixCents: number; recibosConferidos: string[]; observacao?: string; linhas?: { movimentoId: string; texto: string; dataPagamento?: string }[] }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  const u = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!u || !temPermissao(s, u.id, "conferir_envelopes")) return erro("Sem permissão para conferir envelopes (peça ao gestor).");
  if (conta.donoId === u.id) return erro("A conferência deve ser feita por outra pessoa, não pela dona do caixa.");
  if (d.data > d.hoje) return erro("Não dá para conferir um dia que ainda não aconteceu.");
  for (const v of [d.dinheiroCents, d.cartaoCents, d.pixCents]) if (!Number.isInteger(v) || v < 0) return erro("Informe os valores contados (pode ser zero).");
  const esp = esperadoDoEnvelope(s, d.contaId, d.data);
  const comRecibo = esp.despesas.filter((m) => m.comprovante).map((m) => m.id);
  const recibosConferidos = d.recibosConferidos.filter((id) => comRecibo.includes(id));
  const faltando = comRecibo.filter((id) => !recibosConferidos.includes(id));
  const dif = (d.dinheiroCents - esp.dinheiroCents) + (d.cartaoCents - esp.cartaoCents) + (d.pixCents - esp.pixCents);
  const algumaDif = d.dinheiroCents !== esp.dinheiroCents || d.cartaoCents !== esp.cartaoCents || d.pixCents !== esp.pixCents;
  if ((algumaDif || faltando.length > 0) && !d.observacao?.trim()) return erro(faltando.length > 0 && !algumaDif ? "Há recibo que não estava no envelope: explique." : "Há diferença no envelope: explique o motivo.");
  const id = `CF${s.seq + 1}`;
  const c: ConferenciaEnvelope = {
    id, contaId: d.contaId, data: d.data, porId: u.id, em: d.hoje,
    dinheiro: { esperadoCents: esp.dinheiroCents, contadoCents: d.dinheiroCents }, cartao: { esperadoCents: esp.cartaoCents, contadoCents: d.cartaoCents }, pix: { esperadoCents: esp.pixCents, contadoCents: d.pixCents },
    recibosConferidos, recibosFaltando: faltando, diferencaCents: dif, ...(d.observacao?.trim() ? { observacao: d.observacao.trim() } : {}),
    ...(d.linhas?.some((l) => l.texto.trim() || l.dataPagamento) ? { linhas: d.linhas.filter((l) => l.texto.trim() || l.dataPagamento).map((l) => ({ movimentoId: l.movimentoId, texto: l.texto.trim(), ...(l.dataPagamento ? { dataPagamento: l.dataPagamento } : {}) })) } : {}),
  };
  // O gestor abriu os envelopes daquele dia: as sangrias do caixa nesse dia passam a constar como conferidas.
  const fechamentos = s.fin.fechamentos.map((f) => (f.contaId === d.contaId && f.data === d.data && f.sangria && !f.conferidoPorId ? { ...f, conferidoPorId: u.id } : f));
  return { ok: true, state: { ...s, seq: s.seq + 1, conferencias: [...(s.conferencias ?? []), c], fin: { ...s.fin, fechamentos } }, id };
}

// ---------------- Quais envelopes faltam conferir ----------------
const dentroDoCaixa = (m: Movimento, c: Conta) => m.contaDestinoId === c.id || m.contaOrigemId === c.id || (!!c.donoId && m.usuarioId === c.donoId);

/** Dias em que o caixa teve movimento: recebimento, despesa paga da gaveta ou venda feita por quem é dono dele. Dia sem nada não gera envelope. */
export function diasComMovimento(s: State, c: Conta): Set<string> {
  const dias = new Set<string>();
  for (const m of s.fin.movimentos) {
    const recebimento = m.categoria === "recebimento" && (m.tipo === "entrada" || m.tipo === "estorno") && dentroDoCaixa(m, c);
    const despesa = m.tipo === "saida" && m.contaOrigemId === c.id && !m.contaPagarId && !m.repasseId;
    if (recebimento || despesa) dias.add(m.data);
  }
  if (c.donoId) for (const v of s.vendas) if (v.caixaId === c.donoId) dias.add(v.criadaEm.slice(0, 10));
  return dias;
}

export type SituacaoEnvelope = "conferido" | "com_diferenca" | "pendente" | "sem_movimento" | "futuro";
export function situacaoDoEnvelope(s: State, c: Conta, data: string, hoje: string, dias: Set<string> = diasComMovimento(s, c)): SituacaoEnvelope {
  if (data > hoje) return "futuro";
  const conf = ultimaConferencia(s, c.id, data);
  if (conf) return conf.diferencaCents !== 0 || conf.recibosFaltando.length > 0 ? "com_diferenca" : "conferido";
  return dias.has(data) ? "pendente" : "sem_movimento";
}

const caixasDaUnidade = (s: State, unidades?: string[]) => s.fin.contas.filter((c) => c.tipo === "caixa" && (!unidades || (c.unidade && unidades.includes(c.unidade))));

export interface EnvelopePendente { contaId: string; caixaNome: string; donoNome: string; unidade: string; data: string; emAndamento: boolean }
/** Todo envelope que ainda não foi conferido, do mais antigo para o mais novo. "emAndamento" é o dia de hoje. */
export function envelopesPendentes(s: State, o: { hoje: string; dias?: number; unidades?: string[] }): EnvelopePendente[] {
  const de = addDays(o.hoje, -((o.dias ?? 60) - 1));
  const r: EnvelopePendente[] = [];
  for (const c of caixasDaUnidade(s, o.unidades)) {
    const dias = diasComMovimento(s, c);
    for (const d of dias) {
      if (d < de || d > o.hoje) continue;
      if (situacaoDoEnvelope(s, c, d, o.hoje, dias) !== "pendente") continue;
      r.push({ contaId: c.id, caixaNome: c.nome, donoNome: s.funcionarios.find((f) => f.id === c.donoId)?.nome ?? c.nome, unidade: c.unidade ?? "Empresa", data: d, emAndamento: d === o.hoje });
    }
  }
  return r.sort((a, b) => a.data.localeCompare(b.data) || a.donoNome.localeCompare(b.donoNome));
}

export interface QuadroConferencia { caixas: { id: string; nome: string; unidade: string }[]; dias: { data: string; celulas: Record<string, SituacaoEnvelope> }[] }
/** O quadro do mês, como a planilha do gestor: uma coluna por atendente, uma linha por dia. */
export function quadroDoMes(s: State, o: { mes: string; hoje: string; unidades?: string[] }): QuadroConferencia {
  const todas = caixasDaUnidade(s, o.unidades);
  const movs = new Map(todas.map((c) => [c.id, diasComMovimento(s, c)]));
  const caixas = todas.filter((c) => c.ativa !== false || (movs.get(c.id)?.size ?? 0) > 0);
  const [a, m] = o.mes.split("-").map(Number);
  const n = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dias = Array.from({ length: n }, (_, i) => `${o.mes}-${String(i + 1).padStart(2, "0")}`).map((data) => ({
    data, celulas: Object.fromEntries(caixas.map((c) => [c.id, situacaoDoEnvelope(s, c, data, o.hoje, movs.get(c.id))])) as Record<string, SituacaoEnvelope>,
  }));
  return { caixas: caixas.map((c) => ({ id: c.id, nome: s.funcionarios.find((f) => f.id === c.donoId)?.nome.split(" ")[0] ?? c.nome, unidade: c.unidade ?? "Empresa" })), dias };
}

// ---------------- Recado da funcionária para quem confere ----------------
export const notaDoDia = (s: State, contaId: string, data: string) => (s.notasDia ?? []).find((n) => n.contaId === contaId && n.data === data);
export function salvarNotaDoDia(s: State, d: { contaId: string; data: string; texto: string; hoje: string; usuarioId: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  const u = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!u) return erro("Usuário inválido.");
  if (conta.donoId !== u.id && u.cargo !== "gestor" && u.cargo !== "gerente") return erro("Só a dona do caixa ou gerência escreve o recado do dia.");
  if (d.texto.length > 300) return erro("Escreva em até 300 letras.");
  const resto = (s.notasDia ?? []).filter((n) => !(n.contaId === d.contaId && n.data === d.data));
  const nota: NotaDia = { contaId: d.contaId, data: d.data, texto: d.texto.trim(), porId: u.id, em: d.hoje };
  return { ok: true, state: { ...s, notasDia: d.texto.trim() ? [...resto, nota] : resto } };
}
