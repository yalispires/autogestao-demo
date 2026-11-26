// Pagamento em etapas: a pessoa vai respondendo (entrada? valor? como paga? o que falta?) até fechar o total.
// Usado na matrícula completa, na venda rápida e no Caixa do aluno. Nada vem preenchido por padrão.
import { brl, parseBrl } from "../lib/money";
import { ehFormaDePagar, errosDeParcelamento } from "./meiosPagamento";
import type { FormaPagamento, LinhaPagamento, Pagamento, RegraParcelamento } from "./types";

/** Limites que dependem de quem registra e do que está sendo comprado. */
export interface RegrasDoPagamento { regra?: RegraParcelamento & { nome: string }; /** Menor vencimento aceito (ausente = aceita data passada). */ minVenc?: string }

/** Uma parte do restante a pagar (a forma só é escolhida pela pessoa). */
export interface LinhaRascunho { id: number; forma: FormaPagamento | ""; valor: string; parcelas: string; venc: string }

export interface EstadoPagamento {
  /** "" = ainda não respondeu. */
  temEntrada: "sim" | "nao" | "";
  entrada: string; entradaForma: FormaPagamento | "";
  /** Como o valor da entrada foi escolhido na lista (30%, 50% ou digitado). */
  entradaModo?: "30" | "50" | "outro" | "";
  restante: LinhaRascunho[];
  /** Parcelas previstas no orçamento de origem (só sugestão para a 1ª parte do restante). */
  parcelasOrcamento?: number;
}
export const estadoVazio = (): EstadoPagamento => ({ temEntrada: "", entrada: "", entradaForma: "", entradaModo: "", restante: [] });

/** Quanto falta distribuir no pagamento (negativo = passou do total). */
export function planoDoPagamento(total: number, e: EstadoPagamento) {
  const entrada = e.temEntrada === "sim" ? Math.max(0, parseBrl(e.entrada)) : 0;
  const restanteTotal = Math.max(0, total - entrada);
  const alocado = e.restante.reduce((a, l) => a + Math.max(0, parseBrl(l.valor)), 0);
  return { total, entrada, restanteTotal, alocado, falta: total - entrada - alocado };
}

/** O que ainda impede de avançar. Vazio = pagamento completo. */
export function errosDoPagamento(total: number, e: EstadoPagamento, o: RegrasDoPagamento = {}): string[] {
  const erros: string[] = [];
  const p = planoDoPagamento(total, e);
  if (p.total <= 0) return ["Total zerado: revise os itens."];
  if (e.temEntrada === "") return ["Diga se haverá entrada."];
  if (e.temEntrada === "sim") {
    if (p.entrada <= 0) erros.push("Informe o valor da entrada.");
    else if (p.entrada > p.total) erros.push("A entrada não pode ser maior que o total.");
    if (!e.entradaForma) erros.push("Escolha como a entrada será paga.");
    else if (!ehFormaDePagar(e.entradaForma)) erros.push("A entrada é em dinheiro, Pix ou cartão.");
  }
  e.restante.forEach((l, i) => {
    const n = `Pagamento ${i + 1}`;
    if (!l.forma) erros.push(`${n}: escolha a forma de pagamento.`);
    if (parseBrl(l.valor) <= 0) erros.push(`${n}: informe o valor.`);
    if (!Number.isInteger(Number(l.parcelas)) || Number(l.parcelas) < 1 || Number(l.parcelas) > 36) erros.push(`${n}: parcelas de 1 a 36.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.venc)) erros.push(`${n}: informe a data do vencimento.`);
  });
  if (o.minVenc && e.restante.some((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.venc) && l.venc < o.minVenc!)) erros.push("Vencimento em data que já passou: só com a permissão de lançar em datas passadas.");
  if (o.regra) erros.push(...errosDeParcelamento(o.regra, linhasDoPagamento(e, "")));
  if (p.falta > 0) erros.push(`Falta distribuir ${brl(p.falta)} do total.`);
  else if (p.falta < 0) erros.push(`As formas de pagamento passam do total em ${brl(-p.falta)}.`);
  return erros;
}

const clampParcelas = (p: string) => Math.max(1, Math.min(36, Math.floor(Number(p) || 1)));
/** As partes do pagamento combinado (entrada paga na hora + blocos de parcelas). */
export function linhasDoPagamento(e: EstadoPagamento, hoje: string): LinhaPagamento[] {
  const linhas: LinhaPagamento[] = [];
  const entrada = parseBrl(e.entrada);
  if (e.temEntrada === "sim" && entrada > 0 && e.entradaForma) linhas.push({ forma: e.entradaForma, valorCents: entrada, parcelas: 1, vencimento: hoje, entrada: true });
  for (const l of e.restante) if (l.forma) linhas.push({ forma: l.forma, valorCents: parseBrl(l.valor), parcelas: clampParcelas(l.parcelas), vencimento: l.venc });
  return linhas;
}

/** O pagamento no formato guardado na venda: as partes e o resumo antigo (entrada, parcelas) que outras telas leem. */
export function pagamentoDeLinhas(linhas: LinhaPagamento[]): Pagamento {
  const ent = linhas.filter((l) => l.entrada), resto = linhas.filter((l) => !l.entrada);
  return {
    entradaCents: ent.reduce((a, l) => a + l.valorCents, 0), entradaForma: ent[0]?.forma ?? "dinheiro",
    parcelas: resto.reduce((a, l) => a + l.parcelas, 0) || 1, restanteForma: resto[0]?.forma ?? "dinheiro", linhas,
  };
}
