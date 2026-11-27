// Venda e pagamento numa única operação: ou entra tudo (venda, itens, cobranças, recebimentos, créditos), ou nada.
// A "chave de envio" faz o mesmo envio repetido (duplo clique, tentativa de novo) devolver a venda já criada.
import { addDays, brl } from "../lib/money";
import { converterOrcamento, registrarVenda, type DadosVenda } from "./engine";
import { ativarMatriculasPagas, registrarRecebimento } from "./finance";
import { ehFormaDePagar, errosDeEntrada, errosDeParcelamento, regraDeParcelamento } from "./meiosPagamento";
import { barraDataPassada } from "./permissoes";
import type { FormaPagamento, LinhaPagamento, Recebivel, Resultado, State } from "./types";

const erro = (e: string): Resultado => ({ ok: false, erro: e });
export const NOME_DA_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };

/** Uma parte paga agora. */
export interface PagoAgora { forma: FormaPagamento; valorCents: number; contaId: string; cartao?: { modo: "debito" | "credito"; parcelas: number } }
/** Uma parte do saldo para depois: em quantas vezes e quando vence a primeira (as demais a cada 30 dias). */
export interface ParaDepois { forma: FormaPagamento; valorCents: number; parcelas: number; primeiroVencimento: string }

export interface PreviaCobranca { descricao: string; forma: FormaPagamento; valorCents: number; vencimento: string }

/** As cobranças do saldo, com os centavos que sobram na primeira parcela (a soma sempre fecha). */
export function parcelasDoSaldo(partes: ParaDepois[]): PreviaCobranca[] {
  return partes.flatMap((p) => {
    const n = Math.max(1, Math.floor(p.parcelas) || 1), base = Math.floor(p.valorCents / n), resto = p.valorCents - base * n;
    return Array.from({ length: n }, (_, i) => ({ descricao: `${NOME_DA_FORMA[p.forma]} ${i + 1}/${n}`, forma: p.forma, valorCents: base + (i === 0 ? resto : 0), vencimento: addDays(p.primeiroVencimento, 30 * i) }));
  });
}

/** O que impede a condição de pagamento (lista vazia = pode confirmar). */
export function errosDaCondicao(s: State, total: number, agora: PagoAgora[], depois: ParaDepois[], o: { tipoProcesso?: string; hoje: string; usuarioId: string }): string[] {
  const e: string[] = [];
  for (const [i, p] of agora.entries()) {
    const n = agora.length > 1 ? `Pagamento ${i + 1}: ` : "";
    if (!Number.isInteger(p.valorCents) || p.valorCents <= 0) e.push(`${n}informe um valor maior que zero.`);
    if (!ehFormaDePagar(p.forma)) e.push(`${n}selecione dinheiro, Pix ou cartão.`);
    else if (!p.contaId) e.push(`${n}escolha em qual conta o dinheiro entra.`);
  }
  const pago = agora.reduce((a, p) => a + Math.max(0, p.valorCents || 0), 0);
  if (pago > total) e.push(`O valor recebido agora passa do total em ${brl(pago - total)}.`);
  const saldo = total - pago;
  const programado = depois.reduce((a, p) => a + (p.valorCents || 0), 0);
  if (saldo > 0) {
    if (depois.length === 0) e.push(`Defina como será pago o saldo de ${brl(saldo)}.`);
    else if (programado !== saldo) e.push(programado < saldo ? `Falta distribuir ${brl(saldo - programado)} do saldo.` : `As parcelas passam do saldo em ${brl(programado - saldo)}.`);
    for (const p of depois) {
      if (!p.forma) e.push("Selecione a forma das parcelas.");
      if (!Number.isInteger(p.parcelas) || p.parcelas < 1 || p.parcelas > 36) e.push("Parcelas: de 1 a 36.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.primeiroVencimento)) e.push("Informe o primeiro vencimento.");
      else { const passado = barraDataPassada(s, o.usuarioId, p.primeiroVencimento, o.hoje); if (passado) e.push(passado); }
    }
    const regra = regraDeParcelamento(s, o.tipoProcesso);
    e.push(...errosDeParcelamento(regra, [...agora.map((p) => ({ forma: p.forma, entrada: true })), ...depois.map((p) => ({ forma: p.forma, parcelas: p.parcelas }))]));
    e.push(...errosDeEntrada(regra, { totalCents: total, agoraCents: pago, aPrazo: depois.some((p) => p.forma === "boleto" || p.forma === "promissoria") }));
  }
  return [...new Set(e)];
}

export type DadosVendaCompleta = Omit<DadosVenda, "pagamento" | "aguardarPagamento"> & { agora: PagoAgora[]; depois: ParaDepois[]; chave: string };

export function venderComPagamento(s: State, d: DadosVendaCompleta): Resultado {
  const repetida = s.vendas.find((v) => v.chaveEnvio === d.chave);
  if (repetida) return { ok: true, state: s, id: repetida.id };
  if (!d.chave) return erro("Envio sem identificação: recarregue a tela.");
  const { agora, depois, chave, ...dados } = d;
  const r = registrarVenda(s, { ...dados, aguardarPagamento: true });
  if (!r.ok) return r;
  return pagarVendaNova(r.state, r.id!, { agora, depois, chave, operadorId: d.operadorId, hoje: d.hoje, tipoProcesso: d.tipo === "matricula_completa" ? d.tipoProcesso : undefined });
}

/** Proposta convertida e paga numa operação só. A conversão já é única por proposta. */
export function converterComPagamento(s: State, orcId: string, d: Parameters<typeof converterOrcamento>[2] & { agora: PagoAgora[]; depois: ParaDepois[]; chave: string }): Resultado {
  const repetida = s.vendas.find((v) => v.chaveEnvio === d.chave);
  if (repetida) return { ok: true, state: s, id: repetida.id };
  const { agora, depois, chave, ...dados } = d;
  const jaExistia = s.orcamentos.find((o) => o.id === orcId)?.vendaId;
  if (jaExistia) return erro("Esta proposta já foi convertida em venda.");
  const r = converterOrcamento(s, orcId, { ...dados, aguardarPagamento: true });
  if (!r.ok) return r;
  return pagarVendaNova(r.state, r.id!, { agora, depois, chave, operadorId: d.operadorId, hoje: d.hoje, tipoProcesso: d.tipoProcesso });
}

/** Cria as cobranças da venda recém-registrada e recebe o que foi pago agora. Qualquer recusa descarta a venda inteira. */
function pagarVendaNova(s: State, vendaId: string, d: { agora: PagoAgora[]; depois: ParaDepois[]; chave: string; operadorId: string; hoje: string; tipoProcesso?: string }): Resultado {
  const { agora, depois, chave } = d;
  const venda = s.vendas.find((v) => v.id === vendaId)!;
  const total = venda.comercialCents + venda.taxasCents;
  const saldo = total - agora.reduce((a, p) => a + p.valorCents, 0);
  const falta = errosDaCondicao(s, total, agora, saldo > 0 ? depois : [], { tipoProcesso: d.tipoProcesso, hoje: d.hoje, usuarioId: d.operadorId });
  if (falta.length) return erro(falta[0]);

  let st = s;
  const novos: Recebivel[] = [];
  const cobrar = (descricao: string, valorCents: number, vencimento: string, meio: FormaPagamento) => {
    st = { ...st, seq: st.seq + 1 };
    const rec: Recebivel = { id: `R${st.seq}`, vendaId: venda.id, alunoId: venda.alunoId, unidade: venda.unidade, descricao, valorCents, vencimento, meio, pagoCents: 0 };
    novos.push(rec);
    return rec;
  };
  const rotulo = saldo > 0 ? "Entrada" : "À vista";
  const deAgora = agora.map((p, i) => ({ p, rec: cobrar(`${rotulo}${agora.length > 1 ? ` ${i + 1}` : ""} — ${NOME_DA_FORMA[p.forma]}`, p.valorCents, d.hoje, p.forma) }));
  const futuras = saldo > 0 ? parcelasDoSaldo(depois) : [];
  for (const f of futuras) cobrar(f.descricao, f.valorCents, f.vencimento, f.forma);

  const linhas: LinhaPagamento[] = [
    ...agora.map((p) => ({ forma: p.forma, valorCents: p.valorCents, parcelas: 1, vencimento: d.hoje, entrada: true })),
    ...(saldo > 0 ? depois.map((p) => ({ forma: p.forma, valorCents: p.valorCents, parcelas: p.parcelas, vencimento: p.primeiroVencimento })) : []),
  ];
  const pagamento = { entradaCents: total - saldo, entradaForma: agora[0]?.forma ?? ("dinheiro" as FormaPagamento), parcelas: futuras.length || 1, restanteForma: depois[0]?.forma ?? ("promissoria" as FormaPagamento), linhas };
  st = { ...st, vendas: st.vendas.map((v) => (v.id === venda.id ? { ...v, pagamento, pagamentoPendente: false, chaveEnvio: chave } : v)), fin: { ...st.fin, recebiveis: [...st.fin.recebiveis, ...novos] } };

  for (const { p, rec } of deAgora) {
    const x = registrarRecebimento(st, { recebivelId: rec.id, valorCents: p.valorCents, meio: p.forma, contaId: p.contaId, hoje: d.hoje, usuarioId: d.operadorId, ...(p.forma === "cartao" ? { cartao: p.cartao ?? { modo: "credito", parcelas: 1 } } : {}) });
    if (!x.ok) return x;
    st = x.state;
  }
  return { ok: true, state: ativarMatriculasPagas(st), id: venda.id };
}
