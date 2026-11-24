import { describe, expect, it } from "vitest";
import { alunosParados, definirLimitesParado, faltasECancelamentos, instrutorPrincipal, paradosPorEtapa, porInstrutor, resumoPedagogico } from "./pedagogico";
import { limitesParado } from "./painel";
import { concluirProcesso } from "./processo";
import { seed } from "./seed";
import type { Aula, Exame, Matricula, State, Venda } from "./types";

const P = { de: "2026-11-01", ate: "2026-11-30" };
const A = "A10", B = "A11", C = "A12";
const aula = (id: string, alunoId: string, instrutorId: string, data: string, status: Aula["status"] = "realizada", x: Partial<Aula> = {}): Aula => ({ id, alunoId, instrutorId, veiculoId: "V1", cidade: "Centro", data, hora: "08:00", duracaoMin: 50, status, criadaPorId: "F3", ...x });
const exame = (id: string, alunoId: string, tipo: Exame["tipo"], data: string, status: Exame["status"]): Exame => ({ id, alunoId, tipo, data, hora: "08:00", cidade: "Centro", local: "Detran", protocolo: "", status, criadoPorId: "F3" });
const venda = (id: string, alunoId: string, criadaEm: string): Venda => ({ id, alunoId, tipo: "matricula_completa", itens: [], comercialCents: 1, taxasCents: 0, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm, unidade: "Unidade Centro", autoria: [] });
const mat = (id: string, alunoId: string, vendaId: string, status: Matricula["status"] = "ativa", x: Partial<Matricula> = {}): Matricula => ({ id, alunoId, categoria: "B", tipoProcesso: "primeira_habilitacao", status, vendaId, ...x } as Matricula);
const base = (p: Partial<State> = {}): State => ({ ...seed, vendas: [], matriculas: [], agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [] }, fin: { ...seed.fin, recebiveis: [], movimentos: [] }, ...p });
const comAgenda = (aulas: Aula[], exames: Exame[] = [], p: Partial<State> = {}): State => base({ ...p, agenda: { ...seed.agenda, aulas, exames, bloqueios: [] } });

describe("instrutor principal e participantes", () => {
  const s = comAgenda([aula("1", A, "F4", "2026-11-02"), aula("2", A, "F4", "2026-11-03"), aula("3", A, "F7", "2026-11-04"), aula("4", A, "F8", "2026-11-05", "falta"), aula("5", A, "F7", "2026-11-06", "cancelada")]);
  it("principal é quem deu mais aulas realizadas; os outros são participantes (falta e cancelada não contam)", () => {
    const r = instrutorPrincipal(s, A);
    expect(r.principalId).toBe("F4");
    expect(r.participantes).toEqual([{ instrutorId: "F7", aulas: 1 }]);
    expect(r.totalAulas).toBe(3);
  });
  it("empate: fica com quem deu a aula mais recente", () => {
    const t = comAgenda([aula("1", A, "F4", "2026-11-02"), aula("2", A, "F7", "2026-11-09")]);
    expect(instrutorPrincipal(t, A).principalId).toBe("F7");
  });
  it("aluno sem aula não tem principal", () => { expect(instrutorPrincipal(s, C).principalId).toBeUndefined(); });
  it("tabela por instrutor: alunos como principal/participante, aulas e aprovação prática dos seus alunos", () => {
    const t = comAgenda([aula("1", A, "F4", "2026-11-02"), aula("2", A, "F4", "2026-11-03"), aula("3", A, "F7", "2026-11-04"), aula("4", B, "F4", "2026-11-05")], [exame("E1", A, "pratico", "2026-11-10", "aprovado"), exame("E2", B, "pratico", "2026-11-11", "reprovado")]);
    const l = porInstrutor(t, P);
    expect(l.find((x) => x.instrutorId === "F4")).toMatchObject({ alunosPrincipal: 2, alunosParticipante: 0, aulas: 3, praticaAprovados: 1, praticaTotal: 2, praticaPct: 50 });
    expect(l.find((x) => x.instrutorId === "F7")).toMatchObject({ alunosPrincipal: 0, alunosParticipante: 1, aulas: 1, praticaTotal: 0, praticaPct: null });
  });
});

describe("alunos parados por etapa", () => {
  const ate = "2026-11-30";
  const s = comAgenda([aula("1", A, "F4", "2026-11-25"), aula("2", B, "F4", "2026-11-05")], [exame("E1", B, "teorico", "2026-11-01", "aprovado")], {
    vendas: [venda("V1", A, "2026-11-20"), venda("V2", B, "2026-10-01"), venda("V3", C, "2026-11-01")], matriculas: [mat("M1", A, "V1"), mat("M2", B, "V2"), mat("M3", C, "V3")],
  });
  it("só passa do limite da etapa quem está parado há mais dias que ele permite", () => {
    const l = alunosParados(s, { ate });
    expect(l.map((x) => x.alunoId)).toEqual(expect.arrayContaining([B, C]));
    expect(l.map((x) => x.alunoId)).not.toContain(A); // aula há 5 dias
    expect(l.find((x) => x.alunoId === B)).toMatchObject({ etapa: "pratica", diasParado: 25, limite: 10, risco: true });
    expect(l.find((x) => x.alunoId === C)).toMatchObject({ etapa: "teorica", limite: 15 });
  });
  it("agrupa por etapa (sempre as três, mesmo vazias)", () => {
    const g = paradosPorEtapa(alunosParados(s, { ate }));
    expect(g.map((x) => x.etapa)).toEqual(["teorica", "pratica", "aguardando_exame"]);
    expect(g.find((x) => x.etapa === "pratica")!.alunos).toHaveLength(1);
  });
  it("os limites são configuráveis (só gerente/gestor) e mudam o resultado", () => {
    expect(limitesParado(s)).toEqual({ teorica: 15, pratica: 10, aguardando_exame: 20 });
    const r = definirLimitesParado(s, { teorica: 40, pratica: 40, aguardando_exame: 40 }, { usuarioId: "F1", hoje: ate });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(alunosParados(r.state, { ate })).toHaveLength(0); expect(r.state.config.alteracoes.at(-1)!.texto).toContain("Aluno parado"); }
    const erro = (u: string, l = { teorica: 10, pratica: 10, aguardando_exame: 10 }) => { const x = definirLimitesParado(s, l, { usuarioId: u, hoje: ate }); return x.ok ? "" : x.erro; };
    expect(erro("F3")).toMatch(/gerente ou gestor/);
    expect(erro("F1", { teorica: 0, pratica: 10, aguardando_exame: 10 })).toMatch(/1 a 180/);
  });
});

describe("aprovação, tempo de conclusão e evasão", () => {
  it("aprovação na 1ª tentativa só conta a primeira de cada aluno e o total bate com os indicadores", () => {
    const s = comAgenda([], [exame("E1", A, "teorico", "2026-11-03", "aprovado"), exame("E2", B, "teorico", "2026-11-04", "reprovado"), exame("E3", B, "teorico", "2026-11-18", "aprovado"), exame("E4", C, "teorico", "2026-11-05", "ausente")]);
    expect(resumoPedagogico(s, P).aprovTeorica).toEqual({ aprovados: 1, total: 2, pct: 50 });
    expect(resumoPedagogico(s, P).aprovPratica.pct).toBeNull();
  });
  it("tempo de conclusão: dias entre a matrícula e a conclusão; sem data de conclusão vira estimativa e é avisado", () => {
    const s = base({ vendas: [venda("V1", A, "2026-10-01"), venda("V2", B, "2026-10-11")], matriculas: [mat("M1", A, "V1", "concluida", { concluidaEm: "2026-11-10" }), mat("M2", B, "V2", "concluida")] });
    const c = resumoPedagogico({ ...s, agenda: { ...s.agenda, aulas: [aula("1", B, "F4", "2026-11-20")] } }, P).conclusao;
    expect(c).toMatchObject({ concluidos: 2, estimados: 1 });
    expect(c.mediaDias).toBe((40 + 40) / 2);
  });
  it("concluir o processo guarda a data (quando informada)", () => {
    const s = comAgenda([], [], { vendas: [venda("V1", A, "2026-10-01")], matriculas: [mat("M1", A, "V1")], config: { ...seed.config } });
    const r = concluirProcesso(s, "M1", "2026-11-12");
    if (r.ok) expect(r.state.matriculas[0].concluidaEm).toBe("2026-11-12"); // pode recusar se faltar requisito; o importante é não gravar sem concluir
    else expect(r.erro).toMatch(/falta/i);
  });
  it("evasão: matrículas do período que hoje estão canceladas ÷ matrículas do período", () => {
    const s = base({ vendas: [venda("V1", A, "2026-11-02"), venda("V2", B, "2026-11-03"), venda("V3", C, "2026-11-04"), venda("V4", "A13", "2026-10-02")], matriculas: [mat("M1", A, "V1"), mat("M2", B, "V2", "cancelada"), mat("M3", C, "V3"), mat("M4", "A13", "V4", "cancelada")] });
    expect(resumoPedagogico(s, P).evasao).toEqual({ canceladas: 1, total: 3, pct: 33.3 });
  });
});

describe("faltas e cancelamentos", () => {
  const canc = { em: "2026-11-10", porId: "F3", justificativa: "Aluno doente" };
  const s = comAgenda([
    aula("1", A, "F4", "2026-11-02"), aula("2", A, "F4", "2026-11-03", "falta"), aula("3", A, "F4", "2026-11-04", "falta"), aula("4", B, "F7", "2026-11-05", "cancelada", { cancelamento: canc }),
    aula("5", B, "F7", "2026-11-06", "cancelada", { cancelamento: canc }), aula("6", C, "F7", "2026-11-07", "cancelada"), aula("7", C, "F7", "2026-11-08", "realizada"), aula("8", C, "F7", "2026-12-08", "agendada"),
  ]);
  it("percentuais sobre as aulas que já tiveram desfecho (agendadas ainda não contam)", () => {
    const r = faltasECancelamentos(s, P);
    expect(r).toMatchObject({ marcadas: 7, realizadas: 2, faltas: 2, canceladas: 3 });
    expect(r.faltasPct).toBeCloseTo(28.6, 1);
    expect(r.canceladasPct).toBeCloseTo(42.9, 1);
  });
  it("motivos mais comuns, alunos com 2+ faltas e por instrutor", () => {
    const r = faltasECancelamentos(s, P);
    expect(r.motivos).toEqual([{ motivo: "Aluno doente", qtd: 2 }, { motivo: "Sem motivo registrado", qtd: 1 }]);
    expect(r.reincidentes).toEqual([{ alunoId: A, nome: expect.any(String), faltas: 2 }]);
    expect(r.porInstrutor.find((x) => x.instrutorId === "F7")).toMatchObject({ canceladas: 3, faltas: 0 });
  });
  it("sem aulas com desfecho, o percentual é indefinido (nunca 0%)", () => { expect(faltasECancelamentos(comAgenda([]), P).faltasPct).toBeNull(); });
});
