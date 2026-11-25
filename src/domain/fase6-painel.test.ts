import { describe, expect, it } from "vitest";
import { confirmarMovimento, registrarRecebimento } from "./finance";
import { periodo } from "./indicadores";
import { LIMITE_PARADO, alertasPainel, calcularPainel, ocupacaoFrota, situacaoAluno } from "./painel";
import { seed } from "./seed";
import type { Aula, Exame, Recebivel, Resultado, State, Venda } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const H = "2026-11-21";
const mes = periodo("mes", H); // 01/11 a 21/11 → anterior 01/10 a 21/10
const UN = "Unidade Centro";
const aluno = seed.alunos.find((a) => a.unidade === UN)!;
const ind = (s: State, id: string, unidade?: string) => calcularPainel(s, mes, { hoje: H, unidade }).find((x) => x.def.id === id)!;
const venda = (id: string, data: string, cents: number, x: Partial<Venda> = {}): Venda => ({ id, alunoId: aluno.id, tipo: "matricula_completa", itens: [], comercialCents: cents, taxasCents: 5000, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", criadaEm: data, unidade: UN, autoria: [], ...x });
const limpo = (p: Partial<State> = {}): State => ({ ...seed, vendas: [], orcamentos: [], matriculas: [], agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [] }, fin: { ...seed.fin, movimentos: [], recebiveis: [], contasPagar: [] }, ...p });
const exame = (id: string, alunoId: string, tipo: Exame["tipo"], data: string, status: Exame["status"], x: Partial<Exame> = {}): Exame => ({ id, alunoId, tipo, data, hora: "08:00", cidade: "Centro", local: "Detran", protocolo: "", status, criadoPorId: "F3", ...x });

describe("painel: financeiro", () => {
  it("vendas comerciais do período, sem taxas, comparadas ao mesmo trecho do mês anterior", () => {
    const s = limpo({ vendas: [venda("V1", "2026-11-05", 100000), venda("V2", "2026-11-20", 50000, { unidade: "Unidade Norte" }), venda("V3", "2026-10-10", 100000), venda("V4", "2026-10-25", 900000)] });
    const r = ind(s, "vendas");
    expect(r.valor).toEqual({ tipo: "ok", valor: 150000 });
    expect(r.anterior).toEqual({ tipo: "ok", valor: 100000 }); // V4 (25/10) está fora de 01–21/10
    expect(r.comparacao.texto).toBe("+50% em relação ao período anterior");
    expect(r.comparacao.avaliacao).toBe("bom");
    expect(r.registros).toHaveLength(2);
    expect(ind(s, "vendas", UN).valor).toEqual({ tipo: "ok", valor: 100000 });
  });
  it("recebimentos só confirmados; vencidas pela posição na data com o que estava pago até lá", () => {
    const rec = (id: string, venc: string, v: number): Recebivel => ({ id, vendaId: "V1", alunoId: aluno.id, unidade: UN, descricao: id, valorCents: v, vencimento: venc, meio: "pix", pagoCents: 0 });
    let s = limpo({ fin: { ...seed.fin, movimentos: [], contasPagar: [], recebiveis: [rec("R1", "2026-10-05", 30000), rec("R2", "2026-11-10", 20000), rec("R3", "2026-12-10", 10000)] } });
    s = must(registrarRecebimento(s, { recebivelId: "R1", valorCents: 30000, meio: "dinheiro", contaId: "CX1", hoje: "2026-11-02", usuarioId: "F3" }));
    s = must(registrarRecebimento(s, { recebivelId: "R2", valorCents: 5000, meio: "pix", contaId: "BCO1", hoje: H, usuarioId: "F3" })); // aguardando
    const r = ind(s, "recebimentos");
    expect(r.valor).toEqual({ tipo: "ok", valor: 30000 });
    expect(r.nota).toMatch(/aguardando confirmação/);
    const v = ind(s, "receber_vencido");
    expect(v.valor).toEqual({ tipo: "ok", valor: 15000 }); // R2: 20.000 − 5.000 aguardando
    expect(v.anterior).toEqual({ tipo: "ok", valor: 30000 }); // em 21/10, R1 vencida e ainda não paga
    expect(v.comparacao.avaliacao).toBe("bom"); // caiu = bom
    const mov = s.fin.movimentos.find((m) => !m.confirmado)!;
    expect(ind(must(confirmarMovimento(s, mov.id, "F1")), "recebimentos").valor).toEqual({ tipo: "ok", valor: 35000 });
  });
  it("contas a pagar 7 dias: janela fixa, sem comparação", () => {
    const r = ind(seed, "pagar_7d");
    expect(r.anterior.tipo).toBe("sem_dados");
    expect(r.aviso).toMatch(/próximos 7 dias/);
  });
});

describe("painel: comercial", () => {
  it("matrículas não contam venda rápida; conversão é a turma de oportunidades criadas no período (várias propostas não contam de novo)", () => {
    const lead = (id: string, etapa: "convertido" | "em_atendimento") => ({ ...seed.leads[0], id, etapa, desfecho: undefined, vendaId: undefined, historico: [{ em: "2026-11-03", texto: "Interessado cadastrado" }] });
    const s = limpo({
      leads: [lead("LA", "convertido"), lead("LB", "em_atendimento")],
      vendas: [venda("V1", "2026-11-05", 1), venda("V2", "2026-11-06", 1, { tipo: "venda_rapida" })],
      orcamentos: [
        { id: "O1", leadId: "LA", responsavelId: "F3", status: "convertido", vendaId: "V1", versoes: [{ ...(seed.orcamentos[0]?.versoes[0] ?? {} as never), criadoEm: "2026-11-03" }] },
        { id: "O2", leadId: "LB", responsavelId: "F3", status: "enviado", versoes: [{ ...(seed.orcamentos[0]?.versoes[0] ?? {} as never), criadoEm: "2026-11-04" }] },
        { id: "O3", leadId: "LB", responsavelId: "F3", status: "rascunho", versoes: [{ ...(seed.orcamentos[0]?.versoes[0] ?? {} as never), criadoEm: "2026-11-04" }] },
      ],
    });
    expect(ind(s, "matriculas").valor).toEqual({ tipo: "ok", valor: 1 });
    expect(ind(s, "conversao").valor).toEqual({ tipo: "ok", valor: 50 });
    expect(ind(s, "conversao").anterior.tipo).toBe("sem_dados"); // nenhuma oportunidade em outubro: nunca "0%"
  });
});

describe("painel: pedagógico", () => {
  it("aprovação na 1ª tentativa: ausência não conta; a 2ª tentativa não muda o resultado", () => {
    const outro = seed.alunos.find((a) => a.id !== aluno.id)!;
    const s = limpo({ agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [
      exame("E1", aluno.id, "teorico", "2026-11-03", "ausente"),
      exame("E2", aluno.id, "teorico", "2026-11-10", "reprovado"),
      exame("E3", aluno.id, "teorico", "2026-11-18", "aprovado"),
      exame("E4", outro.id, "teorico", "2026-11-12", "aprovado"),
    ] } });
    const r = ind(s, "aprov_teorica");
    expect(r.valor).toEqual({ tipo: "ok", valor: 50 });
    expect(r.nota).toBe("1 de 2 aluno(s) na 1ª tentativa");
    expect(ind(s, "aprov_pratica").valor.tipo).toBe("sem_dados");
  });
  it("aluno sem movimentação usa o limite da etapa", () => {
    const aula = (data: string): Aula => ({ id: `A${data}`, alunoId: aluno.id, instrutorId: "F4", veiculoId: "VE1", cidade: "Centro", data, hora: "08:00", duracaoMin: 50, status: "realizada", criadaPorId: "F3" });
    const base = limpo({ matriculas: [{ id: "M1", alunoId: aluno.id, categoria: "B", tipoProcesso: "primeira", status: "ativa", vendaId: "V1" }], vendas: [venda("V1", "2026-09-01", 1)] });
    // teórica: limite 15 dias
    expect(situacaoAluno(base, aluno.id, H)).toMatchObject({ etapa: "teorica", ultima: "2026-09-01" });
    expect(ind(base, "parados").valor).toEqual({ tipo: "ok", valor: 1 });
    // prática (teórico aprovado), última aula há 9 dias: ainda não está parado
    const pratica = { ...base, agenda: { ...base.agenda, aulas: [aula("2026-11-12")], exames: [exame("E1", aluno.id, "teorico", "2026-10-01", "aprovado")] } };
    expect(situacaoAluno(pratica, aluno.id, H).etapa).toBe("pratica");
    expect(ind(pratica, "parados").valor).toEqual({ tipo: "ok", valor: 0 });
    // aguardando exame prático marcado: limite 20
    const aguard = { ...pratica, agenda: { ...pratica.agenda, aulas: [aula("2026-11-05")], exames: [...pratica.agenda.exames, exame("E2", aluno.id, "pratico", "2026-12-01", "marcado")] } };
    expect(situacaoAluno(aguard, aluno.id, H).etapa).toBe("aguardando_exame");
    expect(ind(aguard, "parados").valor).toEqual({ tipo: "ok", valor: 0 }); // 16 dias < 20
    expect(LIMITE_PARADO).toEqual({ teorica: 15, pratica: 10, aguardando_exame: 20 });
  });
});

describe("painel: frota e alertas", () => {
  it("ocupação = aulas ÷ horários livres da grade; bloqueio não é horário livre; domingo não conta", () => {
    const v = seed.frota.veiculos.find((x) => x.ativo)!;
    const dia = "2026-11-17"; // terça
    const horas = seed.frota.grades.find((g) => g.veiculoId === v.id)!;
    expect(horas).toBeTruthy();
    const s = limpo({ agenda: { ...seed.agenda, exames: [], aulas: [{ id: "A1", alunoId: aluno.id, instrutorId: "F4", veiculoId: v.id, cidade: v.cidadeBase, data: dia, hora: "08:00", duracaoMin: 50, status: "realizada", criadaPorId: "F3" }], bloqueios: [{ id: "B1", veiculoId: v.id, data: dia, hora: "07:00", porId: "F1" }] } });
    const o = ocupacaoFrota(s, { de: dia, ate: dia }).find((x) => x.veiculo.id === v.id)!;
    const total = o.disponivel + o.indisponivel;
    expect(o.indisponivel).toBe(1);
    expect(o.aulas).toBe(1);
    expect(o.pct).toBe(Math.round((1 / (total - 1)) * 1000) / 10);
    expect(ocupacaoFrota(s, { de: "2026-11-22", ate: "2026-11-22" }).every((x) => x.disponivel === 0)).toBe(true); // domingo
  });
  it("alertas só do que pede ação", () => {
    const a = alertasPainel(calcularPainel(seed, mes, { hoje: H }));
    expect(a.every((x) => ["receber_vencido", "pagar_7d", "parados"].includes(x.id))).toBe(true);
    expect(calcularPainel(seed, mes, { hoje: H })).toHaveLength(12);
  });
});
