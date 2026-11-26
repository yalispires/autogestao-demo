import { describe, expect, it } from "vitest";
import { registrarConferencia } from "./conferencia";
import { cabeNoQuadro, candidatosParaHorario, passouNaTeorica, periodoDaHora, salvarInteresse } from "./encaixe";
import { saldoConta } from "./finance";
import { definirSalario, folhaDoMes, pagarFolha } from "./folha";
import { copiarMetas, definirMeta, progressoPessoal, valorDaMetrica } from "./metas";
import { definirPermissaoPessoa, temPermissao, PERMISSAO_DA_TELA } from "./permissoes";
import { seed } from "./seed";
import type { Aula, Exame, Movimento, Resultado, State, Venda } from "./types";

const H = "2026-11-18"; // quarta
const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const venda = (id: string, negociadorId: string, comercialCents: number, criadaEm = H, x: Partial<Venda> = {}): Venda => ({ id, alunoId: "A10", tipo: "matricula_completa", itens: [], comercialCents, taxasCents: 0, descontoCents: 0, negociadorId, participantesIds: [], operadorId: negociadorId, caixaId: negociadorId, criadaEm, unidade: "Unidade Centro", autoria: [], ...x });
const vazio = (p: Partial<State> = {}): State => ({ ...seed, vendas: [], agenda: { ...seed.agenda, aulas: [], exames: [], bloqueios: [] }, fin: { ...seed.fin, movimentos: [], recebiveis: [], contratos: [], creditos: [] }, ...p });

describe("metas individuais com até 3 níveis", () => {
  const niveis = [{ alvo: 1000000, premioCents: 10000 }, { alvo: 2000000, premioCents: 30000 }, { alvo: 3000000, premioCents: 60000 }];
  const comVendas = (...v: Venda[]) => must(definirMeta(vazio({ vendas: v }), { funcionarioId: "F3", mes: "2026-11", metrica: "vendido", niveis, usuarioId: "F1", hoje: H }));
  it("mostra quanto falta para o próximo nível e o prêmio do nível mais alto atingido (sem somar)", () => {
    const p = progressoPessoal(comVendas(venda("V1", "F3", 1500000)), "F3", "2026-11")!;
    expect(p).toMatchObject({ atual: 1500000, nivelAtual: 1, premioCents: 10000 });
    expect(p.proximo).toMatchObject({ numero: 2, falta: 500000, pct: 75 });
    const todos = progressoPessoal(comVendas(venda("V1", "F3", 3500000)), "F3", "2026-11")!;
    expect(todos).toMatchObject({ nivelAtual: 3, premioCents: 60000 }); expect(todos.proximo).toBeUndefined();
    expect(progressoPessoal(vazio(), "F3", "2026-11")).toBeNull();
  });
  it("conta só o que a pessoa negociou, no mês", () => {
    const s = comVendas(venda("V1", "F3", 100), venda("V2", "F5", 999), venda("V3", "F3", 50, "2026-10-30"));
    expect(valorDaMetrica(s, "F3", "2026-11", "vendido")).toBe(100);
    expect(valorDaMetrica(s, "F3", "2026-11", "matriculas")).toBe(1);
  });
  it("instrutor: aulas dadas; vendedora: recebido confirmado", () => {
    const aula = (id: string, status: Aula["status"]): Aula => ({ id, alunoId: "A10", instrutorId: "F4", veiculoId: "V1", cidade: "Centro", data: H, hora: "08:00", duracaoMin: 50, status, criadaPorId: "F3" });
    expect(valorDaMetrica(vazio({ agenda: { ...seed.agenda, exames: [], bloqueios: [], aulas: [aula("1", "realizada"), aula("2", "falta"), aula("3", "agendada")] } }), "F4", "2026-11", "aulas_dadas")).toBe(1);
    const mov = (id: string, confirmado: boolean): Movimento => ({ id, data: H, tipo: "entrada", valorCents: 500, unidade: "Unidade Centro", contaDestinoId: "CX1", categoria: "recebimento", descricao: "x", usuarioId: "F3", confirmado, recebivelId: "R1" });
    const s = vazio({ vendas: [venda("V1", "F3", 1000)], fin: { ...seed.fin, contratos: [], creditos: [], recebiveis: [{ id: "R1", vendaId: "V1", alunoId: "A10", unidade: "Unidade Centro", descricao: "p", valorCents: 1000, vencimento: H, meio: "pix", pagoCents: 500 }], movimentos: [mov("M1", true), mov("M2", false)] } });
    expect(valorDaMetrica(s, "F3", "2026-11", "recebido")).toBe(500);
  });
  it("no máximo 3 níveis, em ordem crescente; gestor e gerente definem; atendente e instrutor não", () => {
    const d = { funcionarioId: "F3", mes: "2026-11", metrica: "vendido" as const, usuarioId: "F1", hoje: H };
    expect(falha(definirMeta(seed, { ...d, niveis: [...niveis, { alvo: 4000000 }] }))).toMatch(/máximo 3/);
    expect(falha(definirMeta(seed, { ...d, niveis: [{ alvo: 5 }, { alvo: 5 }] }))).toMatch(/maior que o nível 1/);
    expect(falha(definirMeta(seed, { ...d, niveis: [{ alvo: 0 }] }))).toMatch(/alvo/);
    expect(falha(definirMeta(seed, { ...d, niveis, usuarioId: "F3" }))).toMatch(/permissão/);
    expect(falha(definirMeta(seed, { ...d, niveis, funcionarioId: "F1" }))).toMatch(/vendedora ou um instrutor/);
    expect(definirMeta(seed, { ...d, niveis, usuarioId: "F2" }).ok).toBe(true);
    const s = must(definirMeta(seed, { ...d, niveis }));
    expect(must(definirMeta(s, { ...d, niveis: [] })).metasPessoais).toHaveLength(0);
  });
  it("copia as metas do mês anterior sem sobrescrever o que já existe", () => {
    let s = must(definirMeta(seed, { funcionarioId: "F3", mes: "2026-11", metrica: "vendido", niveis, usuarioId: "F1", hoje: H }));
    s = must(copiarMetas(s, { deMes: "2026-11", paraMes: "2026-12", usuarioId: "F1", hoje: H }));
    expect(s.metasPessoais!.filter((m) => m.mes === "2026-12")).toHaveLength(1);
    expect(falha(copiarMetas(s, { deMes: "2026-11", paraMes: "2026-12", usuarioId: "F1", hoje: H }))).toMatch(/Não há metas/);
  });
});

describe("conferência de envelopes: por padrão só o gestor", () => {
  const d = { contaId: "CX1", data: H, hoje: H, dinheiroCents: 0, cartaoCents: 0, pixCents: 0, recibosConferidos: [] as string[], observacao: "x" };
  it("gerente não confere; o gestor pode liberar nas permissões", () => {
    expect(falha(registrarConferencia(vazio(), { ...d, usuarioId: "F2" }))).toMatch(/permissão/);
    expect(temPermissao(seed, "F2", "conferir_envelopes")).toBe(false);
    expect(temPermissao(seed, "F1", "conferir_envelopes")).toBe(true);
    expect(PERMISSAO_DA_TELA.conferencia).toBe("conferir_envelopes");
    const s = must(definirPermissaoPessoa(vazio(), { funcionarioId: "F2", permissao: "conferir_envelopes", valor: true, usuarioId: "F1", hoje: H }));
    expect(registrarConferencia(s, { ...d, usuarioId: "F2" }).ok).toBe(true);
  });
});

describe("encaixe: só quem disse que quer e realmente pode", () => {
  const v = seed.frota.veiculos.find((x) => x.ativo && x.categoria === "B" && !x.automatico)!;
  const unidade = `Unidade ${v.cidadeBase}`;
  const aluno = seed.alunos.find((a) => a.unidade === unidade)!;
  const exame = (alunoId: string, status: Exame["status"] = "aprovado"): Exame => ({ id: `E${alunoId}`, alunoId, tipo: "teorico", data: "2026-11-01", hora: "08:00", cidade: "Centro", local: "Detran", protocolo: "", status, criadoPorId: "F3" });
  const credito = (alunoId: string) => ({ alunoId, vendaId: "VX", servico: "aula_pratica" as const, categoria: "B", cambio: "manual" as const, contratado: 10, utilizado: 0, estornado: 0 });
  const base = (p: { aprovado?: boolean; credito?: boolean } = {}): State => vazio({
    vendas: [venda("VX", "F3", 100000, "2026-11-01", { alunoId: aluno.id })],
    agenda: { ...seed.agenda, aulas: [], bloqueios: [], exames: [exame(aluno.id, p.aprovado === false ? "reprovado" : "aprovado")] },
    fin: { ...seed.fin, movimentos: [], contratos: [], creditos: p.credito === false ? [] : [credito(aluno.id)], recebiveis: [{ id: "R1", vendaId: "VX", alunoId: aluno.id, unidade, descricao: "p", valorCents: 100000, vencimento: "2026-12-30", meio: "pix", pagoCents: 100000 }] },
  });
  const resposta = { alunoId: aluno.id, dias: [3, 5], periodos: ["manha" as const], avisoCurto: false, outraCidade: false };
  const livre = { veiculoId: v.id, data: "2026-11-25", hora: "08:00" }; // quarta de manhã, daqui a 7 dias
  const nomes = (s: State, h = livre) => candidatosParaHorario(s, h, H).candidatos.map((c) => c.alunoId);
  it("quadro de horários: só segunda a sexta, e só chama no horário marcado", () => {
    const s = must(salvarInteresse(base(), { alunoId: aluno.id, horarios: { "3": ["07:00", "11:00"], "6": ["08:00"] }, avisoCurto: false, outraCidade: false, usuarioId: aluno.id, hoje: H }));
    expect(s.interesses!.at(-1)).toMatchObject({ dias: [3], horarios: { "3": ["07:00", "11:00"] } }); // sábado fica de fora
    expect(nomes(s, { ...livre, hora: "07:00" })).toEqual([aluno.id]);
    expect(nomes(s, { ...livre, hora: "11:00" })).toEqual([aluno.id]);
    expect(nomes(s, { ...livre, hora: "08:00" })).toEqual([]); // mesma manhã, mas ele não marcou
    expect(falha(salvarInteresse(base(), { alunoId: aluno.id, horarios: { "6": ["08:00"] }, avisoCurto: false, outraCidade: false, usuarioId: aluno.id, hoje: H }))).toMatch(/pelo menos um horário/);
  });
  it("aula em horário quebrado precisa caber inteira no que foi marcado", () => {
    expect(cabeNoQuadro(["07:00"], "07:50")).toBe(false);
    expect(cabeNoQuadro(["07:00", "08:00"], "07:50")).toBe(true);
    expect(cabeNoQuadro(["07:00"], "07:00")).toBe(true);
  });
  it("o questionário só abre depois de passar na prova escrita; quem não respondeu é só contado", () => {
    expect(passouNaTeorica(base({ aprovado: false }), aluno.id)).toBe(false);
    expect(falha(salvarInteresse(base({ aprovado: false }), { ...resposta, usuarioId: aluno.id, hoje: H }))).toMatch(/prova escrita/);
    expect(candidatosParaHorario(base(), livre, H)).toMatchObject({ candidatos: [], semResposta: 1 });
  });
  it("só quem respondeu, no dia e período certos, com aula a usar e sem bloqueio", () => {
    const s = must(salvarInteresse(base(), { ...resposta, usuarioId: aluno.id, hoje: H }));
    expect(nomes(s)).toEqual([aluno.id]);
    expect(nomes(s, { ...livre, data: "2026-11-24" })).toEqual([]); // terça: não marcou
    expect(nomes(s, { ...livre, hora: "14:00" })).toEqual([]); // tarde: não marcou
    expect(nomes(must(salvarInteresse(base({ credito: false }), { ...resposta, usuarioId: aluno.id, hoje: H })))).toEqual([]);
    const atrasado = { ...s, fin: { ...s.fin, recebiveis: [{ ...s.fin.recebiveis[0], vencimento: "2026-10-01", pagoCents: 0 }] } };
    expect(nomes(atrasado)).toEqual([]);
  });
  it("em cima da hora (hoje/amanhã) só quem aceita; aula no mesmo horário tira; resposta atualiza sem duplicar", () => {
    const s = must(salvarInteresse(base(), { ...resposta, usuarioId: aluno.id, hoje: H }));
    const amanha = { ...livre, data: "2026-11-20" }; // sexta, daqui a 2 dias
    expect(nomes(s, { ...livre, data: "2026-11-18" })).toEqual([]);
    expect(nomes(s, amanha)).toEqual([aluno.id]);
    const curto = must(salvarInteresse(s, { ...resposta, avisoCurto: true, usuarioId: aluno.id, hoje: H }));
    expect(curto.interesses).toHaveLength(1);
    expect(nomes(curto, { ...livre, data: "2026-11-18" })).toEqual([aluno.id]);
    const ocupado = { ...s, agenda: { ...s.agenda, aulas: [{ id: "A1", alunoId: aluno.id, instrutorId: "F4", veiculoId: "outro", cidade: v.cidadeBase, data: livre.data, hora: livre.hora, duracaoMin: 50, status: "agendada" as const, criadaPorId: "F3" }] } };
    expect(nomes(ocupado)).toEqual([]);
  });
  it("outra pessoa que não é o aluno nem da equipe não responde; períodos do dia", () => {
    expect(falha(salvarInteresse(base(), { ...resposta, usuarioId: "A99", hoje: H }))).toMatch(/próprio aluno/);
    expect(falha(salvarInteresse(base(), { ...resposta, dias: [], usuarioId: aluno.id, hoje: H }))).toMatch(/dia/);
    expect([periodoDaHora("07:00"), periodoDaHora("12:00"), periodoDaHora("18:00")]).toEqual(["manha", "tarde", "noite"]);
  });
});

describe("salários e pagamento do mês", () => {
  const comDinheiro = (s: State): State => ({ ...s, fin: { ...s.fin, movimentos: [...s.fin.movimentos, { id: "CAP", data: "2026-11-01", tipo: "entrada", valorCents: 1000000, unidade: "Unidade Centro", contaDestinoId: "BANCO", categoria: "outra_entrada", descricao: "capital", usuarioId: "F1", confirmado: true }] } });
  const base = () => comDinheiro(must(definirSalario(vazio(), { funcionarioId: "F3", baseCents: 200000, usuarioId: "F1", hoje: H })));
  const bancoId = seed.fin.contas.find((c) => c.tipo === "banco")!.id;
  const pagar = (s: State, x: Partial<Parameters<typeof pagarFolha>[1]> = {}) => pagarFolha(s, { funcionarioId: "F3", mes: "2026-11", contaId: bancoId, usuarioId: "F1", hoje: H, ...x });
  it("já vem montado: salário base + comissão do mês + prêmio da meta", () => {
    let s = base();
    s = must(definirMeta(s, { funcionarioId: "F3", mes: "2026-11", metrica: "vendido", niveis: [{ alvo: 100, premioCents: 5000 }], usuarioId: "F1", hoje: H }));
    s = { ...s, vendas: [venda("V1", "F3", 200)] };
    const l = folhaDoMes(s, { mes: "2026-11" }).find((x) => x.funcionarioId === "F3")!;
    expect(l).toMatchObject({ baseCents: 200000, premioCents: 5000 });
    expect(l.totalCents).toBe(l.baseCents + l.comissaoCents + l.premioCents);
  });
  it("dar baixa tira o dinheiro da conta, separa salário e comissão, e não paga duas vezes", () => {
    const s0 = base();
    const antes = saldoConta(s0, bancoId);
    const s = must(pagar(s0));
    expect(saldoConta(s, bancoId)).toBe(antes - 200000);
    expect(s.fin.movimentos.at(-1)).toMatchObject({ tipo: "saida", categoria: "salarios", valorCents: 200000 });
    expect(folhaDoMes(s, { mes: "2026-11" }).find((x) => x.funcionarioId === "F3")!.pago?.totalCents).toBe(200000);
    expect(falha(pagar(s))).toMatch(/já foi pago/);
  });
  it("ajuste precisa de explicação; sem saldo, sem permissão e mês futuro são recusados", () => {
    const s = base();
    expect(falha(pagar(s, { ajusteCents: -1000 }))).toMatch(/Explique/);
    expect(must(pagar(s, { ajusteCents: -1000, observacao: "adiantamento" })).pagamentosFolha![0].totalCents).toBe(199000);
    expect(falha(pagar(s, { ajusteCents: -999999, observacao: "x" }))).toMatch(/maior que o salário/);
    expect(falha(pagar(s, { usuarioId: "F2" }))).toMatch(/permissão/);
    expect(falha(pagar(s, { mes: "2026-12" }))).toMatch(/ainda não começou/);
    expect(falha(pagarFolha(vazio({ salarios: [{ funcionarioId: "F3", baseCents: 99999999, atualizadoEm: H, porId: "F1" }] }), { funcionarioId: "F3", mes: "2026-11", contaId: bancoId, usuarioId: "F1", hoje: H }))).toMatch(/Saldo insuficiente/);
    expect(falha(definirSalario(s, { funcionarioId: "F3", baseCents: 1, usuarioId: "F2", hoje: H }))).toMatch(/permissão/);
  });
});

import { textoDoPremio, valorDoPremio } from "./metas";
describe("tipo de pagamento do prêmio: valor fixo ou porcentagem", () => {
  const d = { funcionarioId: "F3", mes: "2026-11", metrica: "vendido" as const, usuarioId: "F1", hoje: H };
  const com = (niveis: Parameters<typeof definirMeta>[1]["niveis"], vendas: Venda[] = [venda("V1", "F3", 2500000)], extra: Partial<State> = {}) => must(definirMeta(vazio({ vendas, ...extra }), { ...d, niveis }));
  it("porcentagem sobre o valor vendido incide sobre o valor todo e cresce com as vendas", () => {
    const niveis = [{ alvo: 1000000, premioCents: 10000 }, { alvo: 2000000, premioPct: 2, premioBase: "vendido" as const }];
    expect(progressoPessoal(com(niveis), "F3", "2026-11")!.premioCents).toBe(50000); // 2% de 25.000
    expect(progressoPessoal(com(niveis, [venda("V1", "F3", 3000000)]), "F3", "2026-11")!.premioCents).toBe(60000);
    expect(progressoPessoal(com(niveis, [venda("V1", "F3", 1500000)]), "F3", "2026-11")!.premioCents).toBe(10000); // só o nível 1 (fixo)
    expect(progressoPessoal(com(niveis, []), "F3", "2026-11")!.premioCents).toBe(0);
  });
  it("porcentagem sobre o salário base (sem salário cadastrado, o prêmio é zero) e sobre o recebido", () => {
    const s = com([{ alvo: 100, premioPct: 10, premioBase: "salario" }]);
    expect(progressoPessoal(s, "F3", "2026-11")!.premioCents).toBe(0);
    const comSalario = { ...s, salarios: [{ funcionarioId: "F3", baseCents: 200000, atualizadoEm: H, porId: "F1" }] };
    expect(progressoPessoal(comSalario, "F3", "2026-11")!.premioCents).toBe(20000);
    expect(valorDoPremio(comSalario, "F3", "2026-11", { alvo: 1, premioPct: 5, premioBase: "recebido" })).toBe(0); // nada confirmado ainda
  });
  it("o pagamento do mês usa o valor calculado da porcentagem", () => {
    const s = com([{ alvo: 100, premioPct: 1.5, premioBase: "vendido" }]);
    expect(folhaDoMes(s, { mes: "2026-11" }).find((x) => x.funcionarioId === "F3")!.premioCents).toBe(37500);
  });
  it("valida porcentagem, base e não deixa misturar fixo com porcentagem; o texto não mostra salário", () => {
    const e = (n: object) => falha(definirMeta(seed, { ...d, niveis: [{ alvo: 100, ...n }] }));
    expect(e({ premioPct: 0, premioBase: "vendido" })).toMatch(/porcentagem/);
    expect(e({ premioPct: 101, premioBase: "vendido" })).toMatch(/porcentagem/);
    expect(e({ premioPct: 2 })).toMatch(/sobre o que/);
    expect(e({ premioPct: 2, premioBase: "vendido", premioCents: 100 })).toMatch(/não os dois/);
    expect(textoDoPremio({ alvo: 1, premioPct: 2.5, premioBase: "salario" })).toBe("2,5% do salário base");
    expect(textoDoPremio({ alvo: 1, premioCents: 30000 })).toContain("300,00");
    expect(textoDoPremio({ alvo: 1 })).toBeNull();
  });
});
