import { describe, expect, it } from "vitest";
import { periodo } from "./indicadores";
import { calcularPainel } from "./painel";
import { baldes, chaveCelula, granularidade, mapaOcupacao, serieAprovacao, serieMatriculas } from "./painelGraficos";
import { seed } from "./seed";
import type { Aula, Exame, State, Venda } from "./types";

const H = "2026-11-21"; // sábado
const UN = "Unidade Centro";
const ind = (s: State, id: string, per = periodo("mes", H), unidade?: string) => calcularPainel(s, per, { hoje: H, unidade }).find((x) => x.def.id === id)!;
const venda = (id: string, data: string, x: Partial<Venda> = {}): Venda => ({ id, alunoId: "A10", tipo: "matricula_completa", itens: [], comercialCents: 1, taxasCents: 0, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: data, unidade: UN, autoria: [], ...x });
const exame = (id: string, alunoId: string, tipo: Exame["tipo"], data: string, status: Exame["status"]): Exame => ({ id, alunoId, tipo, data, hora: "08:00", cidade: "Centro", local: "Detran", protocolo: "", status, criadoPorId: "F3" });
const vazio = (p: Partial<State> = {}): State => ({ ...seed, vendas: [], agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [] }, ...p });

describe("intervalos dos gráficos", () => {
  it("até 31 dias é por dia; até 120, por semana; acima, por mês", () => {
    expect(granularidade("2026-11-01", "2026-11-21")).toBe("dia");
    expect(granularidade("2026-11-01", "2026-12-01")).toBe("dia"); // 31 dias
    expect(granularidade("2026-08-24", "2026-11-21")).toBe("semana"); // 90 dias
    expect(granularidade("2026-01-01", "2026-11-21")).toBe("mes");
  });
  it("semanas vão de segunda a domingo e são cortadas nas pontas do período", () => {
    const b = baldes("2026-11-01", "2026-11-21", "semana");
    expect(b.map((x) => [x.de, x.ate])).toEqual([["2026-11-01", "2026-11-01"], ["2026-11-02", "2026-11-08"], ["2026-11-09", "2026-11-15"], ["2026-11-16", "2026-11-21"]]);
  });
  it("meses seguem o calendário; o rótulo ganha o ano quando o período atravessa a virada", () => {
    const b = baldes("2026-01-01", "2026-11-21", "mes");
    expect(b).toHaveLength(11);
    expect(b[10]).toMatchObject({ de: "2026-11-01", ate: "2026-11-21", rotulo: "nov" });
    expect(baldes("2025-11-01", "2026-02-28", "mes").map((x) => x.rotulo)).toEqual(["nov/25", "dez/25", "jan/26", "fev/26"]);
  });
  it("cobrem o período inteiro, sem buraco nem sobreposição", () => {
    for (const g of ["dia", "semana", "mes"] as const) {
      const b = baldes("2026-03-05", "2026-11-21", g);
      expect(b[0].de).toBe("2026-03-05"); expect(b.at(-1)!.ate).toBe("2026-11-21");
      for (let i = 1; i < b.length; i++) expect(b[i].de > b[i - 1].ate).toBe(true);
    }
  });
});

describe("matrículas ao longo do tempo", () => {
  const s = vazio({ vendas: [
    venda("V1", "2026-11-03"), venda("V2", "2026-11-03"), venda("V3", "2026-11-10"), venda("V4", "2026-11-10", { tipo: "venda_rapida" }), venda("V5", "2026-11-12", { unidade: "Unidade Norte" }),
    venda("V6", "2026-10-05"), venda("V7", "2026-10-20"), venda("V8", "2026-10-30"),
  ] });
  it("conta matrículas completas por dia e o total bate com o cartão do painel", () => {
    const sr = serieMatriculas(s, periodo("mes", H));
    expect(sr.gran).toBe("dia");
    expect(sr.pontos).toHaveLength(21);
    expect(sr.pontos.find((x) => x.de === "2026-11-03")!.valor).toBe(2);
    expect(sr.pontos.find((x) => x.de === "2026-11-10")!.valor).toBe(1); // venda rápida não é matrícula
    expect(sr.total).toBe(4);
    expect(ind(s, "matriculas").valor).toEqual({ tipo: "ok", valor: sr.total });
  });
  it("alinha o período anterior ponto a ponto (mesmo trecho do mês anterior) e totaliza", () => {
    const sr = serieMatriculas(s, periodo("mes", H));
    expect(sr.totalAnterior).toBe(2); // 05/10 e 20/10 (30/10 fica fora do 1–21)
    expect(sr.pontos.find((x) => x.de === "2026-11-05")!.anterior).toBe(1); // dia 5 de outubro
    expect(sr.pontos.find((x) => x.de === "2026-11-20")!.anterior).toBe(1);
    expect(ind(s, "matriculas").anterior).toEqual({ tipo: "ok", valor: sr.totalAnterior });
  });
  it("filtra pela unidade", () => {
    expect(serieMatriculas(s, periodo("mes", H), UN).total).toBe(3);
    expect(serieMatriculas(s, periodo("mes", H), "Unidade Norte").total).toBe(1);
  });
  it("em períodos longos agrupa por mês", () => {
    const sr = serieMatriculas(s, periodo("ano", H));
    expect(sr.gran).toBe("mes");
    expect(sr.pontos.find((x) => x.rotulo === "out")!.valor).toBe(3);
    expect(sr.pontos.find((x) => x.rotulo === "nov")!.valor).toBe(4);
  });
});

describe("aprovação nas provas", () => {
  const s = vazio({ agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [
    exame("E1", "A10", "teorico", "2026-11-03", "aprovado"),
    exame("E2", "A11", "teorico", "2026-11-04", "reprovado"),
    exame("E3", "A11", "teorico", "2026-11-18", "aprovado"), // 2ª tentativa: não conta
    exame("E4", "A12", "teorico", "2026-11-05", "ausente"), // ausência não conta
    exame("E5", "A10", "pratico", "2026-11-12", "aprovado"),
  ] } });
  it("conta só a 1ª tentativa de cada aluno e o total bate com o cartão", () => {
    const t = serieAprovacao(s, periodo("mes", H), "teorico");
    expect(t).toMatchObject({ aprovados: 1, reprovados: 1, pct: 50 });
    expect(t.pontos.find((x) => x.de === "2026-11-03")).toMatchObject({ aprovados: 1, reprovados: 0 });
    expect(t.pontos.find((x) => x.de === "2026-11-04")).toMatchObject({ aprovados: 0, reprovados: 1 });
    expect(ind(s, "aprov_teorica").valor).toEqual({ tipo: "ok", valor: 50 });
    expect(serieAprovacao(s, periodo("mes", H), "pratico")).toMatchObject({ aprovados: 1, reprovados: 0, pct: 100 });
  });
  it("sem exames no período, o percentual fica indefinido (nunca 0%)", () => {
    expect(serieAprovacao(s, periodo("mes_anterior", H), "teorico").pct).toBeNull();
  });
  it("filtra pela unidade do aluno", () => {
    const alunoCentro = seed.alunos.find((a) => a.unidade === UN)!;
    const t = vazio({ agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [exame("E9", alunoCentro.id, "teorico", "2026-11-03", "aprovado")] } });
    expect(serieAprovacao(t, periodo("mes", H), "teorico", UN).aprovados).toBe(1);
    expect(serieAprovacao(t, periodo("mes", H), "teorico", "Unidade Norte").aprovados).toBe(0);
  });
});

describe("mapa de ocupação (dia da semana × horário)", () => {
  const v = seed.frota.veiculos.find((x) => x.ativo)!;
  const aula = (id: string, data: string, hora: string, x: Partial<Aula> = {}): Aula => ({ id, alunoId: "A10", instrutorId: "F4", veiculoId: v.id, cidade: v.cidadeBase, data, hora, duracaoMin: 50, status: "agendada", criadaPorId: "F3", ...x });
  const base = (aulas: Aula[], cfg: Partial<State["config"]> = {}): State => ({
    ...seed, config: { ...seed.config, diasFuncionamento: [1, 2, 3, 4, 5], ...cfg },
    frota: { ...seed.frota, veiculos: [v], viagens: [], grades: seed.frota.grades.filter((g) => g.veiculoId === v.id) }, agenda: { ...seed.agenda, aulas, exames: [], bloqueios: [] },
  });
  const per = periodo("personalizado", H, { de: "2026-11-16", ate: "2026-11-21" }); // segunda a sábado

  it("mostra só os dias em que a empresa funciona (sábado fechado não vira horário livre)", () => {
    const m = mapaOcupacao(base([]), per);
    expect(m.dias).toEqual([1, 2, 3, 4, 5]);
    expect(m.total.disponivel).toBeGreaterThan(0);
    expect(mapaOcupacao(base([], { diasFuncionamento: [1, 2, 3, 4, 5, 6] }), per).dias).toEqual([1, 2, 3, 4, 5, 6]);
    expect(mapaOcupacao(base([], { diasFuncionamento: [1, 2, 3, 4, 5, 6] }), per).total.disponivel).toBeGreaterThan(m.total.disponivel);
  });
  it("conta aulas marcadas por célula e ignora as canceladas; o total bate com o cartão de ocupação", () => {
    const h = base([]); const primeira = Object.keys(mapaOcupacao(h, per).celulas).map((k) => k.split("|").map(Number)).find((c) => c[0] === 2)!;
    const hora = String(primeira[1]).padStart(2, "0") + ":00";
    const s = base([aula("AM1", "2026-11-17", hora), aula("AM2", "2026-11-17", hora, { status: "cancelada" }), aula("AM3", "2026-11-18", hora)]);
    const m = mapaOcupacao(s, per);
    const c = m.celulas[chaveCelula(2, primeira[1])];
    expect(c.aulas).toBe(1);
    expect(c.pct).toBe(Math.round((1 / c.disponivel) * 1000) / 10);
    expect(m.total.aulas).toBe(2);
    const cartao = ind(s, "ocupacao_frota", per);
    expect(cartao.valor).toEqual({ tipo: "ok", valor: m.total.pct });
  });
  it("horário bloqueado deixa de contar como livre", () => {
    const mapa0 = mapaOcupacao(base([]), per);
    const k = Object.keys(mapa0.celulas).find((x) => x.startsWith("3|"))!;
    const hora = String(Number(k.split("|")[1])).padStart(2, "0") + ":00";
    const s = base([]);
    s.agenda.bloqueios.push({ id: "B1", veiculoId: v.id, data: "2026-11-18", hora, porId: "F1" });
    expect(mapaOcupacao(s, per).celulas[k]?.disponivel ?? 0).toBe(mapa0.celulas[k].disponivel - 1); // se era o único horário, a célula some do mapa
  });
  it("aponta o horário mais cheio e o mais vazio", () => {
    const k = Object.keys(mapaOcupacao(base([]), per).celulas).find((x) => x.startsWith("2|"))!;
    const [dia, h] = k.split("|").map(Number);
    const m = mapaOcupacao(base([aula("AM5", "2026-11-17", String(h).padStart(2, "0") + ":00")]), per);
    expect(m.maisCheio).toMatchObject({ dia, hora: h });
    expect(m.maisVazio?.pct).toBe(0);
    expect(mapaOcupacao(base([]), per).maisCheio).toBeUndefined(); // sem aulas, nada está cheio
  });
  it("períodos muito longos não calculam (e avisam)", () => {
    expect(mapaOcupacao(base([]), periodo("personalizado", H, { de: "2024-01-01", ate: H })).longoDemais).toBe(true);
  });
});
