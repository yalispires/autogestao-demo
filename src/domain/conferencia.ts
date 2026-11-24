// Conferência do envelope do dia. No fim do expediente o gerente/gestor abre o relatório da funcionária e o envelope e confere:
// quanto tem de dinheiro, de cartão (com os comprovantes), de Pix, e se o dinheiro bate com o que foi gasto de despesa
// quando a despesa saiu da gaveta. Quem confere não pode ser a dona do caixa.
import { despesasDoDia, resumoDoCaixa } from "./despesas";
import type { ConferenciaEnvelope, Movimento, Resultado, State } from "./types";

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

export function registrarConferencia(s: State, d: { contaId: string; data: string; hoje: string; usuarioId: string; dinheiroCents: number; cartaoCents: number; pixCents: number; recibosConferidos: string[]; observacao?: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  const u = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!u || (u.cargo !== "gestor" && u.cargo !== "gerente")) return erro("Só gerente ou gestor confere o envelope.");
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
  };
  return { ok: true, state: { ...s, seq: s.seq + 1, conferencias: [...(s.conferencias ?? []), c] }, id };
}
