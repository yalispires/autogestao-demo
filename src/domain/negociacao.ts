// Negociação do Caixa do aluno: acréscimo/desconto e VÁRIAS linhas de recebimento (pagamento misto).
// Ex.: parte em dinheiro, parte no cartão, parte no Pix, parte em promissória. A soma das linhas precisa fechar o total.
import { addDays } from "../lib/money";
import { barraDataPassada } from "./permissoes";
import { ALCADA_DESCONTO_PCT } from "./engine";
import { ehFormaDePagar, errosDeEntrada, errosDeParcelamento, regraDeParcelamento } from "./meiosPagamento";
import { ativarMatriculasPagas, registrarRecebimento } from "./finance";
import type { FormaPagamento, Recebivel, Resultado, State } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
export const NOME_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };

export interface LinhaNegociacao {
  valorCents: number; forma: FormaPagamento; vencimento: string;
  /** Em quantas parcelas (a 1ª vence em "vencimento", as demais de 30 em 30 dias). Promissória usa sempre; as outras formas, quando maior que 1. */
  parcelas?: number;
  /** Só para à vista: dar baixa no caixa na hora (vale quando o vencimento é hoje). */
  baixar?: boolean;
  /** Pagamento no cartão: débito ou crédito e em quantas vezes na maquininha. */ cartao?: { modo: "debito" | "credito"; parcelas: number };
  /** Conta em que o dinheiro entra (padrão: o caixa de quem recebe ou o banco). */ contaId?: string;
}
export interface PreviaParcela { descricao: string; vencimento: string; valorCents: number; forma: FormaPagamento }

export const totalLinhas = (linhas: LinhaNegociacao[]) => linhas.reduce((a, l) => a + (l.valorCents || 0), 0);

/** O que vai ser cobrado, linha a linha (usado para “Visualizar parcelas” e para gerar as cobranças). */
export function previaNegociacao(linhas: LinhaNegociacao[]): PreviaParcela[] {
  const parcelado = (l: LinhaNegociacao) => l.forma === "promissoria" || l.forma === "boleto" || (l.parcelas ?? 1) > 1; // boleto e promissória são sempre cobrança futura
  const aVista = linhas.filter((l) => !parcelado(l));
  const temProm = linhas.some(parcelado);
  const out: PreviaParcela[] = [];
  let k = 0;
  for (const l of linhas) {
    if (!parcelado(l)) {
      k++;
      const base = temProm ? "Entrada" : "À vista";
      out.push({ descricao: aVista.length > 1 ? `${base} ${k} — ${NOME_FORMA[l.forma]}` : `${base} — ${NOME_FORMA[l.forma]}`, vencimento: l.vencimento, valorCents: l.valorCents, forma: l.forma });
    } else {
      const n = Math.max(1, Math.floor(l.parcelas ?? 1));
      const base = Math.floor(l.valorCents / n), resto = l.valorCents - base * n;
      for (let i = 0; i < n; i++) out.push({ descricao: `${l.forma === "promissoria" ? "Promissória" : NOME_FORMA[l.forma]} ${i + 1}/${n}`, vencimento: addDays(l.vencimento, 30 * i), valorCents: base + (i === 0 ? resto : 0), forma: l.forma });
    }
  }
  return out;
}

export function definirNegociacao(
  s: State, vendaId: string,
  d: { acrescimoCents: number; descontoCents: number; linhas: LinhaNegociacao[]; usuarioId: string; hoje: string },
): Resultado {
  const v = s.vendas.find((x) => x.id === vendaId);
  if (!v) return erro("Compra não encontrada.");
  if (!v.pagamentoPendente) return erro("O pagamento desta compra já foi definido.");
  const user = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!user) return erro("Usuário inválido.");
  if (d.acrescimoCents < 0 || d.descontoCents < 0) return erro("Acréscimo e desconto não podem ser negativos.");
  if (d.descontoCents > v.comercialCents + d.acrescimoCents) return erro("O desconto não pode ser maior que o valor da compra.");
  // vale o total: o desconto já dado na venda mais o de agora, sobre o valor sem desconto
  const alcada = Math.floor(((v.comercialCents + v.descontoCents) * ALCADA_DESCONTO_PCT[user.cargo]) / 100);
  if (d.descontoCents > 0 && v.descontoCents + d.descontoCents > alcada) return erro(`Desconto acima da sua alçada (${ALCADA_DESCONTO_PCT[user.cargo]}%): peça a um gerente/gestor.`);

  const comercial = v.comercialCents + d.acrescimoCents - d.descontoCents;
  const total = comercial + v.taxasCents;
  if (d.linhas.length === 0) return erro("Informe como será pago.");
  for (const l of d.linhas) {
    if (!Number.isInteger(l.valorCents) || l.valorCents <= 0) return erro("Cada linha de pagamento precisa de um valor maior que zero.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.vencimento)) return erro("Informe a data de vencimento de cada linha.");
    if (!Number.isInteger(l.parcelas ?? 1) || (l.parcelas ?? 1) < 1 || (l.parcelas ?? 1) > 36) return erro("Parcelas: de 1 a 36.");
  }
  for (const l of d.linhas) { const passado = barraDataPassada(s, d.usuarioId, l.vencimento, d.hoje); if (passado) return erro(passado); }
  const soma = totalLinhas(d.linhas);
  if (soma !== total) return erro(soma < total ? "Ainda falta distribuir parte do valor nas formas de pagamento." : "As formas de pagamento passam do valor total.");

  const semEntrada = (l: LinhaNegociacao) => l.forma === "promissoria" || (l.parcelas ?? 1) > 1 || l.vencimento > d.hoje;
  const tipo = s.matriculas.find((m) => m.vendaId === v.id)?.tipoProcesso;
  const limite = errosDeParcelamento(regraDeParcelamento(s, tipo), d.linhas.map((l) => ({ forma: l.forma, parcelas: l.parcelas, entrada: !semEntrada(l) })));
  if (limite.length) return erro(limite[0]);
  const semMinimo = errosDeEntrada(regraDeParcelamento(s, tipo), {
    totalCents: total,
    agoraCents: totalLinhas(d.linhas.filter((l) => !semEntrada(l) && l.forma !== "boleto" && ehFormaDePagar(l.forma))),
    aPrazo: d.linhas.some((l) => l.forma === "boleto" || l.forma === "promissoria"),
  });
  if (semMinimo.length) return erro(semMinimo[0]);

  // gera as cobranças
  const previa = previaNegociacao(d.linhas);
  let st: State = s;
  const novos: Recebivel[] = [];
  for (const p of previa) {
    st = { ...st, seq: st.seq + 1 };
    novos.push({ id: `R${st.seq}`, vendaId, alunoId: v.alunoId, unidade: v.unidade, descricao: p.descricao, valorCents: p.valorCents, vencimento: p.vencimento, meio: p.forma, pagoCents: 0 });
  }
  const parcelado = (l: LinhaNegociacao) => l.forma === "promissoria" || l.forma === "boleto" || (l.parcelas ?? 1) > 1; // boleto e promissória são sempre cobrança futura
  const aVista = d.linhas.filter((l) => !parcelado(l) && l.vencimento <= d.hoje);
  const proms = d.linhas.filter((l) => !aVista.includes(l));
  const pagamento = {
    entradaCents: totalLinhas(aVista), entradaForma: aVista[0]?.forma ?? "dinheiro", parcelas: proms.reduce((a, l) => a + Math.max(1, l.parcelas ?? 1), 0) || 1, restanteForma: (proms[0]?.forma ?? "promissoria") as FormaPagamento,
    linhas: d.linhas.map((l) => ({ forma: l.forma, valorCents: l.valorCents, parcelas: Math.max(1, l.parcelas ?? 1), vencimento: l.vencimento, ...(!parcelado(l) && l.baixar && l.vencimento <= d.hoje ? { entrada: true } : {}) })),
  };
  const v2 = { ...v, comercialCents: comercial, descontoCents: v.descontoCents + d.descontoCents, pagamento, pagamentoPendente: false };
  st = {
    ...st,
    vendas: st.vendas.map((x) => (x.id === vendaId ? v2 : x)),
    fin: {
      ...st.fin, recebiveis: [...st.fin.recebiveis, ...novos],
      contratos: st.fin.contratos.map((c) => (v2.matriculaId && c.matriculaId === v2.matriculaId ? { ...c, valorCents: comercial } : c)),
    },
  };

  // baixa imediata das linhas à vista marcadas (vencendo hoje ou antes)
  const caixa = st.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === d.usuarioId) ?? st.fin.contas.find((c) => c.tipo === "caixa");
  const banco = st.fin.contas.find((c) => c.tipo === "banco");
  const baixados = new Set<string>();
  for (const l of d.linhas) {
    if (parcelado(l) || !l.baixar || l.vencimento > d.hoje) continue;
    const rec = novos.find((r) => r.valorCents === l.valorCents && r.meio === l.forma && r.vencimento === l.vencimento && !baixados.has(r.id));
    if (!rec) continue;
    baixados.add(rec.id);
    const conta = st.fin.contas.find((c) => c.id === l.contaId) ?? (l.forma === "dinheiro" ? caixa : banco);
    if (!conta) return erro("Não há caixa ou conta bancária cadastrados para dar baixa.");
    const r = registrarRecebimento(st, { recebivelId: rec.id, valorCents: rec.valorCents, meio: l.forma, contaId: conta.id, hoje: d.hoje, usuarioId: d.usuarioId, ...(l.forma === "cartao" && l.cartao ? { cartao: l.cartao } : {}) });
    if (!r.ok) return r;
    st = r.state;
  }
  return { ok: true, state: ativarMatriculasPagas(st) };
}
