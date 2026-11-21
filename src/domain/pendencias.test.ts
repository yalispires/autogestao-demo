import { describe, expect, it } from "vitest";
import { marcarExame, registrarResultado } from "./agenda";
import { aplicarConclusaoAutomatica, concluirProcesso, etapasDoAluno, podeConcluir } from "./processo";
import { cancelarPendencia, concluirPendencia, criarPendencia, iniciarPendencia, pendenciasAutomaticas, todasPendencias, transferirPendencia } from "./pendencias";
import { confirmarMovimento, registrarAssinatura } from "./finance";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const ids = (s: State, hoje = HOJE) => pendenciasAutomaticas(s, hoje).map((p) => p.id);

describe("pendências automáticas", () => {
  it("nascem do estado: retorno comercial, cobrança, confirmação, contrato e caixa", () => {
    const l = ids(seed);
    expect(l).toEqual(expect.arrayContaining(["auto:lead:L1", "auto:cobranca:A12", "auto:contrato:" + seed.fin.contratos.find((c) => c.alunoId === "A11")!.id, "auto:caixa:CX1"]));
    expect(l.some((x) => x.startsWith("auto:confirma:"))).toBe(true);
    expect(l).not.toContain("auto:lead:L2"); // retorno só depois de amanhã
  });
  it("somem sozinhas quando o motivo é resolvido", () => {
    const pix = seed.fin.movimentos.find((m) => !m.confirmado)!;
    expect(ids(must(confirmarMovimento(seed, pix.id, "F1"))).some((x) => x.startsWith("auto:confirma:"))).toBe(false);
    const ct = seed.fin.contratos.find((c) => c.alunoId === "A11")!;
    expect(ids(must(registrarAssinatura(seed, ct.id)))).not.toContain(`auto:contrato:${ct.id}`);
  });
  it("exame com data passada sem resultado vira pendência alta; reprovação pede nova tentativa", () => {
    const s = must(marcarExame(seed, { alunoId: "A11", tipo: "toxicologico", data: "2026-11-16", hora: "08:00", cidade: "Norte", local: "Lab", protocolo: "T1", hoje: HOJE, usuarioId: "F3" }));
    const sem = pendenciasAutomaticas(s, "2026-11-20").find((p) => p.id.startsWith("auto:resultado:"))!;
    expect(sem).toMatchObject({ prioridade: "alta", alunoId: "A11" });
    const rep = must(registrarResultado(s, s.agenda.exames.at(-1)!.id, "reprovado"));
    expect(ids(rep, "2026-11-20").some((x) => x.startsWith("auto:novatentativa:"))).toBe(true);
    expect(ids(rep, "2026-11-20").some((x) => x.startsWith("auto:resultado:"))).toBe(false);
  });
  it("ficam ordenadas por prioridade e depois por prazo; responsável sempre é um funcionário ativo", () => {
    const t = todasPendencias(seed, HOJE);
    const ordem = { alta: 0, media: 1, baixa: 2 };
    for (let i = 1; i < t.length; i++) expect(ordem[t[i - 1].prioridade] <= ordem[t[i].prioridade]).toBe(true);
    for (const p of t) expect(seed.funcionarios.find((f) => f.id === p.responsavelId)!.ativo).toBe(true); // a cobrança da Fernanda (inativa) vai para um gerente
  });
});

describe("pendências manuais", () => {
  const nova = { titulo: "Ligar para o aluno", unidade: "Unidade Centro", responsavelId: "F3", prazo: "2026-11-20", prioridade: "alta" as const, hoje: HOJE, usuarioId: "F2" };
  it("cria, inicia, transfere, conclui — com histórico — e some da lista ao encerrar", () => {
    let s = must(criarPendencia(seed, nova));
    const id = s.pendencias.at(-1)!.id;
    s = must(iniciarPendencia(s, id, { hoje: HOJE, usuarioId: "F3" }));
    s = must(transferirPendencia(s, id, { paraId: "F5", hoje: HOJE, usuarioId: "F2" }));
    expect(todasPendencias(s, HOJE).find((p) => p.id === id)).toMatchObject({ responsavelId: "F5", status: "em_andamento", origem: "manual" });
    s = must(concluirPendencia(s, id, { hoje: HOJE, usuarioId: "F5", nota: "feito" }));
    expect(s.pendencias.at(-1)!.historico.map((h) => h.texto)).toEqual(["Criada", "Em andamento", "Transferida para Diego Rocha", "Concluída: feito"]);
    expect(todasPendencias(s, HOJE).some((p) => p.id === id)).toBe(false);
    expect(falha(concluirPendencia(s, id, { hoje: HOJE, usuarioId: "F5" }))).toMatch(/encerrada/);
  });
  it("cancelar exige justificativa; valida prazo e responsável", () => {
    const s = must(criarPendencia(seed, nova));
    const id = s.pendencias.at(-1)!.id;
    expect(falha(cancelarPendencia(s, id, { hoje: HOJE, usuarioId: "F2", justificativa: "x" }))).toMatch(/justificativa/);
    expect(cancelarPendencia(s, id, { hoje: HOJE, usuarioId: "F2", justificativa: "Aluno já resolveu" }).ok).toBe(true);
    expect(falha(criarPendencia(seed, { ...nova, prazo: "2026-11-01" }))).toMatch(/passado/);
    expect(falha(criarPendencia(seed, { ...nova, responsavelId: "F6" }))).toMatch(/ativo/);
    expect(falha(transferirPendencia(s, id, { paraId: "F3", hoje: HOJE, usuarioId: "F2" }))).toMatch(/Já é/);
  });
});

describe("fluxo do aluno (etapas e conclusão)", () => {
  it("calcula as etapas do que aconteceu de verdade", () => {
    const c = etapasDoAluno(seed, "A11");
    expect(c.map((e) => [e.id, e.estado])).toEqual([
      ["contrato", "atual"], ["taxas", "feito"], ["medicos", "feito"], ["teorica", "feito"], ["teorico", "feito"], ["aulas", "pendente"], ["pratico", "pendente"], ["conclusao", "pendente"],
    ]);
    expect(c.find((e) => e.id === "aulas")!.detalhe).toBe("2 de 30 realizadas");
    expect(etapasDoAluno(seed, "A10").find((e) => e.estado === "atual")!.id).toBe("taxas"); // Pix ainda pendente
    expect(etapasDoAluno(seed, "A12")).toEqual([]); // só vendas rápidas
  });
  it("só conclui com todos os requisitos efetivamente cumpridos", () => {
    const m = seed.matriculas.find((x) => x.alunoId === "A11")!;
    expect(podeConcluir(seed, "A11").ok).toBe(false);
    expect(falha(concluirProcesso(seed, m.id))).toMatch(/Ainda falta: .*Matrícula, contrato/);
    let s = must(registrarAssinatura(seed, seed.fin.contratos.find((c) => c.alunoId === "A11")!.id));
    const aulas = Array.from({ length: 28 }, (_, i) => ({ id: `Z${i}`, alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", cidade: "Norte" as const, data: "2026-10-01", hora: "07:00", duracaoMin: 50, status: "realizada" as const, criadaPorId: "F3" }));
    s = { ...s, agenda: { ...s.agenda, aulas: [...s.agenda.aulas, ...aulas], exames: [...s.agenda.exames, { id: "Z", alunoId: "A11", tipo: "pratico", data: "2026-11-10", hora: "08:00", cidade: "Norte", local: "Pista", veiculoId: "VE2", protocolo: "P", status: "aprovado", criadoPorId: "F3" }] } };
    expect(podeConcluir(s, "A11")).toEqual({ ok: true, faltam: [] });
    expect(aplicarConclusaoAutomatica(s).matriculas.find((x) => x.id === m.id)!.status).toBe("ativa"); // desligado por padrão
    const auto = aplicarConclusaoAutomatica({ ...s, config: { ...s.config, concluirProcessoAutomatico: true } });
    expect(auto.matriculas.find((x) => x.id === m.id)!.status).toBe("concluida");
    const fim = must(concluirProcesso(s, m.id));
    expect(fim.matriculas.find((x) => x.id === m.id)!.status).toBe("concluida");
    expect(falha(concluirProcesso(fim, m.id))).toMatch(/já concluído/);
    expect(fim.vendas).toEqual(s.vendas); // histórico intacto
  });
});

describe("cobrança x pagamento aguardando conferência", () => {
  it("não cobra parcela que já tem pagamento pendente de confirmação", () => {
    expect(ids(seed)).not.toContain("auto:cobranca:A10"); // Joana: Pix da entrada aguardando confirmação
    expect(ids(seed)).toContain("auto:cobranca:A12");     // Marta: parcela vencida de verdade
  });
});
