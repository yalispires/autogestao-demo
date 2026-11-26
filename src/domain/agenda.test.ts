import { describe, expect, it } from "vitest";
import {
  MOTIVOS_DESMARCAR, bloqueioCategoria, saldoCategoria,
  adicionarPreLista, agendarAula, alternarBloqueio, celulaGrade, exibirVeiculo, instrutoresParaGrade, saldoAluno, veiculosVisiveis, atualizarRegras, aulasDoAluno, cancelarAula, desmarcarExame, estadoSlot, horariosDoDia, marcarDaPreLista, marcarExame,
  podeAgendarAula, registrarPresenca, registrarResultado, removerPreLista, requisitosExame, sugerirHorarios, validarAula,
} from "./agenda";
import { atualizarAluno } from "./engine";
import { carteira, confirmarMovimento, registrarAssinatura } from "./finance";
import { HOJE, seed as seedOriginal } from "./seed";
import type { Resultado, State } from "./types";

// Estes testes usam o VE1 como mais um carro (localização, instrutor, viagem): aqui ele é manual, como as aulas dos alunos de exemplo.
// A regra de câmbio tem testes próprios em cambio.test.ts e creditos-modalidade.test.ts.
const seed: typeof seedOriginal = { ...seedOriginal, frota: { ...seedOriginal.frota, veiculos: seedOriginal.frota.veiculos.map((v) => (v.id === "VE1" ? { ...v, automatico: false } : v)) } };

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const disp = (s: State, a: string) => carteira(s, a).filter((l) => l.servico === "aula_pratica").reduce((x, l) => x + l.disponivel, 0);
const dispCat = (s: State, a: string, cat: string) => carteira(s, a).filter((l) => l.servico === "aula_pratica" && l.categoria === cat).reduce((x, l) => x + l.disponivel, 0);
const dispEx = (s: State, a: string, sv: "exame_teorico" | "exame_pratico") => carteira(s, a).find((l) => l.servico === sv)!.disponivel;
const J = { justificativa: "Aluno pediu para desmarcar", porId: "F3" };
const caio = { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", hoje: HOJE, usuarioId: "F3" };
const regras = (s: State, patch: Parameters<typeof atualizarRegras>[1]) => must(atualizarRegras(s, patch, { usuarioId: "F1", hoje: HOJE, texto: "teste" }));

/** Joana (A10): confirma o Pix e passa nos exames médico, psicológico e teórico. */
const liberarJoana = (s: State): State => {
  const pix = s.fin.movimentos.find((m) => !m.confirmado)!;
  let t = must(confirmarMovimento(s, pix.id, "F1"));
  for (const [tipo, data] of [["medico", "2026-11-12"], ["psicologico", "2026-11-13"], ["teorico", "2026-11-14"]] as const) {
    t = must(marcarExame(t, { alunoId: "A10", tipo, data, hora: "09:00", cidade: "Centro", local: "Banca", protocolo: `P-${tipo}`, hoje: data, usuarioId: "F3" }));
    t = must(registrarResultado(t, t.agenda.exames.at(-1)!.id, "aprovado"));
  }
  return t;
};

describe("horários", () => {
  it("padrão = 50 min + 10 de intervalo; corrido = de 50 em 50", () => {
    expect(horariosDoDia("padrao").slice(0, 3)).toEqual(["07:00", "08:00", "09:00"]);
    expect(horariosDoDia("corrido").slice(0, 3)).toEqual(["07:00", "07:50", "08:40"]);
  });
});

describe("agendar aula por veículo", () => {
  it("os dados de exemplo trazem o histórico do Caio", () => {
    expect(aulasDoAluno(seed, "A11").map((a) => a.status)).toEqual(["realizada", "realizada", "agendada"]);
    expect(disp(seed, "A11")).toBe(27);
  });
  it("agenda, consome 1 crédito e guarda veículo e cidade", () => {
    const s = must(agendarAula(seed, { ...caio, data: "2026-11-18", hora: "09:00" }));
    expect(disp(s, "A11")).toBe(26);
    expect(s.agenda.aulas.at(-1)).toMatchObject({ veiculoId: "VE2", cidade: "Norte", duracaoMin: 50 });
  });
  it("bloqueia veículo, instrutor e aluno ocupados", () => {
    expect(validarAula(seed, { ...caio, data: "2026-11-17", hora: "08:00", instrutorId: "F4" })).toMatch(/veículo já está ocupado/);
    expect(validarAula(seed, { ...caio, veiculoId: "VE1", instrutorId: "F4", data: "2026-11-17", hora: "08:00" })).toMatch(/aluno já tem aula/);
    const j = must(agendarAula(liberarJoana(seed), { ...caio, data: "2026-11-19", hora: "09:00" })); // Luciana (Norte) ocupada com o Caio
    expect(validarAula(j, { alunoId: "A10", instrutorId: "F7", veiculoId: "VE1", data: "2026-11-19", hora: "09:00", hoje: HOJE, usuarioId: "F3" })).toMatch(/instrutor já tem aula/);
  });
  it("valida categoria do veículo, grade, data e domingo", () => {
    const j = liberarJoana(seed);
    expect(validarAula(j, { alunoId: "A10", instrutorId: "F4", veiculoId: "VE4", data: "2026-11-17", hora: "09:00", hoje: HOJE, usuarioId: "F3" })).toMatch(/não cadastrada/);
    expect(validarAula(seed, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-18", hora: "10:00" })).toBeNull(); // AB pode moto
    expect(validarAula(seed, { ...caio, data: "2026-11-18", hora: "06:00" })).toMatch(/Fora da grade/);
    expect(validarAula(seed, { ...caio, data: "2026-11-18", hora: "17:30" })).toMatch(/Fora da grade/);
    expect(validarAula(seed, { ...caio, data: "2026-11-10", hora: "09:00" })).toMatch(/passado/);
    expect(validarAula(seed, { ...caio, data: "2026-11-22", hora: "09:00" })).toMatch(/Domingo/);
    expect(validarAula(regras(seed, { mostrarDomingo: true }), { ...caio, data: "2026-11-22", hora: "09:00" })).toBeNull();
  });
  it("respeita a localização do veículo e as viagens", () => {
    expect(validarAula(seed, { ...caio, veiculoId: "VE1", instrutorId: "F4", data: "2026-11-18", hora: "07:30" })).toMatch(/em viagem/);
    const s = must(agendarAula(seed, { ...caio, veiculoId: "VE1", instrutorId: "F7", data: "2026-11-18", hora: "09:00" }));
    expect(s.agenda.aulas.at(-1)!.cidade).toBe("Norte"); // o HB20 já chegou na cidade Norte
    expect(validarAula(seed, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-18", hora: "07:30" })).toMatch(/Instrutor ocupado: Rafael está em viagem/);
  });
  it("limites por dia e aulas seguidas (configuráveis)", () => {
    let s = must(agendarAula(seed, { ...caio, data: "2026-11-18", hora: "09:00" }));
    s = must(agendarAula(s, { ...caio, data: "2026-11-18", hora: "11:00" }));
    expect(falha(agendarAula(s, { ...caio, data: "2026-11-18", hora: "15:00" }))).toMatch(/Limite de 2 aula\(s\) por dia/);
    let t = regras(seed, { maxAulasDia: 4, maxConsecutivas: 2 });
    t = must(agendarAula(t, { ...caio, data: "2026-11-19", hora: "09:00" }));
    t = must(agendarAula(t, { ...caio, data: "2026-11-19", hora: "09:50" }));
    expect(falha(agendarAula(t, { ...caio, data: "2026-11-19", hora: "10:40" }))).toMatch(/seguida/);
  });
  it("máximo de aulas por categoria", () => {
    const s = regras(seed, { maxAulasPorCategoria: { ...seed.config.maxAulasPorCategoria, B: 3 } });
    expect(validarAula(s, { ...caio, data: "2026-11-18", hora: "09:00" })).toMatch(/máximo de 3 aulas/);
  });
  it("aluno de primeira habilitação sem teórico, sem crédito ou com contrato vencido não agenda", () => {
    expect(podeAgendarAula(seed, "A10").ok).toBe(false);
    expect(falha(agendarAula(seed, { alunoId: "A10", instrutorId: "F4", veiculoId: "VE1", data: "2026-11-18", hora: "09:00", hoje: HOJE, usuarioId: "F3" }))).toMatch(/teórico/);
    expect(falha(agendarAula(seed, { ...caio, hoje: "2027-11-06", data: "2027-11-08", hora: "09:00" }))).toMatch(/Contrato vencido/);
  });
  it("estado do quadro: livre, aula e viagem", () => {
    expect(estadoSlot(seed, "VE2", "2026-11-17", "08:00").tipo).toBe("aula");
    expect(estadoSlot(seed, "VE2", "2026-11-17", "10:00").tipo).toBe("livre");
    expect(estadoSlot(seed, "VE1", "2026-11-18", "07:00").tipo).toBe("viagem");
  });
});

describe("desmarcar aula (prazo configurável)", () => {
  const aula17 = () => seed.agenda.aulas.find((a) => a.data === "2026-11-17")!.id;
  it("dentro do prazo cancela e devolve o crédito", () => {
    const s = must(cancelarAula(seed, aula17(), { agora: "2026-11-15 08:00", ...J }));
    expect(disp(s, "A11")).toBe(28);
    expect(falha(cancelarAula(s, aula17(), { agora: "2026-11-15 08:00", ...J }))).toMatch(/agendadas/);
    expect(estadoSlot(s, "VE2", "2026-11-17", "08:00").tipo).toBe("livre");
  });
  it("faltando menos que o prazo exige autorização de gerente/gestor", () => {
    expect(falha(cancelarAula(seed, aula17(), { agora: "2026-11-16 10:00", ...J }))).toMatch(/Prazo para desmarcar: 24 h/);
    expect(falha(cancelarAula(seed, aula17(), { agora: "2026-11-16 10:00", ...J, autorizadoPorId: "F3" }))).toMatch(/Prazo/);
    expect(cancelarAula(seed, aula17(), { agora: "2026-11-16 10:00", ...J, autorizadoPorId: "F2" }).ok).toBe(true);
    expect(cancelarAula(regras(seed, { prazoDesmarcarHoras: 0 }), aula17(), { agora: "2026-11-17 07:59", ...J }).ok).toBe(true);
  });
  it("presença/falta só em aula agendada", () => {
    expect(falha(registrarPresenca(seed, seed.agenda.aulas[0].id, "falta"))).toMatch(/agendadas/);
  });
});

describe("agendamento rápido (sugestões)", () => {
  const pedido = { alunoId: "A11", hoje: HOJE, usuarioId: "F3" };
  it("sugere horários viáveis, em ordem, que realmente passam nas regras", () => {
    const r = sugerirHorarios(seed, pedido);
    expect(r.length).toBeGreaterThan(3);
    expect(r.map((x) => x.data + x.hora)).toEqual([...r.map((x) => x.data + x.hora)].sort());
    for (const x of r) expect(validarAula(seed, { alunoId: "A11", instrutorId: x.instrutorId, veiculoId: x.veiculoId, data: x.data, hora: x.hora, hoje: HOJE, usuarioId: "F3" })).toBeNull();
    expect(r[0].data > HOJE).toBe(true); // 15/11 é domingo
  });
  it("respeita cidade, instrutor preferido e aulas seguidas", () => {
    const vale = sugerirHorarios(seed, { ...pedido, cidade: "Vale" });
    expect(vale.every((x) => x.cidade === "Vale")).toBe(true);
    expect(sugerirHorarios(seed, { ...pedido, cidade: "Serra", instrutorPreferidoId: "F8" })[0].instrutorId).toBe("F8");
    const duas = sugerirHorarios(seed, { ...pedido, qtd: 2 })[0];
    const s = must(agendarAula(seed, { ...caio, veiculoId: duas.veiculoId, instrutorId: duas.instrutorId, data: duas.data, hora: duas.hora }));
    expect(s.agenda.aulas.length).toBe(seed.agenda.aulas.length + 1);
  });
  it("sem teórico aprovado não há sugestão", () => {
    expect(sugerirHorarios(seed, { ...pedido, alunoId: "A10" })).toEqual([]);
  });
});

describe("exames", () => {
  const base = { alunoId: "A11", hoje: HOJE, usuarioId: "F3", cidade: "Norte", local: "Banca", hora: "08:00" };
  it("exige protocolo (marcação oficial), cidade e local; o teórico exige médico e psicológico", () => {
    expect(falha(marcarExame(regras(seed, { exigirProcessoNoExame: true }), { ...base, tipo: "toxicologico", data: "2026-12-01", protocolo: " " }))).toMatch(/protocolo/);
    expect(falha(marcarExame(seed, { ...base, tipo: "toxicologico", data: "2026-12-01", protocolo: "T1", local: "" }))).toMatch(/local/);
    const j = must(confirmarMovimento(seed, seed.fin.movimentos.find((m) => !m.confirmado)!.id, "F1"));
    expect(falha(marcarExame(j, { ...base, alunoId: "A10", tipo: "teorico", data: "2026-12-01", protocolo: "P1" }))).toMatch(/médico e psicológico/);
  });
  it("médico e psicológico não consomem crédito", () => {
    const antes = dispEx(seed, "A11", "exame_teorico");
    const s = must(marcarExame(seed, { ...base, alunoId: "A12", tipo: "medico", data: "2026-12-02", protocolo: "C1" }));
    expect(dispEx(s, "A11", "exame_teorico")).toBe(antes);
  });
  it("toxicológico: coleta na marcação, validade de 2 anos e 6 meses ao aprovar, e zera ao desmarcar", () => {
    const s = must(marcarExame(seed, { ...base, tipo: "toxicologico", data: "2026-12-01", protocolo: "T1" }));
    expect(s.alunos.find((a) => a.id === "A11")!.toxicologicoColeta).toBe("2026-12-01");
    const ap = must(registrarResultado(s, s.agenda.exames.at(-1)!.id, "aprovado"));
    expect(ap.alunos.find((a) => a.id === "A11")!.toxicologicoVenc).toBe("2029-06-01");
    const d = must(desmarcarExame(s, s.agenda.exames.at(-1)!.id));
    expect(d.alunos.find((a) => a.id === "A11")!.toxicologicoColeta).toBeUndefined();
  });
  it("prático: veículo obrigatório, na cidade da banca, sem conflito, consumindo crédito só ao marcar", () => {
    const p = { ...base, tipo: "pratico" as const, data: "2026-11-25", protocolo: "P-9" };
    expect(falha(marcarExame(seed, p))).toMatch(/veículo/);
    expect(falha(marcarExame(seed, { ...p, veiculoId: "VE3" }))).toMatch(/estará em Vale.*viagem/);
    expect(falha(marcarExame(seed, { ...p, veiculoId: "VE2", cidade: "Cidade Qualquer" }))).toMatch(/cidade cadastrada/);
    const antes = dispEx(seed, "A11", "exame_pratico");
    const s = must(marcarExame(seed, { ...p, veiculoId: "VE2" }));
    expect(dispEx(s, "A11", "exame_pratico")).toBe(antes - 1);
    expect(falha(marcarExame(s, { ...p, veiculoId: "VE2" }))).toMatch(/Já existe/);
    expect(validarAula(s, { ...caio, data: "2026-11-25", hora: "08:00" })).toMatch(/reservado para um exame prático/);
    const d = must(desmarcarExame(s, s.agenda.exames.at(-1)!.id)); // devolve o crédito (política provisória)
    expect(dispEx(d, "A11", "exame_pratico")).toBe(antes);
  });
  it("reprovado/ausente gera nova tentativa pendente; aprovado no teórico habilita as aulas", () => {
    const j = liberarJoana(seed);
    expect(podeAgendarAula(j, "A10").ok).toBe(true);
    const r = marcarExame(j,{ alunoId: "A10", tipo: "pratico", data: "2026-12-05", hora: "08:00", cidade: "Norte", local: "Pista", veiculoId: "VE2", protocolo: "P-5", hoje: HOJE, usuarioId: "F3" });
    expect(falha(r)).toMatch(/insuficientes|liberados/); // prático só com quitação integral
    const x = must(marcarExame(seed, { ...base, tipo: "toxicologico", data: "2026-12-01", protocolo: "T1" }));
    const rep = must(registrarResultado(x, x.agenda.exames.at(-1)!.id, "reprovado"));
    expect(rep.agenda.exames.at(-1)).toMatchObject({ status: "reprovado", novaTentativaPendente: true });
    expect(falha(registrarResultado(rep, rep.agenda.exames.at(-1)!.id, "aprovado"))).toMatch(/marcados/);
  });
});

describe("pré-lista e requisitos", () => {
  it("lista o que falta sem consumir crédito", () => {
    const j = requisitosExame(seed, "A10", "teorico", HOJE);
    expect(j.ok).toBe(false);
    expect(j.itens.filter((i) => !i.ok).map((i) => i.rotulo)).toEqual(expect.arrayContaining(["Taxa do Detran paga pelo aluno", "Exame médico e psicológico: apto", "Crédito de exame liberado"]));
    const c = requisitosExame(seed, "A11", "pratico", HOJE);
    expect(c.itens.filter((i) => !i.ok).map((i) => i.rotulo)).toEqual(["Contrato assinado e vigente"]); // falta só a assinatura
    const assinado = must(registrarAssinatura(seed, seed.fin.contratos.find((x) => x.alunoId === "A11")!.id));
    expect(requisitosExame(assinado, "A11", "pratico", HOJE).ok).toBe(true);
  });
  it("adicionar/remover não consome crédito; marcar oficialmente converte e consome", () => {
    const pre = seed.prelista.find((p) => p.alunoId === "A11")!;
    expect(seed.prelista).toHaveLength(2);
    expect(falha(adicionarPreLista(seed, { alunoId: "A11", tipo: "pratico", hoje: HOJE, usuarioId: "F3" }))).toMatch(/já está/);
    const antes = dispEx(seed, "A11", "exame_pratico");
    const s = must(marcarDaPreLista(seed, pre.id, { data: "2026-11-27", hora: "08:00", cidade: "Norte", local: "Pista", veiculoId: "VE2", protocolo: "P-7", hoje: HOJE, usuarioId: "F3" }));
    expect(dispEx(s, "A11", "exame_pratico")).toBe(antes - 1);
    expect(s.prelista.find((p) => p.id === pre.id)!.status).toBe("marcado");
    const r = must(removerPreLista(seed, seed.prelista.find((p) => p.alunoId === "A10")!.id));
    expect(r.prelista.find((p) => p.alunoId === "A10")!.status).toBe("removido");
  });
});

describe("regras da empresa", () => {
  it("só gestor/gerente altera, com validação e auditoria", () => {
    expect(falha(atualizarRegras(seed, { maxAulasDia: 3 }, { usuarioId: "F3", hoje: HOJE, texto: "x" }))).toMatch(/gerente/);
    expect(falha(atualizarRegras(seed, { maxAulasDia: 0 }, { usuarioId: "F1", hoje: HOJE, texto: "x" }))).toMatch(/1 a 8/);
    expect(falha(atualizarRegras(seed, { maxConsecutivas: 3 }, { usuarioId: "F1", hoje: HOJE, texto: "x" }))).toMatch(/seguidas/);
    const s = must(atualizarRegras(seed, { maxAulasDia: 3 }, { usuarioId: "F2", hoje: HOJE, texto: "Máx. de aulas por dia: 3" }));
    expect(s.config.maxAulasDia).toBe(3);
    expect(s.config.alteracoes.at(-1)).toMatchObject({ porId: "F2", texto: "Máx. de aulas por dia: 3" });
  });
  it("exame sem protocolo é aceito quando a empresa desliga a exigência", () => {
    const s = regras(seed, { exigirProcessoNoExame: false });
    expect(marcarExame(s, { alunoId: "A12", tipo: "medico", data: "2026-12-02", hora: "08:00", cidade: "Vale", local: "Clínica", protocolo: "", hoje: HOJE, usuarioId: "F3" }).ok).toBe(true);
  });
});

describe("edição do cadastro", () => {
  it("atualiza dados, mas ID, código e CPF nunca mudam", () => {
    const s = must(atualizarAluno(seed, "A11", { telefone: "(11) 98888-7777", nomeMae: "Nova Mãe", ...({ codigo: "AL-999999", cpf: "00000000000", id: "X1" } as object) }));
    const a = s.alunos.find((x) => x.id === "A11")!;
    expect([a.codigo, a.cpf, a.id]).toEqual(["AL-000002", "52998224725", "A11"]);
    expect([a.telefone, a.nomeMae]).toEqual(["(11) 98888-7777", "Nova Mãe"]);
  });
  it("valida nome, telefone e e-mail", () => {
    expect(falha(atualizarAluno(seed, "A11", { nome: "Al" }))).toMatch(/nome/);
    expect(falha(atualizarAluno(seed, "A11", { telefone: "123" }))).toMatch(/Telefone/);
    expect(falha(atualizarAluno(seed, "A11", { email: "sem-arroba" }))).toMatch(/E-mail/);
  });
});

describe("chave: indicado por obrigatório", () => {
  it("no CRM, origem Indicação exige o nome de quem indicou quando a empresa liga a regra", async () => {
    const { addLead } = await import("./engine");
    const lead = { nome: "Novo Contato", whatsapp: "(11) 98888-1111", categoria: "B", unidade: "Unidade Centro", origem: "Indicação", responsavelId: "F3", obs: "", hoje: HOJE };
    expect(addLead(seed, lead).ok).toBe(true); // desligada: aceita
    const ligada = regras(seed, { indicadoPorObrigatorio: true });
    expect(falha(addLead(ligada, lead))).toMatch(/quem indicou/);
    expect(addLead(ligada, { ...lead, indicadoPor: "Joana Alves" }).ok).toBe(true);
    expect(addLead(ligada, { ...lead, origem: "Instagram" }).ok).toBe(true); // outras origens não exigem
  });
});

describe("instrutor só atende na sua cidade", () => {
  it("instrutor de outra cidade só com confirmação (e a mensagem diz de onde ele é)", () => {
    const j = liberarJoana(seed);
    expect(validarAula(j, { alunoId: "A10", instrutorId: "F7", veiculoId: "VE1", data: "2026-11-17", hora: "09:00", hoje: HOJE, usuarioId: "F3" })).toMatch(/Luciana é de Norte e a aula é em Centro\. Confirme/);
    expect(validarAula(j, { alunoId: "A10", instrutorId: "F7", veiculoId: "VE1", data: "2026-11-17", hora: "09:00", hoje: HOJE, usuarioId: "F3", confirmarOutraCidade: true }) ?? "").not.toMatch(/é de Norte/); // confirmado: segue para as outras regras
    expect(validarAula(seed, { ...caio, instrutorId: "F9", data: "2026-11-18", hora: "09:00" })).toMatch(/Marcelo é de .* e a aula é em Norte/);
    expect(validarAula(seed, { ...caio, instrutorId: "F4", data: "2026-11-18", hora: "09:00" })).toBeNull(); // Rafael atende Centro e Norte
  });
  it("a lista de instrutores da grade já vem filtrada pela cidade do veículo no dia", () => {
    const r = instrutoresParaGrade(seed, "VE2", "2026-11-18");
    expect(r.filter((x) => x.ok).map((x) => x.id).sort()).toEqual(["F4", "F7"]);
    expect(r.find((x) => x.id === "F9")).toMatchObject({ ok: false, motivo: "não atende em Norte" });
    expect(instrutoresParaGrade(seed, "VE3", "2026-11-20").filter((x) => x.ok).map((x) => x.id)).toEqual(["F8", "F9"]); // VE3 já estará no Vale
  });
  it("exige tempo de deslocamento entre cidades", () => {
    let s = must(agendarAula(seed, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00" })); // Rafael em Centro
    expect(falha(agendarAula(s, { ...caio, veiculoId: "VE2", instrutorId: "F4", data: "2026-11-19", hora: "10:00" }))).toMatch(/precisa de 90 min de deslocamento até Norte/);
    s = must(agendarAula(s, { ...caio, veiculoId: "VE2", instrutorId: "F4", data: "2026-11-19", hora: "11:30" })); // folga de 100 min
    expect(s.agenda.aulas.at(-1)).toMatchObject({ cidade: "Norte", instrutorId: "F4" });
  });
});

describe("células da grade semanal", () => {
  const cel = (s: State, veiculoId: string, instrutorId: string, data: string, hora: string) => celulaGrade(s, { veiculoId, instrutorId, data, hora, hoje: HOJE });
  it("mostra aula, viagem, passado e instrutor que não atende", () => {
    expect(cel(seed, "VE2", "F7", "2026-11-17", "08:00").tipo).toBe("aula");
    expect(cel(seed, "VE1", "F4", "2026-11-18", "07:00").tipo).toBe("viagem");
    expect(cel(seed, "VE2", "F7", "2026-11-10", "08:00").tipo).toBe("passado");
    expect(cel(seed, "VE2", "F9", "2026-11-18", "09:00")).toEqual({ tipo: "instrutor_nao_atende", cidade: "Norte" });
    expect(cel(seed, "VE2", "F7", "2026-11-18", "09:00").tipo).toBe("livre");
  });
  it("distingue instrutor ocupado na mesma cidade, aula em outra cidade e deslocamento", () => {
    const s = must(agendarAula(seed, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00" })); // Rafael em Centro
    expect(cel(s, "VE8", "F4", "2026-11-19", "09:00").tipo).toBe("instrutor_ocupado");                 // outro veículo, mesma cidade (Centro)
    expect(cel(s, "VE2", "F4", "2026-11-19", "09:00")).toEqual({ tipo: "instrutor_em", cidade: "Centro" }); // "AULA EM ..."
    expect(cel(s, "VE2", "F4", "2026-11-19", "10:00")).toEqual({ tipo: "instrutor_deslocamento", cidade: "Centro" });
    expect(cel(s, "VE2", "F4", "2026-11-19", "11:30").tipo).toBe("livre");
  });
});

describe("bloquear horário do veículo", () => {
  const b = { veiculoId: "VE2", data: "2026-11-18", hora: "09:00" };
  it("só gerência bloqueia; bloqueio impede agendar e aparece na grade; repetir libera", () => {
    expect(falha(alternarBloqueio(seed, { ...b, usuarioId: "F3" }))).toMatch(/gerente/);
    const s = must(alternarBloqueio(seed, { ...b, usuarioId: "F2", motivo: "Manutenção" }));
    expect(validarAula(s, { ...caio, data: b.data, hora: b.hora })).toMatch(/bloqueado/);
    expect(celulaGrade(s, { veiculoId: "VE2", instrutorId: "F7", data: b.data, hora: b.hora, hoje: HOJE }).tipo).toBe("bloqueado");
    const livre = must(alternarBloqueio(s, { ...b, usuarioId: "F2" }));
    expect(validarAula(livre, { ...caio, data: b.data, hora: b.hora })).toBeNull();
  });
  it("não bloqueia horário com aula e valida a grade", () => {
    expect(falha(alternarBloqueio(seed, { veiculoId: "VE2", data: "2026-11-17", hora: "08:00", usuarioId: "F2" }))).toMatch(/horário livre/);
    expect(falha(alternarBloqueio(seed, { veiculoId: "VE2", data: "2026-11-18", hora: "05:00", usuarioId: "F2" }))).toMatch(/fora da grade/i);
  });
});

describe("desmarcar com justificativa", () => {
  it("exige justificativa e guarda quem cancelou e por quê", () => {
    const id = seed.agenda.aulas.find((a) => a.data === "2026-11-17")!.id;
    expect(falha(cancelarAula(seed, id, { agora: "2026-11-15 08:00", justificativa: "ok", porId: "F3" }))).toMatch(/justificativa/);
    const s = must(cancelarAula(seed, id, { agora: "2026-11-15 08:00", justificativa: "Aluno viajou", porId: "F3" }));
    expect(s.agenda.aulas.find((a) => a.id === id)!.cancelamento).toEqual({ em: "2026-11-15", porId: "F3", justificativa: "Aluno viajou" });
  });
});

describe("veículos exibidos por usuário", () => {
  it("padrão: gerência vê todos; atendente vê os da cidade da sua unidade", () => {
    expect(veiculosVisiveis(seed, "F1")).toHaveLength(8);
    expect(veiculosVisiveis(seed, "F3").map((v) => v.id)).toEqual(["VE1", "VE4", "VE8"]); // Centro
    expect(veiculosVisiveis(seed, "F5").map((v) => v.id)).toEqual(["VE3"]);              // Serra
  });
  it("cada pessoa escolhe os seus, sem afetar as outras", () => {
    let s = must(exibirVeiculo(seed, "F3", "VE2", true));
    expect(veiculosVisiveis(s, "F3").map((v) => v.id)).toEqual(["VE1", "VE2", "VE4", "VE8"]);
    s = must(exibirVeiculo(s, "F3", "VE8", false));
    expect(veiculosVisiveis(s, "F3").map((v) => v.id)).toEqual(["VE1", "VE2", "VE4"]);
    expect(veiculosVisiveis(s, "F1")).toHaveLength(8);
    expect(falha(exibirVeiculo(seed, "F6", "VE1", true))).toMatch(/inválido/);
    expect(falha(exibirVeiculo(seed, "F3", "XX", true))).toMatch(/não encontrado/);
  });
});

describe("saldo de aulas do aluno", () => {
  it("livres, usadas, bloqueadas e marcadas", () => {
    expect(saldoAluno(seed, "A11", HOJE)).toMatchObject({ contratadas: 30, livres: 27, utilizadas: 3, bloqueadas: 0, marcadas: 1, categorias: ["A", "B"], atraso: false, motivoBloqueio: undefined });
    const j = saldoAluno(seed, "A10", HOJE);
    expect(j).toMatchObject({ livres: 0, bloqueadas: 20, marcadas: 0 });
    expect(j.motivoBloqueio).toMatch(/teórico/);
    expect(saldoAluno(seed, "A12", HOJE).atraso).toBe(true);
  });
});

describe("aulas por categoria (carro e moto)", () => {
  it("o saldo vem separado: Caio tem carro (B) e moto (A)", () => {
    const sd = saldoAluno(seed, "A11", HOJE);
    expect(sd.porCategoria.map((c) => [c.categoria, c.contratadas, c.livres, c.utilizadas, c.marcadas]).sort()).toEqual([["A", 10, 10, 0, 0], ["B", 20, 17, 3, 1]]); // todas manuais
    expect(saldoAluno(seed, "A10", HOJE).porCategoria).toEqual([{ categoria: "B", cambio: "manual", contratadas: 20, livres: 0, utilizadas: 0, bloqueadas: 20, marcadas: 0 }]);
  });
  it("agendar moto consome só o saldo de moto", () => {
    const s = must(agendarAula(seed, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00" }));
    expect([dispCat(s, "A11", "A"), dispCat(s, "A11", "B")]).toEqual([9, 17]);
    const c = must(cancelarAula(s, s.agenda.aulas.at(-1)!.id, { agora: "2026-11-15 08:00", ...J })); // devolve na categoria certa
    expect([dispCat(c, "A11", "A"), dispCat(c, "A11", "B")]).toEqual([10, 17]);
  });
  it("bloqueia categoria que o aluno não tem cadastrada", () => {
    const j = liberarJoana(seed); // Joana: só categoria B
    const moto = seed.frota.veiculos.find((v) => v.id === "VE4")!;
    expect(bloqueioCategoria(j, "A10", moto)).toMatchObject({ tipo: "categoria" });
    expect(falha(agendarAula(j, { alunoId: "A10", instrutorId: "F4", veiculoId: "VE4", data: "2026-11-18", hora: "10:00", hoje: HOJE, usuarioId: "F3" }))).toMatch(/Moto \(A\) não cadastrada/);
    expect(celulaGrade(j, { veiculoId: "VE4", instrutorId: "F4", data: "2026-11-18", hora: "10:00", hoje: HOJE, alunoId: "A10" })).toEqual({ tipo: "aluno_sem_categoria", categoria: "A", cambio: "manual" });
    expect(celulaGrade(j, { veiculoId: "VE4", instrutorId: "F4", data: "2026-11-18", hora: "10:00", hoje: HOJE }).tipo).toBe("livre"); // sem aluno escolhido
  });
  it("categoria cadastrada na matrícula, mas sem aulas contratadas dela", () => {
    const semMoto = { ...seed, fin: { ...seed.fin, creditos: seed.fin.creditos.filter((c) => !(c.alunoId === "A11" && c.categoria === "A")) } };
    expect(falha(agendarAula(semMoto, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00" }))).toMatch(/não tem aulas de Moto \(A\) · manual contratadas/);
  });
  it("categoria com todas as aulas usadas ou ainda não liberadas fica sem saldo", () => {
    const usadas = { ...seed, fin: { ...seed.fin, creditos: seed.fin.creditos.map((c) => c.alunoId === "A11" && c.categoria === "A" ? { ...c, utilizado: 10 } : c) } };
    expect(saldoCategoria(usadas, "A11", "A").livres).toBe(0);
    expect(falha(agendarAula(usadas, { ...caio, veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00" }))).toMatch(/Sem aulas de Moto \(A\) · manual liberadas/);
    expect(celulaGrade(usadas, { veiculoId: "VE4", instrutorId: "F4", data: "2026-11-19", hora: "09:00", hoje: HOJE, alunoId: "A11" }).tipo).toBe("aluno_sem_saldo");
    expect(falha(agendarAula(seed, { alunoId: "A10", instrutorId: "F4", veiculoId: "VE1", data: "2026-11-18", hora: "09:00", hoje: HOJE, usuarioId: "F3" }))).toMatch(/teórico/); // Joana ainda bloqueada por outro motivo
  });
});

describe("desmarcar com motivos prontos", () => {
  it("há uma lista de motivos para um clique, e o motivo vai para o registro", () => {
    expect(MOTIVOS_DESMARCAR).toEqual(expect.arrayContaining(["A pedido do aluno", "A pedido do instrutor", "Conserto do veículo", "Estava chovendo", "Parcela em atraso"]));
    const id = seed.agenda.aulas.find((a) => a.data === "2026-11-17")!.id;
    const s = must(cancelarAula(seed, id, { agora: "2026-11-15 08:00", justificativa: MOTIVOS_DESMARCAR[0], porId: "F3" }));
    expect(s.agenda.aulas.find((a) => a.id === id)!.cancelamento!.justificativa).toBe(MOTIVOS_DESMARCAR[0]);
  });
});
