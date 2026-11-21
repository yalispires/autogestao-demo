import { describe, expect, it } from "vitest";
import { confirmarMovimento, criarContaPagar, pagarConta, registrarRecebimento } from "./finance";
import { cenariosDe, definirCenarios, fluxoProjetado, fluxoRealizado } from "./fluxo";
import { seed } from "./seed";
import type { ContaPagar, Recebivel, Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const H = "2026-11-21";
const UN = "Unidade João Pinheiro";
const rec = (id: string, venc: string, valor: number, x: Partial<Recebivel> = {}): Recebivel => ({ id, vendaId: "V1", alunoId: seed.alunos[0].id, unidade: UN, descricao: `Parcela ${id}`, valorCents: valor, vencimento: venc, meio: "pix", pagoCents: 0, ...x });
const cp = (id: string, venc: string, valor: number, x: Partial<ContaPagar> = {}): ContaPagar => ({ id, fornecedor: "Fornecedor", categoria: "aluguel", unidade: UN, descricao: id, competencia: venc.slice(0, 7), vencimento: venc, valorCents: valor, pagoCents: 0, recorrente: false, responsavelId: "F1", ...x });
/** Estado limpo: banco com R$ 1.000,00, nada mais. */
const base = (p: Partial<State["fin"]> = {}): State => ({
  ...seed,
  fin: { ...seed.fin, movimentos: [], repasses: [], recorrencias: [], fechamentos: [], aberturas: [], contasPagar: [], recebiveis: [],
    contas: [{ id: "CX1", nome: "Caixa", tipo: "caixa", saldoInicialCents: 0, donoId: "F3", unidade: UN }, { id: "BCO1", nome: "Banco", tipo: "banco", saldoInicialCents: 100000 }], ...p },
});

describe("fluxo projetado com cenários", () => {
  it("aplica 70/85/100% às parcelas a vencer; contas a pagar saem 100% no vencimento", () => {
    const s = base({ recebiveis: [rec("R1", "2026-11-25", 100000)], contasPagar: [cp("C1", "2026-11-28", 50000)] });
    const p = fluxoProjetado(s, { hoje: H, ate: "2026-12-20" });
    expect(p.saldoAtual).toBe(100000);
    expect(p.resultado.conservador.saldoFinal).toBe(100000 + 70000 - 50000);
    expect(p.resultado.base.saldoFinal).toBe(100000 + 85000 - 50000);
    expect(p.resultado.otimista.saldoFinal).toBe(100000 + 100000 - 50000);
    expect(p.dias[0].data).toBe(H);
    expect(p.dias.at(-1)!.data).toBe("2026-12-20");
    expect(p.dias.find((d) => d.data === "2026-11-25")!.saldo.otimista).toBe(200000);
  });
  it("fora do horizonte não entra; vencidas só entram quando incluídas", () => {
    const s = base({ recebiveis: [rec("R1", "2026-11-10", 40000), rec("R2", "2027-02-01", 90000)] });
    const sem = fluxoProjetado(s, { hoje: H, ate: "2026-12-21" });
    expect(sem.receberVencido).toBe(40000);
    expect(sem.resultado.otimista.saldoFinal).toBe(100000);
    const com = fluxoProjetado(s, { hoje: H, ate: "2026-12-21", incluirVencidas: true });
    expect(com.resultado.otimista.saldoFinal).toBe(140000);
    expect(com.resultado.conservador.saldoFinal).toBe(128000);
  });
  it("parcial e Pix aguardando confirmação não contam duas vezes; pendente entra 100% em todos os cenários", () => {
    const s0 = base({ recebiveis: [rec("R1", "2026-11-30", 100000, { pagoCents: 20000 })] });
    const s = must(registrarRecebimento(s0, { recebivelId: "R1", valorCents: 30000, meio: "pix", contaId: "BCO1", hoje: H, usuarioId: "F3" }));
    const p = fluxoProjetado(s, { hoje: H, ate: "2026-12-31" });
    expect(p.pendentesConfirmacao).toBe(30000);
    expect(p.receberNoPeriodo).toBe(50000); // 100.000 − 20.000 pagos − 30.000 aguardando
    expect(p.resultado.conservador.saldoFinal).toBe(100000 + 30000 + 35000);
    expect(p.resultado.otimista.saldoFinal).toBe(100000 + 30000 + 50000);
  });
  it("conta a pagar vencida e taxas do Detran saem hoje; aponta o primeiro dia negativo", () => {
    const s = base({ contasPagar: [cp("C1", "2026-11-01", 30000), cp("C2", "2026-12-05", 90000)], repasses: [{ id: "RP1", vendaId: "V1", unidade: UN, valorCents: 10000, pago: false }] });
    const p = fluxoProjetado(s, { hoje: H, ate: "2026-12-31" });
    expect(p.pagarVencido).toBe(30000);
    expect(p.dias[0].saldo.base).toBe(100000 - 30000 - 10000);
    expect(p.resultado.base.primeiroNegativo).toBe("2026-12-05");
    expect(p.resultado.base.menorSaldo).toBe(-30000);
    expect(p.resultado.base.diaMenorSaldo).toBe("2026-12-05");
  });
  it("recorrência além do que já foi gerado entra como estimativa, sem duplicar as contas existentes", () => {
    const s = base({
      recorrencias: [{ id: "RC1", descricao: "Aluguel", fornecedor: "Imob", categoria: "aluguel", unidade: UN, valorCents: 20000, frequencia: "mensal", inicio: "2026-11-28", ativa: true, responsavelId: "F1" }],
      contasPagar: [cp("C1", "2026-11-28", 20000, { recorrenciaId: "RC1" }), cp("C2", "2026-12-28", 20000, { recorrenciaId: "RC1" })],
    });
    const p = fluxoProjetado(s, { hoje: H, ate: "2027-02-28" });
    expect(p.pagarNoPeriodo).toBe(40000);
    expect(p.recorrenciasEstimadas).toBe(40000); // jan e fev
    expect(p.itens.filter((i) => i.estimado).map((i) => i.data)).toEqual(["2027-01-28", "2027-02-28"]);
  });
  it("filtro por unidade usa só as contas e lançamentos dela", () => {
    const s = base({ recebiveis: [rec("R1", "2026-11-25", 10000), rec("R2", "2026-11-25", 50000, { unidade: "Unidade Varjão de Minas" })] });
    const p = fluxoProjetado(s, { hoje: H, ate: "2026-11-30", unidade: UN });
    expect(p.saldoAtual).toBe(0); // banco é da empresa, não da unidade
    expect(p.receberNoPeriodo).toBe(10000);
  });
});

describe("cenários editáveis", () => {
  it("padrão 70/85/100; só gerência altera; precisa estar em ordem", () => {
    expect(cenariosDe(seed)).toEqual({ conservador: 70, base: 85, otimista: 100 });
    expect(falha(definirCenarios(seed, { conservador: 60, base: 80, otimista: 95, usuarioId: "F3", hoje: H }))).toMatch(/gerente/);
    expect(falha(definirCenarios(seed, { conservador: 90, base: 80, otimista: 95, usuarioId: "F1", hoje: H }))).toMatch(/conservador/);
    const s = must(definirCenarios(seed, { conservador: 60, base: 80, otimista: 95, usuarioId: "F1", hoje: H }));
    expect(cenariosDe(s)).toEqual({ conservador: 60, base: 80, otimista: 95 });
    const p = fluxoProjetado(base({ recebiveis: [rec("R1", "2026-11-25", 100000)] }), { hoje: H, ate: "2026-11-30", cenarios: cenariosDe(s) });
    expect(p.resultado.conservador.entradas).toBe(60000);
  });
});

describe("fluxo realizado", () => {
  it("só movimentos confirmados, por dia, sem transferências; previsto × realizado do período", () => {
    let s = base({ recebiveis: [rec("R1", "2026-11-20", 50000), rec("R2", "2026-11-21", 30000)] });
    s = must(registrarRecebimento(s, { recebivelId: "R1", valorCents: 50000, meio: "dinheiro", contaId: "CX1", hoje: "2026-11-20", usuarioId: "F3" }));
    s = must(registrarRecebimento(s, { recebivelId: "R2", valorCents: 30000, meio: "pix", contaId: "BCO1", hoje: H, usuarioId: "F3" })); // ainda não confirmado
    s = must(criarContaPagar(s, { fornecedor: "Posto", categoria: "combustivel", unidade: UN, descricao: "Diesel", vencimento: H, valorCents: 12000, recorrente: false, responsavelId: "F1" }));
    const idC = s.fin.contasPagar.at(-1)!.id;
    s = must(pagarConta(s, { contaPagarId: idC, valorCents: 12000, contaId: "BCO1", hoje: H, usuarioId: "F1" }));
    const r = fluxoRealizado(s, { de: "2026-11-19", ate: H });
    expect(r.saldoInicial).toBe(100000);
    expect(r.entradas).toBe(50000);
    expect(r.saidas).toBe(12000);
    expect(r.saldoFinal).toBe(100000 + 50000 - 12000);
    expect(r.dias.map((d) => d.saldo)).toEqual([100000, 150000, 138000]);
    expect(r.saidasPorCategoria).toEqual([{ categoria: "combustivel", valor: 12000 }]);
    expect(r.previstoReceber).toBe(80000);
    expect(r.recebidoDoPrevisto).toBe(50000);
    const mov = s.fin.movimentos.find((m) => !m.confirmado)!;
    const s2 = must(confirmarMovimento(s, mov.id, "F1"));
    expect(fluxoRealizado(s2, { de: "2026-11-19", ate: H }).recebidoDoPrevisto).toBe(80000);
  });
});
