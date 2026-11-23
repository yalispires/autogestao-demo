import { describe, expect, it } from "vitest";
import { atualizarRegras, cancelarAula, noPrazoDeDesmarcar, prazoLimite } from "./agenda";
import { carteira } from "./finance";
import { desmarcarPeloAluno, pedirExcecaoDesmarcar, situacaoDesmarcar } from "./portalAluno";
import { HOJE, seed } from "./seed";
import type { Aula, Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const disp = (s: State, a: string) => carteira(s, a).filter((l) => l.servico === "aula_pratica").reduce((x, l) => x + l.disponivel, 0);
const aula = (id: string, data: string, hora: string, x: Partial<Aula> = {}): Aula => ({ id, alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", cidade: "Norte", data, hora, duracaoMin: 50, status: "agendada", criadaPorId: "F3", ...x });
/** 12 horas de prazo, empresa de segunda a sexta fechando às 18:00, portal do aluno ligado. */
const com = (aulas: Aula[], cfg: Partial<State["config"]> = {}): State => ({
  ...seed, config: { ...seed.config, prazoDesmarcarHoras: 12, diasFuncionamento: [1, 2, 3, 4, 5], horaFechamento: "18:00", alunoPodeDesmarcar: true, maxDesmarcacoesAlunoMes: 0, ...cfg },
  agenda: { ...seed.agenda, aulas: [...seed.agenda.aulas, ...aulas] },
});
// 30/11/2026 é segunda; 01/12 terça; 27/11 sexta.
const SEG = aula("AX1", "2026-11-30", "07:00");
const TER = aula("AX2", "2026-12-01", "07:00");

describe("prazo de desmarcar respeita os dias de funcionamento", () => {
  it("segunda 07:00: o limite recua para sexta 18:00 (sábado e domingo não contam)", () => {
    expect(prazoLimite(com([SEG]), SEG)).toEqual({ limite: "2026-11-27 18:00", ajustado: true });
  });
  it("durante a semana vale as 12 horas corridas (terça 07:00 → segunda 19:00)", () => {
    expect(prazoLimite(com([TER]), TER)).toEqual({ limite: "2026-11-30 19:00", ajustado: false });
    const tarde = aula("AX3", "2026-11-30", "13:00");
    expect(prazoLimite(com([tarde]), tarde)).toEqual({ limite: "2026-11-30 01:00", ajustado: false });
  });
  it("autoescola que abre no fim de semana: configurável (todos os dias, ou só o sábado, ou outro fechamento)", () => {
    expect(prazoLimite(com([SEG], { diasFuncionamento: [0, 1, 2, 3, 4, 5, 6] }), SEG)).toEqual({ limite: "2026-11-29 19:00", ajustado: false });
    expect(prazoLimite(com([SEG], { diasFuncionamento: [1, 2, 3, 4, 5, 6] }), SEG)).toEqual({ limite: "2026-11-28 18:00", ajustado: true }); // sábado aberto, domingo fechado
    expect(prazoLimite(com([SEG], { horaFechamento: "17:30" }), SEG).limite).toBe("2026-11-27 17:30");
  });
  it("sem a configuração (dados antigos), nada recua: segue as horas corridas de sempre", () => {
    const s = com([SEG]); delete s.config.diasFuncionamento;
    expect(prazoLimite(s, SEG)).toEqual({ limite: "2026-11-29 19:00", ajustado: false });
  });
  it("o limite vale até o último minuto e vale também para a secretaria", () => {
    const s = com([SEG]);
    expect(noPrazoDeDesmarcar(s, SEG, "2026-11-27 18:00").dentro).toBe(true);
    expect(noPrazoDeDesmarcar(s, SEG, "2026-11-27 18:01").dentro).toBe(false);
    const msg = falha(cancelarAula(s, "AX1", { agora: "2026-11-28 10:00", justificativa: "Aluno pediu", porId: "F3" }));
    expect(msg).toMatch(/Prazo para desmarcar: 12 h \(contando só os dias de funcionamento, o limite era 27\/11 às 18:00\)/);
    expect(cancelarAula(s, "AX1", { agora: "2026-11-28 10:00", justificativa: "Aluno pediu", porId: "F3", autorizadoPorId: "F2" }).ok).toBe(true);
  });
  it("as regras novas são validadas ao salvar", () => {
    const ok = (p: Parameters<typeof atualizarRegras>[1]) => atualizarRegras(seed, p, { usuarioId: "F1", hoje: HOJE, texto: "t" });
    expect(falha(ok({ diasFuncionamento: [] }))).toMatch(/ao menos um dia/);
    expect(falha(ok({ diasFuncionamento: [7] }))).toMatch(/ao menos um dia/);
    expect(falha(ok({ horaFechamento: "25:00" }))).toMatch(/Horário de fechamento/);
    expect(falha(ok({ maxDesmarcacoesAlunoMes: 40 }))).toMatch(/0 a 31/);
    expect(ok({ diasFuncionamento: [1, 2, 3, 4, 5, 6], horaFechamento: "17:00", maxDesmarcacoesAlunoMes: 3 }).ok).toBe(true);
  });
});

describe("aluno desmarca a própria aula pelo portal", () => {
  it("fica desligado até a empresa liberar", () => {
    const s = com([TER], { alunoPodeDesmarcar: false });
    expect(falha(desmarcarPeloAluno(s, { aulaId: "AX2", alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" }))).toMatch(/não está liberado/);
    expect(situacaoDesmarcar(s, TER, "2026-11-25 10:00").estado).toBe("desligado");
  });
  it("dentro do prazo: desmarca, devolve o crédito, libera o horário e avisa a secretaria", () => {
    const s0 = com([TER]);
    const antes = disp(s0, "A11");
    expect(situacaoDesmarcar(s0, TER, "2026-11-25 10:00").estado).toBe("liberado");
    const s = must(desmarcarPeloAluno(s0, { aulaId: "AX2", alunoId: "A11", motivo: "trabalho", obs: "Plantão extra", agora: "2026-11-25 10:00" }));
    const a = s.agenda.aulas.find((x) => x.id === "AX2")!;
    expect(a.status).toBe("cancelada");
    expect(a.cancelamento).toMatchObject({ porId: "A11", justificativa: "Pedido do aluno: Trabalho — Plantão extra" });
    expect(disp(s, "A11")).toBe(antes + 1);
    const p = s.pendencias.at(-1)!;
    expect(p).toMatchObject({ alunoId: "A11", prioridade: "media", status: "aberta" });
    expect(p.titulo).toMatch(/Caio Ribeiro desmarcou a aula de 01\/12 às 07:00/);
    expect(s.funcionarios.find((f) => f.id === p.responsavelId)?.ativo).toBe(true);
  });
  it("segunda 07:00 desmarcada no sábado: bloqueia; na sexta antes das 18:00: libera", () => {
    const s = com([SEG]);
    expect(falha(desmarcarPeloAluno(s, { aulaId: "AX1", alunoId: "A11", motivo: "saude", agora: "2026-11-28 09:00" }))).toMatch(/acabou \(era até 27\/11 às 18:00\)/);
    expect(situacaoDesmarcar(s, SEG, "2026-11-28 09:00")).toMatchObject({ estado: "encerrado", limite: "2026-11-27 18:00", ajustado: true });
    expect(desmarcarPeloAluno(s, { aulaId: "AX1", alunoId: "A11", motivo: "saude", agora: "2026-11-27 17:30" }).ok).toBe(true);
  });
  it("só a própria aula, só aula marcada que ainda não começou, e com motivo da lista", () => {
    const s = com([TER, aula("AX9", "2026-12-02", "07:00", { alunoId: "A10" }), aula("AX8", "2026-11-25", "07:00", { status: "realizada" })]);
    const pedido = { alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" };
    expect(falha(desmarcarPeloAluno(s, { ...pedido, aulaId: "AX9" }))).toMatch(/não encontrada/);
    expect(falha(desmarcarPeloAluno(s, { ...pedido, aulaId: "NAO" }))).toMatch(/não encontrada/);
    expect(falha(desmarcarPeloAluno(s, { ...pedido, aulaId: "AX8" }))).toMatch(/Só aulas marcadas/);
    expect(falha(desmarcarPeloAluno(s, { ...pedido, aulaId: "AX2", agora: "2026-12-01 07:30" }))).toMatch(/já começou/);
    expect(falha(desmarcarPeloAluno(s, { ...pedido, aulaId: "AX2", motivo: "inventado" }))).toMatch(/Escolha o motivo/);
  });
  it("respeita o limite de desmarcações por mês quando a empresa define", () => {
    let s = com([TER, aula("AX4", "2026-12-02", "07:00"), aula("AX5", "2026-12-03", "07:00")], { maxDesmarcacoesAlunoMes: 2 });
    s = must(desmarcarPeloAluno(s, { aulaId: "AX2", alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" }));
    s = must(desmarcarPeloAluno(s, { aulaId: "AX4", alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" }));
    expect(falha(desmarcarPeloAluno(s, { aulaId: "AX5", alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" }))).toMatch(/limite: 2/);
    // sem limite (0): segue desmarcando
    expect(desmarcarPeloAluno(com([TER, aula("AX4", "2026-12-02", "07:00")]), { aulaId: "AX4", alunoId: "A11", motivo: "saude", agora: "2026-11-25 10:00" }).ok).toBe(true);
  });
});

describe("pedido de exceção quando o prazo acabou", () => {
  it("só depois do prazo: vira pendência de prioridade alta, sem repetir, e a secretaria desmarca com autorização", () => {
    const s0 = com([SEG]);
    expect(falha(pedirExcecaoDesmarcar(s0, { aulaId: "AX1", alunoId: "A11", motivo: "saude", agora: "2026-11-27 10:00" }))).toMatch(/use o botão Desmarcar/);
    const s = must(pedirExcecaoDesmarcar(s0, { aulaId: "AX1", alunoId: "A11", motivo: "saude", obs: "Fui internado", agora: "2026-11-29 10:00" }));
    const p = s.pendencias.at(-1)!;
    expect(p).toMatchObject({ prioridade: "alta", alunoId: "A11" });
    expect(p.titulo).toMatch(/Pedido de exceção: Caio Ribeiro quer desmarcar a aula de 30\/11 às 07:00/);
    expect(p.descricao).toMatch(/Problema de saúde — Fui internado/);
    expect(falha(pedirExcecaoDesmarcar(s, { aulaId: "AX1", alunoId: "A11", motivo: "saude", agora: "2026-11-29 11:00" }))).toMatch(/já pediu exceção/);
    expect(s.agenda.aulas.find((x) => x.id === "AX1")!.status).toBe("agendada"); // o pedido não desmarca nada sozinho
    expect(cancelarAula(s, "AX1", { agora: "2026-11-29 12:00", justificativa: "Exceção aceita", porId: "F3", autorizadoPorId: "F2" }).ok).toBe(true);
  });
  it("outro aluno não consegue pedir exceção da aula alheia", () => {
    expect(falha(pedirExcecaoDesmarcar(com([SEG]), { aulaId: "AX1", alunoId: "A10", motivo: "saude", agora: "2026-11-29 10:00" }))).toMatch(/não encontrada/);
  });
});
