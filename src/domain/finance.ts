// Regras financeiras da Fase 3. Funções puras: recebem State, devolvem Resultado. Valores em centavos.
// Políticas marcadas como ILUSTRATIVAS dependem de decisões pendentes (cap. 17) e não são regras reais.
import { itemDaLinha } from "./linhas";
import { rotuloModalidade } from "../lib/categorias";
import { temCambio } from "./modalidades";
import { HOJE } from "./relogio";
import { ehFormaDePagar, meioDoCartao, meiosDe } from "./meiosPagamento";
import { temPermissao, veUnidade, barraDataPassada } from "./permissoes";
import { addDays } from "../lib/money";
import type { Cambio, Contrato, Credito, Fechamento, FormaPagamento, Movimento, Pagamento, ProrrogacaoTipo, Recebivel, Resultado, ServicoCredito, State, Venda, AberturaCaixa, CartaoRecebimento, Conta, ContaPagar, Recorrencia } from "./types";

// ---- Políticas ILUSTRATIVAS / configuráveis ----
export const TOLERANCIA_ATRASO_DIAS = 5;   // atraso além disso bloqueia NOVOS agendamentos (aulas já marcadas permanecem)
export const PRAZO_CONTRATO_MESES = 12;    // prazo inicial configurável (doc.: 12 meses)
/** Liberação de créditos: proporcional ao % pago, ou por marco. Exame prático = quitação integral (política inicial do doc.). */
export const POLITICA_LIBERACAO: Record<ServicoCredito, { modo: "proporcional" } | { modo: "marco"; pct: number }> = {
  aula_pratica: { modo: "proporcional" },
  exame_teorico: { modo: "marco", pct: 0.3 },
  exame_pratico: { modo: "marco", pct: 1 },
};

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const nid = (s: State, p: string): [State, string] => [{ ...s, seq: s.seq + 1 }, `${p}${s.seq + 1}`];
const ativo = (s: State, id: string) => s.funcionarios.find((f) => f.id === id && f.ativo);
const gerencia = (s: State, id: string) => { const f = ativo(s, id); return !!f && (f.cargo === "gestor" || f.cargo === "gerente"); };
export const withFin = (s: State, p: Partial<State["fin"]>): State => ({ ...s, fin: { ...s.fin, ...p } });

export function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  const dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const ult = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(dia, ult));
  return d.toISOString().slice(0, 10);
}

// ---------------- Recebíveis ----------------
export const abertoRecebivel = (r: Recebivel) => (r.cancelado || r.substituidoPor ? 0 : Math.max(0, r.valorCents - r.pagoCents));
export const pendenteDe = (s: State, recebivelId: string) =>
  s.fin.movimentos.filter((m) => m.recebivelId === recebivelId && !m.confirmado && !m.rejeitado && m.tipo === "entrada").reduce((a, m) => a + m.valorCents, 0);

const NOME_FORMA_COBRANCA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };

/** Gera recebíveis (entrada + parcelas), obrigação de repasse das taxas e créditos contratados de uma venda. */
export function gerarFinanceiro(s: State, v: Venda, opts: { primeiroVencDias?: number; semRecebiveis?: boolean; somenteRecebiveis?: boolean } = {}): State {
  const total = v.comercialCents + v.taxasCents;
  const pag = v.pagamento ?? { entradaCents: total, entradaForma: "dinheiro" as FormaPagamento, parcelas: 1, restanteForma: "dinheiro" as FormaPagamento };
  const dias = opts.primeiroVencDias ?? 30;
  let st = s; const novos: Recebivel[] = [];
  const add = (descricao: string, valorCents: number, vencimento: string, meio: FormaPagamento) => {
    let id: string; [st, id] = nid(st, "R");
    novos.push({ id, vendaId: v.id, alunoId: v.alunoId, unidade: v.unidade, descricao, valorCents, vencimento, meio, pagoCents: 0 });
  };
  const entrada = pag.linhas?.length ? 0 : Math.min(pag.entradaCents, total);
  if (!opts.semRecebiveis && pag.linhas?.length) {
    // Pagamento em várias partes: cada parte gera as suas cobranças, na sua forma e com o seu vencimento.
    const ents = pag.linhas.filter((l) => l.entrada), blocos = pag.linhas.filter((l) => !l.entrada);
    ents.forEach((l, k) => add(ents.length > 1 ? `Entrada ${k + 1}` : "Entrada", l.valorCents, l.vencimento, l.forma));
    for (const l of blocos) {
      const n = Math.max(1, l.parcelas), base = Math.floor(l.valorCents / n), resto = l.valorCents - base * n;
      for (let i = 0; i < n; i++) add(`${blocos.length > 1 ? `${NOME_FORMA_COBRANCA[l.forma]} ` : "Parcela "}${i + 1}/${n}`, base + (i === 0 ? resto : 0), addDays(l.vencimento, 30 * i), l.forma);
    }
  }
  if (!opts.semRecebiveis && entrada > 0) add("Entrada", entrada, v.criadaEm, pag.entradaForma);
  const restante = pag.linhas?.length ? 0 : total - entrada;
  if (!opts.semRecebiveis && restante > 0) {
    const n = Math.max(1, pag.parcelas);
    const base = Math.floor(restante / n), resto = restante - base * n;
    for (let i = 0; i < n; i++) add(`Parcela ${i + 1}/${n}`, base + (i === 0 ? resto : 0), addDays(v.criadaEm, dias * (i + 1)), pag.restanteForma);
  }
  const repasses = [...st.fin.repasses];
  if (!opts.somenteRecebiveis && v.taxasCents > 0) { let id: string; [st, id] = nid(st, "RP"); repasses.push({ id, vendaId: v.id, unidade: v.unidade, valorCents: v.taxasCents, pago: false }); }
  const creditos = [...st.fin.creditos];
  for (const l of opts.somenteRecebiveis ? [] : v.itens) {
    const it = itemDaLinha(st, l);
    for (const c of it?.creditos ?? []) {
      const i = creditos.findIndex((x) => x.vendaId === v.id && x.servico === c.servico && x.categoria === c.categoria && x.cambio === c.cambio);
      if (i >= 0) creditos[i] = { ...creditos[i], contratado: creditos[i].contratado + c.qtd * l.qtd };
      else creditos.push({ alunoId: v.alunoId, matriculaId: v.matriculaId, vendaId: v.id, servico: c.servico, categoria: c.categoria, ...(c.cambio ? { cambio: c.cambio } : {}), contratado: c.qtd * l.qtd, utilizado: 0, estornado: 0 });
    }
  }
  return withFin(st, { recebiveis: [...st.fin.recebiveis, ...novos], repasses, creditos });
}

/** A matrícula só fica ativa quando o pagamento é concluído: forma definida no Caixa do aluno e a entrada confirmada (com baixa). */
export function ativarMatriculasPagas(s: State): State {
  const prontas = new Set(s.matriculas.filter((m) => {
    if (m.status !== "aguardando_pagamento") return false;
    const v = s.vendas.find((x) => x.id === m.vendaId);
    return !!v && !v.pagamentoPendente && recebidoDaVenda(s, v.id) >= (v.pagamento?.entradaCents ?? 0);
  }).map((m) => m.id));
  return prontas.size ? { ...s, matriculas: s.matriculas.map((m) => (prontas.has(m.id) ? { ...m, status: "ativa" as const } : m)) } : s;
}

/** Define COMO a compra será paga (entrada, parcelas, formas) e gera as cobranças. Só para compras com pagamento pendente. */
export function definirPagamento(s: State, vendaId: string, pag: Pagamento): Resultado {
  const v = s.vendas.find((x) => x.id === vendaId);
  if (!v) return erro("Compra não encontrada.");
  if (!v.pagamentoPendente) return erro("O pagamento desta compra já foi definido.");
  const total = v.comercialCents + v.taxasCents;
  if (pag.entradaCents < 0 || pag.entradaCents > total) return erro("A entrada não pode ser maior que o total.");
  if (pag.entradaCents < total && (!Number.isInteger(pag.parcelas) || pag.parcelas < 1 || pag.parcelas > 36)) return erro("Informe o número de parcelas (1 a 36).");
  const v2: Venda = { ...v, pagamento: pag, pagamentoPendente: false };
  const st = { ...s, vendas: s.vendas.map((x) => (x.id === vendaId ? v2 : x)) };
  return { ok: true, state: ativarMatriculasPagas(gerarFinanceiro(st, v2, { somenteRecebiveis: true })) };
}

/** Define o pagamento e, opcionalmente, já dá baixa da ENTRADA no caixa (dinheiro entra confirmado; Pix/cartão ficam aguardando confirmação, como em todo recebimento). */
export function definirPagamentoComBaixa(
  s: State, vendaId: string, pag: Pagamento,
  baixa?: { contaId: string; usuarioId: string; hoje: string },
): Resultado {
  const r = definirPagamento(s, vendaId, pag);
  if (!r.ok || !baixa || pag.entradaCents <= 0) return r;
  const entrada = r.state.fin.recebiveis.find((x) => x.vendaId === vendaId && x.descricao === "Entrada");
  if (!entrada) return r;
  return registrarRecebimento(r.state, { recebivelId: entrada.id, valorCents: entrada.valorCents, meio: pag.entradaForma, contaId: baixa.contaId, hoje: baixa.hoje, usuarioId: baixa.usuarioId });
}

// ---------------- Contas e saldos ----------------
/** Saldo CONFIRMADO. Pendentes e rejeitados não entram. Transferências movem entre contas sem criar receita. */
export function saldoConta(s: State, contaId: string, ate?: string): number {
  const c = s.fin.contas.find((x) => x.id === contaId);
  if (!c) return 0;
  return s.fin.movimentos.reduce((a, m) => {
    if (!m.confirmado || (ate && m.data > ate)) return a;
    return a + (m.contaDestinoId === contaId ? m.valorCents : 0) - (m.contaOrigemId === contaId ? m.valorCents : 0);
  }, c.saldoInicialCents);
}
export const saldoConsolidado = (s: State, ate?: string) => s.fin.contas.reduce((a, c) => a + saldoConta(s, c.id, ate), 0);

export function novoMov(s: State, m: Omit<Movimento, "id">): [State, Movimento] {
  const [st, id] = nid(s, "MV");
  const mov = { ...m, id };
  return [withFin(st, { movimentos: [...st.fin.movimentos, mov] }), mov];
}

// ---------------- Recebimentos ----------------
export function registrarRecebimento(s: State, d: { recebivelId: string; valorCents: number; meio: FormaPagamento; contaId: string; hoje: string; usuarioId: string; cartao?: { modo: "debito" | "credito"; parcelas: number } }): Resultado {
  const r = s.fin.recebiveis.find((x) => x.id === d.recebivelId);
  if (!r) return erro("Recebível não encontrado.");
  if (!ativo(s, d.usuarioId)) return erro("Usuário inválido.");
  if (!ehFormaDePagar(d.meio)) return erro("Promissória e boleto não são formas de pagamento: escolha dinheiro, Pix ou cartão.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  const livre = abertoRecebivel(r) - pendenteDe(s, r.id);
  if (d.valorCents > livre) return erro(livre <= 0 ? "Este recebível não tem saldo a receber (ou já há recebimento aguardando confirmação)." : "Valor maior que o saldo a receber.");
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo === "cofre") return erro("Escolha um caixa ou conta bancária para receber.");
  if (conta.ativa === false) return erro("Esta conta está inativa.");
  if (conta.tipo === "caixa" && statusCaixa(s, conta.id, d.hoje) === "fechado") return erro("Este caixa já foi fechado hoje. Para receber de novo, um gerente precisa reabrir o caixa.");
  const cartao = d.meio === "cartao" ? cartaoDoRecebimento(s, d.valorCents, d.cartao ?? { modo: "credito", parcelas: 1 }) : undefined;
  const confirmado = d.meio === "dinheiro"; // dinheiro em mãos; Pix/cartão/boleto/promissória só valem após confirmação
  const regra = confirmado ? undefined : meiosDe(s).baixa[cartao ? meioDoCartao(cartao) : "pix"];
  const auto = regra?.modo === "automatica" ? regra : undefined;
  const [st, mov] = novoMov(s, { ...(auto && auto.dias > 0 ? { baixaPrevista: addDays(d.hoje, auto.dias) } : {}), data: d.hoje, tipo: "entrada", valorCents: d.valorCents, unidade: r.unidade, contaDestinoId: d.contaId, categoria: "recebimento", descricao: `${r.descricao} — ${d.meio}${cartao ? ` (${cartao.modo === "debito" ? "débito" : cartao.parcelas > 1 ? `crédito ${cartao.parcelas}x` : "crédito à vista"})` : ""}`, usuarioId: d.usuarioId, ...(cartao ? { cartao } : {}), confirmado, meio: d.meio, recebivelId: r.id });
  if (auto && auto.dias === 0) return ok(ativarMatriculasPagas(darBaixa(st, mov.id, d.usuarioId, true)));
  return ok(ativarMatriculasPagas(confirmado ? withFin(st, { recebiveis: st.fin.recebiveis.map((x) => x.id === r.id ? { ...x, pagoCents: x.pagoCents + d.valorCents } : x) }) : st));
}

export function confirmarMovimento(s: State, movId: string, usuarioId: string): Resultado {
  const m = s.fin.movimentos.find((x) => x.id === movId);
  if (!m) return erro("Movimento não encontrado.");
  if (m.confirmado || m.rejeitado) return erro("Este movimento já foi resolvido.");
  const conta = s.fin.contas.find((c) => c.id === m.contaDestinoId);
  if (!temPermissao(s, usuarioId, "confirmar_recebimentos") && !(conta?.donoId === usuarioId && ativo(s, usuarioId))) return erro("Sem permissão para confirmar recebimentos (peça ao gestor).");
  if (conta?.donoId !== usuarioId && !veUnidade(s, usuarioId, m.unidade)) return erro("Esse recebimento é de uma unidade que você não acompanha.");
  const alvo = s.fin.recebiveis.find((r) => r.id === m.recebivelId);
  if (alvo?.substituidoPor || alvo?.cancelado) return erro("Essa parcela foi renegociada ou cancelada. Marque este lançamento como \"Não caiu\" ou fale com a gerência.");
  return ok(ativarMatriculasPagas(darBaixa(s, movId, usuarioId, false)));
}

/** Efetiva um recebimento pendente: entra no caixa, abate a parcela e lança acréscimo e taxa do cartão. */
function darBaixa(s: State, movId: string, usuarioId: string, automatica: boolean): State {
  const m = s.fin.movimentos.find((x) => x.id === movId)!;
  const movimentos = s.fin.movimentos.map((x) => x.id === movId ? { ...x, confirmado: true, ...(automatica ? { baixaAutomatica: true } : {}) } : x);
  const recebiveis = s.fin.recebiveis.map((r) => r.id === m.recebivelId ? { ...r, pagoCents: r.pagoCents + m.valorCents } : r);
  let st = withFin(s, { movimentos, recebiveis });
  // Cartão: o acréscimo cobrado do aluno (parcelado) entra junto; a taxa da maquininha sai como despesa "taxas de cartão".
  if (m.cartao && m.cartao.taxaBp > 0 && m.contaDestinoId) {
    const bruto = m.valorCents + m.cartao.acrescimoCents;
    if (m.cartao.acrescimoCents > 0) [st] = novoMov(st, { data: m.data, tipo: "entrada", valorCents: m.cartao.acrescimoCents, unidade: m.unidade, contaDestinoId: m.contaDestinoId, categoria: "acrescimo_cartao", descricao: `Acréscimo do parcelamento no cartão (${m.cartao.parcelas}x) — repassa a taxa ao aluno`, usuarioId, confirmado: true, recebivelId: m.recebivelId, paiId: m.id });
    const taxa = Math.round((bruto * m.cartao.taxaBp) / 10000);
    if (taxa > 0) [st] = novoMov(st, { data: m.data, tipo: "saida", valorCents: taxa, unidade: m.unidade, contaOrigemId: m.contaDestinoId, categoria: "taxas_cartao", descricao: `Taxa da maquininha ${(m.cartao.taxaBp / 100).toString().replace(".", ",")}% sobre ${(bruto / 100).toFixed(2).replace(".", ",")}`, usuarioId, confirmado: true, paiId: m.id });
  }
  return st;
}

/** Baixa sozinha o que já chegou no prazo configurado. Parcela renegociada ou cancelada continua aguardando uma pessoa. */
export function aplicarBaixasAutomaticas(s: State, hoje: string): State {
  let st = s;
  for (const m of s.fin.movimentos) {
    if (m.confirmado || m.rejeitado || !m.baixaPrevista || m.baixaPrevista > hoje) continue;
    const r = s.fin.recebiveis.find((x) => x.id === m.recebivelId);
    if (r?.substituidoPor || r?.cancelado) continue;
    st = darBaixa(st, m.id, m.usuarioId, true);
  }
  return st === s ? s : ativarMatriculasPagas(st);
}

/** Quita várias parcelas do mesmo aluno de uma vez, com a mesma forma de pagamento. Ou entram todas, ou nenhuma. */
export function quitarParcelas(s: State, d: { recebiveisIds: string[]; meio: FormaPagamento; contaId: string; hoje: string; usuarioId: string; cartao?: { modo: "debito" | "credito"; parcelas: number } }): Resultado {
  const ids = [...new Set(d.recebiveisIds)];
  const rs = ids.map((id) => s.fin.recebiveis.find((r) => r.id === id));
  if (rs.length === 0 || rs.some((r) => !r)) return erro("Selecione as parcelas a quitar.");
  if (new Set(rs.map((r) => r!.alunoId)).size > 1) return erro("Quite as parcelas de um aluno por vez.");
  let st = s;
  for (const r of rs as Recebivel[]) {
    const valor = abertoRecebivel(r) - pendenteDe(st, r.id);
    if (valor <= 0 || r.substituidoPor || r.cancelado) return erro(`${r.descricao}: não há saldo a receber.`);
    const x = registrarRecebimento(st, { recebivelId: r.id, valorCents: valor, meio: d.meio, contaId: d.contaId, hoje: d.hoje, usuarioId: d.usuarioId, ...(d.cartao ? { cartao: d.cartao } : {}) });
    if (!x.ok) return x;
    st = x.state;
  }
  return ok(st);
}

export function rejeitarMovimento(s: State, movId: string, usuarioId: string): Resultado {
  const m = s.fin.movimentos.find((x) => x.id === movId);
  if (!m || m.confirmado || m.rejeitado) return erro("Só movimentos pendentes podem ser rejeitados.");
  if (!temPermissao(s, usuarioId, "confirmar_recebimentos")) return erro("Sem permissão para rejeitar recebimentos (peça ao gestor).");
  if (!veUnidade(s, usuarioId, m.unidade)) return erro("Esse recebimento é de uma unidade que você não acompanha.");
  return ok(withFin(s, { movimentos: s.fin.movimentos.map((x) => x.id === movId ? { ...x, rejeitado: true } : x) }));
}

/** Estorno reverte com rastreabilidade (novo lançamento ligado ao original); nunca apaga. */
export function estornar(s: State, movId: string, justificativa: string, usuarioId: string, hoje: string): Resultado {
  const m = s.fin.movimentos.find((x) => x.id === movId);
  if (!m || !m.confirmado) return erro("Só lançamentos confirmados podem ser estornados.");
  if (m.tipo === "transferencia" || m.tipo === "estorno") return erro("Transferências e estornos não podem ser estornados.");
  if (s.fin.movimentos.some((x) => x.estornoDe === movId)) return erro("Lançamento já estornado.");
  if (!justificativa.trim()) return erro("Justificativa obrigatória.");
  if (!gerencia(s, usuarioId)) return erro("Estorno exige gerente/gestor.");
  if (m.categoria === "acrescimo_cartao" || m.paiId) return erro("Este lançamento acompanha um recebimento no cartão: estorne o recebimento, que o acréscimo e a taxa saem junto.");
  const parcela = s.fin.recebiveis.find((r) => r.id === m.recebivelId);
  if (parcela?.substituidoPor) return erro("Esta parcela foi renegociada: o estorno apagaria parte da dívida. Resolva com um novo acordo.");
  const folha = (s.pagamentosFolha ?? []).find((p) => p.movimentoIds?.includes(m.id));
  const juntos = [m, ...s.fin.movimentos.filter((x) => (x.paiId === m.id || (x.id !== m.id && folha?.movimentoIds?.includes(x.id))) && x.confirmado && !s.fin.movimentos.some((y) => y.estornoDe === x.id))];
  // estornar o pagamento da folha reabre o mês da pessoa
  if (folha) s = { ...s, pagamentosFolha: (s.pagamentosFolha ?? []).filter((p) => p.id !== folha.id) };
  // o dinheiro precisa estar na conta de onde vai sair (num caixa, na gaveta: o que já foi em sangria não está mais lá)
  const sai = new Map<string, number>();
  for (const x of juntos) { if (x.contaDestinoId) sai.set(x.contaDestinoId, (sai.get(x.contaDestinoId) ?? 0) + x.valorCents); if (x.contaOrigemId) sai.set(x.contaOrigemId, (sai.get(x.contaOrigemId) ?? 0) - x.valorCents); }
  for (const [contaId, valor] of sai) {
    const conta = s.fin.contas.find((c) => c.id === contaId);
    if (!conta || valor <= 0) continue;
    const tem = conta.tipo === "caixa" ? gavetaDoCaixa(s, contaId) : saldoConta(s, contaId);
    if (tem < valor) return erro(`Não há saldo em ${conta.nome} para devolver este valor. Traga o dinheiro de volta (transferência) antes de estornar.`);
  }
  let st = s;
  for (const x of juntos) [st] = novoMov(st, { data: hoje, tipo: "estorno", valorCents: x.valorCents, unidade: x.unidade, contaOrigemId: x.contaDestinoId, contaDestinoId: x.contaOrigemId, categoria: x.categoria, descricao: `Estorno de ${x.id}`, usuarioId, confirmado: true, estornoDe: x.id, justificativa, recebivelId: x.recebivelId, repasseId: x.repasseId, contaPagarId: x.contaPagarId, ...(x.meio ? { meio: x.meio } : {}) });
  return ok(withFin(st, {
    recebiveis: st.fin.recebiveis.map((r) => r.id === m.recebivelId ? { ...r, pagoCents: Math.max(0, r.pagoCents - m.valorCents) } : r),
    contasPagar: st.fin.contasPagar.map((c) => c.id === m.contaPagarId ? { ...c, pagoCents: Math.max(0, c.pagoCents - m.valorCents) } : c),
    repasses: st.fin.repasses.map((p) => p.id === m.repasseId ? { ...p, pago: false, movimentoId: undefined } : p),
  }));
}

// ---------------- Transferências internas ----------------
export function transferir(s: State, d: { origemId: string; destinoId: string; valorCents: number; hoje: string; usuarioId: string }): Resultado {
  if (!temPermissao(s, d.usuarioId, "pagar_contas")) return erro("Sem permissão para transferir entre contas (peça ao gestor).");
  if (d.origemId === d.destinoId) return erro("Origem e destino devem ser diferentes.");
  const o = s.fin.contas.find((c) => c.id === d.origemId), t = s.fin.contas.find((c) => c.id === d.destinoId);
  if (!o || !t) return erro("Conta inválida.");
  if (t.ativa === false) return erro("A conta de destino está inativa.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  if (saldoConta(s, o.id) < d.valorCents) return erro("Saldo insuficiente na conta de origem.");
  const [st] = novoMov(s, { data: d.hoje, tipo: "transferencia", valorCents: d.valorCents, unidade: o.unidade ?? "Empresa", contaOrigemId: o.id, contaDestinoId: t.id, categoria: "transferencia_interna", descricao: `${o.nome} → ${t.nome}`, usuarioId: d.usuarioId, confirmado: true });
  return ok(st);
}

// ---------------- Contas a pagar ----------------
export type StatusPagar = "previsto" | "vencido" | "parcial" | "pago" | "cancelado";
export const abertoPagar = (c: { valorCents: number; pagoCents: number; cancelada?: boolean }) => (c.cancelada ? 0 : Math.max(0, c.valorCents - c.pagoCents));
export function statusPagar(c: { valorCents: number; pagoCents: number; cancelada?: boolean; vencimento: string }, hoje: string): StatusPagar {
  if (c.cancelada) return "cancelado";
  if (c.pagoCents >= c.valorCents) return "pago";
  if (c.vencimento < hoje) return "vencido";
  return c.pagoCents > 0 ? "parcial" : "previsto";
}

export function criarContaPagar(s: State, d: { fornecedor: string; categoria: string; unidade: string; descricao: string; vencimento: string; valorCents: number; recorrente: boolean; responsavelId: string; comprovante?: boolean; competencia?: string; formaPrevista?: FormaPagamento; contaPrevistaId?: string; recorrenciaId?: string; /** quem está lançando na tela (as contas geradas pelo sistema não informam) */ lancadoPorId?: string }): Resultado {
  if (!ativo(s, d.responsavelId)) return erro("Responsável inválido.");
  const passado = d.lancadoPorId ? barraDataPassada(s, d.lancadoPorId, d.vencimento, HOJE) : null;
  if (passado) return erro(passado);
  if (!d.fornecedor.trim()) return erro("Informe o fornecedor.");
  if (!d.categoria?.trim()) return erro("Escolha a categoria da despesa.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  if (d.competencia && !/^\d{4}-\d{2}$/.test(d.competencia)) return erro("Competência inválida (use mês/ano).");
  if (d.contaPrevistaId && !s.fin.contas.some((c) => c.id === d.contaPrevistaId)) return erro("Conta prevista inválida.");
  const [st, id] = nid(s, "CP");
  const { competencia, lancadoPorId: _quem, ...resto } = d;
  void _quem;
  return ok(withFin(st, { contasPagar: [...st.fin.contasPagar, { ...resto, id, competencia: competencia || d.vencimento.slice(0, 7), pagoCents: 0 }] }), id);
}

export function pagarConta(s: State, d: { contaPagarId: string; valorCents: number; contaId: string; hoje: string; usuarioId: string }): Resultado {
  const c = s.fin.contasPagar.find((x) => x.id === d.contaPagarId);
  if (!c) return erro("Conta a pagar não encontrada.");
  if (!temPermissao(s, d.usuarioId, "pagar_contas")) return erro("Sem permissão para pagar contas (peça ao gestor).");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  if (d.valorCents > abertoPagar(c)) return erro("Valor maior que o saldo em aberto da conta.");
  const contaPg = s.fin.contas.find((x) => x.id === d.contaId);
  if (!contaPg) return erro("Conta de pagamento inválida.");
  if (contaPg.ativa === false) return erro("Esta conta está inativa.");
  if (saldoConta(s, d.contaId) < d.valorCents) return erro("Saldo insuficiente na conta escolhida.");
  let [st] = novoMov(s, { data: d.hoje, tipo: "saida", valorCents: d.valorCents, unidade: c.unidade, contaOrigemId: d.contaId, categoria: c.categoria, descricao: `${c.fornecedor} — ${c.descricao}`, usuarioId: d.usuarioId, confirmado: true, contaPagarId: c.id });
  const pago = c.pagoCents + d.valorCents;
  st = withFin(st, { contasPagar: st.fin.contasPagar.map((x) => x.id === c.id ? { ...x, pagoCents: pago } : x) });
  if (c.recorrente && pago >= c.valorCents) { // gera a competência seguinte
    const r = criarContaPagar(st, { fornecedor: c.fornecedor, categoria: c.categoria, unidade: c.unidade, descricao: c.descricao, vencimento: addMonths(c.vencimento, 1), valorCents: c.valorCents, recorrente: true, responsavelId: c.responsavelId });
    if (r.ok) st = r.state;
  }
  return ok(st);
}

export function cancelarContaPagar(s: State, id: string, usuarioId: string): Resultado {
  if (!gerencia(s, usuarioId)) return erro("Cancelar exige gerente/gestor.");
  const c = s.fin.contasPagar.find((x) => x.id === id);
  if (!c || c.pagoCents > 0) return erro("Só contas sem pagamento podem ser canceladas (use estorno).");
  return ok(withFin(s, { contasPagar: s.fin.contasPagar.map((x) => x.id === id ? { ...x, cancelada: true } : x) }));
}

// ---------------- Repasse de taxas estaduais ----------------
export const recebidoDaVenda = (s: State, vendaId: string) => s.fin.recebiveis.filter((r) => r.vendaId === vendaId).reduce((a, r) => a + r.pagoCents, 0);

/** Paga a taxa ao Detran por qualquer conta autorizada; baixa a obrigação (não é despesa operacional). */
export function pagarRepasse(s: State, d: { repasseId: string; contaId: string; hoje: string; usuarioId: string }): Resultado {
  const p = s.fin.repasses.find((x) => x.id === d.repasseId);
  if (!p) return erro("Obrigação de repasse não encontrada.");
  if (p.pago) return erro("Repasse já pago.");
  if (!temPermissao(s, d.usuarioId, "pagar_contas")) return erro("Sem permissão para pagar repasses (peça ao gestor).");
  if (recebidoDaVenda(s, p.vendaId) < p.valorCents) return erro("O aluno ainda não pagou (confirmado) o suficiente para cobrir esta taxa.");
  if (!s.fin.contas.find((c) => c.id === d.contaId)) return erro("Conta de pagamento inválida.");
  if (saldoConta(s, d.contaId) < p.valorCents) return erro("Saldo insuficiente na conta escolhida.");
  const [st, mov] = novoMov(s, { data: d.hoje, tipo: "saida", valorCents: p.valorCents, unidade: p.unidade, contaOrigemId: d.contaId, categoria: "repasse_detran", descricao: `Repasse de taxa — venda ${p.vendaId}`, usuarioId: d.usuarioId, confirmado: true, repasseId: p.id });
  return ok(withFin(st, { repasses: st.fin.repasses.map((x) => x.id === p.id ? { ...x, pago: true, movimentoId: mov.id, contaPagamentoId: d.contaId } : x) }));
}

// ---------------- Fechamento diário, envelope, cofre e banco ----------------
export function fecharCaixa(s: State, d: { contaId: string; data: string; contadoCents: number; justificativa?: string; usuarioId: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  if (!(conta.donoId === d.usuarioId && ativo(s, d.usuarioId)) && !gerencia(s, d.usuarioId)) return erro("Só o dono do caixa ou gerente/gestor fecha este caixa.");
  if (!Number.isInteger(d.contadoCents) || d.contadoCents < 0) return erro("Informe o valor contado.");
  if (s.fin.fechamentos.some((f) => f.contaId === d.contaId && f.status === "lacrado")) return erro("Já existe um envelope lacrado deste caixa aguardando conferência.");
  const esperado = saldoConta(s, d.contaId);
  const dif = d.contadoCents - esperado;
  if (dif !== 0 && !d.justificativa?.trim()) return erro("Há diferença entre o contado e o esperado: informe a justificativa.");
  const [st, id] = nid(s, "FC");
  const f: Fechamento = { id, contaId: d.contaId, data: d.data, esperadoCents: esperado, contadoCents: d.contadoCents, diferencaCents: dif, valorEnvelopeCents: Math.min(d.contadoCents, esperado), justificativa: d.justificativa, fechadoPorId: d.usuarioId, status: "lacrado" };
  return ok(withFin(st, { fechamentos: [...st.fin.fechamentos, f] }), id);
}

/** Conferência INDEPENDENTE: quem confere não pode ser quem fechou. Envelope vai do caixa ao cofre (transferência, não receita). */
export function entregarCofre(s: State, d: { fechamentoId: string; conferenteId: string; hoje: string }): Resultado {
  const f = s.fin.fechamentos.find((x) => x.id === d.fechamentoId);
  if (!f || f.status !== "lacrado") return erro("Envelope não está lacrado aguardando conferência.");
  if (!ativo(s, d.conferenteId)) return erro("Conferente inválido.");
  if (d.conferenteId === f.fechadoPorId) return erro("A conferência deve ser feita por outra pessoa.");
  const cofre = s.fin.contas.find((c) => c.tipo === "cofre");
  if (!cofre) return erro("Cofre não cadastrado.");
  let st = s;
  if (f.valorEnvelopeCents > 0) {
    [st] = novoMov(st, { data: d.hoje, tipo: "transferencia", valorCents: f.valorEnvelopeCents, unidade: s.fin.contas.find((c) => c.id === f.contaId)?.unidade ?? "Empresa", contaOrigemId: f.contaId, contaDestinoId: cofre.id, categoria: "transferencia_interna", descricao: `Envelope ${f.id} → cofre`, usuarioId: d.conferenteId, confirmado: true });
  }
  return ok(withFin(st, { fechamentos: st.fin.fechamentos.map((x) => x.id === f.id ? { ...x, status: "no_cofre", conferidoPorId: d.conferenteId } : x) }));
}

export function depositarBanco(s: State, d: { fechamentoId: string; bancoId: string; hoje: string; usuarioId: string }): Resultado {
  const f = s.fin.fechamentos.find((x) => x.id === d.fechamentoId);
  if (!f || f.status !== "no_cofre") return erro("Só envelopes que estão no cofre podem ser depositados.");
  if (!gerencia(s, d.usuarioId)) return erro("Depósito exige gerente/gestor.");
  const banco = s.fin.contas.find((c) => c.id === d.bancoId && c.tipo === "banco");
  const cofre = s.fin.contas.find((c) => c.tipo === "cofre");
  if (!banco || !cofre) return erro("Conta bancária inválida.");
  let st = s;
  if (f.valorEnvelopeCents > 0) [st] = novoMov(st, { data: d.hoje, tipo: "transferencia", valorCents: f.valorEnvelopeCents, unidade: "Empresa", contaOrigemId: cofre.id, contaDestinoId: banco.id, categoria: "transferencia_interna", descricao: `Depósito do envelope ${f.id}`, usuarioId: d.usuarioId, confirmado: true });
  return ok(withFin(st, { fechamentos: st.fin.fechamentos.map((x) => x.id === f.id ? { ...x, status: "depositado", bancoId: banco.id } : x) }));
}

// ---------------- Renegociação ----------------
/** Substitui obrigações antigas pelo acordo; pagamentos já feitos permanecem (não reinicia nem cobra em dobro). */
export function renegociar(s: State, d: { recebiveisIds: string[]; entradaCents: number; entradaMeio: FormaPagamento; parcelas: number; primeiroVencimento: string; meio: FormaPagamento; acordoFormalizado: boolean; usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Renegociação exige gerente/gestor.");
  if (!ehFormaDePagar(d.entradaMeio)) return erro("A entrada é em dinheiro, Pix ou cartão.");
  if (!d.acordoFormalizado) return erro("Formalize o acordo (assinatura) antes de renegociar.");
  const olds = d.recebiveisIds.map((id) => s.fin.recebiveis.find((r) => r.id === id));
  if (olds.length === 0 || olds.some((r) => !r)) return erro("Selecione recebíveis válidos.");
  const rs = olds as Recebivel[];
  if (rs.some((r) => abertoRecebivel(r) <= 0)) return erro("Há recebível sem saldo em aberto na seleção.");
  if (new Set(rs.map((r) => r.alunoId)).size > 1) return erro("Renegocie recebíveis de um único aluno por vez.");
  if (new Set(rs.map((r) => r.vendaId)).size > 1) return erro("Faça um acordo por compra: juntar compras diferentes mudaria o que já foi pago em cada uma.");
  const passado = barraDataPassada(s, d.usuarioId, d.primeiroVencimento, d.hoje);
  if (passado) return erro(passado);
  if (rs.some((r) => pendenteDe(s, r.id) > 0)) return erro("Há pagamento aguardando confirmação nestas parcelas. Confirme ou marque \"Não caiu\" antes de renegociar.");
  const saldo = rs.reduce((a, r) => a + abertoRecebivel(r), 0);
  if (!Number.isInteger(d.entradaCents) || d.entradaCents <= 0) return erro("A renegociação exige uma entrada.");
  if (d.entradaCents > saldo) return erro("A entrada não pode superar o saldo renegociado.");
  const restante = saldo - d.entradaCents;
  const n = restante > 0 ? Math.max(1, Math.floor(d.parcelas)) : 0;
  let st = s; const novos: Recebivel[] = [];
  const add = (descricao: string, valorCents: number, vencimento: string, meio: FormaPagamento) => {
    let id: string; [st, id] = nid(st, "R");
    novos.push({ id, vendaId: rs[0].vendaId, alunoId: rs[0].alunoId, unidade: rs[0].unidade, descricao, valorCents, vencimento, meio, pagoCents: 0 });
  };
  add("Entrada da renegociação", d.entradaCents, d.hoje, d.entradaMeio);
  if (n > 0) { const base = Math.floor(restante / n), resto = restante - base * n; for (let i = 0; i < n; i++) add(`Renegociação ${i + 1}/${n}`, base + (i === 0 ? resto : 0), addMonths(d.primeiroVencimento, i), d.meio); }
  const marca = novos[0].id;
  const ids = new Set(rs.map((r) => r.id));
  return ok(withFin(st, { recebiveis: [...st.fin.recebiveis.map((r) => ids.has(r.id) ? { ...r, substituidoPor: marca } : r), ...novos] }), marca);
}

// ---------------- Créditos ----------------
/** Parcelas vencidas que ainda faltam cobrar: o que já tem pagamento aguardando confirmação fica de fora. */
export const vencidasParaCobrar = (s: State, hoje: string, unidade?: string) =>
  s.fin.recebiveis.filter((r) => !r.substituidoPor && !r.cancelado && r.vencimento < hoje && (!unidade || r.unidade === unidade) && abertoRecebivel(r) - pendenteDe(s, r.id) > 0);
export const cobrancaExtra = (r: { extra?: boolean; descricao: string }) => !!r.extra || r.descricao.startsWith("Prorrogação do contrato");
export function percentualPago(s: State, vendaId: string): number {
  const rs = s.fin.recebiveis.filter((r) => r.vendaId === vendaId && !cobrancaExtra(r));
  const pago = rs.reduce((a, r) => a + r.pagoCents, 0);
  const aberto = rs.reduce((a, r) => a + abertoRecebivel(r), 0);
  return pago + aberto === 0 ? 0 : pago / (pago + aberto);
}
/**
 * Quanto da compra já libera créditos. Cada pagamento confirmado se divide na proporção do valor líquido de cada item, taxas
 * oficiais incluídas: a parte das taxas vai para o repasse e não libera aula; a parte de cada serviço libera a mesma fração dele.
 * Cobrança à parte (prorrogação, diferença de conversão) fica fora da conta. Compra de graça libera tudo, sem dividir por zero.
 */
export function percentualParaCreditos(s: State, vendaId: string): number {
  const venda = s.vendas.find((v) => v.id === vendaId);
  if (venda && venda.comercialCents + venda.taxasCents === 0) return 1;
  return percentualPago(s, vendaId);
}
export function liberadoPorPolitica(servico: ServicoCredito, contratado: number, pct: number): number {
  const p = POLITICA_LIBERACAO[servico];
  if (p.modo === "proporcional") return Math.floor(contratado * pct + 1e-9);
  return pct + 1e-9 >= p.pct ? contratado : 0;
}

export function podeAgendar(s: State, alunoId: string, hoje: string): { ok: boolean; motivo?: string } {
  const atrasado = s.fin.recebiveis.some((r) => r.alunoId === alunoId && abertoRecebivel(r) > 0 && addDays(r.vencimento, TOLERANCIA_ATRASO_DIAS) < hoje);
  if (atrasado) return { ok: false, motivo: `Parcela em atraso há mais de ${TOLERANCIA_ATRASO_DIAS} dias: novos agendamentos bloqueados (aulas já marcadas permanecem).` };
  const cts = s.fin.contratos.filter((c) => c.alunoId === alunoId);
  if (cts.length > 0 && cts.every((c) => contratoVencido(c, hoje))) return { ok: false, motivo: "Contrato vencido: novos usos bloqueados até prorrogação autorizada (histórico e créditos preservados)." };
  return { ok: true };
}

export interface LinhaCarteira { vendaId: string; conversaoId?: string; convertido: number; servico: ServicoCredito; categoria?: string; cambio?: Cambio; contratado: number; liberado: number; utilizado: number; disponivel: number; bloqueado: number; estornado: number }
export function carteira(s: State, alunoId: string): LinhaCarteira[] {
  return s.fin.creditos.filter((c) => c.alunoId === alunoId).map((c) => {
    const efetivo = c.contratado - (c.convertido ?? 0);
    const cobranca = c.cobrancaId ? s.fin.recebiveis.find((r) => r.id === c.cobrancaId) : undefined;
    // crédito convertido só libera depois da diferença paga
    const liberado = cobranca && abertoRecebivel(cobranca) > 0 ? 0 : liberadoPorPolitica(c.servico, efetivo, percentualParaCreditos(s, c.vendaId));
    return { vendaId: c.vendaId, conversaoId: c.conversaoId, convertido: c.convertido ?? 0, servico: c.servico, categoria: c.categoria, cambio: c.cambio, contratado: efetivo, liberado, utilizado: c.utilizado, disponivel: Math.max(0, liberado - c.utilizado), bloqueado: Math.max(0, efetivo - liberado), estornado: c.estornado };
  });
}

/** Linhas com mais aulas usadas ou marcadas do que o pagamento libera (ex.: depois de um estorno). Nada é desmarcado sozinho. */
export const creditosDescobertos = (s: State) =>
  [...new Set(s.fin.creditos.filter((c) => c.servico === "aula_pratica" && c.utilizado > 0 && s.fin.recebiveis.some((r) => r.vendaId === c.vendaId)).map((c) => c.alunoId))]
    .flatMap((alunoId) => carteira(s, alunoId).filter((l) => l.servico === "aula_pratica" && l.utilizado > l.liberado && s.fin.recebiveis.some((r) => r.vendaId === l.vendaId)).map((l) => ({ alunoId, vendaId: l.vendaId, categoria: l.categoria, cambio: l.cambio, excesso: l.utilizado - l.liberado })));

/** Simula o que será liberado se o aluno pagar mais `adicionalCents` desta venda. */
export function simularLiberacao(s: State, vendaId: string, adicionalCents: number): { servico: ServicoCredito; categoria?: string; agora: number; depois: number; contratado: number }[] {
  const rs = s.fin.recebiveis.filter((r) => r.vendaId === vendaId);
  const pago = rs.reduce((a, r) => a + r.pagoCents, 0), aberto = rs.reduce((a, r) => a + abertoRecebivel(r), 0);
  const total = pago + aberto;
  const adic = Math.min(Math.max(0, adicionalCents), aberto);
  const pct = (x: number) => (total ? x / total : 0);
  return s.fin.creditos.filter((c) => c.vendaId === vendaId).map((c) => ({
    servico: c.servico, categoria: c.categoria, contratado: c.contratado - (c.convertido ?? 0),
    agora: liberadoPorPolitica(c.servico, c.contratado - (c.convertido ?? 0), pct(pago)),
    depois: liberadoPorPolitica(c.servico, c.contratado - (c.convertido ?? 0), pct(pago + adic)),
  }));
}

/** Exames só consomem crédito após a MARCAÇÃO OFICIAL registrada (pré-lista não consome). */
export function consumirCredito(s: State, d: { alunoId: string; servico: ServicoCredito; categoria?: string; cambio?: Cambio; qtd: number; hoje: string; marcacaoOficial?: boolean }): Resultado {
  if (!Number.isInteger(d.qtd) || d.qtd <= 0) return erro("Quantidade inválida.");
  if ((d.servico === "exame_teorico" || d.servico === "exame_pratico") && !d.marcacaoOficial) return erro("Crédito de exame só é consumido após a marcação oficial registrada (pré-lista não consome).");
  const pode = podeAgendar(s, d.alunoId, d.hoje);
  if (!pode.ok) return erro(pode.motivo!);
  const daCategoria = (c?: string) => !d.categoria || c === d.categoria || c === undefined; // crédito sem categoria vale para qualquer uma
  const daCambio = (c?: Cambio) => !d.cambio || c === undefined || c === d.cambio; // crédito sem câmbio vale para os dois
  // aula prática exige a mesma categoria e o mesmo câmbio; exame aceita crédito geral
  const serve = (l: LinhaCarteira) => d.servico === "aula_pratica" && d.categoria ? l.categoria === d.categoria && (!temCambio(d.categoria) || l.cambio === d.cambio) : daCategoria(l.categoria) && daCambio(l.cambio);
  // a ordem da carteira é a ordem das compras: a mais antiga é usada primeiro
  const linhas = carteira(s, d.alunoId).filter((l) => l.servico === d.servico && serve(l) && l.disponivel > 0);
  if (linhas.reduce((a, l) => a + l.disponivel, 0) < d.qtd) return erro(d.categoria ? `${d.servico === "aula_pratica" ? "Aulas liberadas" : "Créditos liberados"} insuficientes em ${rotuloModalidade(d.categoria, d.cambio)}.` : "Créditos liberados insuficientes para este serviço.");
  let falta = d.qtd; const creditos = s.fin.creditos.map((c) => ({ ...c }));
  let usada: { vendaId: string; conversaoId?: string } | undefined;
  for (const l of linhas) {
    if (falta <= 0) break;
    const uso = Math.min(falta, l.disponivel);
    const c = creditos.find((x) => x.alunoId === d.alunoId && x.vendaId === l.vendaId && x.conversaoId === l.conversaoId && x.servico === d.servico && x.categoria === l.categoria && x.cambio === l.cambio)!;
    c.utilizado += uso; falta -= uso;
    usada ??= { vendaId: l.vendaId, ...(l.conversaoId ? { conversaoId: l.conversaoId } : {}) };
  }
  return { ok: true, state: withFin(s, { creditos }), id: usada ? `${usada.vendaId}|${usada.conversaoId ?? ""}` : undefined };
}

export function estornarCredito(s: State, d: { alunoId: string; vendaId: string; servico: ServicoCredito; categoria?: string; qtd: number; justificativa: string; aprovadorId: string }): Resultado {
  if (!gerencia(s, d.aprovadorId)) return erro("Estorno de crédito exige gerente/gestor.");
  if (!d.justificativa.trim()) return erro("Justificativa obrigatória.");
  const c = s.fin.creditos.find((x) => x.alunoId === d.alunoId && x.vendaId === d.vendaId && x.servico === d.servico && (d.categoria === undefined || x.categoria === d.categoria));
  if (!c || d.qtd <= 0 || d.qtd > c.utilizado) return erro("Não há créditos utilizados suficientes para estornar.");
  return ok(withFin(s, { creditos: s.fin.creditos.map((x) => x === c ? { ...x, utilizado: x.utilizado - d.qtd, estornado: x.estornado + d.qtd } : x) }));
}

// ---------------- Contratos (ZapSign SIMULADO em sandbox) ----------------
export const contratoVencido = (c: Contrato, hoje: string) => c.fim < hoje;

export function gerarContrato(s: State, matriculaId: string, hoje: string): State {
  const m = s.matriculas.find((x) => x.id === matriculaId);
  const v = s.vendas.find((x) => x.id === m?.vendaId);
  if (!m || !v || s.fin.contratos.some((c) => c.matriculaId === matriculaId)) return s;
  const [st, id] = nid(s, "CT");
  const pacote = v.itens.map((l) => itemDaLinha(st, l)).find((i) => i?.grupo === "pacote")?.nome ?? "Pacote";
  const c: Contrato = { id, matriculaId, alunoId: m.alunoId, pacote, valorCents: v.comercialCents, inicio: hoje, fim: addMonths(hoje, PRAZO_CONTRATO_MESES), assinatura: "rascunho", prorrogacoes: [] };
  return withFin(st, { contratos: [...st.fin.contratos, c] });
}

export function enviarParaAssinatura(s: State, contratoId: string): Resultado {
  const c = s.fin.contratos.find((x) => x.id === contratoId);
  if (!c) return erro("Contrato não encontrado.");
  if (c.assinatura !== "rascunho") return erro("Contrato já foi enviado para assinatura.");
  // SIMULAÇÃO: nenhuma chamada real à ZapSign. Escolha de conta (própria ou central) e custos seguem pendentes.
  return ok(withFin(s, { contratos: s.fin.contratos.map((x) => x.id === contratoId ? { ...x, assinatura: "enviado", zapsign: { docId: `SIM-${contratoId}`, link: `simulado://sandbox/${contratoId}` } } : x) }));
}

/** Registra que o contrato foi criado DE VERDADE no ZapSign (sandbox ou produção) e guarda o código e o link de assinatura. */
export function registrarEnvioZapsign(s: State, contratoId: string, d: { docToken: string; signUrl?: string | null; ambiente: "sandbox" | "producao"; emailEnviado: boolean }): Resultado {
  const c = s.fin.contratos.find((x) => x.id === contratoId);
  if (!c) return erro("Contrato não encontrado.");
  if (c.assinatura !== "rascunho") return erro("Contrato já foi enviado para assinatura.");
  if (!d.docToken.trim()) return erro("O ZapSign não devolveu o código do documento.");
  return ok(withFin(s, { contratos: s.fin.contratos.map((x) => x.id === contratoId ? { ...x, assinatura: "enviado", zapsign: { docId: d.docToken, link: d.signUrl ?? "", real: true, ambiente: d.ambiente, emailEnviado: d.emailEnviado } } : x) }));
}

/** Confirma a assinatura de um contrato do ZapSign de verdade, a partir da situação que o próprio ZapSign informou. */
export function confirmarAssinaturaZapsign(s: State, contratoId: string, d: { situacao: string; em: string }): Resultado {
  const c = s.fin.contratos.find((x) => x.id === contratoId);
  if (!c?.zapsign?.real) return erro("Este contrato não foi enviado ao ZapSign de verdade.");
  if (c.assinatura === "assinado") return ok(s);
  if (d.situacao !== "assinado") return erro("O ZapSign ainda não registrou a assinatura.");
  return ok(withFin(s, { contratos: s.fin.contratos.map((x) => x.id === contratoId ? { ...x, assinatura: "assinado", zapsign: { ...x.zapsign!, confirmadoEm: d.em } } : x) }));
}

export function registrarAssinatura(s: State, contratoId: string): Resultado {
  const c = s.fin.contratos.find((x) => x.id === contratoId);
  if (!c || c.assinatura !== "enviado") return erro("Só contratos enviados podem receber a assinatura.");
  if (c.zapsign?.real) return erro("Este contrato está no ZapSign de verdade: a assinatura só vale quando o ZapSign confirmar (botão “Atualizar situação”).");
  return ok(withFin(s, { contratos: s.fin.contratos.map((x) => x.id === contratoId ? { ...x, assinatura: "assinado" } : x) }));
}

/** Prorroga o prazo. Gratuita ou paga; NUNCA cria créditos automaticamente. */
export function prorrogar(s: State, d: { contratoId: string; meses: number; tipo: ProrrogacaoTipo; valorCents: number; aprovadorId: string; hoje: string }): Resultado {
  const c = s.fin.contratos.find((x) => x.id === d.contratoId);
  if (!c) return erro("Contrato não encontrado.");
  if (!gerencia(s, d.aprovadorId)) return erro("Prorrogação exige gerente/gestor.");
  if (!Number.isInteger(d.meses) || d.meses < 1 || d.meses > 24) return erro("Informe de 1 a 24 meses.");
  if (d.tipo === "gratuita" && d.valorCents !== 0) return erro("Prorrogação gratuita não tem valor.");
  if (d.tipo === "paga" && (!Number.isInteger(d.valorCents) || d.valorCents <= 0)) return erro("Prorrogação paga exige valor.");
  const m = s.matriculas.find((x) => x.id === c.matriculaId)!;
  const base = contratoVencido(c, d.hoje) ? d.hoje : c.fim;
  let st = s;
  if (d.tipo === "paga") {
    let id: string; [st, id] = nid(st, "R");
    const rec: Recebivel = { id, vendaId: m.vendaId, alunoId: c.alunoId, unidade: s.vendas.find((v) => v.id === m.vendaId)?.unidade ?? "Empresa", descricao: `Prorrogação do contrato ${c.id}`, valorCents: d.valorCents, vencimento: d.hoje, meio: "dinheiro", pagoCents: 0, extra: true };
    st = withFin(st, { recebiveis: [...st.fin.recebiveis, rec] });
  }
  const contratos = st.fin.contratos.map((x) => x.id === c.id ? { ...x, fim: addMonths(base, d.meses), prorrogacoes: [...x.prorrogacoes, { em: d.hoje, meses: d.meses, tipo: d.tipo, valorCents: d.valorCents, aprovadorId: d.aprovadorId }] } : x);
  return ok(withFin(st, { contratos }));
}

// ---------------- Fluxo de caixa ----------------
export interface FluxoResumo {
  saldoInicial: number; entradas: number; saidas: number; repassesPagos: number; saldoFinal: number;
  recebiveisFuturos: number; recebiveisVencidos: number; contasAPagar: number; despesasVencidas: number;
  cofre: number; bancos: number; caixas: number; repassesPendentes: number; pendentesConfirmacao: number;
  projecao: { dias: number; saldoAtual: number; entradasPrevistas: number; saidasPrevistas: number; repasses: number; projetado: number }[];
}
const grupoMov = (m: Movimento) => m.categoria === "repasse_detran" ? "repasse" : m.categoria === "recebimento" || m.categoria === "outra_entrada" || m.categoria === "acrescimo_cartao" ? "entrada" : "saida";

export function fluxoCaixa(s: State, f: { de: string; ate: string; hoje: string; unidade?: string }): FluxoResumo {
  const un = (u: string) => !f.unidade || u === f.unidade;
  const contas = f.unidade ? s.fin.contas.filter((c) => c.unidade === f.unidade) : s.fin.contas;
  const saldoDe = (ate?: string, antes = false) => contas.reduce((a, c) => a + saldoConta(s, c.id, antes ? addDays(f.de, -1) : ate), 0);
  let entradas = 0, saidas = 0, repasses = 0;
  for (const m of s.fin.movimentos) {
    if (!m.confirmado || m.tipo === "transferencia" || m.data < f.de || m.data > f.ate || !un(m.unidade)) continue;
    const v = (m.contaDestinoId ? 1 : -1) * m.valorCents; // estorno de entrada fica negativo; de saída, positivo
    const g = grupoMov(m);
    if (g === "entrada") entradas += v; else if (g === "repasse") repasses -= v; else saidas -= v;
  }
  const rec = s.fin.recebiveis.filter((r) => un(r.unidade) && abertoRecebivel(r) > 0);
  const pagar = s.fin.contasPagar.filter((c) => un(c.unidade) && abertoPagar(c) > 0);
  const soma = <T,>(l: T[], fn: (x: T) => number) => l.reduce((a, x) => a + fn(x), 0);
  const repPend = soma(s.fin.repasses.filter((p) => !p.pago && un(p.unidade)), (p) => p.valorCents);
  const saldoAtual = contas.reduce((a, c) => a + saldoConta(s, c.id, f.hoje), 0);
  const projecao = [7, 30, 90].map((dias) => {
    const lim = addDays(f.hoje, dias);
    const entradasPrevistas = soma(rec.filter((r) => r.vencimento >= f.hoje && r.vencimento <= lim), abertoRecebivel);
    const saidasPrevistas = soma(pagar.filter((c) => c.vencimento <= lim), abertoPagar);
    return { dias, saldoAtual, entradasPrevistas, saidasPrevistas, repasses: repPend, projetado: saldoAtual + entradasPrevistas - saidasPrevistas - repPend };
  });
  return {
    saldoInicial: saldoDe(undefined, true), entradas, saidas, repassesPagos: repasses, saldoFinal: saldoDe(f.ate),
    recebiveisFuturos: soma(rec.filter((r) => r.vencimento >= f.hoje), abertoRecebivel), recebiveisVencidos: soma(rec.filter((r) => r.vencimento < f.hoje), abertoRecebivel),
    contasAPagar: soma(pagar, abertoPagar), despesasVencidas: soma(pagar.filter((c) => c.vencimento < f.hoje), abertoPagar),
    cofre: soma(contas.filter((c) => c.tipo === "cofre"), (c) => saldoConta(s, c.id, f.hoje)), bancos: soma(contas.filter((c) => c.tipo === "banco" || c.tipo === "pix" || c.tipo === "cartao"), (c) => saldoConta(s, c.id, f.hoje)),
    caixas: soma(contas.filter((c) => c.tipo === "caixa"), (c) => saldoConta(s, c.id, f.hoje)), repassesPendentes: repPend,
    pendentesConfirmacao: soma(s.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && un(m.unidade)), (m) => m.valorCents),
    projecao,
  };
}

export type { Credito };

// ======================= Fase 6, bloco 2 — complementos do financeiro =======================
/** Categorias de despesa (as de cima viram filtros e relatórios). */
export const CATEGORIAS_DESPESA: { id: string; label: string }[] = [
  { id: "aluguel", label: "Aluguel" }, { id: "energia", label: "Energia" }, { id: "agua", label: "Água" }, { id: "internet", label: "Internet / telefone" },
  { id: "salarios", label: "Salários" }, { id: "encargos", label: "Encargos" }, { id: "comissoes", label: "Comissões" }, { id: "combustivel", label: "Combustível" },
  { id: "manutencao", label: "Manutenção" }, { id: "pneus", label: "Pneus" }, { id: "seguros", label: "Seguros" }, { id: "impostos", label: "Impostos e taxas" },
  { id: "marketing", label: "Marketing" }, { id: "sistemas", label: "Sistemas" }, { id: "fornecedores", label: "Fornecedores" }, { id: "administrativas", label: "Administrativas" },
  { id: "taxas_cartao", label: "Taxas de cartão" }, { id: "material", label: "Material" }, { id: "outros", label: "Outros" },
];
export const nomeCategoria = (id: string) => CATEGORIAS_DESPESA.find((c) => c.id === id)?.label ?? id;

// ---------------- Contas financeiras ----------------
export const NOME_TIPO_CONTA: Record<Conta["tipo"], string> = { caixa: "Caixa físico", cofre: "Cofre", banco: "Conta bancária", pix: "Recebimento Pix", cartao: "Liquidação de cartão" };
export const contaAtiva = (c: Conta) => c.ativa !== false;

export function criarConta(s: State, d: { nome: string; tipo: Conta["tipo"]; unidade?: string; donoId?: string; saldoInicialCents: number; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Criar conta exige gerente/gestor.");
  const nome = d.nome.trim();
  if (nome.length < 3) return erro("Informe o nome da conta.");
  if (s.fin.contas.some((c) => c.nome.toLowerCase() === nome.toLowerCase())) return erro("Já existe uma conta com esse nome.");
  if (!Number.isInteger(d.saldoInicialCents) || d.saldoInicialCents < 0) return erro("Saldo inicial inválido.");
  if (d.tipo === "caixa" && (!d.donoId || !ativo(s, d.donoId))) return erro("Caixa físico precisa de um responsável (atendente).");
  if (d.tipo === "cofre" && s.fin.contas.some((c) => c.tipo === "cofre" && contaAtiva(c))) return erro("Já existe um cofre ativo.");
  const [st, id] = nid(s, d.tipo === "caixa" ? "CX" : d.tipo === "cofre" ? "COF" : d.tipo === "pix" ? "PIX" : d.tipo === "cartao" ? "CRT" : "BCO");
  return ok(withFin(st, { contas: [...st.fin.contas, { id, nome, tipo: d.tipo, saldoInicialCents: d.saldoInicialCents, ...(d.unidade ? { unidade: d.unidade } : {}), ...(d.donoId ? { donoId: d.donoId } : {}) }] }), id);
}

/** Renomear ou ativar/desativar. Desativar só com saldo zerado e sem recebimento aguardando confirmação (o histórico continua). */
export function alterarConta(s: State, contaId: string, d: { nome?: string; ativa?: boolean; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Alterar conta exige gerente/gestor.");
  const c = s.fin.contas.find((x) => x.id === contaId);
  if (!c) return erro("Conta não encontrada.");
  if (d.nome !== undefined && d.nome.trim().length < 3) return erro("Informe o nome da conta.");
  if (d.ativa === false) {
    if (saldoConta(s, c.id) !== 0) return erro("Para desativar, a conta precisa estar com saldo zerado (transfira o saldo antes).");
    if (s.fin.movimentos.some((m) => !m.confirmado && !m.rejeitado && m.contaDestinoId === c.id)) return erro("Há recebimento aguardando confirmação nesta conta.");
  }
  return ok(withFin(s, { contas: s.fin.contas.map((x) => (x.id === c.id ? { ...x, ...(d.nome !== undefined ? { nome: d.nome.trim() } : {}), ...(d.ativa !== undefined ? { ativa: d.ativa } : {}) } : x)) }));
}

// ---------------- Situação das parcelas ----------------
export type SituacaoParcela = "a_vencer" | "vence_hoje" | "vencida" | "paga" | "renegociada" | "cancelada";
export const NOME_SITUACAO: Record<SituacaoParcela, string> = { a_vencer: "A vencer", vence_hoje: "Vence hoje", vencida: "Vencida", paga: "Paga", renegociada: "Renegociada", cancelada: "Cancelada" };
/** Situação da parcela e se ela está parcialmente paga. Inadimplência = só saldo vencido e não quitado. */
export function situacaoParcela(r: Recebivel, hoje: string): { situacao: SituacaoParcela; parcial: boolean } {
  const parcial = r.pagoCents > 0 && r.pagoCents < r.valorCents;
  if (r.substituidoPor) return { situacao: "renegociada", parcial };
  if (r.cancelado) return { situacao: "cancelada", parcial };
  if (r.pagoCents >= r.valorCents) return { situacao: "paga", parcial: false };
  if (r.vencimento < hoje) return { situacao: "vencida", parcial };
  if (r.vencimento === hoje) return { situacao: "vence_hoje", parcial };
  return { situacao: "a_vencer", parcial };
}

// ---------------- Contas a pagar: alterar uma ----------------
export function alterarContaPagar(s: State, id: string, d: { descricao?: string; fornecedor?: string; categoria?: string; unidade?: string; competencia?: string; vencimento?: string; valorCents?: number; formaPrevista?: FormaPagamento; contaPrevistaId?: string; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Alterar conta a pagar exige gerente/gestor.");
  const c = s.fin.contasPagar.find((x) => x.id === id);
  if (!c || c.cancelada) return erro("Conta a pagar não encontrada.");
  if (d.valorCents !== undefined && (!Number.isInteger(d.valorCents) || d.valorCents <= 0)) return erro("Informe um valor maior que zero.");
  if (d.valorCents !== undefined && d.valorCents < c.pagoCents) return erro("O valor não pode ficar menor que o já pago.");
  if (d.categoria !== undefined && !d.categoria.trim()) return erro("Escolha a categoria da despesa.");
  const passado = d.vencimento !== undefined && d.vencimento !== c.vencimento ? barraDataPassada(s, d.usuarioId, d.vencimento, HOJE) : null;
  if (passado) return erro(passado);
  if (d.competencia && !/^\d{4}-\d{2}$/.test(d.competencia)) return erro("Competência inválida (use mês/ano).");
  const { usuarioId, ...patch } = d;
  void usuarioId;
  const limpo = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<ContaPagar>;
  if (c.recorrenciaId && !c.ocorrencia && limpo.vencimento && limpo.vencimento !== c.vencimento) limpo.ocorrencia = c.vencimento;
  return ok(withFin(s, { contasPagar: s.fin.contasPagar.map((x) => (x.id === id ? { ...x, ...limpo } : x)) }));
}

// ---------------- Despesas recorrentes ----------------
/** Vencimentos de uma recorrência do início até "ate" (mensal mantém o dia; dia 31 vira o último dia dos meses curtos). */
export function vencimentosRecorrencia(rec: Recorrencia, ate: string): string[] {
  const r: string[] = [];
  const lim = rec.fim && rec.fim < ate ? rec.fim : ate;
  for (let i = 0; i < 600; i++) {
    const v = rec.frequencia === "semanal" ? addDays(rec.inicio, 7 * i) : addMonths(rec.inicio, rec.frequencia === "mensal" ? i : 12 * i);
    if (v > lim) break;
    r.push(v);
  }
  return r;
}

/** Gera as contas a pagar das recorrências ativas até "hoje + horizonte". Pode rodar quantas vezes quiser: nunca duplica (nem recria ocorrência cancelada). */
export function gerarRecorrencias(s: State, hoje: string, horizonteDias = 60): State {
  let st = s;
  const ate = addDays(hoje, horizonteDias);
  for (const rec of s.fin.recorrencias ?? []) {
    if (!rec.ativa) continue;
    for (const v of vencimentosRecorrencia(rec, ate)) {
      if (st.fin.contasPagar.some((c) => c.recorrenciaId === rec.id && (c.ocorrencia ?? c.vencimento) === v)) continue;
      const r = criarContaPagar(st, { fornecedor: rec.fornecedor, categoria: rec.categoria, unidade: rec.unidade, descricao: rec.descricao, vencimento: v, valorCents: rec.valorCents, recorrente: false, responsavelId: rec.responsavelId, formaPrevista: rec.formaPrevista, contaPrevistaId: rec.contaPrevistaId, recorrenciaId: rec.id });
      if (r.ok) st = r.state;
    }
  }
  return st;
}

export function criarRecorrencia(s: State, d: Omit<Recorrencia, "id" | "ativa"> & { usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Despesa recorrente exige gerente/gestor.");
  if (!d.fornecedor.trim() || !d.descricao.trim()) return erro("Informe fornecedor e descrição.");
  if (!d.categoria.trim()) return erro("Escolha a categoria da despesa.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.inicio)) return erro("Informe o primeiro vencimento.");
  if (d.fim && d.fim < d.inicio) return erro("O fim não pode ser antes do primeiro vencimento.");
  const passado = barraDataPassada(s, d.usuarioId, d.inicio, d.hoje);
  if (passado) return erro(passado);
  const { usuarioId, hoje, ...resto } = d;
  void usuarioId;
  const [st, id] = nid(s, "REC");
  const novo = withFin(st, { recorrencias: [...(st.fin.recorrencias ?? []), { ...resto, id, ativa: true, responsavelId: resto.responsavelId || d.usuarioId }] });
  return ok(gerarRecorrencias(novo, hoje), id);
}

/** Altera a série a partir de uma data: muda o modelo e as próximas contas ainda não pagas. Já pagas e anteriores não mudam. */
export function alterarRecorrencia(s: State, recId: string, d: { valorCents?: number; descricao?: string; fornecedor?: string; categoria?: string; fim?: string; ativa?: boolean; aPartirDe: string; usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Despesa recorrente exige gerente/gestor.");
  const rec = (s.fin.recorrencias ?? []).find((x) => x.id === recId);
  if (!rec) return erro("Despesa recorrente não encontrada.");
  if (d.valorCents !== undefined && (!Number.isInteger(d.valorCents) || d.valorCents <= 0)) return erro("Informe um valor maior que zero.");
  const patch = Object.fromEntries(Object.entries({ valorCents: d.valorCents, descricao: d.descricao?.trim(), fornecedor: d.fornecedor?.trim(), categoria: d.categoria, fim: d.fim, ativa: d.ativa }).filter(([, v]) => v !== undefined));
  const novaRec = { ...rec, ...patch } as Recorrencia;
  const futuras = (c: ContaPagar) => c.recorrenciaId === recId && !c.cancelada && c.pagoCents === 0 && c.vencimento >= d.aPartirDe;
  const fora = (c: ContaPagar) => novaRec.ativa === false || (novaRec.fim !== undefined && c.vencimento > novaRec.fim); // série encerrada: cancela as futuras em aberto
  const contasPagar = s.fin.contasPagar.map((c) => !futuras(c) ? c : fora(c) ? { ...c, cancelada: true } : { ...c, valorCents: novaRec.valorCents, descricao: novaRec.descricao, fornecedor: novaRec.fornecedor, categoria: novaRec.categoria });
  const st = withFin(s, { recorrencias: (s.fin.recorrencias ?? []).map((x) => (x.id === recId ? novaRec : x)), contasPagar });
  return ok(gerarRecorrencias(st, d.hoje));
}

// ---------------- Abertura do caixa ----------------
const seqDe = (id: string) => Number(id.replace(/\D/g, "")) || 0;
/** Situação do caixa no dia: ainda não aberto, aberto ou fechado (a última ação do dia vale). */
/** Dinheiro que está de fato na gaveta: o saldo do caixa menos o que já foi para envelopes lacrados (ainda não conferidos). */
export const gavetaDoCaixa = (s: State, contaId: string) => saldoConta(s, contaId) - s.fin.fechamentos.filter((f) => f.contaId === contaId && f.status === "lacrado").reduce((a, f) => a + f.valorEnvelopeCents, 0);

/** Sangria: tira dinheiro do caixa e já o guarda no cofre (em envelope), a qualquer hora e quantas vezes precisar. O caixa continua aberto e vendendo. */
export function fazerSangria(s: State, d: { contaId: string; valorCents: number; hoje: string; usuarioId: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  if (!(conta.donoId === d.usuarioId && ativo(s, d.usuarioId)) && !gerencia(s, d.usuarioId)) return erro("Só o dono do caixa ou gerente/gestor faz a sangria deste caixa.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe quanto vai retirar.");
  const gaveta = gavetaDoCaixa(s, d.contaId);
  if (d.valorCents > gaveta) return erro(`Só há ${(gaveta / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} na gaveta.`);
  const cofre = s.fin.contas.find((c) => c.tipo === "cofre" && c.ativa !== false);
  if (!cofre) return erro("Cofre não cadastrado.");
  const [st0, id] = nid(s, "FC");
  // O envelope já vai direto para o cofre; o gestor confere depois (Conferência de envelopes).
  const [st] = novoMov(st0, { data: d.hoje, tipo: "transferencia", valorCents: d.valorCents, unidade: conta.unidade ?? "Empresa", contaOrigemId: conta.id, contaDestinoId: cofre.id, categoria: "transferencia_interna", descricao: `Sangria ${id} → cofre`, usuarioId: d.usuarioId, confirmado: true });
  const f: Fechamento = { id, contaId: d.contaId, data: d.hoje, esperadoCents: gaveta, contadoCents: gaveta, diferencaCents: 0, valorEnvelopeCents: d.valorCents, fechadoPorId: d.usuarioId, status: "no_cofre", sangria: true };
  return ok(withFin(st, { fechamentos: [...st.fin.fechamentos, f] }), id);
}

export function statusCaixa(s: State, contaId: string, data: string): "nao_aberto" | "aberto" | "fechado" {
  const ab = (s.fin.aberturas ?? []).filter((x) => x.contaId === contaId && x.data === data).map((x) => seqDe(x.id));
  const fc = s.fin.fechamentos.filter((x) => x.contaId === contaId && x.data === data && !x.sangria).map((x) => seqDe(x.id)); // sangria não fecha o caixa
  const ultAb = Math.max(0, ...ab), ultFc = Math.max(0, ...fc);
  if (ultFc > ultAb) return "fechado";
  return ultAb > 0 ? "aberto" : "nao_aberto";
}

/** Abre o caixa do dia conferindo o troco. Diferença exige justificativa. Reabrir depois de fechado exige gerente/gestor e motivo. */
export function abrirCaixa(s: State, d: { contaId: string; data: string; informadoCents: number; justificativa?: string; usuarioId: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  if (conta.ativa === false) return erro("Este caixa está inativo.");
  if (!(conta.donoId === d.usuarioId && ativo(s, d.usuarioId)) && !gerencia(s, d.usuarioId)) return erro("Só o dono do caixa ou gerente/gestor abre este caixa.");
  if (!Number.isInteger(d.informadoCents) || d.informadoCents < 0) return erro("Informe o valor contado na abertura.");
  const st0 = statusCaixa(s, d.contaId, d.data);
  if (st0 === "aberto") return erro("Este caixa já está aberto hoje.");
  const reabertura = st0 === "fechado";
  if (reabertura && !gerencia(s, d.usuarioId)) return erro("O caixa já foi fechado hoje: reabrir exige gerente/gestor.");
  if (reabertura && !d.justificativa?.trim()) return erro("Informe o motivo da reabertura.");
  const esperado = gavetaDoCaixa(s, d.contaId);
  const dif = d.informadoCents - esperado;
  if (dif !== 0 && !d.justificativa?.trim()) return erro("O valor contado é diferente do esperado: informe a justificativa.");
  const [st, id] = nid(s, "AB");
  const ab: AberturaCaixa = { id, contaId: d.contaId, data: d.data, esperadoCents: esperado, informadoCents: d.informadoCents, diferencaCents: dif, porId: d.usuarioId, ...(d.justificativa?.trim() ? { justificativa: d.justificativa.trim() } : {}), ...(reabertura ? { reabertura: true } : {}) };
  return ok(withFin(st, { aberturas: [...(st.fin.aberturas ?? []), ab] }), id);
}

// ---------------- Taxas da maquininha ----------------
/** Taxa (centésimos de %) para o modo de cartão. Sem configuração = 0. */
export function taxaCartaoBp(s: State, c: { modo: "debito" | "credito"; parcelas: number }): number {
  const t = s.config.taxasCartao;
  if (!t) return 0;
  if (c.modo === "debito") return t.debitoBp;
  if (c.parcelas <= 1) return t.creditoVistaBp;
  return t.parceladoBp[String(c.parcelas)] ?? 0;
}
/** Quem paga a taxa (empresa ou aluno) vem dos Meios de pagamento. Quando é o aluno, o acréscimo é calculado para a empresa receber o valor cheio. */
export function cartaoDoRecebimento(s: State, valorCents: number, c: { modo: "debito" | "credito"; parcelas: number }): CartaoRecebimento {
  const parcelas = c.modo === "debito" ? 1 : Math.max(1, Math.floor(c.parcelas));
  const taxaBp = taxaCartaoBp(s, { modo: c.modo, parcelas });
  const repassa = meiosDe(s).taxaDe[meioDoCartao({ modo: c.modo, parcelas })] === "aluno" && taxaBp > 0 && taxaBp < 10000;
  const acrescimoCents = repassa ? Math.ceil((valorCents * 10000) / (10000 - taxaBp)) - valorCents : 0;
  return { modo: c.modo, parcelas, taxaBp, acrescimoCents };
}

export function definirTaxasCartao(s: State, d: { debitoBp: number; creditoVistaBp: number; parceladoBp: Record<string, number>; usuarioId: string; hoje: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Taxas da maquininha exigem gerente/gestor.");
  const val = (x: number) => Number.isInteger(x) && x >= 0 && x <= 2000;
  if (!val(d.debitoBp) || !val(d.creditoVistaBp) || Object.values(d.parceladoBp).some((x) => !val(x))) return erro("Taxa inválida (de 0% a 20%).");
  const parceladoBp = Object.fromEntries(Object.entries(d.parceladoBp).filter(([n, x]) => Number(n) >= 2 && Number(n) <= 12 && x > 0));
  return ok({ ...s, config: { ...s.config, taxasCartao: { debitoBp: d.debitoBp, creditoVistaBp: d.creditoVistaBp, parceladoBp }, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: "Taxas da maquininha alteradas" }] } });
}
