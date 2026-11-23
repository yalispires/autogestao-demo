import { describe, expect, it } from "vitest";
import { formatarDinheiro, mascaraDinheiro } from "../components/Dinheiro";
import { categoriasDespesa, definirGruposDespesa, despesasDoDia, gruposDespesa, lancarDespesaDoDia, nomeDaCategoria, resumoDoCaixa } from "./despesas";
import { abrirCaixa, fecharCaixa, saldoConta } from "./finance";
import { seed } from "./seed";
import { parseBrl } from "../lib/money";
import type { Movimento, Resultado, State } from "./types";

const H = "2026-11-21";
const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const mov = (id: string, valor: number, meio: Movimento["meio"], x: Partial<Movimento> = {}): Movimento => ({ id, data: H, tipo: "entrada", valorCents: valor, unidade: "Unidade Centro", contaDestinoId: "CX1", categoria: "recebimento", descricao: "x", usuarioId: "F3", confirmado: true, meio, ...x });
const comMov = (s: State, ...m: Movimento[]): State => ({ ...s, fin: { ...s.fin, movimentos: [...s.fin.movimentos, ...m] } });
const aberto = () => must(abrirCaixa(seed, { contaId: "CX1", data: H, informadoCents: saldoConta(seed, "CX1"), usuarioId: "F3" }));

describe("campo de dinheiro", () => {
  it("digitar 1 mostra 0,01 e 100 mostra 1,00", () => {
    expect(mascaraDinheiro("1")).toBe("0,01");
    expect(mascaraDinheiro("100")).toBe("1,00");
    expect(mascaraDinheiro("123456")).toBe("1.234,56");
    expect(mascaraDinheiro("12345678")).toBe("123.456,78");
  });
  it("apagar até zerar deixa o campo vazio; letras e símbolos são ignorados", () => {
    expect(mascaraDinheiro("0,0")).toBe("");
    expect(mascaraDinheiro("")).toBe("");
    expect(mascaraDinheiro("R$ 5a")).toBe("0,05");
  });
  it("o texto formatado volta certo para centavos", () => {
    for (const c of [1, 100, 123456, 9999999]) expect(parseBrl(mascaraDinheiro(String(c)))).toBe(c);
  });
  it("valores que já estão no estado (1234,50 ou 50) aparecem formatados", () => {
    expect(formatarDinheiro("1234,50")).toBe("1.234,50");
    expect(formatarDinheiro("50")).toBe("50,00");
    expect(formatarDinheiro("0")).toBe("0,00");
    expect(formatarDinheiro("")).toBe("");
  });
});

describe("resumo do dia do caixa", () => {
  it("separa dinheiro, Pix e cartão e soma o total do dia", () => {
    const s = comMov(seed, mov("M1", 10000, "dinheiro"), mov("M2", 5000, "pix", { confirmado: false, contaDestinoId: "BANCO" }), mov("M3", 7000, "cartao", { contaDestinoId: "BANCO" }), mov("M4", 3000, "boleto", { confirmado: false }));
    const r = resumoDoCaixa(s, "CX1", H);
    expect(r).toMatchObject({ dinheiroCents: 10000, pixCents: 5000, cartaoCents: 7000, outrosCents: 3000, totalCents: 25000, aguardandoCents: 8000 });
  });
  it("não conta outro dia, outra pessoa, recebimento rejeitado; estorno desconta", () => {
    const s = comMov(seed, mov("M1", 10000, "dinheiro"), mov("M2", 999, "dinheiro", { data: "2026-11-20" }), mov("M3", 888, "pix", { usuarioId: "F5", contaDestinoId: "CX2" }), mov("M4", 777, "pix", { rejeitado: true, confirmado: false }), mov("M5", 2000, "dinheiro", { tipo: "estorno", contaDestinoId: undefined, contaOrigemId: "CX1" }));
    expect(resumoDoCaixa(s, "CX1", H)).toMatchObject({ dinheiroCents: 8000, pixCents: 0, totalCents: 8000 });
  });
});

describe("despesas do dia", () => {
  const comDinheiro = () => comMov(aberto(), mov("M1", 20000, "dinheiro"));
  it("sai na hora do dinheiro do caixa e entra na lista do dia", () => {
    const s = must(lancarDespesaDoDia(comDinheiro(), { contaId: "CX1", categoriaId: "lanche", descricao: "Café e pão", valorCents: 1550, hoje: H, usuarioId: "F3" }));
    expect(saldoConta(s, "CX1")).toBe(saldoConta(comDinheiro(), "CX1") - 1550);
    const l = despesasDoDia(s, "CX1", H);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ categoria: "lanche", valorCents: 1550, confirmado: true });
    expect(resumoDoCaixa(s, "CX1", H).despesasCents).toBe(1550);
    expect(nomeDaCategoria(s, "lanche")).toBe("Lanche e café");
  });
  it("exige caixa aberto, dono ou gerência, valor, descrição, tipo válido e saldo", () => {
    const base = { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 500, hoje: H, usuarioId: "F3" };
    expect(falha(lancarDespesaDoDia(seed, base))).toMatch(/Abra o caixa/);
    const s = comDinheiro();
    expect(falha(lancarDespesaDoDia(s, { ...base, usuarioId: "F5" }))).toMatch(/dono/);
    expect(falha(lancarDespesaDoDia(s, { ...base, usuarioId: "F2" }))).toBe(""); // gerente pode
    expect(falha(lancarDespesaDoDia(s, { ...base, valorCents: 0 }))).toMatch(/maior que zero/);
    expect(falha(lancarDespesaDoDia(s, { ...base, descricao: " " }))).toMatch(/o que foi comprado/);
    expect(falha(lancarDespesaDoDia(s, { ...base, categoriaId: "nao-existe" }))).toMatch(/tipo/);
    expect(falha(lancarDespesaDoDia(s, { ...base, valorCents: 99999999 }))).toMatch(/não tem esse dinheiro/);
  });
  it("com o caixa fechado (sangria feita) não aceita mais despesa", () => {
    const s = must(fecharCaixa(comDinheiro(), { contaId: "CX1", data: H, contadoCents: saldoConta(comDinheiro(), "CX1"), usuarioId: "F3" }));
    expect(falha(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 100, hoje: H, usuarioId: "F3" }))).toMatch(/Abra o caixa/);
  });
});

describe("grupos de despesa personalizáveis", () => {
  const ok = (s: State, g: ReturnType<typeof gruposDespesa>) => must(definirGruposDespesa(s, g, { usuarioId: "F1", hoje: H }));
  it("os grupos padrão cobrem todas as categorias antigas (nada fica sem grupo)", () => {
    const ids = categoriasDespesa(seed).map((c) => c.id);
    for (const id of ["aluguel", "salarios", "marketing", "combustivel", "impostos", "outros", "lanche"]) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("cria grupo e tipo novos, e eles passam a valer nos lançamentos", () => {
    const g = gruposDespesa(seed).map((x) => ({ ...x, categorias: [...x.categorias] }));
    g.push({ id: "g_eventos", nome: "Gastos com eventos", categorias: [{ id: "c_balao", nome: "Balões e brindes" }] });
    const s = ok(seed, g);
    expect(gruposDespesa(s).at(-1)!.nome).toBe("Gastos com eventos");
    expect(nomeDaCategoria(s, "c_balao")).toBe("Balões e brindes");
    expect(s.config.alteracoes.at(-1)!.texto).toContain("Grupos de despesa");
    const lanc = must(lancarDespesaDoDia(comMov(must(abrirCaixa(s, { contaId: "CX1", data: H, informadoCents: 0, justificativa: "teste", usuarioId: "F3" })), mov("M1", 5000, "dinheiro")), { contaId: "CX1", categoriaId: "c_balao", descricao: "Balões", valorCents: 1000, hoje: H, usuarioId: "F3" }));
    expect(despesasDoDia(lanc, "CX1", H)[0].categoria).toBe("c_balao");
  });
  it("renomear é livre; apagar tipo que já tem lançamento não deixa", () => {
    const g = gruposDespesa(seed).map((x) => ({ ...x, categorias: x.categorias.map((c) => (c.id === "lanche" ? { ...c, nome: "Café da equipe" } : c)) }));
    expect(nomeDaCategoria(ok(seed, g), "lanche")).toBe("Café da equipe");
    const usado = comMov(seed, mov("M9", 500, "dinheiro", { tipo: "saida", contaDestinoId: undefined, contaOrigemId: "CX1", categoria: "lanche" }));
    const semLanche = gruposDespesa(usado).map((x) => ({ ...x, categorias: x.categorias.filter((c) => c.id !== "lanche") }));
    expect(falha(definirGruposDespesa(usado, semLanche, { usuarioId: "F1", hoje: H }))).toMatch(/já tem lançamentos/);
    expect(definirGruposDespesa(seed, semLanche, { usuarioId: "F1", hoje: H }).ok).toBe(true); // sem lançamentos, pode apagar
  });
  it("valida nomes vazios e repetidos, e só gerente/gestor altera", () => {
    const g = gruposDespesa(seed);
    const f = (x: typeof g, u = "F1") => falha(definirGruposDespesa(seed, x, { usuarioId: u, hoje: H }));
    expect(f(g, "F3")).toMatch(/gerente ou gestor/);
    expect(f([])).toMatch(/pelo menos um/);
    expect(f([{ ...g[0], nome: " " }, ...g.slice(1)])).toMatch(/nome/);
    expect(f([{ ...g[0], nome: g[1].nome }, ...g.slice(1)])).toMatch(/já existe um grupo/i);
    expect(f([{ ...g[0], categorias: [...g[0].categorias, { id: "x1", nome: g[0].categorias[0].nome.toUpperCase() }] }, ...g.slice(1)])).toMatch(/já existe a categoria/i);
  });
});

import { recebidosDoDia } from "./despesas";
describe("extrato do dia", () => {
  it("lista cada recebimento com nome do aluno, forma e valor; bate com o resumo", () => {
    const rb = seed.fin.recebiveis[0];
    const s = comMov(seed, mov("M1", 6000, "dinheiro", { recebivelId: rb.id }), mov("M2", 2500, "pix", { recebivelId: rb.id, confirmado: false }), mov("M3", 500, "dinheiro", { tipo: "estorno", contaDestinoId: undefined, contaOrigemId: "CX1", recebivelId: rb.id }));
    const l = recebidosDoDia(s, "CX1", H);
    const aluno = seed.alunos.find((a) => a.id === rb.alunoId)!.nome;
    expect(l.map((x) => [x.alunoNome, x.meio, x.valorCents])).toEqual([[aluno, "dinheiro", 6000], [aluno, "pix", 2500], [aluno, "dinheiro", -500]]);
    expect(l.filter((x) => x.meio === "dinheiro").reduce((a, x) => a + x.valorCents, 0)).toBe(resumoDoCaixa(s, "CX1", H).dinheiroCents);
    expect(l[1].confirmado).toBe(false);
  });
});
