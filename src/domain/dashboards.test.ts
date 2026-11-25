import { describe, expect, it } from "vitest";
import { calcularComissoes } from "./comissoes";
import { agendaOperacional, comparativoUnidades, decisoesPendentes, definirMetaVendas, pendenciasPorArea, progressoMeta, proporcoesFinanceiras, resumoBancas, resumoCaixasUnidade, serieFinanceira, supervisaoEquipe } from "./dashboards";
import { periodo } from "./indicadores";
import { calcularPainel } from "./painel";
import { seed } from "./seed";
import type { Aula, Exame, Movimento, Recebivel, State, Venda } from "./types";

const H = "2026-11-18"; // quarta
const UN = "Unidade Centro";
const venda = (id: string, x: Partial<Venda> = {}): Venda => ({ id, alunoId: "A10", tipo: "matricula_completa", itens: [], comercialCents: 200000, taxasCents: 0, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: H, unidade: UN, autoria: [], ...x });
const rec = (id: string, vendaId: string, valor: number, x: Partial<Recebivel> = {}): Recebivel => ({ id, vendaId, alunoId: "A10", unidade: UN, descricao: "Parcela", valorCents: valor, vencimento: "2026-12-10", meio: "pix", pagoCents: 0, ...x });
const mov = (id: string, x: Partial<Movimento>): Movimento => ({ id, data: H, tipo: "entrada", valorCents: 50000, unidade: UN, contaDestinoId: "CX1", categoria: "recebimento", descricao: "x", usuarioId: "F3", confirmado: true, meio: "dinheiro", ...x });
const exame = (id: string, alunoId: string, tipo: Exame["tipo"], data: string, status: Exame["status"], x: Partial<Exame> = {}): Exame => ({ id, alunoId, tipo, data, hora: "08:00", cidade: "Centro", local: "Detran", protocolo: "", status, criadoPorId: "F3", ...x });
const base = (p: Partial<State> = {}): State => ({ ...seed, leads: [], orcamentos: [], vendas: [], pendencias: [], agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [] }, fin: { ...seed.fin, recebiveis: [], movimentos: [], contasPagar: [] }, ...p });
const mes = periodo("mes", H);
const ind = (s: State, id: string, un?: string) => calcularPainel(s, mes, { hoje: H, unidade: un }).find((x) => x.def.id === id)!;
const val = (s: State, id: string, un?: string) => { const v = ind(s, id, un).valor; return v.tipo === "ok" ? v.valor : null; };

describe("cenário 1 — venda de R$ 2.000 com entrada de R$ 500", () => {
  const s = base({ vendas: [venda("V1")], fin: { ...seed.fin, contasPagar: [], recebiveis: [rec("R1", "V1", 50000, { descricao: "Entrada", vencimento: H, pagoCents: 50000 }), rec("R2", "V1", 150000)], movimentos: [mov("M1", { recebivelId: "R1" })] } });
  it("vendas 2.000, recebimentos 500, a receber 1.500", () => {
    expect(val(s, "vendas")).toBe(200000);
    expect(val(s, "recebimentos")).toBe(50000);
    expect(s.fin.recebiveis.reduce((a, r) => a + (r.valorCents - r.pagoCents), 0)).toBe(150000);
    const f = serieFinanceira(s, mes);
    expect(f.recebimentos).toBe(50000); expect(f.despesas).toBe(0);
  });
});

describe("cenário 2 — transferência interna não é venda nem receita", () => {
  it("não muda vendas, recebimentos nem despesas", () => {
    const s = base({ fin: { ...seed.fin, contasPagar: [], recebiveis: [], movimentos: [mov("T1", { tipo: "transferencia", categoria: "transferencia_interna", valorCents: 100000, contaOrigemId: "CX1", contaDestinoId: "COFRE" })] } });
    expect(val(s, "vendas")).toBe(0); expect(val(s, "recebimentos")).toBe(0); expect(val(s, "despesas_pagas")).toBe(0);
    expect(serieFinanceira(s, mes)).toMatchObject({ recebimentos: 0, despesas: 0 });
  });
});

describe("evolução financeira bate com os cartões do painel", () => {
  it("recebimentos e despesas por dia somam o mesmo que os indicadores (repasse Detran e pendentes ficam fora)", () => {
    const s = base({ fin: { ...seed.fin, contasPagar: [], recebiveis: [], movimentos: [
      mov("M1", { valorCents: 30000 }), mov("M2", { valorCents: 20000, data: "2026-11-10" }), mov("M3", { valorCents: 9999, confirmado: false }),
      mov("D1", { tipo: "saida", categoria: "aluguel", valorCents: 7000, contaDestinoId: undefined, contaOrigemId: "CX1" }), mov("D2", { tipo: "saida", categoria: "repasse_detran", valorCents: 5000, contaDestinoId: undefined, contaOrigemId: "CX1" }),
    ] } });
    const f = serieFinanceira(s, mes);
    expect(f.recebimentos).toBe(val(s, "recebimentos")); expect(f.recebimentos).toBe(50000);
    expect(f.despesas).toBe(val(s, "despesas_pagas")); expect(f.despesas).toBe(7000);
    expect(f.pontos.length).toBe(18);
  });
});

describe("cenários 4 e 5 — atribuição da venda", () => {
  it("venda negociada pela gerente e cadastrada por atendente é da gerente; a negociada pela atendente com apoio da gerente fica com a atendente", () => {
    const s = base({ vendas: [venda("V1", { negociadorId: "F2", operadorId: "F3", caixaId: "F3" }), venda("V2", { negociadorId: "F3", operadorId: "F3", participantesIds: ["F2"] })] });
    const eq = supervisaoEquipe(s, { hoje: H, de: mes.de, ate: mes.ate });
    expect(eq.find((x) => x.funcionarioId === "F2")).toMatchObject({ vendas: 1, vendidoCents: 200000 });
    expect(eq.find((x) => x.funcionarioId === "F3")).toMatchObject({ vendas: 1, vendidoCents: 200000 });
  });
  it("comissão e tarefas de cada um não se misturam", () => {
    const s = base({ vendas: [venda("V1", { negociadorId: "F2" })] });
    expect(calcularComissoes(s, { de: mes.de, ate: mes.ate }).find((x) => x.funcionarioId === "F3")?.vendas ?? 0).toBe(0);
  });
});

describe("cenários 6 e 7 — exames", () => {
  it("ausência não é reprovação, e sem exames o percentual é indefinido (não 0%)", () => {
    const s = base({ agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [exame("E1", "A10", "pratico", "2026-11-05", "ausente")] } });
    expect(ind(s, "aprov_pratica").valor.tipo).not.toBe("ok");
    expect(comparativoUnidades(s, mes, H).every((u) => u.valores.aprovacao === null)).toBe(true);
  });
});

describe("cenário 8 — veículo bloqueado não aparece como livre", () => {
  const v = seed.frota.veiculos.find((x) => x.ativo)!;
  const un = `Unidade ${v.cidadeBase}`;
  it("o horário bloqueado vira 'bloqueado' e deixa de contar como livre; aula cancelada libera o horário", () => {
    const limpo = base();
    const quartaLivre = agendaOperacional(limpo, { data: H, unidade: un });
    const hora = quartaLivre.mapa.find((m) => m.veiculoId === v.id)!.horarios.find((h) => h.estado === "livre")!.hora;
    const bloq = base({ agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [{ id: "B1", veiculoId: v.id, data: H, hora, porId: "F1" }] } });
    const a = agendaOperacional(bloq, { data: H, unidade: un });
    expect(a.mapa.find((m) => m.veiculoId === v.id)!.horarios.find((h) => h.hora === hora)!.estado).toBe("bloqueado");
    expect(a.horariosLivres).toBe(quartaLivre.horariosLivres - 1);
  });
  it("cenário 9 — aula cancelada: sai das aulas do dia, aparece como horário liberado e o horário volta a ficar livre", () => {
    const hora = agendaOperacional(base(), { data: H, unidade: un }).mapa.find((m) => m.veiculoId === v.id)!.horarios.find((h) => h.estado === "livre")!.hora;
    const alunoDaUn = seed.alunos.find((x) => x.unidade === un)!;
    const aula = (status: Aula["status"]): Aula => ({ id: "AU1", alunoId: alunoDaUn.id, instrutorId: "F4", veiculoId: v.id, cidade: v.cidadeBase, data: H, hora, duracaoMin: 50, status, criadaPorId: "F3" });
    const ag = (status: Aula["status"]) => agendaOperacional(base({ agenda: { ...seed.agenda, aulas: [aula(status)], exames: [], bloqueios: [] } }), { data: H, unidade: un });
    const marcada = ag("agendada"), cancelada = ag("cancelada");
    expect(marcada).toMatchObject({ aulas: 1, restantes: 1, canceladas: 0 });
    expect(cancelada).toMatchObject({ aulas: 0, canceladas: 1 });
    expect(cancelada.liberados).toHaveLength(1);
    expect(cancelada.horariosLivres).toBe(marcada.horariosLivres + 1);
  });
});

describe("comparativo entre unidades", () => {
  it("cada unidade mostra só os seus números; percentual usa numerador e denominador da própria unidade", () => {
    const s = base({
      vendas: [venda("V1", { unidade: "Unidade Centro", comercialCents: 100000 }), venda("V2", { unidade: "Unidade Norte", comercialCents: 300000 }), venda("V3", { unidade: "Unidade Norte", comercialCents: 100000 })],
      fin: { ...seed.fin, contasPagar: [], movimentos: [], recebiveis: [rec("R1", "V1", 100000, { unidade: "Unidade Centro", vencimento: "2026-11-01" }), rec("R2", "V1", 100000, { unidade: "Unidade Centro", vencimento: "2026-12-01" }), rec("R3", "V2", 400000, { unidade: "Unidade Norte", vencimento: "2026-12-01" })] },
    });
    const c = comparativoUnidades(s, mes, H);
    const centro = c.find((x) => x.unidade === "Unidade Centro")!, norte = c.find((x) => x.unidade === "Unidade Norte")!;
    expect(centro.valores).toMatchObject({ vendas: 100000, inadimplencia: 50 });
    expect(norte.valores).toMatchObject({ vendas: 400000, inadimplencia: 0, ticket: 200000 });
    expect(c.find((x) => x.unidade === "Unidade Vale")?.valores.ticket).toBeNull();
  });
  it("só as unidades autorizadas aparecem", () => { expect(comparativoUnidades(base(), mes, H, ["Unidade Norte"]).map((x) => x.unidade)).toEqual(["Unidade Norte"]); });
});

describe("meta comercial", () => {
  it("sem meta cadastrada não inventa; só o gestor define; calcula restante, dias úteis e ritmo", () => {
    const s = base({ vendas: [venda("V1", { comercialCents: 250000 })] });
    expect(progressoMeta(s, { hoje: H })).toBeNull();
    expect(definirMetaVendas(s, { valorCents: 1000000, usuarioId: "F2", hoje: H }).ok).toBe(false);
    const r = definirMetaVendas(s, { valorCents: 1000000, usuarioId: "F1", hoje: H });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p = progressoMeta(r.state, { hoje: H })!;
    expect(p).toMatchObject({ metaCents: 1000000, vendidoCents: 250000, pct: 25, restanteCents: 750000 });
    expect(p.diasUteisRestantes).toBeGreaterThan(0);
    expect(p.ritmoNecessarioCents).toBe(Math.ceil(750000 / p.diasUteisRestantes));
    expect(r.state.config.alteracoes.at(-1)!.texto).toContain("Meta mensal");
  });
  it("meta por unidade é independente da meta da empresa; zero remove; a meta usa o mês de hoje, não o filtro", () => {
    let s = base({ vendas: [venda("V1", { unidade: "Unidade Norte", comercialCents: 100000 }), venda("V2", { criadaEm: "2026-10-10", comercialCents: 999999 })] });
    const ok = (x: ReturnType<typeof definirMetaVendas>) => { if (!x.ok) throw new Error(x.erro); return x.state; };
    s = ok(definirMetaVendas(s, { unidade: "Unidade Norte", valorCents: 400000, usuarioId: "F1", hoje: H }));
    expect(progressoMeta(s, { hoje: H, unidade: "Unidade Norte" })).toMatchObject({ metaCents: 400000, vendidoCents: 100000, pct: 25 });
    expect(progressoMeta(s, { hoje: H, unidade: "Unidade Centro" })).toBeNull();
    s = ok(definirMetaVendas(s, { unidade: "Unidade Norte", valorCents: 0, usuarioId: "F1", hoje: H }));
    expect(progressoMeta(s, { hoje: H, unidade: "Unidade Norte" })).toBeNull();
  });
  it("não projeta com poucos dias úteis passados", () => {
    const r = definirMetaVendas(base({ vendas: [venda("V1", { criadaEm: "2026-11-02" })] }), { valorCents: 1000000, usuarioId: "F1", hoje: "2026-11-03" });
    if (r.ok) expect(progressoMeta(r.state, { hoje: "2026-11-03" })!.projecaoCents).toBeNull();
  });
});

describe("central de decisões, bancas, caixas e pendências por área", () => {
  it("pedidos de exceção e envelopes com diferença aparecem; respeitam a unidade", () => {
    const s = base({ pendencias: [{ id: "P1", titulo: "Pedido de exceção: Ana quer desmarcar a aula de 20/11", unidade: "Unidade Norte", responsavelId: "F2", prazo: H, prioridade: "alta", status: "aberta", historico: [] }] });
    expect(decisoesPendentes(s, { hoje: H }).map((d) => d.tipo)).toEqual(["Exceção de prazo"]);
    expect(decisoesPendentes(s, { hoje: H, unidades: ["Unidade Centro"] })).toHaveLength(0);
    const comDif = { ...s, conferencias: [{ id: "CF1", contaId: "CX1", data: "2026-11-17", porId: "F1", em: H, dinheiro: { esperadoCents: 1, contadoCents: 0 }, cartao: { esperadoCents: 0, contadoCents: 0 }, pix: { esperadoCents: 0, contadoCents: 0 }, recibosConferidos: [], recibosFaltando: [], diferencaCents: -100 }] };
    expect(decisoesPendentes(comDif, { hoje: H }).some((d) => d.tipo === "Divergência de caixa")).toBe(true);
  });
  it("bancas: agrupa por dia/local/tipo, conta resultados a registrar e reprovados a acompanhar", () => {
    const s = base({ agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [exame("E1", "A10", "teorico", "2026-11-20", "marcado"), exame("E2", "A11", "teorico", "2026-11-20", "marcado"), exame("E3", "A12", "pratico", "2026-11-10", "marcado"), exame("E4", "A13", "pratico", "2026-11-12", "reprovado", { novaTentativaPendente: true })] } });
    const b = resumoBancas(s, { hoje: H });
    expect(b.proximas).toEqual([{ data: "2026-11-20", local: "Detran", tipo: "teorico", categoria: "", alunos: 2 }]);
    expect(b.resultadosARegistrar).toBe(1); expect(b.reprovadosAcompanhar).toBe(1);
  });
  it("caixas: envelope pendente aparece e sai quando conferido", () => {
    const s = base({ fin: { ...seed.fin, contasPagar: [], recebiveis: [], movimentos: [mov("M1", { data: "2026-11-12" })] } });
    expect(resumoCaixasUnidade(s, { hoje: H, unidade: UN })).toMatchObject({ envelopesPendentes: 1, envelopesAtrasados: 1 });
  });
  it("pendências agrupadas por área, sem perder nenhuma", () => {
    const s = base({ pendencias: [{ id: "P1", titulo: "Ligar para o aluno", unidade: UN, responsavelId: "F3", prazo: "2026-11-10", prioridade: "media", status: "aberta", historico: [] }] });
    const g = pendenciasPorArea(s, { hoje: H });
    expect(g.find((x) => x.area === "Operacional")).toMatchObject({ total: 1, atrasadas: 1 });
    expect(g.reduce((a, x) => a + x.total, 0)).toBe(pendenciasPorArea(s, { hoje: H }).reduce((a, x) => a + x.itens.length, 0));
  });
});

describe("proporções dos anéis", () => {
  it("parcelas pagas e vencidas usam só o que existe", () => {
    const s = base({ fin: { ...seed.fin, contasPagar: [], movimentos: [mov("M1", {})], recebiveis: [rec("R1", "V1", 10000, { vencimento: "2026-11-05", pagoCents: 10000 }), rec("R2", "V1", 10000, { vencimento: "2026-11-10" }), rec("R3", "V1", 30000, { vencimento: "2026-12-10" })] } });
    expect(proporcoesFinanceiras(s, mes, H)).toEqual({ parcelasPagasPct: 50, vencidoPct: 25, despesasSobreEntradasPct: 0 });
  });
  it("sem base não inventa percentual", () => {
    expect(proporcoesFinanceiras(base(), mes, H)).toEqual({ parcelasPagasPct: null, vencidoPct: null, despesasSobreEntradasPct: null });
  });
});
