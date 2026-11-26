import { describe, expect, it } from "vitest";
import { alterarContaPagar, confirmarMovimento, criarRecorrencia, estornar, gerarRecorrencias, percentualPago, registrarRecebimento, renegociar, saldoConta } from "./finance";
import { resumoDoCaixa } from "./despesas";
import { registrarVenda } from "./engine";
import { definirSalario, folhaDoMes, pagarFolha } from "./folha";
import { pagoAte } from "./painel";
import { seed } from "./seed";
import type { Recebivel, Resultado, State } from "./types";

const H = "2026-11-15";
const ok = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const caixa = seed.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === "F3")!;
const banco = seed.fin.contas.find((c) => c.tipo === "banco")!;
const rec = (id: string, x: Partial<Recebivel> = {}): Recebivel => ({ id, vendaId: "V9", alunoId: "A10", unidade: "Unidade Centro", descricao: "Parcela", valorCents: 50000, vencimento: "2026-11-01", meio: "pix", pagoCents: 0, ...x });
const base = (recebiveis: Recebivel[]): State => ({ ...seed, fin: { ...seed.fin, recebiveis, movimentos: [], fechamentos: [], contasPagar: [], recorrencias: [] } });
const pagar = (s: State, r: string, meio: "dinheiro" | "pix" | "cartao", valor = 50000) => ok(registrarRecebimento(s, { recebivelId: r, valorCents: valor, meio, contaId: meio === "dinheiro" ? caixa.id : banco.id, usuarioId: "F3", hoje: H, ...(meio === "cartao" ? { cartao: { modo: "credito" as const, parcelas: 3 } } : {}) }));
const acordo = (s: State, ids: string[]) => renegociar(s, { recebiveisIds: ids, entradaCents: 10000, entradaMeio: "dinheiro", parcelas: 2, primeiroVencimento: "2026-12-01", meio: "promissoria", acordoFormalizado: true, usuarioId: "F1", hoje: H });

describe("integridade do dinheiro", () => {
  it("Pix pendente impede renegociar (senão o aluno pagaria duas vezes)", () => {
    expect(falha(acordo(pagar(base([rec("R1")]), "R1", "pix"), ["R1"]))).toContain("aguardando confirmação");
  });
  it("parcela já renegociada não recebe confirmação nem estorno", () => {
    let s = pagar(base([rec("R1")]), "R1", "dinheiro", 20000);
    s = ok(acordo(s, ["R1"]));
    expect(falha(estornar(s, s.fin.movimentos[0].id, "erro de lançamento", "F1", H))).toContain("renegociada");
    const pend = { ...s, fin: { ...s.fin, movimentos: [...s.fin.movimentos, { ...s.fin.movimentos[0], id: "MX", confirmado: false, meio: "pix" as const }] } };
    expect(falha(confirmarMovimento(pend, "MX", "F1"))).toContain("renegociada");
  });
  it("um acordo não junta compras diferentes", () => {
    expect(falha(acordo(base([rec("R1"), rec("R2", { vendaId: "V8" })]), ["R1", "R2"]))).toContain("por compra");
  });
  it("cartão: estornar o recebimento desfaz acréscimo e taxa juntos; o acréscimo sozinho não pode", () => {
    const taxas = { debitoBp: 0, creditoVistaBp: 0, parceladoBp: { "3": 500 } };
    let s = pagar({ ...base([rec("R1")]), config: { ...seed.config, taxasCartao: taxas } }, "R1", "cartao");
    const principal = s.fin.movimentos[0].id;
    s = ok(confirmarMovimento(s, principal, "F1"));
    const acrescimo = s.fin.movimentos.find((m) => m.categoria === "acrescimo_cartao")!;
    expect(pagoAte(s, s.fin.recebiveis[0], H)).toBe(50000); // o acréscimo não abate a parcela
    expect(falha(estornar(s, acrescimo.id, "teste", "F1", H))).toContain("estorne o recebimento");
    s = ok(estornar(s, principal, "cartão cancelado", "F1", H));
    expect(saldoConta(s, banco.id)).toBe(saldoConta(base([]), banco.id));
    expect(s.fin.recebiveis[0].pagoCents).toBe(0);
  });
  it("estorno em dinheiro sai do caixa do dia na mesma forma de pagamento", () => {
    let s = pagar(base([rec("R1")]), "R1", "dinheiro");
    s = ok(estornar(s, s.fin.movimentos[0].id, "valor errado", "F1", H));
    expect(resumoDoCaixa(s, caixa.id, H)).toMatchObject({ dinheiroCents: 0, outrosCents: 0, totalCents: 0 });
  });
  it("não estorna se o dinheiro já não está na conta", () => {
    let s = pagar(base([rec("R1")]), "R1", "dinheiro");
    s = { ...s, fin: { ...s.fin, movimentos: [...s.fin.movimentos, { ...s.fin.movimentos[0], id: "MT", tipo: "transferencia", categoria: "transferencia_interna", recebivelId: undefined, contaOrigemId: caixa.id, contaDestinoId: banco.id, valorCents: saldoConta(s, caixa.id) }] } };
    expect(falha(estornar(s, s.fin.movimentos[0].id, "teste", "F1", H))).toContain("Não há saldo");
  });
  it("prorrogação de contrato não bloqueia de novo o que a compra já tinha liberado", () => {
    expect(percentualPago(base([rec("R1", { pagoCents: 50000 }), rec("R2", { descricao: "Prorrogação do contrato C1", valorCents: 20000 })]), "V9")).toBe(1);
  });
  it("mudar o vencimento de uma conta recorrente não faz a série criá-la de novo", () => {
    let s = ok(criarRecorrencia(base([]), { descricao: "Aluguel", fornecedor: "Imobiliária", categoria: "aluguel", unidade: "Unidade Centro", valorCents: 100000, frequencia: "mensal", inicio: "2026-11-20", responsavelId: "F1", usuarioId: "F1", hoje: H }));
    const n = s.fin.contasPagar.length;
    s = ok(alterarContaPagar(s, s.fin.contasPagar[0].id, { vencimento: "2026-11-25", usuarioId: "F1" }));
    expect(gerarRecorrencias(s, H).fin.contasPagar).toHaveLength(n);
  });
});

describe("desconto e folha", () => {
  const item = seed.catalogo.find((c) => c.grupo !== "taxa")!;
  const venda = (negociadorId: string, desc: number, aprovadorId?: string) => registrarVenda({ ...seed, vendas: [] }, { tipo: "venda_rapida", aluno: { nome: "Teste Desconto", cpf: "529.982.247-25", telefone: "38999990000", unidade: "Unidade Centro" }, itens: [{ itemId: item.id, qtd: 1 }], descontoCents: desc, negociadorId, participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: H, unidade: "Unidade Centro", aprovadorId, aguardarPagamento: true });
  it("escolher o gestor como vendedor não libera desconto para a atendente sem aprovação", () => {
    expect(falha(venda("F1", item.precoCents))).toContain("alçada");
    expect(venda("F1", item.precoCents, "F1").ok).toBe(true);
  });
  it("estornar o pagamento da folha reabre o mês e devolve salário e comissão juntos", () => {
    let s = ok(definirSalario(base([]), { funcionarioId: "F3", baseCents: 100000, usuarioId: "F1", hoje: H }));
    s = { ...s, vendas: [], fin: { ...s.fin, contas: s.fin.contas.map((c) => (c.id === banco.id ? { ...c, saldoInicialCents: 10000000 } : c)) } };
    s = ok(pagarFolha(s, { funcionarioId: "F3", mes: "2026-11", contaId: banco.id, usuarioId: "F1", hoje: H }));
    expect(falha(pagarFolha(s, { funcionarioId: "F3", mes: "2026-11", contaId: banco.id, usuarioId: "F1", hoje: H }))).toContain("já foi pago");
    const saida = s.fin.movimentos.find((m) => m.categoria === "salarios")!;
    s = ok(estornar(s, saida.id, "conta errada", "F1", H));
    expect(s.pagamentosFolha).toHaveLength(0);
    expect(folhaDoMes(s, { mes: "2026-11" }).find((l) => l.funcionarioId === "F3")?.pago).toBeUndefined();
    expect(saldoConta(s, banco.id)).toBe(10000000);
  });
});
