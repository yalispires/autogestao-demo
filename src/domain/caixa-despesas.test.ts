import { describe, expect, it } from "vitest";
import { formatarDinheiro, mascaraDinheiro } from "../components/Dinheiro";
import { categoriasDespesa, definirGruposDespesa, despesasDoDia, gruposDespesa, lancarDespesaDoDia, nomeDaCategoria, resumoDoCaixa } from "./despesas";
import { abrirCaixa, saldoConta } from "./finance";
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
    const s = comDinheiro();
    expect(falha(lancarDespesaDoDia(s, { ...base, usuarioId: "F5" }))).toMatch(/dono/);
    expect(falha(lancarDespesaDoDia(s, { ...base, usuarioId: "F2" }))).toBe(""); // gerente pode
    expect(falha(lancarDespesaDoDia(s, { ...base, valorCents: 0 }))).toMatch(/maior que zero/);
    expect(falha(lancarDespesaDoDia(s, { ...base, descricao: " " }))).toMatch(/o que foi comprado/);
    expect(falha(lancarDespesaDoDia(s, { ...base, categoriaId: "nao-existe" }))).toMatch(/tipo/);
    expect(falha(lancarDespesaDoDia(s, { ...base, valorCents: 99999999 }))).toMatch(/não tem esse dinheiro/);
  });
  it("não precisa abrir o caixa: já nasce aberto, e depois da sangria continua aceitando despesa", () => {
    const s = comMov(seed, mov("M1", 20000, "dinheiro"));
    expect(falha(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 500, hoje: H, usuarioId: "F3" }))).toBe("");
    const s2 = must(fazerSangria(s, { contaId: "CX1", valorCents: 10000, hoje: H, usuarioId: "F3" }));
    expect(falha(lancarDespesaDoDia(s2, { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 500, hoje: H, usuarioId: "F3" }))).toBe("");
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

import { abertoRecebivel, pendenteDe, fazerSangria, gavetaDoCaixa, registrarRecebimento, statusCaixa } from "./finance";
import { todasPendencias } from "./pendencias";
describe("sangria sem bloquear o caixa", () => {
  const com = () => comMov(aberto(), mov("M1", 100000, "dinheiro"));
  const g0 = () => gavetaDoCaixa(com(), "CX1");
  it("retira um valor direto para o cofre (envelope aguardando o gestor) e o caixa continua aberto", () => {
    const s = must(fazerSangria(com(), { contaId: "CX1", valorCents: 60000, hoje: H, usuarioId: "F3" }));
    expect(statusCaixa(s, "CX1", H)).toBe("aberto");
    expect(gavetaDoCaixa(s, "CX1")).toBe(g0() - 60000);
    expect(s.fin.fechamentos.at(-1)).toMatchObject({ status: "no_cofre", valorEnvelopeCents: 60000, sangria: true });
    expect(s.fin.fechamentos.at(-1)!.conferidoPorId).toBeUndefined();
    expect(saldoConta(s, "CX1")).toBe(saldoConta(com(), "CX1") - 60000); // o dinheiro já saiu do caixa
    expect(saldoConta(s, s.fin.contas.find((c) => c.tipo === "cofre")!.id)).toBe(60000);
  });
  it("pode fazer várias sangrias no mesmo dia, mesmo sem conferir a anterior, sem contar o mesmo dinheiro duas vezes", () => {
    let s = must(fazerSangria(com(), { contaId: "CX1", valorCents: 50000, hoje: H, usuarioId: "F3" }));
    s = must(fazerSangria(s, { contaId: "CX1", valorCents: 30000, hoje: H, usuarioId: "F3" }));
    expect(s.fin.fechamentos.filter((f) => f.sangria)).toHaveLength(2);
    expect(gavetaDoCaixa(s, "CX1")).toBe(g0() - 80000);
    expect(falha(fazerSangria(s, { contaId: "CX1", valorCents: g0() - 80000 + 1, hoje: H, usuarioId: "F3" }))).toMatch(/Só há/);
  });
  it("continua recebendo em dinheiro depois da sangria", () => {
    const s = must(fazerSangria(com(), { contaId: "CX1", valorCents: g0(), hoje: H, usuarioId: "F3" }));
    const rb = s.fin.recebiveis.find((r) => abertoRecebivel(r) - pendenteDe(s, r.id) >= 1000)!;
    const r = registrarRecebimento(s, { recebivelId: rb.id, valorCents: 1000, meio: "dinheiro", contaId: "CX1", hoje: H, usuarioId: "F3" });
    expect(r.ok ? "" : r.erro).toBe("");
    expect(r.ok && gavetaDoCaixa(r.state, "CX1")).toBe(1000);
  });
  it("quando o gestor confere o dia, as sangrias do dia ficam marcadas como conferidas e a gaveta não muda", () => {
    const s1 = must(fazerSangria(com(), { contaId: "CX1", valorCents: 40000, hoje: H, usuarioId: "F3" }));
    const s2 = must(registrarConferencia(s1, { contaId: "CX1", data: H, hoje: H, usuarioId: "F1", dinheiroCents: 100000, cartaoCents: 0, pixCents: 0, recibosConferidos: [] }));
    expect(s2.fin.fechamentos.at(-1)!.conferidoPorId).toBe("F1");
    expect(gavetaDoCaixa(s2, "CX1")).toBe(gavetaDoCaixa(s1, "CX1"));
  });
  it("valida valor, caixa e quem faz", () => {
    expect(falha(fazerSangria(com(), { contaId: "CX1", valorCents: 0, hoje: H, usuarioId: "F3" }))).toMatch(/quanto/);
    expect(falha(fazerSangria(com(), { contaId: "CX1", valorCents: 100, hoje: H, usuarioId: "F5" }))).toMatch(/dono/);
    expect(falha(fazerSangria(com(), { contaId: "XX", valorCents: 100, hoje: H, usuarioId: "F3" }))).toMatch(/Selecione/);
  });
  it("a pendência 'fazer a sangria' some quando a gaveta zera e volta se entrar mais dinheiro", () => {
    const tem = (s: State) => todasPendencias(s, H).some((p) => p.id === "auto:caixa:CX1");
    const s = com();
    expect(tem(s)).toBe(true);
    const zerou = must(fazerSangria(s, { contaId: "CX1", valorCents: gavetaDoCaixa(s, "CX1"), hoje: H, usuarioId: "F3" }));
    expect(tem(zerou)).toBe(false);
    expect(tem(comMov(zerou, mov("M2", 500, "dinheiro")))).toBe(true);
  });
});

import { relatorioDoDia } from "./despesas";
describe("relatório do dia da funcionária", () => {
  it("junta recebido por forma, despesas por grupo, sangrias e a gaveta, batendo com o resumo", () => {
    const rb = seed.fin.recebiveis[0];
    let s = comMov(aberto(), mov("M1", 100000, "dinheiro", { recebivelId: rb.id }), mov("M2", 5000, "pix", { recebivelId: rb.id, confirmado: false }), mov("M3", 7000, "cartao", { recebivelId: rb.id, cartao: { modo: "debito", parcelas: 1, taxaBp: 0, acrescimoCents: 0 } as never }));
    s = must(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 2000, hoje: H, usuarioId: "F3" }));
    s = must(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "marketing", descricao: "Panfletos", valorCents: 3000, hoje: H, usuarioId: "F3" }));
    s = must(fazerSangria(s, { contaId: "CX1", valorCents: 50000, hoje: H, usuarioId: "F3" }));
    const r = relatorioDoDia(s, "CX1", H);
    expect(r.dinheiro).toHaveLength(1); expect(r.pix).toHaveLength(1); expect(r.cartao[0].detalhe).toBe("Débito");
    expect(r.saidas.map((g) => [g.grupo, g.totalCents])).toEqual([["Despesas do dia", 2000], ["Gastos com vendas", 3000]]);
    expect(r.resumo).toMatchObject({ saidasCents: 5000, sangriasCents: 50000 });
    expect(r.resumo.naGavetaCents).toBe(gavetaDoCaixa(s, "CX1"));
    expect(r.sangrias).toHaveLength(1);
  });
  it("lista vendas a prazo e descontos feitos hoje pela funcionária", () => {
    const v = { ...seed.vendas[0], id: "VX", criadaEm: H, caixaId: "F3", negociadorId: "F3", operadorId: "F3", descontoCents: 5000, orcamentoId: undefined };
    const rbx = { ...seed.fin.recebiveis[0], id: "RX", vendaId: "VX", vencimento: "2026-12-21", pagoCents: 0, valorCents: 30000, meio: "promissoria" as const };
    const s = { ...seed, vendas: [...seed.vendas, v], fin: { ...seed.fin, recebiveis: [...seed.fin.recebiveis, rbx] } };
    const r = relatorioDoDia(s, "CX1", H);
    expect(r.aReceber.find((x) => x.id === "RX")).toMatchObject({ forma: "Promissória", valorCents: 30000, vencimento: "2026-12-21" });
    expect(r.descontos.find((x) => x.id === "VX")).toMatchObject({ valorCents: 5000 });
  });
});

import { htmlRelatorioDoDia } from "../lib/relatorioDoDia";
describe("relatório do dia em PDF (modelo padrão)", () => {
  const opt = { empresa: { nome: "Auto Escola Modelo" }, geradoPor: "Carla", geradoEm: "24/11/2026 10:00" };
  const base = () => comMov(aberto(), mov("M1", 100000, "dinheiro"));
  it("tem cabeçalho com nome (ou logo) da empresa e do sistema, grupos verde e vermelho", () => {
    const html = htmlRelatorioDoDia(relatorioDoDia(base(), "CX1", H), opt);
    expect(html).toContain("Auto Escola Modelo");
    expect(html).toContain("Sistema AutoGestão");
    expect(html).toContain('class="grupo entrada"');
    expect(html).toContain('class="grupo saida"');
    const logo = "data:image/png;base64,AAAA";
    expect(htmlRelatorioDoDia(relatorioDoDia(base(), "CX1", H), { ...opt, empresa: { nome: "X", logo } })).toContain(`<img class="logo" src="${logo}"`);
  });
  it("total verde quando positivo e vermelho quando negativo", () => {
    expect(htmlRelatorioDoDia(relatorioDoDia(base(), "CX1", H), opt)).toContain('class="total pos"');
    const pouco = comMov(aberto(), mov("M1", 100, "dinheiro"));
    const r = relatorioDoDia(must(lancarDespesaDoDia(pouco, { contaId: "CX1", categoriaId: "outros", descricao: "Compra", valorCents: 5000, hoje: H, usuarioId: "F3" })), "CX1", H);
    expect(r.resumo.totalCents - r.resumo.saidasCents).toBeLessThan(0);
    const html = htmlRelatorioDoDia(r, opt);
    expect(html).toContain('class="total neg"');
    expect(html).toContain("− R$");
  });
  it("não deixa texto de aluno virar HTML", () => {
    const s = { ...base(), alunos: base().alunos.map((a) => ({ ...a, nome: "<b>x</b>" })) };
    const rb = s.fin.recebiveis[0];
    const html = htmlRelatorioDoDia(relatorioDoDia(comMov(s, mov("M7", 500, "dinheiro", { recebivelId: rb.id })), "CX1", H), opt);
    expect(html).not.toContain("<b>x</b>");
  });
});

import { esperadoDoEnvelope, registrarConferencia, ultimaConferencia } from "./conferencia";
describe("conferência do envelope pelo gerente/gestor", () => {
  const dia = () => {
    let s = comMov(aberto(), mov("M1", 100000, "dinheiro"), mov("M2", 40000, "cartao", { contaDestinoId: "BANCO" }), mov("M3", 25000, "pix", { contaDestinoId: "BANCO", confirmado: false }));
    s = must(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "lanche", descricao: "Café", valorCents: 3000, hoje: H, usuarioId: "F3", comprovante: true }));
    s = must(lancarDespesaDoDia(s, { contaId: "CX1", categoriaId: "outros", descricao: "Táxi", valorCents: 2000, hoje: H, usuarioId: "F3" }));
    return s;
  };
  const base = { contaId: "CX1", data: H, hoje: H, usuarioId: "F1" };
  it("o dinheiro esperado é o recebido menos as despesas pagas da gaveta", () => {
    const e = esperadoDoEnvelope(dia(), "CX1", H);
    expect(e).toMatchObject({ dinheiroRecebidoCents: 100000, despesasCents: 5000, dinheiroCents: 95000, cartaoCents: 40000, pixCents: 25000, qtdCartao: 1, qtdPix: 1 });
  });
  it("tudo batendo, sem observação, e fica registrado", () => {
    const s = dia(); const comRecibo = esperadoDoEnvelope(s, "CX1", H).despesas.filter((m) => m.comprovante).map((m) => m.id);
    const r = must(registrarConferencia(s, { ...base, dinheiroCents: 95000, cartaoCents: 40000, pixCents: 25000, recibosConferidos: comRecibo }));
    expect(ultimaConferencia(r, "CX1", H)).toMatchObject({ diferencaCents: 0, porId: "F1", recibosFaltando: [] });
  });
  it("diferença ou recibo faltando exige explicação", () => {
    const s = dia();
    expect(falha(registrarConferencia(s, { ...base, dinheiroCents: 94000, cartaoCents: 40000, pixCents: 25000, recibosConferidos: [] }))).toMatch(/explique/i);
    const ok = must(registrarConferencia(s, { ...base, dinheiroCents: 94000, cartaoCents: 40000, pixCents: 25000, recibosConferidos: [], observacao: "faltou 10 reais" }));
    expect(ultimaConferencia(ok, "CX1", H)).toMatchObject({ diferencaCents: -1000, observacao: "faltou 10 reais" });
    expect(ultimaConferencia(ok, "CX1", H)!.recibosFaltando).toHaveLength(1);
  });
  it("só gerente/gestor, nunca a dona do caixa, nunca dia futuro", () => {
    const s = dia(); const v = { dinheiroCents: 95000, cartaoCents: 40000, pixCents: 25000, recibosConferidos: [] as string[], observacao: "x" };
    expect(falha(registrarConferencia(s, { ...base, ...v, usuarioId: "F5" }))).toMatch(/gerente ou gestor/);
    expect(falha(registrarConferencia(s, { ...base, ...v, usuarioId: "F3" }))).toMatch(/gerente ou gestor/);
    expect(falha(registrarConferencia(s, { ...base, ...v, data: "2026-12-30" }))).toMatch(/ainda não aconteceu/);
    expect(falha(registrarConferencia(s, { ...base, ...v, dinheiroCents: -1 }))).toMatch(/valores contados/);
  });
  it("a conferência fica na auditoria", async () => {
    const { auditar } = await import("./auditoria");
    const s = dia(); const r = must(registrarConferencia(s, { ...base, dinheiroCents: 95000, cartaoCents: 40000, pixCents: 25000, recibosConferidos: [], observacao: "um recibo esquecido" }));
    const a = auditar(s, r, { porId: "F1", em: "2026-11-21 18:00" });
    expect((a.auditoria ?? []).some((x) => x.acao.startsWith("Envelope conferido"))).toBe(true);
  });
});

import { diasComMovimento, envelopesPendentes, notaDoDia, quadroDoMes, salvarNotaDoDia, situacaoDoEnvelope } from "./conferencia";
describe("envelopes pendentes e quadro do mês", () => {
  const D1 = "2026-11-10", D2 = "2026-11-11", HJ = "2026-11-14";
  const caixa = seed.fin.contas.find((c) => c.id === "CX1")!;
  const vendeu = (s: State, dia: string, valor = 5000) => comMov(s, mov("V" + dia + valor, valor, "dinheiro", { data: dia }));
  const limpo = (): State => ({ ...seed, vendas: [], conferencias: [], fin: { ...seed.fin, movimentos: [], recebiveis: seed.fin.recebiveis } });
  it("só aparece o dia em que a atendente vendeu; dia sem venda não gera envelope", () => {
    const s = vendeu(limpo(), D1);
    const p = envelopesPendentes(s, { hoje: HJ }).filter((x) => x.contaId === "CX1");
    expect(p.map((x) => x.data)).toEqual([D1]);
    expect(situacaoDoEnvelope(s, caixa, D2, HJ)).toBe("sem_movimento");
    expect(situacaoDoEnvelope(s, caixa, "2026-11-20", HJ)).toBe("futuro");
  });
  it("venda a prazo, sem dinheiro entrando, também gera envelope; despesa também", () => {
    const venda = { ...seed.vendas[0], id: "VZ", criadaEm: D2, caixaId: "F3" };
    expect(diasComMovimento({ ...limpo(), vendas: [venda] }, caixa).has(D2)).toBe(true);
    const comDespesa = comMov(limpo(), mov("S1", 500, "dinheiro", { tipo: "saida", data: D1, contaDestinoId: undefined, contaOrigemId: "CX1", categoria: "lanche" }));
    expect(diasComMovimento(comDespesa, caixa).has(D1)).toBe(true);
  });
  it("depois de conferido, sai da lista e a célula do quadro fica verde (ou âmbar, se houve diferença)", () => {
    let s = vendeu(vendeu(limpo(), D1), D2, 7000);
    const antes = envelopesPendentes(s, { hoje: HJ }).filter((x) => x.contaId === "CX1").length;
    expect(antes).toBe(2);
    s = must(registrarConferencia(s, { contaId: "CX1", data: D1, hoje: HJ, usuarioId: "F1", dinheiroCents: 5000, cartaoCents: 0, pixCents: 0, recibosConferidos: [] }));
    s = must(registrarConferencia(s, { contaId: "CX1", data: D2, hoje: HJ, usuarioId: "F1", dinheiroCents: 6000, cartaoCents: 0, pixCents: 0, recibosConferidos: [], observacao: "faltou" }));
    expect(envelopesPendentes(s, { hoje: HJ }).filter((x) => x.contaId === "CX1")).toHaveLength(0);
    const q = quadroDoMes(s, { mes: "2026-11", hoje: HJ });
    const dia = (d: string) => q.dias.find((x) => x.data === d)!.celulas.CX1;
    expect(dia(D1)).toBe("conferido"); expect(dia(D2)).toBe("com_diferenca"); expect(dia("2026-11-12")).toBe("sem_movimento"); expect(dia("2026-11-30")).toBe("futuro");
    expect(q.dias).toHaveLength(30);
  });
  it("filtra por unidade e cada atendente tem a sua coluna", () => {
    const s = vendeu(vendeu(limpo(), D1), D1, 100);
    const s2 = comMov(s, mov("OX", 900, "dinheiro", { data: D1, usuarioId: "F5", contaDestinoId: "CX2", unidade: "Unidade Serra" }));
    expect(envelopesPendentes(s2, { hoje: HJ, unidades: ["Unidade Serra"] }).map((x) => x.contaId)).toEqual(["CX2"]);
    expect(quadroDoMes(s2, { mes: "2026-11", hoje: HJ }).caixas.map((c) => c.id)).toEqual(expect.arrayContaining(["CX1", "CX2"]));
  });
  it("gera uma pendência automática por atendente com dias a conferir (só dias que já acabaram)", () => {
    const s = vendeu(vendeu(vendeu(limpo(), D1), D2), HJ);
    const p = todasPendencias(s, HJ).filter((x) => x.id === "auto:conferencia:CX1");
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ tipo: "conferencia", modulo: "conferencia" });
    expect(p[0].titulo).toContain("2 envelopes"); // hoje ainda está em andamento
    expect(todasPendencias(vendeu(limpo(), HJ), HJ).some((x) => x.id === "auto:conferencia:CX1")).toBe(false);
  });
  it("registra a data real de um Pix e o recado da atendente", () => {
    let s = comMov(limpo(), mov("PX", 3000, "pix", { data: D1, contaDestinoId: "BANCO" }));
    s = must(salvarNotaDoDia(s, { contaId: "CX1", data: D1, texto: "Pix da Maria caiu na sexta", hoje: HJ, usuarioId: "F3" }));
    expect(notaDoDia(s, "CX1", D1)?.texto).toContain("sexta");
    expect(falha(salvarNotaDoDia(s, { contaId: "CX1", data: D1, texto: "x", hoje: HJ, usuarioId: "F5" }))).toMatch(/dona do caixa/);
    s = must(registrarConferencia(s, { contaId: "CX1", data: D1, hoje: HJ, usuarioId: "F1", dinheiroCents: 0, cartaoCents: 0, pixCents: 3000, recibosConferidos: [], linhas: [{ movimentoId: "PX", texto: "pago na sexta", dataPagamento: "2026-11-07" }] }));
    expect(ultimaConferencia(s, "CX1", D1)!.linhas).toEqual([{ movimentoId: "PX", texto: "pago na sexta", dataPagamento: "2026-11-07" }]);
  });
});

import { adicionarFuncionario, garantirCaixas } from "./cadastro";
import { usuarioDoPerfil } from "./usuarios";
describe("nova atendente com caixa e perfil selecionável", () => {
  it("ao cadastrar uma atendente, o caixa dela nasce junto (e não duplica)", () => {
    const r = must(adicionarFuncionario(seed, { nome: "Laury Mendes", cargo: "atendente", cidade: "Centro" }));
    const nova = r.funcionarios.at(-1)!;
    const cx = r.fin.contas.filter((c) => c.tipo === "caixa" && c.donoId === nova.id);
    expect(cx).toHaveLength(1);
    expect(cx[0]).toMatchObject({ unidade: nova.unidade, saldoInicialCents: 0 });
    expect(garantirCaixas(r).fin.contas.length).toBe(r.fin.contas.length);
  });
  it("atendente que já existia sem caixa ganha o dela ao carregar os dados", () => {
    const sem = { ...seed, funcionarios: [...seed.funcionarios, { id: "F99", nome: "Laury Mendes", cargo: "atendente" as const, unidade: "Unidade Centro", ativo: true }] };
    const s = garantirCaixas(sem);
    expect(s.fin.contas.some((c) => c.tipo === "caixa" && c.donoId === "F99")).toBe(true);
    expect(garantirCaixas({ ...sem, funcionarios: sem.funcionarios.map((f) => (f.id === "F99" ? { ...f, ativo: false } : f)) }).fin.contas.some((c) => c.donoId === "F99")).toBe(false);
  });
  it("o perfil atendente usa a atendente escolhida (padrão: Carla) e ignora inativas", () => {
    const s = { ...seed, funcionarios: [...seed.funcionarios, { id: "F99", nome: "Laury Mendes", cargo: "atendente" as const, unidade: "Unidade Centro", ativo: true }] };
    expect(usuarioDoPerfil("atendente", s, {})).toBe("F3");
    expect(usuarioDoPerfil("atendente", s, { atendente: "F99" })).toBe("F99");
    expect(usuarioDoPerfil("atendente", s, { atendente: "F4" })).toBe("F3"); // instrutor não vale
    const inativa = { ...s, funcionarios: s.funcionarios.map((f) => (f.id === "F99" ? { ...f, ativo: false } : f)) };
    expect(usuarioDoPerfil("atendente", inativa, { atendente: "F99" })).toBe("F3");
  });
});

describe("quem vende e recebe tem o seu caixa (gerente e gestor também)", () => {
  it("gerente e gestor ganham caixa próprio; instrutor não", () => {
    const s = garantirCaixas(seed);
    for (const id of ["F1", "F2", "F3"]) expect(s.fin.contas.some((c) => c.tipo === "caixa" && c.donoId === id)).toBe(true);
    expect(s.fin.contas.some((c) => c.tipo === "caixa" && c.donoId === "F4")).toBe(false);
    expect(garantirCaixas(s).fin.contas).toHaveLength(s.fin.contas.length); // sem duplicar
  });
  it("a venda de um gerente gera o envelope do gerente, com o nome dele, e não o da atendente", () => {
    const s = garantirCaixas(seed);
    const cxG = s.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === "F2")!;
    const t = { ...s, vendas: [{ ...seed.vendas[0], id: "VG", criadaEm: H, caixaId: "F2", operadorId: "F2", negociadorId: "F2" }, ...s.vendas.filter(() => false)], fin: { ...s.fin, movimentos: [] } };
    const p = envelopesPendentes(t, { hoje: H });
    expect(p.map((x) => [x.contaId, x.donoNome])).toEqual([[cxG.id, seed.funcionarios.find((f) => f.id === "F2")!.nome]]);
  });
});

import { comPadroes } from "../lib/persistencia";
describe("perfis de gerente e gestor selecionáveis, com os nomes reais", () => {
  const com = (extra: { id: string; nome: string; cargo: "gerente" | "gestor" }[]): State => ({ ...seed, funcionarios: [...seed.funcionarios, ...extra.map((e) => ({ ...e, unidade: "Unidade Centro", ativo: true }))] });
  it("cada perfil usa a pessoa escolhida do mesmo cargo; sem escolha, o padrão", () => {
    const s = com([{ id: "F90", nome: "Yalis Petherson", cargo: "gerente" }, { id: "F91", nome: "Agnaldo Galvao", cargo: "gestor" }]);
    expect(usuarioDoPerfil("gerente", s, {})).toBe("F2");
    expect(usuarioDoPerfil("gerente", s, { gerente: "F90" })).toBe("F90");
    expect(usuarioDoPerfil("gestor", s, { gestor: "F91" })).toBe("F91");
    expect(usuarioDoPerfil("gestor", s, { gestor: "F90" })).toBe("F1"); // gerente não vale como gestor
    const sem = { ...s, funcionarios: s.funcionarios.map((f) => (f.id === "F90" ? { ...f, ativo: false } : f)) };
    expect(usuarioDoPerfil("gerente", sem, { gerente: "F90" })).toBe("F2");
  });
  it("dados salvos com os nomes provisórios (Gestor, Gerente) ganham os nomes reais; nomes já trocados não mudam", () => {
    const antigo = { ...seed, funcionarios: seed.funcionarios.map((f) => (f.id === "F1" ? { ...f, nome: "Gestor" } : f.id === "F2" ? { ...f, nome: "Gerente" } : f)) };
    const novo = comPadroes(antigo);
    expect(novo.funcionarios.find((f) => f.id === "F1")!.nome).toBe("Agnaldo Galvao");
    expect(novo.funcionarios.find((f) => f.id === "F2")!.nome).toBe("Yalis Petherson");
    expect(comPadroes(seed).funcionarios.find((f) => f.id === "F1")!.nome).toBe(seed.funcionarios.find((f) => f.id === "F1")!.nome);
  });
});
