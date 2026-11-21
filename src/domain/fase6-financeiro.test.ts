import { describe, expect, it } from "vitest";
import { diferencasAuditaveis } from "./auditoria";
import {
  abertoRecebivel, abrirCaixa, alterarConta, alterarContaPagar, alterarRecorrencia, cancelarContaPagar, cartaoDoRecebimento, confirmarMovimento, criarConta, criarContaPagar,
  criarRecorrencia, definirTaxasCartao, fecharCaixa, gerarRecorrencias, pagarConta, pendenteDe, registrarRecebimento, rejeitarMovimento, saldoConta, situacaoParcela, statusCaixa, vencimentosRecorrencia,
} from "./finance";
import { HOJE, seed } from "./seed";
import type { Recebivel, Recorrencia, Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const pend = seed.fin.recebiveis.find((r) => abertoRecebivel(r) - pendenteDe(seed, r.id) >= 20000)!;

describe("contas financeiras: Pix, cartão, ativa/inativa", () => {
  it("cria conta de Pix e de cartão; caixa precisa de responsável; nome não repete", () => {
    const s = must(criarConta(seed, { nome: "Pix — Sicoob", tipo: "pix", saldoInicialCents: 0, usuarioId: "F1" }));
    expect(s.fin.contas.at(-1)).toMatchObject({ tipo: "pix", nome: "Pix — Sicoob" });
    expect(must(criarConta(seed, { nome: "Maquininha Stone", tipo: "cartao", saldoInicialCents: 0, usuarioId: "F1" })).fin.contas.at(-1)!.tipo).toBe("cartao");
    expect(falha(criarConta(seed, { nome: "Caixa novo", tipo: "caixa", saldoInicialCents: 0, usuarioId: "F1" }))).toMatch(/responsável/);
    expect(falha(criarConta(s, { nome: "pix — sicoob", tipo: "pix", saldoInicialCents: 0, usuarioId: "F1" }))).toMatch(/Já existe/);
    expect(falha(criarConta(seed, { nome: "Outra", tipo: "pix", saldoInicialCents: 0, usuarioId: "F3" }))).toMatch(/gerente/);
  });
  it("só desativa com saldo zero; conta inativa não recebe nem é destino de transferência", () => {
    expect(falha(alterarConta(seed, "BCO1", { ativa: false, usuarioId: "F1" }))).toMatch(/saldo zerado/);
    const s0 = must(criarConta(seed, { nome: "Pix antigo", tipo: "pix", saldoInicialCents: 0, usuarioId: "F1" }));
    const id = s0.fin.contas.at(-1)!.id;
    const s = must(alterarConta(s0, id, { ativa: false, usuarioId: "F1" }));
    expect(falha(registrarRecebimento(s, { recebivelId: pend.id, valorCents: 1000, meio: "pix", contaId: id, hoje: HOJE, usuarioId: "F3" }))).toMatch(/inativa/);
    expect(diferencasAuditaveis(s0, s).map((x) => x.acao)).toEqual(["Conta financeira desativada"]);
  });
});

describe("situação das parcelas", () => {
  const p = (x: Partial<Recebivel>): Recebivel => ({ id: "R", vendaId: "V", alunoId: "A", unidade: "U", descricao: "P", valorCents: 10000, vencimento: "2026-11-20", meio: "pix", pagoCents: 0, ...x });
  it("a vencer, vence hoje, vencida, paga, parcial, renegociada e cancelada", () => {
    expect(situacaoParcela(p({}), "2026-11-15")).toEqual({ situacao: "a_vencer", parcial: false });
    expect(situacaoParcela(p({}), "2026-11-20").situacao).toBe("vence_hoje");
    expect(situacaoParcela(p({ pagoCents: 4000 }), "2026-11-25")).toEqual({ situacao: "vencida", parcial: true });
    expect(situacaoParcela(p({ pagoCents: 10000 }), "2026-11-25")).toEqual({ situacao: "paga", parcial: false });
    expect(situacaoParcela(p({ substituidoPor: "R9" }), "2026-11-25").situacao).toBe("renegociada");
    expect(situacaoParcela(p({ cancelado: true }), "2026-11-25").situacao).toBe("cancelada");
  });
});

describe("contas a pagar completas", () => {
  const base = { fornecedor: "Imobiliária JP", categoria: "aluguel", unidade: "Unidade Centro", descricao: "Aluguel", vencimento: "2026-11-30", valorCents: 250000, recorrente: false, responsavelId: "F1" };
  it("guarda competência, forma e conta previstas; categoria é obrigatória", () => {
    const s = must(criarContaPagar(seed, { ...base, competencia: "2026-10", formaPrevista: "pix", contaPrevistaId: "BCO1" }));
    expect(s.fin.contasPagar.at(-1)).toMatchObject({ competencia: "2026-10", formaPrevista: "pix", contaPrevistaId: "BCO1", vencimento: "2026-11-30" });
    expect(must(criarContaPagar(seed, base)).fin.contasPagar.at(-1)!.competencia).toBe("2026-11"); // padrão: mês do vencimento
    expect(falha(criarContaPagar(seed, { ...base, categoria: "" }))).toMatch(/categoria/);
  });
  it("altera uma conta (ocorrência isolada) sem deixar o valor abaixo do já pago; pagamento parcial e múltiplo", () => {
    const s = must(criarContaPagar(seed, base));
    const id = s.fin.contasPagar.at(-1)!.id;
    const p1 = must(pagarConta(s, { contaPagarId: id, valorCents: 100000, contaId: "BCO1", hoje: HOJE, usuarioId: "F1" }));
    const p2 = must(pagarConta(p1, { contaPagarId: id, valorCents: 50000, contaId: "BCO1", hoje: HOJE, usuarioId: "F1" }));
    expect(p2.fin.contasPagar.find((c) => c.id === id)!.pagoCents).toBe(150000);
    expect(falha(alterarContaPagar(p2, id, { valorCents: 100000, usuarioId: "F1" }))).toMatch(/menor que o já pago/);
    expect(must(alterarContaPagar(p2, id, { vencimento: "2026-12-05", usuarioId: "F1" })).fin.contasPagar.find((c) => c.id === id)!.vencimento).toBe("2026-12-05");
  });
});

describe("despesas recorrentes", () => {
  const rec = (x: Partial<Recorrencia>): Recorrencia => ({ id: "REC1", descricao: "Aluguel", fornecedor: "Imobiliária", categoria: "aluguel", unidade: "Unidade Centro", valorCents: 250000, frequencia: "mensal", inicio: "2026-10-31", ativa: true, responsavelId: "F1", ...x });
  it("mensal mantém o dia (31 vira o último dia em meses curtos); semanal e anual", () => {
    expect(vencimentosRecorrencia(rec({}), "2027-03-01")).toEqual(["2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
    expect(vencimentosRecorrencia(rec({ frequencia: "semanal", inicio: "2026-11-02" }), "2026-11-25")).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]);
    expect(vencimentosRecorrencia(rec({ frequencia: "anual", inicio: "2026-03-10" }), "2028-12-31")).toEqual(["2026-03-10", "2027-03-10", "2028-03-10"]);
    expect(vencimentosRecorrencia(rec({ fim: "2026-12-15" }), "2027-12-31")).toEqual(["2026-10-31", "2026-11-30"]);
  });
  it("gera as contas com antecedência e não duplica ao rodar de novo (nem recria a cancelada)", () => {
    const s = must(criarRecorrencia(seed, { descricao: "Aluguel", fornecedor: "Imobiliária", categoria: "aluguel", unidade: "Unidade Centro", valorCents: 250000, frequencia: "mensal", inicio: "2026-11-10", responsavelId: "F1", usuarioId: "F1", hoje: HOJE }));
    const doRec = (st: State) => st.fin.contasPagar.filter((c) => c.recorrenciaId === st.fin.recorrencias![0].id);
    expect(doRec(s).map((c) => c.vencimento)).toEqual(["2026-11-10", "2026-12-10", "2027-01-10"]); // até hoje + 60 dias
    expect(doRec(gerarRecorrencias(gerarRecorrencias(s, HOJE), HOJE))).toHaveLength(3);
    const cancelada = must(cancelarContaPagar(s, doRec(s)[1].id, "F1"));
    expect(doRec(gerarRecorrencias(cancelada, HOJE)).filter((c) => !c.cancelada)).toHaveLength(2);
    expect(doRec(gerarRecorrencias(s, "2027-01-15")).map((c) => c.vencimento).at(-1)).toBe("2027-03-10"); // o tempo passa, gera as próximas
  });
  it("alterar a série a partir de uma data muda só as próximas em aberto; encerrar cancela as futuras", () => {
    const s0 = must(criarRecorrencia(seed, { descricao: "Internet", fornecedor: "Provedor", categoria: "internet", unidade: "Unidade Centro", valorCents: 10000, frequencia: "mensal", inicio: "2026-11-10", responsavelId: "F1", usuarioId: "F1", hoje: HOJE }));
    const recId = s0.fin.recorrencias![0].id;
    const [nov] = s0.fin.contasPagar.filter((c) => c.recorrenciaId === recId);
    const pago = must(pagarConta(s0, { contaPagarId: nov.id, valorCents: 10000, contaId: "BCO1", hoje: HOJE, usuarioId: "F1" }));
    const s1 = must(alterarRecorrencia(pago, recId, { valorCents: 12000, aPartirDe: "2026-11-01", usuarioId: "F1", hoje: HOJE }));
    expect(s1.fin.contasPagar.filter((c) => c.recorrenciaId === recId).map((c) => c.valorCents)).toEqual([10000, 12000, 12000]); // a paga não muda
    const s2 = must(alterarRecorrencia(s1, recId, { fim: "2026-12-31", aPartirDe: "2026-11-01", usuarioId: "F1", hoje: HOJE }));
    expect(s2.fin.contasPagar.filter((c) => c.recorrenciaId === recId && !c.cancelada).map((c) => c.vencimento)).toEqual(["2026-11-10", "2026-12-10"]);
    expect(diferencasAuditaveis(s1, s2).map((x) => x.acao)).toContain("Despesa recorrente alterada");
  });
});

describe("abertura e fechamento do caixa", () => {
  it("abre conferindo o troco; fechado não recebe; reabrir só gerente com motivo", () => {
    expect(statusCaixa(seed, "CX1", HOJE)).toBe("nao_aberto");
    const esperado = saldoConta(seed, "CX1");
    expect(falha(abrirCaixa(seed, { contaId: "CX1", data: HOJE, informadoCents: esperado + 500, usuarioId: "F3" }))).toMatch(/justificativa/);
    const ab = must(abrirCaixa(seed, { contaId: "CX1", data: HOJE, informadoCents: esperado, usuarioId: "F3" }));
    expect(statusCaixa(ab, "CX1", HOJE)).toBe("aberto");
    expect(falha(abrirCaixa(ab, { contaId: "CX1", data: HOJE, informadoCents: esperado, usuarioId: "F3" }))).toMatch(/já está aberto/);
    const fc = must(fecharCaixa(ab, { contaId: "CX1", data: HOJE, contadoCents: saldoConta(ab, "CX1"), usuarioId: "F3" }));
    expect(statusCaixa(fc, "CX1", HOJE)).toBe("fechado");
    expect(falha(registrarRecebimento(fc, { recebivelId: pend.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: "F3" }))).toMatch(/já foi fechado/);
    expect(falha(abrirCaixa(fc, { contaId: "CX1", data: HOJE, informadoCents: 0, usuarioId: "F3" }))).toMatch(/gerente/);
    expect(falha(abrirCaixa(fc, { contaId: "CX1", data: HOJE, informadoCents: saldoConta(fc, "CX1"), usuarioId: "F1" }))).toMatch(/motivo/);
    const re = must(abrirCaixa(fc, { contaId: "CX1", data: HOJE, informadoCents: saldoConta(fc, "CX1"), justificativa: "Aluno chegou depois do fechamento", usuarioId: "F1" }));
    expect(re.fin.aberturas!.at(-1)!.reabertura).toBe(true);
    expect(registrarRecebimento(re, { recebivelId: pend.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: "F3" }).ok).toBe(true);
    expect(diferencasAuditaveis(fc, re).map((x) => x.acao)).toEqual(["Caixa reaberto"]);
  });
});

describe("taxa da maquininha", () => {
  const taxas = must(definirTaxasCartao(seed, { debitoBp: 199, creditoVistaBp: 299, parceladoBp: { "3": 500 }, usuarioId: "F1", hoje: HOJE }));
  it("débito e crédito à vista: a empresa absorve (despesa 'taxas de cartão' quando confirma)", () => {
    const s1 = must(registrarRecebimento(taxas, { recebivelId: pend.id, valorCents: 10000, meio: "cartao", contaId: "BCO1", hoje: HOJE, usuarioId: "F3", cartao: { modo: "debito", parcelas: 1 } }));
    const mov = s1.fin.movimentos.at(-1)!;
    expect(mov.cartao).toEqual({ modo: "debito", parcelas: 1, taxaBp: 199, acrescimoCents: 0 });
    expect(s1.fin.movimentos.filter((m) => m.categoria === "taxas_cartao")).toEqual([]); // pendente: ainda não cobra a taxa
    const s2 = must(confirmarMovimento(s1, mov.id, "F1"));
    const taxa = s2.fin.movimentos.filter((m) => m.categoria === "taxas_cartao");
    expect(taxa.map((m) => [m.tipo, m.valorCents, m.contaOrigemId])).toEqual([["saida", 199, "BCO1"]]);
    expect(s2.fin.recebiveis.find((r) => r.id === pend.id)!.pagoCents - pend.pagoCents).toBe(10000); // a parcela baixa o valor cheio
  });
  it("crédito parcelado: a taxa é repassada ao aluno (acréscimo) e a empresa recebe o valor da parcela", () => {
    expect(cartaoDoRecebimento(taxas, 10000, { modo: "credito", parcelas: 3 })).toEqual({ modo: "credito", parcelas: 3, taxaBp: 500, acrescimoCents: 527 });
    const s1 = must(registrarRecebimento(taxas, { recebivelId: pend.id, valorCents: 10000, meio: "cartao", contaId: "BCO1", hoje: HOJE, usuarioId: "F3", cartao: { modo: "credito", parcelas: 3 } }));
    const antes = saldoConta(s1, "BCO1");
    const s2 = must(confirmarMovimento(s1, s1.fin.movimentos.at(-1)!.id, "F1"));
    expect(s2.fin.movimentos.filter((m) => m.categoria === "acrescimo_cartao").map((m) => m.valorCents)).toEqual([527]);
    expect(s2.fin.movimentos.filter((m) => m.categoria === "taxas_cartao").map((m) => m.valorCents)).toEqual([526]);
    expect(saldoConta(s2, "BCO1") - antes).toBe(10001); // praticamente o valor cheio da parcela
  });
  it("recebimento rejeitado não gera taxa; sem taxa configurada não gera nada", () => {
    const s1 = must(registrarRecebimento(taxas, { recebivelId: pend.id, valorCents: 10000, meio: "cartao", contaId: "BCO1", hoje: HOJE, usuarioId: "F3", cartao: { modo: "debito", parcelas: 1 } }));
    expect(must(rejeitarMovimento(s1, s1.fin.movimentos.at(-1)!.id, "F1")).fin.movimentos.filter((m) => m.categoria === "taxas_cartao")).toEqual([]);
    const sem = must(registrarRecebimento(seed, { recebivelId: pend.id, valorCents: 10000, meio: "cartao", contaId: "BCO1", hoje: HOJE, usuarioId: "F3", cartao: { modo: "debito", parcelas: 1 } }));
    expect(must(confirmarMovimento(sem, sem.fin.movimentos.at(-1)!.id, "F1")).fin.movimentos.filter((m) => m.categoria === "taxas_cartao")).toEqual([]);
    expect(falha(definirTaxasCartao(seed, { debitoBp: 2500, creditoVistaBp: 0, parceladoBp: {}, usuarioId: "F1", hoje: HOJE }))).toMatch(/inválida/);
  });
});
