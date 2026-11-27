import { describe, expect, it } from "vitest";
import { definirEmpresa } from "./cadastro";
import { instrutorDoExame, definirResultadoExame, examesFiltrados, resumoExames } from "./agenda";
import { HOJE, seed } from "./seed";
import { htmlRelatorioExames, tamanhoFonteA4, type LinhaRelatorio } from "../lib/relatorioExames";
import type { Exame, Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const ex = (id: string, alunoId: string, tipo: Exame["tipo"], data: string, hora: string, status: Exame["status"] = "marcado"): Exame => ({ id, alunoId, tipo, data, hora, cidade: "Norte", local: "UAI", protocolo: "", status, criadoPorId: "F3" });
const base = (exames: Exame[]): State => ({ ...seed, agenda: { ...seed.agenda, exames } });

describe("resultados e relatório de exames", () => {
  it("filtra por período, tipo, unidade do aluno, resultado e aviso", () => {
    const u = (id: string) => seed.alunos.find((a) => a.id === id)!.unidade;
    const s = base([ex("E1", "A10", "teorico", "2026-11-18", "08:15"), ex("E2", "A11", "teorico", "2026-11-19", "09:30", "aprovado"), ex("E3", "A11", "pratico", "2026-11-19", "10:00"), ex("E4", "A10", "teorico", "2026-11-25", "08:00"), ex("E5", "A10", "teorico", "2026-11-19", "11:00", "desmarcado")]);
    expect(examesFiltrados(s, { de: "2026-11-18", ate: "2026-11-19" }).map((e) => e.id)).toEqual(["E1", "E2", "E3"]); // sem o desmarcado e fora do período
    expect(examesFiltrados(s, { de: "2026-11-18", ate: "2026-11-19", tipo: "teorico" }).map((e) => e.id)).toEqual(["E1", "E2"]);
    expect(examesFiltrados(s, { de: "2026-11-18", ate: "2026-11-19", unidade: u("A10") }).map((e) => e.id)).toEqual(["E1"]);
    expect(examesFiltrados(s, { de: "2026-11-18", ate: "2026-11-19", resultado: "aprovado" }).map((e) => e.id)).toEqual(["E2"]);
    const avisado = base(s.agenda.exames.map((e) => (e.id === "E1" ? { ...e, avisado: true } : e)));
    expect(examesFiltrados(avisado, { de: "2026-11-18", ate: "2026-11-19", avisado: "sim" }).map((e) => e.id)).toEqual(["E1"]);
    expect(examesFiltrados(avisado, { de: "2026-11-18", ate: "2026-11-19", avisado: "nao" }).map((e) => e.id)).toEqual(["E2", "E3"]);
  });

  it("resumo: agendados, aptos, inaptos, ausentes, nova avaliação e aproveitamento", () => {
    const r = resumoExames([ex("1", "A10", "teorico", "2026-11-18", "08:00", "aprovado"), ex("2", "A11", "teorico", "2026-11-18", "09:00", "aprovado"), { ...ex("3", "A12", "teorico", "2026-11-18", "10:00", "reprovado"), novaTentativaPendente: true }, ex("4", "A10", "teorico", "2026-11-18", "11:00", "ausente"), ex("5", "A11", "teorico", "2026-11-18", "12:00")]);
    expect(r).toEqual({ total: 5, agendados: 1, aptos: 2, inaptos: 1, ausentes: 1, novaAvaliacao: 1, aproveitamento: 66.7 });
    expect(resumoExames([]).aproveitamento).toBeNull(); // o sistema antigo mostrava "nan %"
  });

  it("lança, corrige e desfaz o resultado (radios); só a partir do horário; instrutor não usa esta tela", () => {
    const s = base([ex("E1", "A10", "teorico", "2026-11-18", "08:15")]);
    expect(falha(definirResultadoExame(s, "E1", "aprovado", { usuarioId: "F3", agora: "2026-11-18 08:00" }))).toMatch(/a partir desse horário/);
    expect(falha(definirResultadoExame(s, "E1", "aprovado", { usuarioId: "F4", agora: "2026-11-18 09:00" }))).toMatch(/permissão/);
    const apto = must(definirResultadoExame(s, "E1", "aprovado", { usuarioId: "F3", agora: "2026-11-18 09:00" }));
    expect(apto.agenda.exames[0].status).toBe("aprovado");
    const inapto = must(definirResultadoExame(apto, "E1", "reprovado", { usuarioId: "F3", agora: "2026-11-18 09:00" })); // corrigiu Apto → Inapto
    expect([inapto.agenda.exames[0].status, inapto.agenda.exames[0].novaTentativaPendente]).toEqual(["reprovado", true]);
    expect(inapto.agenda.exames[0].historico?.map((h) => h.texto)).toEqual(["Resultado: aprovado", "Resultado desfeito (era aprovado)", "Resultado: reprovado"]);
    const volta = must(definirResultadoExame(inapto, "E1", "marcado", { usuarioId: "F3", agora: "2026-11-18 09:00" })); // voltou para Agendado
    expect([volta.agenda.exames[0].status, volta.agenda.exames[0].novaTentativaPendente]).toEqual(["marcado", false]);
  });

  it("desfazer um toxicológico aprovado tira a validade", () => {
    const s = base([ex("T1", "A11", "toxicologico", "2026-11-18", "08:00")]);
    const ok = must(definirResultadoExame(s, "T1", "aprovado", { usuarioId: "F3", agora: "2026-11-18 09:00" }));
    expect(ok.alunos.find((a) => a.id === "A11")!.toxicologicoVenc).toBeTruthy();
    const volta = must(definirResultadoExame(ok, "T1", "marcado", { usuarioId: "F3", agora: "2026-11-18 09:00" }));
    expect(volta.alunos.find((a) => a.id === "A11")!.toxicologicoVenc).toBeUndefined();
  });

  it("relatório A4: telefone só quando pedido; a letra diminui com a quantidade para caber em uma folha", () => {
    const l = (n: number): LinhaRelatorio => ({ matricula: `AL-${n}`, nome: `Aluno ${n}`, rg: "MG1", cpf: "111.222.333-44", telefone: "(38) 99999-0000", processo: "05", resultado: "Agendado", avisado: n % 2 === 0, hora: "09:30", data: "19/11/2026", diaSemana: "qui", tipo: "Exame teórico", local: "UAI", cidade: "João Pinheiro", veiculo: "", placa: "", instrutor: "" });
    const resumo = resumoExames([]);
    const sem = htmlRelatorioExames({ titulo: "Relatório de exames", periodo: "Dia 19/11/2026", filtros: "", linhas: [l(1)], resumo, telefone: false });
    const com = htmlRelatorioExames({ titulo: "Relatório de exames", periodo: "Dia 19/11/2026", filtros: "", linhas: [l(1)], resumo, telefone: true });
    expect(sem).not.toContain("(38) 99999-0000");
    expect(com).toContain("(38) 99999-0000");
    expect(com).toContain("@page{size:A4 portrait");
    expect(com).toContain("window.onbeforeprint"); // ao imprimir, reduz para caber em uma folha
    expect(sem).not.toContain("<th>Veículo</th>"); // teórico: sem coluna de veículo/instrutor
    expect([tamanhoFonteA4(5), tamanhoFonteA4(30), tamanhoFonteA4(60)]).toEqual([12, 9, 7]);
    expect(htmlRelatorioExames({ titulo: "R", periodo: "P", filtros: "", linhas: [], resumo, telefone: false })).toContain("Nenhum exame neste filtro.");
  });
});

describe("exame prático: veículo, placa e instrutor no relatório e filtros", () => {
  const prat = (id: string, veiculoId: string, instrutorId: string | undefined, categoria = "B"): Exame => ({ ...ex(id, "A11", "pratico", "2026-11-19", "09:00"), veiculoId, instrutorId, categoria });
  const s0 = base([prat("P1", "VE1", "F4"), prat("P2", "VE2", "F7"), prat("P3", "VE4", "F4", "A"), ex("T1", "A11", "teorico", "2026-11-19", "10:00")]);
  const ids = (f: Partial<Parameters<typeof examesFiltrados>[1]>) => examesFiltrados(s0, { de: "2026-11-19", ate: "2026-11-19", tipo: "pratico", ...f }).map((e) => e.id);
  it("filtra por instrutores, veículos e categoria do veículo (nenhum marcado = todos)", () => {
    expect(ids({})).toEqual(["P1", "P2", "P3"]);
    expect(ids({ instrutores: ["F4"] })).toEqual(["P1", "P3"]);
    expect(ids({ instrutores: ["F4", "F7"] })).toEqual(["P1", "P2", "P3"]);
    expect(ids({ veiculos: ["VE2"] })).toEqual(["P2"]);
    expect(ids({ categoria: "A" })).toEqual(["P3"]); // pela categoria do veículo (moto)
    expect(ids({ categoria: "B", instrutores: ["F4"] })).toEqual(["P1"]);
    expect(ids({ instrutores: [], veiculos: [] })).toEqual(["P1", "P2", "P3"]);
  });
  it("sem instrutor no exame, usa quem levou o veículo à cidade da prova naquele dia", () => {
    expect(instrutorDoExame(s0, prat("X", "VE1", undefined))).toBeUndefined();
    const viagem = { id: "VG1", veiculoId: "VE1", origem: "Centro", destino: "Norte", saida: "2026-11-19 07:00", chegada: "2026-11-19 08:30", motoristaIdaId: "F4", meioRetorno: "volta_no_veiculo" as const, motivo: "prova" as const, status: "planejada" as const, programaId: "PV1", perna: "ida" as const };
    const s: State = { ...s0, frota: { ...s0.frota, viagens: [viagem] } };
    expect(instrutorDoExame(s, prat("X", "VE1", undefined))).toBe("F4");
  });
  it("a barra do resumo tem exames, agendados (sem resultado lançado), aptos, inaptos, ausentes e aproveitamento (sem nova avaliação)", () => {
    const html = htmlRelatorioExames({ titulo: "R", periodo: "P", filtros: "", linhas: [], resumo: resumoExames([ex("1", "A10", "teorico", "2026-11-19", "08:00", "aprovado"), ex("2", "A11", "teorico", "2026-11-19", "09:00", "reprovado")]), telefone: false });
    const rotulos = [...html.matchAll(/<span class="k">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(rotulos).toEqual(["Exames", "Agendados", "Aptos", "Inaptos", "Ausentes", "Aproveitamento"]);
    expect(html).toContain("50%");
  });
  it("a linha mostra veículo, placa e instrutor alinhados; as colunas só aparecem quando há dados", () => {
    const linha: LinhaRelatorio = { matricula: "AL-1", nome: "Aluno", rg: "", cpf: "", telefone: "", processo: "05", resultado: "Apto", avisado: true, hora: "09:00", data: "19/11/2026", diaSemana: "qui", tipo: "Exame prático", local: "Banca", cidade: "Paracatu", veiculo: "HB20", placa: "ABC-1A23", instrutor: "Neuri" };
    const html = htmlRelatorioExames({ titulo: "R", periodo: "P", filtros: "", linhas: [linha], resumo: resumoExames([]), telefone: false });
    expect(html).toContain("<th>Veículo</th>");
    expect(html).toContain("<th>Instrutor</th>");
    expect(html).toContain("HB20");
    expect(html).toContain("ABC-1A23");
    expect(html).toContain("Neuri");
    expect(html).toContain('class="pill ok"');
  });
});

describe("cabeçalho do relatório e dados da empresa", () => {
  const resumo = resumoExames([]);
  const base = { titulo: "R", periodo: "P", filtros: "", linhas: [], resumo, telefone: false };
  it("logo à esquerda e nome do sistema à direita; sem logo usa o nome da empresa", () => {
    const logo = "data:image/png;base64,iVBORw0KGgo=";
    const com = htmlRelatorioExames({ ...base, empresa: { logo, nome: "CFC Pinheirense" } });
    expect(com).toContain(`<img class="logo" src="${logo}"`);
    expect(com.indexOf('class="logo"')).toBeLessThan(com.indexOf('class="sistema"'));
    expect(com).toContain("Sistema AutoGestão");
    const so = htmlRelatorioExames({ ...base, empresa: { nome: "CFC Pinheirense" } });
    expect(so).toContain('<span class="empresa">CFC Pinheirense</span>');
    expect(htmlRelatorioExames({ ...base, empresa: { logo: "javascript:alert(1)" } })).not.toContain("<img");
  });
  it("só gerente/gestor cadastram a empresa; a logo precisa ser imagem", () => {
    const s = must(definirEmpresa(seed, { nome: "CFC Teste", logo: "data:image/png;base64,iVBORw0KGgo=", usuarioId: "F1" }));
    expect(s.cadastro.empresa).toEqual({ nome: "CFC Teste", logo: "data:image/png;base64,iVBORw0KGgo=" });
    expect(falha(definirEmpresa(seed, { nome: "X", usuarioId: "F3" }))).toMatch(/gestor, ou quem ele autorizar/);
    expect(falha(definirEmpresa(seed, { logo: "http://x/y.png", usuarioId: "F1" }))).toMatch(/PNG, JPG ou WebP/);
    expect(must(definirEmpresa(s, { logo: null, usuarioId: "F1" })).cadastro.empresa?.logo).toBeUndefined();
    expect(must(definirEmpresa(s, { logo: null, usuarioId: "F1" })).cadastro.empresa?.nome).toBe("CFC Teste");
  });
});

void HOJE;
