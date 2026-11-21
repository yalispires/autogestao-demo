import { describe, expect, it } from "vitest";
import { auditar, diferencasAuditaveis } from "./auditoria";
import { abertoRecebivel, pendenteDe, confirmarMovimento, criarContaPagar, estornar, pagarConta, registrarRecebimento, transferir } from "./finance";
import { INDICADORES, comValor, comparar, diasNoPeriodo, fimDoMes, noPeriodo, percentual, periodo, periodoAnterior, semDados } from "./indicadores";
import { verificarInconsistencias } from "./qualidade";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };

describe("período e período anterior equivalente", () => {
  const hoje = "2026-11-21";
  it("converte as opções do filtro em datas", () => {
    expect(periodo("hoje", hoje)).toMatchObject({ de: hoje, ate: hoje });
    expect(periodo("ontem", hoje)).toMatchObject({ de: "2026-11-20", ate: "2026-11-20" });
    expect(periodo("7d", hoje)).toMatchObject({ de: "2026-11-15", ate: hoje });
    expect(periodo("mes", hoje)).toMatchObject({ de: "2026-11-01", ate: hoje });
    expect(periodo("mes_anterior", hoje)).toMatchObject({ de: "2026-10-01", ate: "2026-10-31" });
    expect(periodo("90d", hoje)).toMatchObject({ de: "2026-08-24", ate: hoje });
    expect(periodo("ano", hoje)).toMatchObject({ de: "2026-01-01", ate: hoje });
    expect(periodo("personalizado", hoje, { de: "2026-11-10", ate: "2026-11-05" })).toMatchObject({ de: "2026-11-05", ate: "2026-11-10" }); // datas trocadas
  });
  it("compara com o trecho equivalente (não com um mês inteiro)", () => {
    expect(periodoAnterior(periodo("mes", hoje))).toMatchObject({ de: "2026-10-01", ate: "2026-10-21" });
    expect(periodoAnterior(periodo("mes", "2026-03-31"))).toMatchObject({ de: "2026-02-01", ate: "2026-02-28" }); // fevereiro termina antes
    expect(periodoAnterior(periodo("mes_anterior", hoje))).toMatchObject({ de: "2026-09-01", ate: "2026-09-30" });
    expect(periodoAnterior(periodo("7d", hoje))).toMatchObject({ de: "2026-11-08", ate: "2026-11-14" });
    expect(periodoAnterior(periodo("hoje", hoje))).toMatchObject({ de: "2026-11-20", ate: "2026-11-20" });
    expect(periodoAnterior(periodo("ano", hoje))).toMatchObject({ de: "2025-01-01", ate: "2025-11-21" });
    expect(periodoAnterior(periodo("mes", "2027-01-15"))).toMatchObject({ de: "2026-12-01", ate: "2026-12-15" }); // virada de ano
  });
  it("utilitários de datas", () => {
    expect(fimDoMes("2028-02-10")).toBe("2028-02-29");
    expect(diasNoPeriodo("2026-11-01", "2026-11-30")).toBe(30);
    expect(noPeriodo("2026-11-05 10:00", { de: "2026-11-01", ate: "2026-11-05" })).toBe(true);
    expect(noPeriodo("2026-11-06", { de: "2026-11-01", ate: "2026-11-05" })).toBe(false);
  });
});

describe("comparação e 'sem dados'", () => {
  it("o sentido decide se subir é bom ou ruim", () => {
    expect(comparar(comValor(150), comValor(100), "maior_melhor")).toMatchObject({ variacaoPct: 50, tendencia: "subiu", avaliacao: "bom", texto: "+50% em relação ao período anterior" });
    expect(comparar(comValor(150), comValor(100), "menor_melhor")).toMatchObject({ tendencia: "subiu", avaliacao: "ruim" }); // inadimplência subiu = ruim
    expect(comparar(comValor(80), comValor(100), "menor_melhor")).toMatchObject({ variacaoPct: -20, avaliacao: "bom", texto: "−20% em relação ao período anterior" });
    expect(comparar(comValor(100), comValor(100), "maior_melhor")).toMatchObject({ tendencia: "igual", avaliacao: "neutro" });
  });
  it("trata divisão por zero e falta de base", () => {
    expect(comparar(comValor(500), comValor(0), "maior_melhor")).toMatchObject({ variacaoPct: null, diferenca: 500, texto: "Sem movimento no período anterior" });
    expect(comparar(semDados("Sem exames realizados"), comValor(80), "maior_melhor")).toMatchObject({ variacaoPct: null, tendencia: null, texto: "Sem base para comparar" });
    expect(percentual(0, 0)).toBeNull(); // nunca "0%" quando não há base
    expect(percentual(2, 3)).toBe(66.7);
  });
  it("catálogo: os 12 indicadores, cada um com origem, fórmula e sentido", () => {
    expect(INDICADORES).toHaveLength(12);
    for (const i of INDICADORES) { expect(i.origem.length).toBeGreaterThan(10); expect(i.formula.length).toBeGreaterThan(30); }
    expect(new Set(INDICADORES.map((i) => i.id)).size).toBe(12);
    expect(INDICADORES.find((i) => i.id === "receber_vencido")!.sentido).toBe("menor_melhor");
    expect(INDICADORES.find((i) => i.id === "pagar_7d")!.limitacao).toMatch(/7 dias/);
  });
});

describe("auditoria: toda alteração financeira fica registrada", () => {
  const pend = seed.fin.recebiveis.find((r) => abertoRecebivel(r) - pendenteDe(seed, r.id) >= 1000)!;
  const op = { porId: "F3", em: "2026-11-15 09:12" };
  it("recebimento em dinheiro: entrada + baixa da parcela, com quem e quando", () => {
    const b = must(registrarRecebimento(seed, { recebivelId: pend.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: "F3" }));
    const s = auditar(seed, b, op);
    const regs = (s.auditoria ?? []).slice(-2);
    expect(regs.map((r) => r.acao)).toEqual(["Recebimento registrado e confirmado", "Parcela baixada"]);
    expect(regs.every((r) => r.porId === "F3" && r.em === "2026-11-15 09:12" && r.valorCents === 1000)).toBe(true);
    expect(regs[1].antes).toMatch(/pago/);
  });
  it("Pix: registrado pendente, depois confirmado (duas entradas na auditoria)", () => {
    const a1 = must(registrarRecebimento(seed, { recebivelId: pend.id, valorCents: 500, meio: "pix", contaId: "BCO1", hoje: HOJE, usuarioId: "F3" }));
    const s1 = auditar(seed, a1, op);
    const mov = a1.fin.movimentos.at(-1)!;
    const s2 = auditar(s1, must(confirmarMovimento(s1, mov.id, "F1")), { porId: "F1", em: "2026-11-15 10:00" });
    const acoes = (s2.auditoria ?? []).map((r) => r.acao);
    expect(acoes).toContain("Recebimento registrado (aguardando confirmação)");
    expect(acoes.slice(-2)).toEqual(["Recebimento confirmado", "Parcela baixada"]);
    expect(s2.auditoria!.at(-2)!.porId).toBe("F1");
  });
  it("estorno, transferência e conta a pagar também ficam registrados", () => {
    const comRec = must(registrarRecebimento(seed, { recebivelId: pend.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: "F3" }));
    const est = must(estornar(comRec, comRec.fin.movimentos.at(-1)!.id, "Lançado em duplicidade", "F1", HOJE));
    expect(diferencasAuditaveis(comRec, est).map((r) => r.acao)).toEqual(["Estorno", "Baixa de parcela desfeita"]);
    const tr = must(transferir(comRec, { origemId: "CX1", destinoId: "COFRE", valorCents: 500, hoje: HOJE, usuarioId: "F1" }));
    expect(diferencasAuditaveis(comRec, tr)).toMatchObject([{ acao: "Transferência entre contas", area: "conta", valorCents: 500 }]);
    const cp = must(criarContaPagar(seed, { fornecedor: "Posto", categoria: "combustivel", unidade: "Unidade Centro", descricao: "Combustível", vencimento: "2026-11-20", valorCents: 20000, recorrente: false, responsavelId: "F1" }));
    expect(diferencasAuditaveis(seed, cp).map((r) => r.acao)).toEqual(["Conta a pagar lançada"]);
    const pg = must(pagarConta(cp, { contaPagarId: cp.fin.contasPagar.at(-1)!.id, valorCents: 20000, contaId: "BCO1", hoje: HOJE, usuarioId: "F1" }));
    expect(diferencasAuditaveis(cp, pg).map((r) => r.acao)).toEqual(["Pagamento / saída", "Conta paga"]);
  });
  it("só acrescenta (nunca edita) e não registra nada quando nada financeiro mudou", () => {
    const b = must(registrarRecebimento(seed, { recebivelId: pend.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: "F3" }));
    const s1 = auditar(seed, b, op);
    const s2 = auditar(s1, { ...s1, preferencias: { veiculosExibidos: {} } }, op);
    expect(s2.auditoria).toEqual(s1.auditoria);
    const ids = s1.auditoria!.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("qualidade dos dados: aponta incoerências", () => {
  it("o exemplo de dados limpo não acusa erros graves de dinheiro", () => {
    expect(verificarInconsistencias(seed, HOJE).filter((x) => x.gravidade === "alta")).toEqual([]);
  });
  it("detecta recebimento sem origem, parcela paga a mais, duplicidade, KM incoerente, venda sem responsável e despesa sem categoria", () => {
    const p = seed.fin.recebiveis[0];
    const mov = seed.fin.movimentos.find((m) => m.tipo === "entrada" && m.recebivelId)!;
    const s: State = {
      ...seed,
      fin: {
        ...seed.fin,
        recebiveis: seed.fin.recebiveis.map((r) => (r.id === p.id ? { ...r, pagoCents: r.valorCents + 100 } : r)),
        movimentos: [...seed.fin.movimentos, { ...mov, id: "MX1", recebivelId: undefined }, { ...mov, id: "MX2" }],
        contasPagar: [...seed.fin.contasPagar, { ...seed.fin.contasPagar[0], id: "CPX", categoria: "" }],
      },
      vendas: [...seed.vendas, { ...seed.vendas[0], id: "VX", negociadorId: "" }],
      frota: { ...seed.frota, abastecimentos: [{ id: "AB1", veiculoId: "VE1", instrutorId: "F4", data: "2026-11-01", litros: 30, valorCents: 18000, km: 50000 }, { id: "AB2", veiculoId: "VE1", instrutorId: "F4", data: "2026-11-05", litros: 30, valorCents: 18000, km: 49000 }] },
    };
    const tipos = new Set(verificarInconsistencias(s, HOJE).map((x) => x.tipo));
    for (const t of ["Recebimento sem origem", "Parcela paga a mais", "Recebimento possivelmente duplicado", "Quilometragem voltou", "Venda sem responsável", "Despesa sem categoria"]) expect(tipos).toContain(t);
  });
  it("aula e exame que já passaram sem lançamento; id estável (não duplica)", () => {
    const s: State = { ...seed, agenda: { ...seed.agenda, aulas: [...seed.agenda.aulas, { ...seed.agenda.aulas[0], id: "AUX", data: "2026-11-01", status: "agendada" }] } };
    const a = verificarInconsistencias(s, HOJE).filter((x) => x.tipo === "Aula sem presença");
    expect(a.map((x) => x.id)).toContain("q:aula-sem-presenca:AUX");
    expect(verificarInconsistencias(s, HOJE).map((x) => x.id)).toEqual(verificarInconsistencias(s, HOJE).map((x) => x.id));
  });
});
