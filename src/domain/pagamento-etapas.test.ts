import { describe, expect, it } from "vitest";
import { registrarVenda } from "./engine";
import { definirNegociacao, previaNegociacao } from "./negociacao";
import { errosDoPagamento, estadoVazio, linhasDoPagamento, pagamentoDeLinhas, planoDoPagamento, type EstadoPagamento } from "./pagamentoEtapas";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const T = 100000; // R$ 1.000,00
const linha = (id: number, forma: EstadoPagamento["restante"][number]["forma"], valor: string, parcelas = "1") => ({ id, forma, valor, parcelas, venc: "2026-12-20" });
const com = (p: Partial<EstadoPagamento>): EstadoPagamento => ({ ...estadoVazio(), ...p });

describe("pagamento em etapas (regras puras)", () => {
  it("começa vazio: sem forma, sem entrada e sem partes", () => {
    expect(estadoVazio()).toEqual({ temEntrada: "", entrada: "", entradaForma: "", entradaModo: "", restante: [] });
    expect(errosDoPagamento(T, estadoVazio())).toEqual(["Diga se haverá entrada."]);
    expect(errosDoPagamento(0, estadoVazio())).toEqual(["Total zerado: revise os itens."]);
  });
  it("sem entrada: precisa distribuir o total inteiro; mostra o que falta e o que passou", () => {
    const e = com({ temEntrada: "nao" });
    expect(errosDoPagamento(T, e)).toEqual([expect.stringContaining("Falta distribuir")]);
    expect(planoDoPagamento(T, com({ temEntrada: "nao", restante: [linha(1, "pix", "400,00")] }))).toMatchObject({ entrada: 0, restanteTotal: T, alocado: 40000, falta: 60000 });
    expect(errosDoPagamento(T, com({ temEntrada: "nao", restante: [linha(1, "pix", "400,00"), linha(2, "boleto", "600,00", "3")] }))).toEqual([]);
    expect(errosDoPagamento(T, com({ temEntrada: "nao", restante: [linha(1, "pix", "1100,00")] }))).toEqual([expect.stringContaining("passam do total")]);
  });
  it("com entrada: valor e forma obrigatórios; entrada igual ao total dispensa o restante", () => {
    expect(errosDoPagamento(T, com({ temEntrada: "sim" }))).toEqual(expect.arrayContaining(["Informe o valor da entrada.", "Escolha como a entrada será paga."]));
    expect(errosDoPagamento(T, com({ temEntrada: "sim", entrada: "1500,00", entradaForma: "pix" }))).toContain("A entrada não pode ser maior que o total.");
    expect(errosDoPagamento(T, com({ temEntrada: "sim", entrada: "1000,00", entradaForma: "dinheiro" }))).toEqual([]);
  });
  it("cada parte precisa de forma, valor, parcelas de 1 a 36 e data", () => {
    const e = (l: ReturnType<typeof linha>) => errosDoPagamento(T, com({ temEntrada: "nao", restante: [l] }));
    expect(e(linha(1, "", "1000,00"))).toContain("Pagamento 1: escolha a forma de pagamento.");
    expect(e(linha(1, "pix", "1000,00", "37"))).toContain("Pagamento 1: parcelas de 1 a 36.");
    expect(e({ ...linha(1, "pix", "1000,00"), venc: "" })).toContain("Pagamento 1: informe a data do vencimento.");
  });
  it("gera as partes e o resumo antigo (entrada, parcelas) para as outras telas", () => {
    const e = com({ temEntrada: "sim", entrada: "300,00", entradaForma: "pix", restante: [linha(1, "boleto", "200,00", "2"), linha(2, "promissoria", "500,00", "5")] });
    const linhas = linhasDoPagamento(e, HOJE);
    expect(linhas.map((l) => [l.forma, l.valorCents, l.parcelas, !!l.entrada])).toEqual([["pix", 30000, 1, true], ["boleto", 20000, 2, false], ["promissoria", 50000, 5, false]]);
    expect(pagamentoDeLinhas(linhas)).toMatchObject({ entradaCents: 30000, entradaForma: "pix", parcelas: 7, restanteForma: "boleto" });
    expect(linhasDoPagamento(com({ temEntrada: "nao", restante: [linha(1, "", "10,00")] }), HOJE)).toEqual([]); // sem forma, nada é gerado
  });
});

describe("negociação do Caixa do aluno: parcelas em qualquer forma e boleto", () => {
  const compra = () => {
    const al = seed.alunos[0];
    const s = must(registrarVenda(seed, { tipo: "venda_rapida", aluno: { nome: al.nome, cpf: al.cpf, telefone: al.telefone, unidade: al.unidade }, itens: [{ itemId: "A1", qtd: 1 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: al.unidade, aguardarPagamento: true }));
    return { s, v: s.vendas.at(-1)! };
  };
  it("boleto em 3x gera 3 cobranças de 30 em 30 dias, com a entrada à parte", () => {
    const { s, v } = compra(); // R$ 450,00
    const linhas = [{ valorCents: 15000, forma: "pix" as const, vencimento: HOJE, baixar: true }, { valorCents: 30000, forma: "boleto" as const, vencimento: "2026-12-15", parcelas: 3 }];
    expect(previaNegociacao(linhas).map((p) => [p.descricao, p.vencimento, p.valorCents, p.forma])).toEqual([
      ["Entrada — Pix", HOJE, 15000, "pix"], ["Boleto 1/3", "2026-12-15", 10000, "boleto"], ["Boleto 2/3", "2027-01-14", 10000, "boleto"], ["Boleto 3/3", "2027-02-13", 10000, "boleto"],
    ]);
    const r = must(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas }));
    const cobr = r.fin.recebiveis.filter((x) => x.vendaId === v.id);
    expect(cobr).toHaveLength(4);
    expect(cobr.filter((x) => x.meio === "boleto").every((x) => x.pagoCents === 0)).toBe(true); // parcelado nunca baixa na hora
    const pg = r.vendas.at(-1)!.pagamento!;
    expect(pg).toMatchObject({ entradaCents: 15000, entradaForma: "pix", parcelas: 3, restanteForma: "boleto" });
    expect(pg.linhas).toHaveLength(2);
    expect(pg.linhas![0]).toMatchObject({ entrada: true, forma: "pix" });
  });
  it("continua recusando parcelas fora de 1 a 36", () => {
    const { s, v } = compra();
    expect(falha(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas: [{ valorCents: 45000, forma: "boleto", vencimento: HOJE, parcelas: 40 }] }))).toMatch(/Parcelas: de 1 a 36/);
  });
});
