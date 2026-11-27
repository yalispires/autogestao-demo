import { describe, expect, it } from "vitest";
import { csvDoRelatorio } from "../lib/csv";
import { confirmarMovimento, pagarConta, registrarRecebimento } from "./finance";
import { FAIXAS_ATRASO, RELATORIOS, gerarRelatorio, textoCelula } from "./relatorios";
import { seed } from "./seed";
import type { ContaPagar, Recebivel, Resultado, State, Venda } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const H = "2026-11-21";
const UN = "Unidade Centro";
const aluno = seed.alunos.find((a) => a.unidade === UN)!;
const F = { de: "2026-11-01", ate: H };
const venda = (id: string, data: string, com: number, tax: number, x: Partial<Venda> = {}): Venda => ({ id, alunoId: aluno.id, tipo: "matricula_completa", itens: [], comercialCents: com, taxasCents: tax, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: data, unidade: UN, autoria: [], ...x });
const rec = (id: string, venc: string, v: number, x: Partial<Recebivel> = {}): Recebivel => ({ id, vendaId: "V1", alunoId: aluno.id, unidade: UN, descricao: `Parcela ${id}`, valorCents: v, vencimento: venc, meio: "pix", pagoCents: 0, ...x });
const cp = (id: string, venc: string, v: number, x: Partial<ContaPagar> = {}): ContaPagar => ({ id, fornecedor: "Imobiliária", categoria: "aluguel", unidade: UN, descricao: id, competencia: venc.slice(0, 7), vencimento: venc, valorCents: v, pagoCents: 0, recorrente: false, responsavelId: "F1", ...x });
const limpo = (fin: Partial<State["fin"]> = {}, p: Partial<State> = {}): State => ({ ...seed, vendas: [], ...p, fin: { ...seed.fin, movimentos: [], recebiveis: [], contasPagar: [], repasses: [], contas: [{ id: "CX1", nome: "Caixa", tipo: "caixa", saldoInicialCents: 0, donoId: "F3", unidade: UN }, { id: "BCO1", nome: "Banco", tipo: "banco", saldoInicialCents: 100000 }], ...fin } });

describe("relatórios financeiros", () => {
  it("catálogo tem os 10 relatórios e todos geram tabela coerente com os dados de exemplo", () => {
    expect(RELATORIOS).toHaveLength(10);
    for (const c of RELATORIOS) {
      const r = gerarRelatorio(seed, c.id, F);
      expect(r.linhas.every((l) => l.length === r.colunas.length)).toBe(true);
      if (r.totais) expect(r.totais).toHaveLength(r.colunas.length);
      expect(r.periodoTexto).toMatch(c.tipo === "posicao" ? /^Posição em 21\/11\/2026$/ : /^Período de 01\/11\/2026 a 21\/11\/2026$/);
    }
  });
  it("vendas: só o período e a unidade; comercial e taxas separados; total confere", () => {
    const s = limpo({}, { vendas: [venda("V1", "2026-11-05", 100000, 5000), venda("V2", "2026-11-20", 50000, 0, { unidade: "Unidade Norte" }), venda("V3", "2026-10-30", 70000, 0)] });
    const r = gerarRelatorio(s, "vendas", F);
    expect(r.linhas).toHaveLength(2);
    expect(r.totais).toEqual(["Total", null, null, null, null, null, 150000, 5000, 155000]);
    expect(gerarRelatorio(s, "vendas", { ...F, unidade: UN }).totais![6]).toBe(100000);
    expect(r.resumo[0]).toEqual({ rotulo: "Vendas", valor: "2" });
  });
  it("recebimentos: só confirmados, por forma; despesas: pela data de pagamento, sem repasse", () => {
    let s = limpo({ recebiveis: [rec("R1", "2026-11-10", 50000), rec("R2", "2026-11-12", 30000)], contasPagar: [cp("C1", "2026-11-15", 20000)] });
    s = must(registrarRecebimento(s, { recebivelId: "R1", valorCents: 50000, meio: "dinheiro", contaId: "CX1", hoje: "2026-11-10", usuarioId: "F3" }));
    s = must(registrarRecebimento(s, { recebivelId: "R2", valorCents: 30000, meio: "pix", contaId: "BCO1", hoje: "2026-11-12", usuarioId: "F3" }));
    let r = gerarRelatorio(s, "recebimentos", F);
    expect(r.totais![6]).toBe(50000);
    expect(r.resumo.find((x) => x.rotulo === "Dinheiro")).toBeTruthy();
    s = must(confirmarMovimento(s, s.fin.movimentos.find((m) => !m.confirmado)!.id, "F1"));
    r = gerarRelatorio(s, "recebimentos", F);
    expect(r.totais![6]).toBe(80000);
    s = must(pagarConta(s, { contaPagarId: "C1", valorCents: 20000, contaId: "BCO1", hoje: "2026-11-16", usuarioId: "F1" }));
    const d = gerarRelatorio(s, "despesas", F);
    expect(d.totais![5]).toBe(20000);
    expect(d.linhas[0][2]).toBe("Aluguel");
    expect(gerarRelatorio(s, "despesas", { de: "2026-11-17", ate: H }).linhas).toHaveLength(0);
  });
  it("a receber e a pagar: posição na data, parcial descontado; renegociada e cancelada ficam fora", () => {
    let s = limpo({ recebiveis: [rec("R1", "2026-11-01", 40000), rec("R2", "2026-12-10", 20000), rec("R3", "2026-11-02", 9000, { cancelado: true }), rec("R4", "2026-11-03", 9000, { substituidoPor: "R1" })], contasPagar: [cp("C1", "2026-11-10", 15000), cp("C2", "2026-12-05", 25000), cp("C3", "2026-11-11", 5000, { cancelada: true })] });
    s = must(registrarRecebimento(s, { recebivelId: "R1", valorCents: 10000, meio: "dinheiro", contaId: "CX1", hoje: "2026-11-05", usuarioId: "F3" }));
    const ar = gerarRelatorio(s, "a_receber", F);
    expect(ar.linhas).toHaveLength(2);
    expect(ar.linhas[0][4]).toBe("Vencida há 20 dia(s)");
    expect(ar.linhas[0][7]).toBe(30000);
    expect(ar.totais![7]).toBe(50000);
    expect(ar.resumo.find((x) => x.rotulo === "Vencido")!.valor).toMatch(/300,00/);
    expect(gerarRelatorio(s, "a_receber", { de: F.de, ate: "2026-11-04" }).linhas[0][7]).toBe(40000); // em 04/11 o pagamento de 05/11 ainda não existia
    const ap = gerarRelatorio(s, "a_pagar", F);
    expect(ap.linhas).toHaveLength(2);
    expect(ap.totais![7]).toBe(40000);
  });
  it("inadimplência por faixa de atraso, por aluno, do maior para o menor", () => {
    const outro = seed.alunos.find((a) => a.id !== aluno.id)!;
    const s = limpo({ recebiveis: [
      rec("R1", "2026-11-10", 10000), // 11 dias
      rec("R2", "2026-10-10", 20000), // 42 dias
      rec("R3", "2026-07-01", 5000, { alunoId: outro.id, unidade: outro.unidade }), // 143 dias
      rec("R4", "2026-12-01", 99999), // a vencer
    ] });
    const r = gerarRelatorio(s, "inadimplencia", F);
    expect(FAIXAS_ATRASO).toHaveLength(5);
    expect(r.linhas).toHaveLength(2);
    expect(r.linhas[0][0]).toBe(aluno.nome); // 30.000 > 5.000
    expect(r.linhas[0].slice(4)).toEqual([10000, 0, 20000, 0, 0, 30000]);
    expect(r.linhas[1].slice(4)).toEqual([0, 0, 0, 0, 5000, 5000]);
    expect(r.totais!.at(-1)).toBe(35000);
    expect(r.linhas[0][3]).toBe(42);
  });
  it("saldos: por conta, com total; repasses: gerado × pago × pendente", () => {
    const s = limpo({ repasses: [{ id: "RP1", vendaId: "V1", unidade: UN, valorCents: 8000, pago: false }, { id: "RP2", vendaId: "V2", unidade: UN, valorCents: 2000, pago: true }] }, { vendas: [venda("V1", "2026-11-05", 1, 8000), venda("V2", "2026-11-06", 1, 2000)] });
    const sd = gerarRelatorio(s, "saldos", F);
    expect(sd.totais![4]).toBe(100000);
    expect(sd.linhas).toHaveLength(2);
    const rp = gerarRelatorio(s, "repasses", F);
    expect(rp.resumo.map((x) => x.valor.replace(/\s/g, " "))).toEqual(["R$ 100,00", "R$ 20,00", "R$ 80,00"]);
  });
});

describe("exportação CSV", () => {
  it("Excel em português: ponto e vírgula, vírgula decimal, datas dd/mm/aaaa, BOM e total", () => {
    const s = limpo({}, { vendas: [venda("V1", "2026-11-05", 123456, 0)] });
    const csv = csvDoRelatorio(gerarRelatorio(s, "vendas", F));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [cab, l1, tot] = csv.slice(1).split("\r\n");
    expect(cab).toBe("Data;Venda;Aluno;Tipo;Unidade;Negociador;Comercial;Taxas;Total");
    expect(l1.startsWith("05/11/2026;V1;")).toBe(true);
    expect(l1.endsWith(";1234,56;0,00;1234,56")).toBe(true);
    expect(tot.startsWith("Total;")).toBe(true);
    expect(textoCelula(123456, "brl")).toMatch(/1\.234,56/);
  });
  it("protege contra fórmulas e escapa aspas e ponto e vírgula", () => {
    const s = limpo({ contasPagar: [cp("C1", "2026-11-25", 1000, { fornecedor: "=HYPERLINK(\"x\")", descricao: "Peça; \"nova\"" })] });
    const csv = csvDoRelatorio(gerarRelatorio(s, "a_pagar", F));
    expect(csv).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csv).toContain("\"Peça; \"\"nova\"\"\"");
  });
});
