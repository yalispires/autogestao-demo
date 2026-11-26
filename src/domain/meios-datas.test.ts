import { describe, expect, it } from "vitest";
import { calcularComissoes } from "./comissoes";
import { marcarExame } from "./agenda";
import { registrarVenda } from "./engine";
import { aplicarBaixasAutomaticas, cartaoDoRecebimento, criarContaPagar, estornar, quitarParcelas, registrarRecebimento, renegociar, saldoConta } from "./finance";
import { definirMeiosPagamento, errosDeParcelamento, PADRAO_INICIAL, regraDeParcelamento } from "./meiosPagamento";
import { valorDaMetrica } from "./metas";
import { definirNegociacao } from "./negociacao";
import { seed } from "./seed";
import type { MeiosPagamento, Recebivel, Resultado, State, Venda } from "./types";

const H = "2026-11-15";
const ok = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const caixa = seed.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === "F3")!;
const banco = seed.fin.contas.find((c) => c.tipo === "banco")!;
const rec = (id: string, x: Partial<Recebivel> = {}): Recebivel => ({ id, vendaId: "V9", alunoId: "A10", unidade: "Unidade Centro", descricao: `Parcela ${id}`, valorCents: 50000, vencimento: "2026-11-01", meio: "pix", pagoCents: 0, ...x });
/** Compra de R$ 1.000: R$ 800 de serviços e R$ 200 de taxa do Detran, vendida pela atendente F3. */
const venda: Venda = { id: "V9", alunoId: "A10", tipo: "venda_rapida", itens: [], comercialCents: 80000, taxasCents: 20000, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: H, unidade: "Unidade Centro", autoria: [] };
const base = (recebiveis: Recebivel[], meios?: MeiosPagamento): State => ({ ...seed, vendas: [venda], config: { ...seed.config, meiosPagamento: meios }, fin: { ...seed.fin, recebiveis, movimentos: [], fechamentos: [], contasPagar: [], recorrencias: [] } });
const receber = (s: State, id: string, meio: "dinheiro" | "pix" | "cartao", valor = 50000, hoje = H) =>
  ok(registrarRecebimento(s, { recebivelId: id, valorCents: valor, meio, contaId: meio === "dinheiro" ? caixa.id : banco.id, usuarioId: "F3", hoje, ...(meio === "cartao" ? { cartao: { modo: "debito" as const, parcelas: 1 } } : {}) }));
const meios = (patch: Partial<MeiosPagamento["baixa"]>): MeiosPagamento => ({ ...PADRAO_INICIAL, baixa: { ...PADRAO_INICIAL.baixa, ...patch } });

describe("meios de pagamento: baixa", () => {
  it("Pix com baixa automática na hora já quita a parcela e entra no saldo", () => {
    const s = receber(base([rec("R1")], PADRAO_INICIAL), "R1", "pix");
    expect(s.fin.movimentos[0]).toMatchObject({ confirmado: true, baixaAutomatica: true });
    expect(s.fin.recebiveis[0].pagoCents).toBe(50000);
    expect(saldoConta(s, banco.id) - saldoConta(base([]), banco.id)).toBe(50000);
  });
  it("com prazo, fica aguardando e só baixa no dia previsto", () => {
    const s = receber(base([rec("R1")], meios({ pix: { modo: "automatica", dias: 2 } })), "R1", "pix");
    expect(s.fin.movimentos[0]).toMatchObject({ confirmado: false, baixaPrevista: "2026-11-17" });
    expect(aplicarBaixasAutomaticas(s, "2026-11-16")).toBe(s);
    const depois = aplicarBaixasAutomaticas(s, "2026-11-17");
    expect(depois.fin.recebiveis[0].pagoCents).toBe(50000);
    expect(aplicarBaixasAutomaticas(depois, "2026-11-18")).toBe(depois); // não baixa duas vezes
  });
  it("dependendo de autorização, não baixa sozinho", () => {
    const s = receber(base([rec("R1")], PADRAO_INICIAL), "R1", "cartao");
    expect(s.fin.movimentos[0].confirmado).toBe(false);
    expect(aplicarBaixasAutomaticas(s, "2027-01-01")).toBe(s);
  });
  it("quem paga a taxa do cartão segue a configuração", () => {
    const taxas = { debitoBp: 200, creditoVistaBp: 0, parceladoBp: {} };
    const com = (quem: "aluno" | "empresa") => cartaoDoRecebimento({ ...base([], { ...PADRAO_INICIAL, taxaDe: { ...PADRAO_INICIAL.taxaDe, debito: quem } }), config: { ...seed.config, taxasCartao: taxas, meiosPagamento: { ...PADRAO_INICIAL, taxaDe: { ...PADRAO_INICIAL.taxaDe, debito: quem } } } }, 98000, { modo: "debito", parcelas: 1 }).acrescimoCents;
    expect([com("empresa"), com("aluno")]).toEqual([0, 2000]);
  });
  it("só o gestor altera", () => {
    const gerente = definirMeiosPagamento(seed, PADRAO_INICIAL, { usuarioId: "F2", hoje: H });
    expect(gerente.ok).toBe(false);
    expect(definirMeiosPagamento(seed, PADRAO_INICIAL, { usuarioId: "F1", hoje: H }).ok).toBe(true);
  });
});

describe("promissória e boleto são a dívida, não o pagamento", () => {
  it.each(["promissoria", "boleto"] as const)("%s não serve para quitar nem para entrada", (meio) => {
    const s = base([rec("R1", { meio })]);
    expect(falha(registrarRecebimento(s, { recebivelId: "R1", valorCents: 50000, meio, contaId: banco.id, usuarioId: "F3", hoje: H }))).toContain("não são formas de pagamento");
    expect(falha(renegociar(s, { recebiveisIds: ["R1"], entradaCents: 10000, entradaMeio: meio, parcelas: 2, primeiroVencimento: "2026-12-01", meio: "promissoria", acordoFormalizado: true, usuarioId: "F1", hoje: H }))).toContain("A entrada é em dinheiro");
    // a parcela continua podendo ser desse tipo e ser paga em dinheiro
    expect(receber(s, "R1", "dinheiro").fin.recebiveis[0].pagoCents).toBe(50000);
  });
});

describe("quitar várias parcelas", () => {
  it("quita todas de uma vez", () => {
    const s = ok(quitarParcelas(base([rec("R1"), rec("R2", { valorCents: 30000 })]), { recebiveisIds: ["R1", "R2"], meio: "dinheiro", contaId: caixa.id, hoje: H, usuarioId: "F3" }));
    expect(s.fin.recebiveis.map((r) => r.pagoCents)).toEqual([50000, 30000]);
  });
  it("se uma não pode ser recebida, nenhuma é", () => {
    const s = base([rec("R1"), rec("R2", { pagoCents: 50000 })]);
    expect(falha(quitarParcelas(s, { recebiveisIds: ["R1", "R2"], meio: "dinheiro", contaId: caixa.id, hoje: H, usuarioId: "F3" }))).toContain("não há saldo");
    expect(s.fin.movimentos).toHaveLength(0);
  });
});

describe("limite de parcelas por tipo de compra", () => {
  const adicao = regraDeParcelamento({ ...seed, config: { ...seed.config, meiosPagamento: PADRAO_INICIAL } }, "Adição de categoria");
  it("adição de categoria: promissória só como entrada + 1x", () => {
    expect(errosDeParcelamento(adicao, [{ forma: "dinheiro", entrada: true }, { forma: "promissoria", parcelas: 1 }])).toEqual([]);
    expect(errosDeParcelamento(adicao, [{ forma: "dinheiro", entrada: true }, { forma: "promissoria", parcelas: 3 }])[0]).toContain("no máximo 1x");
    expect(errosDeParcelamento(adicao, [{ forma: "promissoria", parcelas: 1 }])[0]).toContain("só com entrada");
    // duas linhas de 1x não driblam o limite
    expect(errosDeParcelamento(adicao, [{ forma: "pix", entrada: true }, { forma: "promissoria", parcelas: 1 }, { forma: "promissoria", parcelas: 1 }])).toHaveLength(1);
  });
  it("o limite vale também no domínio, no Caixa do aluno", () => {
    const comPadrao = { ...seed, config: { ...seed.config, meiosPagamento: PADRAO_INICIAL } };
    const r = ok(registrarVenda(comPadrao, { tipo: "matricula_completa", categoria: "A", tipoProcesso: "Adição de categoria", aluno: { nome: "Teste Limite", cpf: "52998224725", telefone: "92999990000", unidade: "Unidade Centro" }, itens: [{ itemId: seed.catalogo.find((c) => c.grupo === "pacote" && c.ativo !== false)!.id, qtd: 1 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: H, unidade: "Unidade Centro", aguardarPagamento: true }));
    const v = r.vendas.at(-1)!, total = v.comercialCents + v.taxasCents;
    expect(falha(definirNegociacao(r, v.id, { acrescimoCents: 0, descontoCents: 0, linhas: [{ valorCents: total, forma: "promissoria", vencimento: "2026-12-15", parcelas: 4 }], usuarioId: "F3", hoje: H }))).toContain("Adição de categoria");
    expect(definirNegociacao(r, v.id, { acrescimoCents: 0, descontoCents: 0, linhas: [{ valorCents: 10000, forma: "dinheiro", vencimento: H, baixar: true }, { valorCents: total - 10000, forma: "promissoria", vencimento: "2026-12-15", parcelas: 1 }], usuarioId: "F3", hoje: H }).ok).toBe(true);
  });
});

describe("comissão: sem taxas e reembolso só no mesmo mês", () => {
  const nov = { de: "2026-11-01", ate: "2026-11-30" };
  const minha = (s: State, f = nov) => calcularComissoes(s, f).find((l) => l.funcionarioId === "F3")?.recebidoCents ?? 0;
  it("de R$ 500 recebidos numa compra com 20% de taxa, contam R$ 400", () => {
    const s = receber(base([rec("R1")]), "R1", "dinheiro");
    expect(minha(s)).toBe(40000);
    expect(valorDaMetrica(s, "F3", "2026-11", "recebido")).toBe(40000);
  });
  it("reembolso no mesmo mês retira da comissão", () => {
    let s = receber(base([rec("R1")]), "R1", "dinheiro");
    s = ok(estornar(s, s.fin.movimentos[0].id, "cancelou", "F1", "2026-11-20"));
    expect(minha(s)).toBe(0);
  });
  it("reembolso depois que o mês passou não retira", () => {
    let s = receber(base([rec("R1")]), "R1", "dinheiro");
    s = ok(estornar(s, s.fin.movimentos[0].id, "cancelou", "F1", "2026-12-03"));
    expect(minha(s)).toBe(40000);
    expect(minha(s, { de: "2026-12-01", ate: "2026-12-31" })).toBe(0); // nem desconta em dezembro
    expect(valorDaMetrica(s, "F3", "2026-12", "recebido")).toBe(0);
    expect(saldoConta(s, caixa.id)).toBe(saldoConta(base([]), caixa.id)); // o dinheiro saiu de verdade
  });
});

describe("datas passadas", () => {
  const conta = (quem: string, vencimento: string, s: State = seed) => criarContaPagar(s, { fornecedor: "Teste", categoria: "outras", unidade: "Unidade Centro", descricao: "Conta", vencimento, valorCents: 1000, recorrente: false, responsavelId: quem, lancadoPorId: quem });
  const gerenteLiberado: State = { ...seed, permissoes: { cargos: {}, pessoas: { F2: { conceder: ["retroativo"], negar: [] } } } };
  it("conta a pagar: gestor pode, gerente só se liberado", () => {
    expect(conta("F1", "2026-11-10").ok).toBe(true);
    expect(falha(conta("F2", "2026-11-10"))).toContain("já passou");
    expect(conta("F2", "2026-11-10", gerenteLiberado).ok).toBe(true);
    expect(conta("F2", H).ok).toBe(true); // hoje não é passado
  });
  it("exame em data passada segue a mesma permissão", () => {
    const d = { alunoId: "A10", tipo: "medico" as const, data: "2026-11-10", hora: "09:00", cidade: "Centro", local: "Clínica", protocolo: "", hoje: H };
    expect(falha(marcarExame(seed, { ...d, usuarioId: "F3" }))).toContain("já passou");
    expect(falha(marcarExame(seed, { ...d, usuarioId: "F1" }))).not.toContain("já passou");
  });
  it("vencimento combinado e renegociação não aceitam data passada", () => {
    expect(falha(renegociar(base([rec("R1")]), { recebiveisIds: ["R1"], entradaCents: 10000, entradaMeio: "dinheiro", parcelas: 2, primeiroVencimento: "2026-11-01", meio: "promissoria", acordoFormalizado: true, usuarioId: "F2", hoje: H }))).toContain("já passou");
  });
});
