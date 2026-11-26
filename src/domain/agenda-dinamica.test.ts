import { describe, expect, it } from "vitest";
import { compromissosInstrutor, examesDoInstrutor, registrarResultadoInstrutor } from "./portal";
import { alternativasAula, alternativasExame, conferirExame, marcarExame, conferirAula, conferirMover, alternarBloqueio, agendarAula, cancelarAula, horariosDaGrade, alternarBloqueioInstrutor, avisoInstrutor, bloquearDia, celulaGrade, desfazerPresenca, moverAula, moverAulas, planejarAulas, registrarPresenca, validarAula } from "./agenda";
import { adicionarTipoBloqueio, removerTipoBloqueio, tiposBloqueio } from "./cadastro";
import { carteira, confirmarMovimento } from "./finance";
import { alterarPrograma, concluirPrograma, conflitosViagem, cancelarPrograma, distanciaKm, editarGrade, horariosDaConfig, estadiasDoVeiculo, instrutorFora, programarViagem } from "./frota";
import { HOJE, seed as seedOriginal } from "./seed";
import type { Resultado, State } from "./types";

// Estes testes usam o VE1 como mais um carro (localização, instrutor, viagem): aqui ele é manual, como as aulas dos alunos de exemplo.
// A regra de câmbio tem testes próprios em cambio.test.ts e creditos-modalidade.test.ts.
const seed: typeof seedOriginal = { ...seedOriginal, frota: { ...seedOriginal.frota, veiculos: seedOriginal.frota.veiculos.map((v) => (v.id === "VE1" ? { ...v, automatico: false } : v)) } };

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
// Caio (A11) no MOBI de Norte (VE2) com a Luciana (F7, de Norte). 24/11/2026 é terça.
const aula = { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", hoje: HOJE, usuarioId: "F3" };
const prova = { veiculoId: "VE2", destino: "Vale", saida: "2026-11-24 07:30", retorno: "2026-11-24 10:30", motoristaIdaId: "F7", motivo: "prova" as const, atividade: "Prova 09:30–10:30", usuarioId: "F3" };

describe("viagem programada (ida + prova + volta)", () => {
  it("sai 07:30, chega 09:10 (100 km), volta 10:30 e chega 12:10: o período fica fora da agenda de Norte", () => {
    const s = must(programarViagem(seed, prova));
    const pernas = s.frota.viagens.filter((v) => v.programaId);
    expect(pernas.map((v) => [v.perna, v.saida, v.chegada])).toEqual([["ida", "2026-11-24 07:30", "2026-11-24 09:10"], ["volta", "2026-11-24 10:30", "2026-11-24 12:10"]]);
    expect(validarAula(s, { ...aula, data: "2026-11-24", hora: "08:00" })).toMatch(/viagem/);
    expect(validarAula(s, { ...aula, data: "2026-11-24", hora: "12:00" })).toMatch(/viagem/); // ainda voltando (chega 12:10)
    expect(validarAula(s, { ...aula, data: "2026-11-24", hora: "13:00" })).toBeNull();
  });
  it("informa o km na hora e ele fica salvo; volta antes da chegada é recusada", () => {
    const sem = { ...seed, cadastro: { ...seed.cadastro, distancias: {} } };
    expect(falha(programarViagem(sem, prova))).toMatch(/distância/);
    const s = must(programarViagem(sem, { ...prova, km: 100 }));
    expect(distanciaKm(s, "Norte", "Vale")).toBe(100);
    expect(falha(programarViagem(seed, { ...prova, retorno: "2026-11-24 09:00" }))).toMatch(/depois da chegada/);
  });
  it("aulas em outra cidade: o veículo fica lá e a agenda avisa o período; o instrutor fica fora até voltar", () => {
    const s = must(programarViagem(seed, { ...prova, motivo: "aulas", saida: "2026-11-24 06:00", retorno: "2026-11-27 17:00", atividade: "Aulas em Vale" }));
    expect(estadiasDoVeiculo(s, "VE2")).toEqual([{ cidade: "Vale", de: "2026-11-24 07:40", ate: "2026-11-27 17:00", motivo: "aulas", atividade: "Aulas em Vale" }]);
    expect(instrutorFora(s, "F7", "2026-11-25", "10:00")?.cidade).toBe("Vale");
    // a Luciana está em Vale: dar aula com ela no veículo de lá não pede confirmação; em Norte (com o carro de lá) pede
    expect(avisoInstrutor(s, "F7", "VE2", "2026-11-25", "10:00")).toBeNull();
    const cancelado = must(cancelarPrograma(s, s.frota.viagens.find((v) => v.programaId)!.programaId!, "F3"));
    expect(estadiasDoVeiculo(cancelado, "VE2")).toEqual([]);
  });
});

describe("instrutor de outra cidade: avisa e pede confirmação", () => {
  it("Rafael é de Centro/Norte; Marcelo é de Vale e precisa de confirmação para Norte", () => {
    expect(avisoInstrutor(seed, "F9", "VE2", "2026-11-24", "09:00")).toMatch(/Marcelo é de Vale e a aula é em Norte\. Deseja prosseguir\?/);
    expect(validarAula(seed, { ...aula, instrutorId: "F9", data: "2026-11-24", hora: "09:00" })).toMatch(/Confirme/);
    expect(validarAula(seed, { ...aula, instrutorId: "F9", data: "2026-11-24", hora: "09:00", confirmarOutraCidade: true })).toBeNull();
  });
});

describe("tipos de bloqueio e bloqueios do instrutor", () => {
  it("cadastra e remove tipos (com padrões iniciais)", () => {
    expect(tiposBloqueio(seed).map((t) => t.nome)).toEqual(["Feriado", "Manutenção", "Instrutor indisponível"]);
    const s = must(adicionarTipoBloqueio(seed, { nome: "Aula em VJ", alcance: "instrutor" }));
    expect(falha(adicionarTipoBloqueio(s, { nome: "aula em vj", alcance: "ambos" }))).toMatch(/já existe/);
    const id = tiposBloqueio(s).find((t) => t.nome === "Aula em VJ")!.id;
    expect(tiposBloqueio(must(removerTipoBloqueio(s, id))).some((t) => t.id === id)).toBe(false);
  });
  it("instrutor bloqueado não recebe aula, e a grade mostra o motivo", () => {
    const s = must(alternarBloqueioInstrutor(seed, { instrutorId: "F7", data: "2026-11-24", hora: "09:00", duracaoMin: 50, usuarioId: "F1", motivo: "Aula em VJ" }));
    expect(validarAula(s, { ...aula, data: "2026-11-24", hora: "09:00" })).toMatch(/Luciana está bloqueado.*Aula em VJ/);
    expect(celulaGrade(s, { veiculoId: "VE2", instrutorId: "F7", data: "2026-11-24", hora: "09:00", hoje: HOJE })).toEqual({ tipo: "instrutor_bloqueado", motivo: "Aula em VJ" });
    expect(falha(alternarBloqueioInstrutor(seed, { instrutorId: "F7", data: "2026-11-24", hora: "09:00", duracaoMin: 50, usuarioId: "F3" }))).toMatch(/gerente/);
  });
  it("bloquear o dia inteiro (feriado) e liberar de novo", () => {
    const s = must(bloquearDia(seed, { veiculoId: "VE2", data: "2026-11-20", usuarioId: "F1", motivo: "Feriado" }));
    expect(s.agenda.bloqueios.filter((b) => b.data === "2026-11-20").length).toBe(11);
    expect(celulaGrade(s, { veiculoId: "VE2", instrutorId: "F7", data: "2026-11-20", hora: "07:00", hoje: HOJE })).toEqual({ tipo: "bloqueado", motivo: "Feriado" });
    expect(must(bloquearDia(s, { veiculoId: "VE2", data: "2026-11-20", usuarioId: "F1" })).agenda.bloqueios.filter((b) => b.data === "2026-11-20")).toEqual([]);
  });
});

describe("remarcar arrastando e presença rápida", () => {
  const comAula = () => { const s = must(agendarAula(seed, { ...aula, data: "2026-11-24", hora: "07:00" })); return { s, id: s.agenda.aulas.at(-1)!.id }; };
  it("muda o horário mantendo a aula (id, histórico) e sem gastar crédito a mais", () => {
    const { s, id } = comAula();
    const usado = (st: State) => carteira(st, "A11").filter((l) => l.servico === "aula_pratica").reduce((a, l) => a + l.utilizado, 0);
    const m = must(moverAula(s, id, { data: "2026-11-24", hora: "08:00", agora: "2026-11-15 08:00", hoje: HOJE, porId: "F3" }));
    const a = m.agenda.aulas.find((x) => x.id === id)!;
    expect([a.hora, a.status, a.remarcacoes?.[0].de]).toEqual(["08:00", "agendada", "2026-11-24 07:00"]);
    expect(usado(m)).toBe(usado(s));
  });
  it("muda várias de uma vez (tudo ou nada) e respeita o prazo de desmarcar", () => {
    let s = must(agendarAula(seed, { ...aula, data: "2026-11-24", hora: "07:00" }));
    s = must(agendarAula(s, { ...aula, data: "2026-11-26", hora: "07:00" }));
    const ids = s.agenda.aulas.slice(-2).map((x) => x.id);
    const m = must(moverAulas(s, ids, "09:00", { agora: "2026-11-15 08:00", hoje: HOJE, porId: "F3" }));
    expect(m.agenda.aulas.filter((x) => ids.includes(x.id)).map((x) => x.hora)).toEqual(["09:00", "09:00"]);
    expect(falha(moverAula(s, ids[0], { data: "2026-11-24", hora: "09:00", agora: "2026-11-24 06:00", hoje: HOJE, porId: "F3" }))).toMatch(/Prazo para remarcar/);
    expect(moverAula(s, ids[0], { data: "2026-11-24", hora: "09:00", agora: "2026-11-24 06:00", hoje: HOJE, porId: "F1" }).ok).toBe(true); // gerência pode
  });
  it("aluno ocupado em outro veículo aparece na grade", () => {
    const { s } = comAula();
    expect(celulaGrade(s, { veiculoId: "VE3", instrutorId: "F8", data: "2026-11-24", hora: "07:00", hoje: HOJE, alunoId: "A11" }).tipo).toBe("aluno_ocupado");
  });
  it("presença marcada pode ser desfeita", () => {
    const { s, id } = comAula();
    const p = must(registrarPresenca(s, id, "realizada"));
    expect(must(desfazerPresenca(p, id, { porId: "F3", hoje: HOJE })).agenda.aulas.find((x) => x.id === id)!.status).toBe("agendada");
  });
});

describe("marcação inteligente", () => {
  it("marca nos dias e faixa pedidos, 1 por dia, e diz por que pulou dias", () => {
    const p = planejarAulas(seed, { alunoId: "A11", veiculoId: "VE2", instrutorId: "F7", diasSemana: [2, 4], de: "07:00", ate: "09:50", porDia: 1, qtd: 3, inicio: "2026-11-23", hoje: HOJE, usuarioId: "F3" });
    expect(p.aulas).toEqual([{ data: "2026-11-24", hora: "07:00" }, { data: "2026-11-26", hora: "07:00" }, { data: "2026-12-01", hora: "07:00" }]);
    expect(p.state.agenda.aulas.length).toBe(seed.agenda.aulas.length + 3);
  });
  it("instrutor de outra cidade sem confirmação: nenhum dia serve e o motivo aparece", () => {
    const p = planejarAulas(seed, { alunoId: "A11", veiculoId: "VE2", instrutorId: "F9", diasSemana: [2], de: "07:00", ate: "09:50", porDia: 1, qtd: 1, inicio: "2026-11-23", hoje: HOJE, usuarioId: "F3", janelaDias: 8 });
    expect(p.aulas).toEqual([]);
    expect(p.pulados[0].motivo).toMatch(/Marcelo é de Vale/);
  });
});

describe("horário corrido e aluno sem saldo", () => {
  it("intervalo 0 vira 07:00, 07:50, 08:40… e a grade da agenda acompanha", () => {
    const s = must(editarGrade(seed, "VE3", { horaInicio: "07:00", horaFim: "12:00", duracaoMin: 50, intervaloMin: 0, usuarioId: "F1" }));
    expect(horariosDaGrade(s, "VE3", "padrao")).toEqual(["07:00", "07:50", "08:40", "09:30", "10:20", "11:10"]);
    expect(horariosDaConfig({ horaInicio: "07:00", horaFim: "10:00", duracaoMin: 50, intervaloMin: 10 })).toEqual(["07:00", "08:00", "09:00"]);
  });
  it("só gerência altera, e não deixa aula marcada ficar fora da nova grade", () => {
    expect(falha(editarGrade(seed, "VE2", { horaInicio: "07:00", horaFim: "12:00", duracaoMin: 50, intervaloMin: 0, usuarioId: "F3" }))).toMatch(/gerente/);
    const com = must(agendarAula(seed, { ...aula, data: "2026-11-24", hora: "08:00" }));
    expect(falha(editarGrade(com, "VE2", { horaInicio: "07:00", horaFim: "12:00", duracaoMin: 50, intervaloMin: 0, usuarioId: "F1" }))).toMatch(/não existiria na nova grade/);
  });
  it("aluno que já marcou todas as aulas ainda consegue mudar o horário de uma", () => {
    let s = seed;
    for (const h of ["07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00"]) { const r = agendarAula(s, { ...aula, data: "2026-11-24", hora: h }); if (r.ok) s = r.state; }
    // tudo usado: nova marcação é recusada por falta de saldo, mas remarcar não gasta crédito
    const l = carteira(s, "A11").filter((x) => x.servico === "aula_pratica").reduce((a, x) => a + x.disponivel, 0);
    const id = s.agenda.aulas.filter((a) => a.alunoId === "A11" && a.status === "agendada").at(-1)!.id;
    const m = moverAula(s, id, { data: "2026-11-25", hora: "07:00", agora: "2026-11-15 08:00", hoje: HOJE, porId: "F3" });
    expect(m.ok).toBe(true);
    if (m.ok) expect(carteira(m.state, "A11").filter((x) => x.servico === "aula_pratica").reduce((a, x) => a + x.disponivel, 0)).toBe(l);
  });
});

describe("aula retroativa (data que já passou)", () => {
  const passada = { ...aula, data: "2026-11-12", hora: "09:00" }; // hoje é 15/11
  /** O gestor libera a permissão para uma pessoa. */
  const liberado = (id: string): State => ({ ...seed, permissoes: { cargos: {}, pessoas: { [id]: { conceder: ["retroativo"], negar: [] } } } });
  it("só o gestor lança no passado por padrão; a autorização dele vale para a atendente, a de gerente sem permissão não", () => {
    expect(falha(agendarAula(seed, passada))).toMatch(/passado.*permissão/);
    expect(falha(agendarAula(seed, { ...passada, usuarioId: "F2" }))).toMatch(/passado/);
    expect(falha(agendarAula(seed, { ...passada, autorizadoPorId: "F2" }))).toMatch(/passado/);
    const g = must(agendarAula(seed, { ...passada, usuarioId: "F1" }));
    expect(g.agenda.aulas.at(-1)!.retroativo).toEqual({ porId: "F1" });
    const a = must(agendarAula(seed, { ...passada, autorizadoPorId: "F1" }));
    expect(a.agenda.aulas.at(-1)!.retroativo).toEqual({ porId: "F3", autorizadoPorId: "F1" });
  });
  it("gerente liberado pelo gestor lança; a antiga chave das Regras não libera mais ninguém", () => {
    expect(agendarAula(liberado("F2"), { ...passada, usuarioId: "F2" }).ok).toBe(true);
    const antiga: State = { ...seed, config: { ...seed.config, atendentePodeRetroativo: true } };
    expect(falha(agendarAula(antiga, passada))).toMatch(/passado/);
  });
  it("desmarcar, remarcar e desfazer presença de aula passada seguem a mesma regra", () => {
    const base = must(agendarAula(seed, { ...passada, usuarioId: "F1" }));
    const id = base.agenda.aulas.at(-1)!.id;
    const agora = "2026-11-15 08:00";
    expect(falha(cancelarAula(base, id, { agora, justificativa: "Erro de lançamento", porId: "F3" }))).toMatch(/passou/);
    expect(cancelarAula(base, id, { agora, justificativa: "Erro de lançamento", porId: "F3", autorizadoPorId: "F1" }).ok).toBe(true);
    expect(falha(moverAula(base, id, { data: "2026-11-12", hora: "10:00", agora, hoje: HOJE, porId: "F3" }))).toMatch(/passou/);
    expect(moverAula(base, id, { data: "2026-11-12", hora: "10:00", agora, hoje: HOJE, porId: "F1" }).ok).toBe(true);
    const feita = must(registrarPresenca(base, id, "realizada")); // registrar presença continua livre
    expect(falha(desfazerPresenca(feita, id, { porId: "F3", hoje: HOJE }))).toMatch(/passou/);
    expect(desfazerPresenca(feita, id, { porId: "F3", hoje: HOJE, autorizadoPorId: "F1" }).ok).toBe(true);
    expect(desfazerPresenca({ ...feita, permissoes: liberado("F3").permissoes }, id, { porId: "F3", hoje: HOJE }).ok).toBe(true);
  });
  it("a grade mostra o dia passado só para quem pode lançar", () => {
    const c = (permitir: boolean) => celulaGrade(seed, { veiculoId: "VE2", instrutorId: "F7", data: "2026-11-12", hora: "09:00", hoje: HOJE, permitirPassado: permitir }).tipo;
    expect([c(false), c(true)]).toEqual(["passado", "livre"]);
  });
});

describe("viagem aparece no dia do instrutor (portal)", () => {
  it("a agenda do Edmar (F7) mostra ida, prova, volta e a aula do dia, em ordem", () => {
    const s = must(programarViagem(seed, prova)); // 24/11: sai 07:30, prova 09:30–10:30, volta 10:30
    const dia = compromissosInstrutor(s, "F7", "2026-11-24", "2026-11-24")[0];
    expect(dia.itens.map((i) => [i.hora, i.tipo])).toEqual([["07:30", "viagem"], ["09:10", "atividade"], ["10:30", "viagem"]]);
    expect(dia.itens[0].titulo).toBe("Ida: Norte → Vale");
    expect(dia.itens[1].titulo).toBe("Prova 09:30–10:30 em Vale");
    expect(dia.itens[2].titulo).toBe("Volta: Vale → Norte");
  });
  it("durante a prova o instrutor não recebe aula; na viagem de aulas em outra cidade, recebe", () => {
    const s = must(programarViagem(seed, prova));
    // 08:00 e 11:00 (ele está fora, voltando): recusado; 13:00 já voltou
    expect(validarAula(s, { ...aula, veiculoId: "VE3", data: "2026-11-24", hora: "11:00" })).toMatch(/Luciana está em viagem \(Prova 09:30–10:30\) em Vale/);
    expect(celulaGrade(s, { veiculoId: "VE3", instrutorId: "F7", data: "2026-11-24", hora: "11:00", hoje: HOJE }).tipo).toBe("instrutor_viagem");
    expect(avisoInstrutor(s, "F7", "VE3", "2026-11-24", "11:00")).toBeNull();
    const aulas = must(programarViagem(seed, { ...prova, motivo: "aulas", saida: "2026-11-24 06:00", retorno: "2026-11-26 17:00", atividade: "Aulas em Vale" }));
    const d2 = compromissosInstrutor(aulas, "F7", "2026-11-24", "2026-11-27");
    expect(d2.map((x) => [x.data, x.itens.map((i) => i.tipo).join(",")])).toEqual([["2026-11-24", "viagem,atividade"], ["2026-11-25", "fora"], ["2026-11-26", "fora,viagem"]]);
  });
  it("bloqueios do instrutor também aparecem", () => {
    const s = must(alternarBloqueioInstrutor(seed, { instrutorId: "F7", data: "2026-11-24", hora: "09:00", duracaoMin: 50, usuarioId: "F1", motivo: "Aula em VJ" }));
    expect(compromissosInstrutor(s, "F7", "2026-11-24", "2026-11-24")[0].itens[0]).toMatchObject({ hora: "09:00", tipo: "bloqueio", titulo: "Bloqueado: Aula em VJ" });
  });
});

describe("instrutor ocupado em qualquer veículo e conferência completa", () => {
  it("Neuri-like: com viagem de aulas em outra cidade, o instrutor fica ocupado nos outros veículos da cidade de origem", () => {
    // Luciana (F7) vai dar aulas em Vale de 24 a 26/11 com o VE2; no VE1 (Centro) ela está ocupada
    const s = must(programarViagem(seed, { ...prova, motivo: "aulas", saida: "2026-11-24 06:00", retorno: "2026-11-26 17:00", atividade: "Aulas em Vale" }));
    const ve1 = { ...aula, veiculoId: "VE1", data: "2026-11-25", hora: "09:00" };
    expect(validarAula(s, ve1)).toMatch(/Instrutor ocupado: Luciana estará em Vale/);
    expect(celulaGrade(s, { veiculoId: "VE1", instrutorId: "F7", data: "2026-11-25", hora: "09:00", hoje: HOJE, aceitarOutraCidade: true }).tipo).toBe("instrutor_viagem");
    expect(falha(agendarAula(s, { ...ve1, confirmarOutraCidade: true }))).toMatch(/Instrutor ocupado/); // confirmar não libera
  });
  it("mostra TODOS os impedimentos de uma vez, não só o primeiro", () => {
    let s = must(programarViagem(seed, prova));
    s = must(alternarBloqueio(s, { veiculoId: "VE3", data: "2026-11-24", hora: "11:00", usuarioId: "F1", motivo: "Feriado" }));
    const todos = conferirAula(s, { ...aula, veiculoId: "VE3", data: "2026-11-24", hora: "11:00" });
    expect(todos.length).toBeGreaterThanOrEqual(2);
    expect(todos.join(" | ")).toMatch(/bloqueado.*Feriado/);
    expect(todos.join(" | ")).toMatch(/Instrutor ocupado: Luciana está em viagem/);
    expect(validarAula(s, { ...aula, veiculoId: "VE3", data: "2026-11-24", hora: "11:00" })).toBe(todos[0]);
    expect(conferirAula(seed, { ...aula, data: "2026-11-24", hora: "09:00" })).toEqual([]);
  });
  it("aluno com exame no mesmo horário não marca aula", () => {
    const base = seed.agenda.exames.find((e) => e.alunoId === "A11")!;
    const s: State = { ...seed, agenda: { ...seed.agenda, exames: [...seed.agenda.exames, { ...base, id: "EXT", tipo: "pratico", data: "2026-11-24", hora: "09:00", status: "marcado" }] } };
    expect(conferirAula(s, { ...aula, data: "2026-11-24", hora: "09:00" }).join(" ")).toMatch(/O aluno tem exame prático às 09:00/);
  });
});

describe("viagem com aula em conflito (janela de impedimentos)", () => {
  // Caio tem aula com a Luciana (F7) no MOBI de Norte em 17/11 às 08:00; a viagem dela sai nesse dia
  const outroCarro = { veiculoId: "VE3", destino: "Vale", saida: "2026-11-17 07:30", retorno: "2026-11-17 11:30", motoristaIdaId: "F7", motivo: "prova" as const, usuarioId: "F3" };
  const viagemDia17 = { ...prova, saida: "2026-11-17 07:30", retorno: "2026-11-17 10:30", atividade: "Prova 09:30–10:30" };
  it("lista a aula em conflito e recusa programar até resolver", () => {
    const c = conflitosViagem(seed, viagemDia17);
    expect(c.map((x) => [x.aula.data, x.aula.hora, x.instrutorId, x.motivo])).toEqual([["2026-11-17", "08:00", "F7", "ambos"]]); // é o carro dela E a aula dela
    expect(conflitosViagem(seed, outroCarro).map((x) => x.motivo)).toEqual(["instrutor"]); // viagem em outro carro: só o instrutor atrapalha
    expect(falha(programarViagem(seed, viagemDia17))).toMatch(/1 aula\(s\) atrapalham a viagem \(primeira: Luciana/);
    expect(programarViagem(seed, { ...viagemDia17, ignorarAulas: true }).ok).toBe(true); // simulação para achar saídas
  });
  it("saída 1: passar a aula para outro instrutor livre (sem mudar horário) e programar", () => {
    const aulaId = seed.agenda.aulas.find((a) => a.alunoId === "A11" && a.data === "2026-11-17")!.id;
    const sim = must(programarViagem(seed, { ...outroCarro, ignorarAulas: true }));
    expect(conferirMover(sim, aulaId, { data: "2026-11-17", hora: "08:00", instrutorId: "F4", hoje: HOJE, porId: "F3" })).toEqual([]); // Rafael (Centro/Norte) pode
    expect(avisoInstrutor(sim, "F9", "VE2", "2026-11-17", "08:00")).toMatch(/Marcelo é de Vale/); // pode, mas pede confirmação (mora em outra cidade)
    expect(falha(programarViagem(seed, outroCarro))).toMatch(/atrapalham a viagem/);
    const m = must(moverAula(seed, aulaId, { data: "2026-11-17", hora: "08:00", instrutorId: "F4", agora: "2026-11-17 07:00", hoje: HOJE, porId: "F3", confirmarOutraCidade: true })); // 1 h antes: trocar só o instrutor não pede prazo
    expect(m.agenda.aulas.find((a) => a.id === aulaId)!.instrutorId).toBe("F4");
    expect(programarViagem(m, outroCarro).ok).toBe(true);
  });
  it("saída 2: remarcar para outro horário livre; saída 3: desmarcar", () => {
    const aulaId = seed.agenda.aulas.find((a) => a.alunoId === "A11" && a.data === "2026-11-17")!.id;
    const sim = must(programarViagem(seed, { ...viagemDia17, ignorarAulas: true }));
    expect(conferirMover(sim, aulaId, { data: "2026-11-17", hora: "13:00", hoje: HOJE, porId: "F1" })).toEqual([]);
    expect(conferirMover(sim, aulaId, { data: "2026-11-17", hora: "09:00", hoje: HOJE, porId: "F1" }).length).toBeGreaterThan(0); // ainda na viagem
    const m = must(moverAula(seed, aulaId, { data: "2026-11-17", hora: "13:00", agora: "2026-11-15 08:00", hoje: HOJE, porId: "F3" }));
    expect(programarViagem(m, viagemDia17).ok).toBe(true);
    const d = must(cancelarAula(seed, aulaId, { agora: "2026-11-15 08:00", justificativa: "Remanejamento de aula", porId: "F3" }));
    expect(programarViagem(d, viagemDia17).ok).toBe(true);
  });
  it("em 'aulas em outra cidade', aulas no destino não contam como conflito", () => {
    const s: State = { ...seed, agenda: { ...seed.agenda, aulas: seed.agenda.aulas.map((a) => (a.data === "2026-11-17" ? { ...a, cidade: "Vale" } : a)) } };
    expect(conflitosViagem(s, { ...viagemDia17, motivo: "aulas", retorno: "2026-11-17 17:00" })).toEqual([]);
  });
});

describe("alternativas de um clique (aula e exame)", () => {
  it("aula que não deu no horário: oferece outro instrutor, outros horários e outro carro", () => {
    // 17/11 08:00 no MOBI de Norte: o carro já tem a aula do Caio, então outra aluna (A10) não marca nele com a Luciana
    const j = { ...aula, alunoId: "A10", data: "2026-11-17", hora: "08:00", usuarioId: "F1" };
    const base = must(confirmarMovimento(seed, seed.fin.movimentos.find((m) => !m.confirmado)!.id, "F1")); // libera a Joana
    const imp = conferirAula({ ...base, config: { ...base.config, exigirTeoricoParaAula: false } }, j);
    expect(imp.join(" ")).toMatch(/veículo já está ocupado/);
    const alt = alternativasAula({ ...base, config: { ...base.config, exigirTeoricoParaAula: false } }, j, { agora: "2026-11-15 08:00" });
    expect(alt.horarios.length).toBeGreaterThan(0);
    expect(alt.horarios.every((h) => !(h.data === "2026-11-17" && h.hora === "08:00"))).toBe(true);
    expect(alt.veiculos.some((v) => v.id === "VE1" || v.id === "VE3")).toBe(true);
  });
  it("exame: lista todos os impedimentos e oferece outro horário/veículo livre", () => {
    const d = { alunoId: "A11", tipo: "pratico" as const, data: "2026-11-17", hora: "08:00", cidade: "Norte", local: "Banca", protocolo: "", veiculoId: "VE2", hoje: HOJE, usuarioId: "F3" };
    const imp = conferirExame({ ...seed, agenda: { ...seed.agenda, exames: seed.agenda.exames.filter((e) => !(e.alunoId === "A11" && e.tipo === "pratico")) } }, d);
    expect(imp.join(" | ")).toMatch(/O aluno tem aula às 08:00/);
    expect(imp.join(" | ")).toMatch(/O veículo tem aula marcada neste horário/);
    expect(imp.length).toBeGreaterThanOrEqual(2); // vários de uma vez
    expect(marcarExame(seed, d).ok).toBe(false);
    const s2 = { ...seed, agenda: { ...seed.agenda, exames: seed.agenda.exames.filter((e) => !(e.alunoId === "A11" && e.tipo === "pratico")) } };
    const alt = alternativasExame(s2, d, { agora: "2026-11-15 08:00" });
    expect(alt.horarios[0]).toBeTruthy();
    expect(conferirExame(s2, { ...d, ...alt.horarios[0] })).toEqual([]);
  });
});

describe("concluir e alterar viagem; exames no login do instrutor", () => {
  it("concluir só no dia e horário; o instrutor conclui a sua; outro não", () => {
    const s = must(programarViagem(seed, prova)); // 24/11 07:30, motorista F7
    const pid = s.frota.viagens.find((v) => v.programaId)!.programaId!;
    expect(falha(concluirPrograma(s, pid, { agora: "2026-11-24 07:00", usuarioId: "F1" }))).toMatch(/a partir do dia e horário da viagem \(24\/11 às 07:30\)/);
    expect(falha(concluirPrograma(s, pid, { agora: "2026-11-24 08:00", usuarioId: "F4" }))).toMatch(/Só o instrutor da viagem/);
    const c = must(concluirPrograma(s, pid, { agora: "2026-11-24 08:00", usuarioId: "F7" })); // Luciana, no login dela
    expect(c.frota.viagens.filter((v) => v.programaId).every((v) => v.status === "concluida")).toBe(true);
  });
  it("alterar horário e trocar o instrutor; recusa se a nova versão não couber", () => {
    const s = must(programarViagem(seed, prova));
    const pid = s.frota.viagens.find((v) => v.programaId)!.programaId!;
    const a = must(alterarPrograma(s, pid, { saida: "2026-11-24 08:30", retorno: "2026-11-24 11:30", motoristaIdaId: "F4" }, "F1"));
    const pernas = a.frota.viagens.filter((v) => v.programaId && v.status === "planejada");
    expect(pernas.map((v) => [v.perna, v.saida, v.motoristaIdaId])).toEqual([["ida", "2026-11-24 08:30", "F4"], ["volta", "2026-11-24 11:30", "F4"]]);
    expect(a.frota.viagens.some((v) => v.id === s.frota.viagens.find((x) => x.programaId)!.id)).toBe(false); // a versão antiga sai
    expect(falha(alterarPrograma(s, pid, { retorno: "2026-11-24 08:00" }, "F1"))).toMatch(/depois da chegada/);
    expect(falha(alterarPrograma(s, pid, { motoristaIdaId: "F4" }, "F7"))).toMatch(/permissão/); // instrutor não altera
    expect(s.frota.viagens.filter((v) => v.programaId).length).toBe(2); // original intacto
  });
  it("o instrutor vê e lança o resultado do exame que acompanha, só a partir do horário", () => {
    const exame = { alunoId: "A11", tipo: "teorico" as const, data: "2026-11-24", hora: "09:00", cidade: "Norte", local: "UAI", protocolo: "", hoje: HOJE, usuarioId: "F3", instrutorId: "F7" };
    const base: State = { ...seed, fin: { ...seed.fin, creditos: seed.fin.creditos.map((c) => (c.alunoId === "A11" && c.servico === "exame_teorico" ? { ...c, utilizado: 0 } : c)) }, agenda: { ...seed.agenda, exames: seed.agenda.exames.filter((e) => !(e.alunoId === "A11" && e.tipo === "teorico")) } };
    const s = must(marcarExame({ ...base, config: { ...base.config, exigirMedicoParaTeorico: false } }, exame));
    expect(examesDoInstrutor(s, "F7", "2026-11-24", "2026-11-24").map((e) => e.hora)).toEqual(["09:00"]);
    expect(examesDoInstrutor(s, "F4", "2026-11-24", "2026-11-24")).toEqual([]);
    const id = s.agenda.exames.at(-1)!.id;
    expect(falha(registrarResultadoInstrutor(s, { exameId: id, resultado: "aprovado", instrutorId: "F7", agora: "2026-11-24 08:30" }))).toMatch(/a partir desse horário/);
    expect(falha(registrarResultadoInstrutor(s, { exameId: id, resultado: "aprovado", instrutorId: "F4", agora: "2026-11-24 09:30" }))).toMatch(/não é do seu acompanhamento/);
    const r = must(registrarResultadoInstrutor(s, { exameId: id, resultado: "reprovado", instrutorId: "F7", agora: "2026-11-24 09:30" }));
    const e = r.agenda.exames.find((x) => x.id === id)!;
    expect([e.status, e.novaTentativaPendente, e.historico?.at(-1)?.texto]).toEqual(["reprovado", true, "Resultado: reprovado (lançado pelo instrutor Luciana)"]);
  });
  it("o instrutor também lança ausente (aluno não compareceu ao exame)", () => {
    const exame = { alunoId: "A11", tipo: "teorico" as const, data: "2026-11-24", hora: "09:00", cidade: "Norte", local: "UAI", protocolo: "", hoje: HOJE, usuarioId: "F3", instrutorId: "F7" };
    const base: State = { ...seed, fin: { ...seed.fin, creditos: seed.fin.creditos.map((c) => (c.alunoId === "A11" && c.servico === "exame_teorico" ? { ...c, utilizado: 0 } : c)) }, agenda: { ...seed.agenda, exames: seed.agenda.exames.filter((e) => !(e.alunoId === "A11" && e.tipo === "teorico")) } };
    const s = must(marcarExame({ ...base, config: { ...base.config, exigirMedicoParaTeorico: false } }, exame));
    const id = s.agenda.exames.at(-1)!.id;
    const r = must(registrarResultadoInstrutor(s, { exameId: id, resultado: "ausente", instrutorId: "F7", agora: "2026-11-24 09:30" }));
    const e = r.agenda.exames.find((x) => x.id === id)!;
    expect([e.status, e.novaTentativaPendente]).toEqual(["ausente", true]); // gera nova tentativa pendente, como na gerência
  });
  it("prova em viagem aparece para o instrutor que foi, mesmo sem vínculo no exame", () => {
    const s0 = must(programarViagem(seed, { ...prova, destino: "Vale", saida: "2026-11-24 07:30", retorno: "2026-11-24 10:30" }));
    const ex = { ...seed.agenda.exames[0], id: "EXV", tipo: "teorico" as const, status: "marcado" as const, data: "2026-11-24", hora: "09:30", cidade: "Vale", instrutorId: undefined };
    const s: State = { ...s0, agenda: { ...s0.agenda, exames: [...s0.agenda.exames, ex] } };
    expect(examesDoInstrutor(s, "F7", "2026-11-24", "2026-11-24").map((e) => e.id)).toContain("EXV");
    expect(compromissosInstrutor(s, "F7", "2026-11-24", "2026-11-24")[0].itens.map((i) => i.tipo)).toContain("exame");
  });
});

describe("meu dia do instrutor (celular)", () => {
  it("aulas lançadas continuam no dia, com a situação, para o instrutor agir na própria linha", () => {
    const com = must(agendarAula(seed, { ...aula, data: "2026-11-24", hora: "07:00" }));
    const id = com.agenda.aulas.at(-1)!.id;
    const antes = compromissosInstrutor(com, "F7", "2026-11-24", "2026-11-24")[0].itens[0];
    expect([antes.tipo, antes.status, antes.aulaId, antes.inicio]).toEqual(["aula", "agendada", id, "2026-11-24 07:00"]);
    const feita = must(registrarPresenca(com, id, "realizada"));
    const depois = compromissosInstrutor(feita, "F7", "2026-11-24", "2026-11-24")[0].itens[0];
    expect([depois.tipo, depois.status]).toEqual(["aula", "realizada"]); // não some depois de lançar
  });
});
