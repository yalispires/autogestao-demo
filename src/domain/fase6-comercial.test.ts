import { describe, expect, it } from "vitest";
import { calcularCac, funilComercial, porOrigem, resumoVendas, vendasPorResponsavel } from "./comercial";
import { calcularComissoes, definirComissao, COMISSAO_PADRAO } from "./comissoes";
import { seed } from "./seed";
import type { ContaPagar, Lead, Movimento, Orcamento, Recebivel, State, Venda } from "./types";

const P = { de: "2026-11-01", ate: "2026-11-30" };
const UN = "Unidade Centro";

const lead = (id: string, origem: string, entrada: string, x: Partial<Lead> = {}): Lead => ({ id, nome: id, whatsapp: "(11) 90000-0000", categoria: "B", unidade: UN, origem, responsavelId: "F3", etapa: "novo", obs: "", historico: [{ em: entrada, texto: "Interessado cadastrado" }], ...x });
const orc = (id: string, leadId: string, criado: string, status: Orcamento["status"], x: Partial<Orcamento> = {}): Orcamento => ({ id, leadId, responsavelId: "F3", status, versoes: [{ n: 1, itens: [], descontoCents: 0, entradaCents: 0, parcelas: 1, validade: "2026-12-31", criadoEm: criado, criadoPorId: "F3" }], ...x });
const venda = (id: string, x: Partial<Venda> = {}): Venda => ({ id, alunoId: "A10", tipo: "matricula_completa", itens: [], comercialCents: 100000, taxasCents: 0, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: "2026-11-10", unidade: UN, autoria: [], ...x });
const recebivel = (id: string, vendaId: string, valor: number, pago = 0): Recebivel => ({ id, vendaId, alunoId: "A10", unidade: UN, descricao: "Parcela", valorCents: valor, vencimento: "2026-11-30", meio: "pix", pagoCents: pago });
const mov = (id: string, recebivelId: string, valor: number, data: string, x: Partial<Movimento> = {}): Movimento => ({ id, data, tipo: "entrada", valorCents: valor, unidade: UN, contaDestinoId: "CX1", categoria: "recebimento", descricao: "x", usuarioId: "F3", confirmado: true, recebivelId, ...x });

const base = (p: Partial<State> = {}): State => ({ ...seed, leads: [], orcamentos: [], vendas: [], fin: { ...seed.fin, recebiveis: [], movimentos: [], contasPagar: [] }, ...p });

describe("funil comercial", () => {
  const s = base({
    leads: [lead("L1", "Instagram", "2026-11-02"), lead("L2", "Instagram", "2026-11-03", { etapa: "convertido" }), lead("L3", "Fachada", "2026-11-05", { etapa: "perdido" }), lead("L4", "Fachada", "2026-10-20"), lead("L5", "Google", "2026-11-09", { unidade: "Unidade Norte" })],
    orcamentos: [orc("O1", "L1", "2026-11-04", "rascunho"), orc("O2", "L2", "2026-11-05", "convertido", { vendaId: "V1" }), orc("O3", "L5", "2026-11-10", "aprovado"), orc("O4", "L4", "2026-10-25", "convertido", { vendaId: "V0" })],
    vendas: [venda("V1", { comercialCents: 200000, descontoCents: 20000 }), venda("V0", { criadaEm: "2026-10-26" })],
  });
  it("conta cada passo no período e a conversão de orçamentos", () => {
    const f = funilComercial(s, P);
    expect(f.passos.map((x) => x.valor)).toEqual([4, 3, 2, 2, 1]);
    expect(f.conversaoOrcamentos).toBeCloseTo(33.3, 1);
    expect(f.passos[1].pctDoAnterior).toBe(75);
  });
  it("filtra por unidade", () => {
    const f = funilComercial(s, { ...P, unidade: "Unidade Norte" });
    expect(f.passos.map((x) => x.valor)).toEqual([1, 1, 1, 1, 0]);
  });
  it("sem orçamentos, a conversão é indefinida (nunca 0%)", () => {
    expect(funilComercial(base(), P).conversaoOrcamentos).toBeNull();
  });
  it("origem: interessados, quem virou aluno e o valor vendido", () => {
    const o = porOrigem(s, P);
    const insta = o.find((x) => x.origem === "Instagram")!;
    expect(insta).toMatchObject({ leads: 2, convertidos: 1, conversaoPct: 50, comercialCents: 200000 });
    expect(o.find((x) => x.origem === "Fachada")).toMatchObject({ leads: 1, perdidos: 1 });
    expect(o[0].origem).toBe("Instagram"); // mais interessados primeiro
  });
});

describe("vendas, ticket e descontos", () => {
  const s = base({ vendas: [
    venda("V1", { comercialCents: 200000, descontoCents: 20000 }), venda("V2", { comercialCents: 100000, tipo: "venda_rapida" }),
    venda("V3", { comercialCents: 300000, negociadorId: "F5" }), venda("V4", { criadaEm: "2026-10-30", comercialCents: 999999 }),
  ] });
  it("ticket médio, desconto sobre o valor de tabela e matrículas × vendas rápidas", () => {
    const r = resumoVendas(s, P);
    expect(r).toMatchObject({ vendas: 3, matriculas: 2, vendasRapidas: 1, comercialCents: 600000, ticketMedioCents: 200000, ticketMatriculaCents: 250000, descontoCents: 20000, vendasComDesconto: 1 });
    expect(r.descontoPct).toBeCloseTo(3.2, 1);
  });
  it("vendas por responsável usam quem negociou (não quem recebeu)", () => {
    const t = base({ vendas: [venda("V1", { negociadorId: "F3", caixaId: "F5", operadorId: "F5" })] });
    const l = vendasPorResponsavel(t, P);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ funcionarioId: "F3", vendas: 1 });
  });
  it("funcionário inativo que vendeu continua aparecendo", () => {
    const t = base({ vendas: [venda("V1", { negociadorId: "F6" })] });
    expect(vendasPorResponsavel(t, P).map((x) => x.funcionarioId)).toEqual(["F6"]);
  });
});

describe("CAC", () => {
  const conta = (id: string, categoria: string): ContaPagar => ({ id, fornecedor: "X", categoria, unidade: UN, descricao: "d", competencia: "2026-11", vencimento: "2026-11-10", valorCents: 50000, pagoCents: 50000, recorrente: false, responsavelId: "F1" });
  const saida = (id: string, contaPagarId: string, valor: number): Movimento => ({ id, data: "2026-11-12", tipo: "saida", valorCents: valor, unidade: UN, contaOrigemId: "CX1", categoria: "despesa", descricao: "x", usuarioId: "F1", confirmado: true, contaPagarId });
  it("marketing pago ÷ matrículas do período", () => {
    const s = base({ vendas: [venda("V1"), venda("V2"), venda("V3", { tipo: "venda_rapida" })], fin: { ...seed.fin, recebiveis: [], contasPagar: [conta("C1", "marketing"), conta("C2", "aluguel")], movimentos: [saida("M1", "C1", 50000), saida("M2", "C2", 90000)] } });
    expect(calcularCac(s, P)).toMatchObject({ tipo: "ok", cents: 25000, marketingCents: 50000, matriculas: 2 });
  });
  it("sem gasto de marketing ou sem matrículas, diz o que falta (não inventa)", () => {
    expect(calcularCac(base({ vendas: [venda("V1")] }), P)).toMatchObject({ tipo: "sem_dado", motivo: expect.stringContaining("Marketing") });
    expect(calcularCac(base(), P)).toMatchObject({ tipo: "sem_dado", motivo: expect.stringContaining("matrícula") });
  });
});

describe("comissões", () => {
  const cfg = { ...COMISSAO_PADRAO, faixas: [{ metaCents: 100000, pct: 2 }, { metaCents: 300000, pct: 3 }] };
  const com = (extra: Partial<State> = {}, c = cfg): State => base({ config: { ...seed.config, comissao: c }, ...extra });
  const linha = (s: State, id: string, p = P) => calcularComissoes(s, p).find((x) => x.funcionarioId === id)!;

  it("atendente: percentual base sobre o que foi CONFIRMADO no período", () => {
    const s = com({ vendas: [venda("V1")], fin: { ...seed.fin, contasPagar: [], recebiveis: [recebivel("R1", "V1", 100000)], movimentos: [mov("M1", "R1", 50000, "2026-11-12"), mov("M2", "R1", 20000, "2026-11-13", { confirmado: false }), mov("M3", "R1", 9999, "2026-10-30")] } });
    expect(linha(s, "F3")).toMatchObject({ recebidoCents: 50000, pctAplicado: 1, comissaoCents: 500 });
  });
  it("bônus: ao atingir a meta o percentual da faixa vale no lugar da base, e mostra quanto falta para a próxima", () => {
    const s = com({ vendas: [venda("V1")], fin: { ...seed.fin, contasPagar: [], recebiveis: [recebivel("R1", "V1", 150000)], movimentos: [mov("M1", "R1", 150000, "2026-11-12")] } });
    const l = linha(s, "F3");
    expect(l).toMatchObject({ pctAplicado: 2, comissaoCents: 3000 });
    expect(l.proximaFaixa).toMatchObject({ pct: 3, faltaCents: 150000 });
  });
  it("estorno desconta e rejeitado não conta", () => {
    const s = com({ vendas: [venda("V1")], fin: { ...seed.fin, contasPagar: [], recebiveis: [recebivel("R1", "V1", 100000)], movimentos: [mov("M1", "R1", 80000, "2026-11-12"), mov("M2", "R1", 30000, "2026-11-13", { tipo: "estorno" }), mov("M3", "R1", 50000, "2026-11-14", { rejeitado: true, confirmado: false })] } });
    expect(linha(s, "F3").recebidoCents).toBe(50000);
  });
  it("escopo da meta: da empresa soma o recebido de todos", () => {
    const fin = { ...seed.fin, contasPagar: [], recebiveis: [recebivel("R1", "V1", 60000), recebivel("R2", "V2", 60000)], movimentos: [mov("M1", "R1", 60000, "2026-11-12"), mov("M2", "R2", 60000, "2026-11-12")] };
    const vs = [venda("V1"), venda("V2", { negociadorId: "F5", unidade: "Unidade Serra" })];
    expect(linha(com({ vendas: vs, fin }, { ...cfg, escopoMeta: "vendedora" }), "F3").pctAplicado).toBe(1);
    expect(linha(com({ vendas: vs, fin }, { ...cfg, escopoMeta: "empresa" }), "F3").pctAplicado).toBe(2);
  });
  it("crédito é de quem negociou, mesmo que outra pessoa tenha recebido o dinheiro", () => {
    const s = com({ vendas: [venda("V1", { negociadorId: "F5", caixaId: "F3" })], fin: { ...seed.fin, contasPagar: [], recebiveis: [recebivel("R1", "V1", 100000)], movimentos: [mov("M1", "R1", 100000, "2026-11-12", { usuarioId: "F3" })] } });
    expect(linha(s, "F5").comissaoCents).toBeGreaterThan(0);
    expect(calcularComissoes(s, P).find((x) => x.funcionarioId === "F3")?.comissaoCents ?? 0).toBe(0);
  });
  it("instrutor: valor por pacote (só à vista, se a regra estiver ligada) e por aula vendida", () => {
    const c = { ...COMISSAO_PADRAO, instrutorPorPacoteCents: 5000, instrutorPorAulaCents: 500 };
    const aVista = venda("V1", { negociadorId: "F4", itens: [{ itemId: "P1", qtd: 1 }], pagamento: { entradaCents: 100000, entradaForma: "pix", parcelas: 0, restanteForma: "pix" } });
    const parcelada = venda("V2", { negociadorId: "F4", itens: [{ itemId: "P1", qtd: 1 }], pagamento: { entradaCents: 10000, entradaForma: "pix", parcelas: 5, restanteForma: "promissoria" } });
    const l = linha(com({ vendas: [aVista, parcelada] }, c), "F4");
    expect(l).toMatchObject({ pacotes: 1, aulas: 40, comissaoCents: 5000 + 40 * 500 });
    expect(linha(com({ vendas: [aVista, parcelada] }, { ...c, pacoteSoAVista: false }), "F4")).toMatchObject({ pacotes: 2, comissaoCents: 2 * 5000 + 40 * 500 });
  });
  it("sem política definida usa o padrão: 1% e instrutor sem valor", () => {
    const s = base({ vendas: [venda("V1", { negociadorId: "F4", itens: [{ itemId: "P1", qtd: 1 }] })] });
    expect(linha(s, "F4").comissaoCents).toBe(0);
  });
});

describe("definir política de comissão", () => {
  const ok = { ...COMISSAO_PADRAO, atendentePct: 1, faixas: [{ metaCents: 100000, pct: 2 }] };
  const erro = (r: ReturnType<typeof definirComissao>) => (r.ok ? "" : r.erro);
  it("só o gestor define, e a mudança fica registrada", () => {
    expect(erro(definirComissao(seed, ok, { usuarioId: "F2", hoje: "2026-11-21" }))).toMatch(/gestor/);
    const r = definirComissao(seed, ok, { usuarioId: "F1", hoje: "2026-11-21" });
    expect(r.ok && r.state.config.comissao?.faixas).toHaveLength(1);
    expect(r.ok && r.state.config.alteracoes.at(-1)?.texto).toContain("comissão");
  });
  it("valida percentuais, faixas crescentes e valores", () => {
    const f = (c: Partial<typeof ok>) => erro(definirComissao(seed, { ...ok, ...c }, { usuarioId: "F1", hoje: "2026-11-21" }));
    expect(f({ atendentePct: 101 })).toMatch(/0 e 100/);
    expect(f({ faixas: [{ metaCents: 100000, pct: 1 }] })).toMatch(/mais que/);
    expect(f({ faixas: [{ metaCents: 0, pct: 2 }] })).toMatch(/meta/);
    expect(f({ faixas: [{ metaCents: 100000, pct: 2 }, { metaCents: 100000, pct: 3 }] })).toMatch(/mesma meta/);
    expect(f({ instrutorPorAulaCents: -1 })).toMatch(/negativos/);
  });
});
