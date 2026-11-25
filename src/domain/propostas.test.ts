import { describe, expect, it } from "vitest";
import { alterarResponsavelComercial, agendarRetorno, agruparOportunidades, aprovarProposta, apresentarProposta, cancelarProposta, classificarProposta, definirRegrasComerciais, encerrarOportunidade, etapaDaOportunidade, historicoDaPessoa, metricasComerciais, novoInteressado, oportunidade, oportunidadesVisiveis, podeVer, possiveisDuplicadas, propostaVigente, reabrirOportunidade, registrarApoio, registrarContato, regrasComerciais, revisarProposta, somarDiasUteis, sugerirRetorno, transferirAcompanhamento, validadeDe, valoresDaVersao } from "./propostas";
import { converterOrcamento } from "./engine";
import { definirPagamentoComBaixa } from "./finance";
import { periodo } from "./indicadores";
import { criarOrcamentoDireto } from "./orcamento";
import { todasPendencias } from "./pendencias";
import { seed } from "./seed";
import { comPadroes } from "../lib/persistencia";
import type { Lead, Resultado, State } from "./types";

const H = "2026-11-18";
const ok = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const limpo = (): State => ({ ...seed, leads: [], orcamentos: [], vendas: [], pendencias: [], tratativas: [], matriculas: [], alunos: [], fin: { ...seed.fin, recebiveis: [], movimentos: [], repasses: [], creditos: [], contratos: [], contasPagar: [] }, agenda: { ...seed.agenda, aulas: [], exames: [] } });
const ATD = "F3", GER = "F2", GESTOR = "F1";
const pessoa = { nome: "Maria Teste", cpf: "529.982.247-25", whatsapp: "(38) 99999-0001", categoria: "B", unidade: seed.funcionarios.find((f) => f.id === ATD)!.unidade, origem: "Instagram" };
const pacote = seed.catalogo.find((c) => c.grupo === "pacote" && c.categoria === "B")!;
const dados = (x: Partial<{ validade: string; hoje: string; itens: { itemId: string; qtd: number }[] }> = {}) => ({ responsavelId: ATD, itens: x.itens ?? [{ itemId: pacote.id, qtd: 1 }], descontoCents: 0, entradaCents: 0, parcelas: 1, validade: x.validade ?? "2026-12-18", hoje: x.hoje ?? H });
/** Cria orçamento e devolve ids. */
function comOrcamento(s = limpo(), p = pessoa) {
  const r = criarOrcamentoDireto(s, p, dados());
  const st = ok(r), orcId = (r as { id: string }).id;
  return { st, orcId, leadId: st.orcamentos.find((o) => o.id === orcId)!.leadId };
}
const lead = (s: State, id: string) => s.leads.find((l) => l.id === id)!;
const apresentar = (s: State, orcId: string) => ok(apresentarProposta(s, orcId, { usuarioId: ATD, hoje: H, confirmado: true }));
const aprovar = (s: State, orcId: string) => ok(aprovarProposta(s, orcId, { usuarioId: ATD, hoje: H }));
const aluno = { nome: pessoa.nome, cpf: pessoa.cpf, telefone: pessoa.whatsapp, unidade: pessoa.unidade };
const converter = (s: State, orcId: string, x: Partial<Parameters<typeof converterOrcamento>[2]> = {}) => converterOrcamento(s, orcId, { aluno, operadorId: ATD, caixaId: ATD, categoria: "B", tipoProcesso: "Primeira habilitação", hoje: H, unidade: pessoa.unidade, aguardarPagamento: true, ...x });
const pend = (s: State, leadId: string, dia = H) => todasPendencias(s, dia).filter((p) => p.leadId === leadId);

describe("jornada: interessado, proposta e acompanhamento", () => {
  it("orçamento cria a oportunidade sozinho e não duplica a pessoa", () => {
    const a = comOrcamento();
    expect(a.st.leads).toHaveLength(1);
    expect(etapaDaOportunidade(a.st, lead(a.st, a.leadId))).toBe("aguardando_proposta");
    const b = comOrcamento(a.st);
    expect(b.st.leads).toHaveLength(1);
    expect(b.st.orcamentos).toHaveLength(2); // alternativa na mesma oportunidade
  });
  it("interessado sem orçamento existe e depois recebe a proposta na mesma negociação", () => {
    const r = novoInteressado(limpo(), { ...pessoa, responsavelId: ATD, usuarioId: ATD, hoje: H });
    const s = ok(r);
    expect(etapaDaOportunidade(s, s.leads[0])).toBe("novo");
    expect(s.leads[0].proximoContato).toBe(somarDiasUteis(s, H, 1));
    expect(comOrcamento(s).st.leads).toHaveLength(1);
    expect(falha(novoInteressado(s, { ...pessoa, responsavelId: ATD, usuarioId: ATD, hoje: H }))).toContain("Já existe");
    expect(ok(novoInteressado(s, { ...pessoa, categoria: "A", outraNegociacao: true, responsavelId: ATD, usuarioId: ATD, hoje: H })).leads).toHaveLength(2);
  });
  it("apresentar agenda um único retorno, que vira uma única pendência", () => {
    const a = comOrcamento();
    const s = apresentar(a.st, a.orcId);
    expect(lead(s, a.leadId).proximoContato).toBe("2026-11-19");
    expect(pend(s, a.leadId, "2026-11-19")).toHaveLength(1);
    expect(pend(s, a.leadId, "2026-11-25")).toHaveLength(1);
    expect(oportunidade(s, lead(s, a.leadId), "2026-11-25").atrasada).toBe(true);
  });
  it("contato não fecha nem recusa; sem resposta não é recusa; os prazos acabam", () => {
    const a = comOrcamento();
    let s = apresentar(a.st, a.orcId);
    s = ok(registrarContato(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, canal: "WhatsApp", resultado: "nao_respondeu" }));
    expect(etapaDaOportunidade(s, lead(s, a.leadId))).toBe("aguardando_resposta");
    expect(s.orcamentos[0].status).toBe("enviado");
    s = ok(registrarContato(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, canal: "Telefone", resultado: "interesse" }));
    expect(s.orcamentos[0].status).toBe("negociacao");
    s = ok(registrarContato(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, canal: "Telefone", resultado: "avaliando" }));
    expect(sugerirRetorno(s, lead(s, a.leadId), H)).toBeUndefined();
    s = ok(encerrarOportunidade(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, tipo: "sem_resposta" }));
    expect(s.orcamentos[0].status).toBe("negociacao");
    expect(etapaDaOportunidade(s, lead(s, a.leadId))).toBe("sem_resposta");
    expect(pend(s, a.leadId, "2026-12-30")).toHaveLength(0);
  });
  it("retorno agendado aparece na central de pendências do responsável pelo acompanhamento", () => {
    const a = comOrcamento();
    let s = ok(agendarRetorno(a.st, { leadId: a.leadId, usuarioId: ATD, hoje: H, data: H, acao: "Ligar" }));
    expect(pend(s, a.leadId)[0].responsavelId).toBe(ATD);
    s = ok(transferirAcompanhamento(s, { leadId: a.leadId, paraId: GER, usuarioId: GER, hoje: H }));
    expect(pend(s, a.leadId)[0].responsavelId).toBe(GER);
    expect(lead(s, a.leadId).responsavelId).toBe(ATD); // crédito comercial intacto
    expect(falha(transferirAcompanhamento(s, { leadId: a.leadId, paraId: ATD, usuarioId: ATD, hoje: H }))).toContain("gestor ou gerente");
  });
});

describe("orçamento sem CPF", () => {
  it("CPF é opcional no orçamento, mas, se informado, precisa ser válido; a venda continua exigindo", () => {
    const a = comOrcamento(limpo(), { ...pessoa, cpf: "" });
    expect(lead(a.st, a.leadId).cpf).toBeUndefined();
    expect(falha(criarOrcamentoDireto(limpo(), { ...pessoa, cpf: "111.111.111-11" }, dados()))).toContain("CPF inválido");
    const comCpf = comOrcamento(a.st);
    expect(comOrcamento(comCpf.st, { ...pessoa, cpf: "" }).st.leads[0].cpf).toBe("52998224725"); // não apaga o que já havia
    const s = aprovar(apresentar(a.st, a.orcId), a.orcId);
    expect(converter(s, a.orcId, { aluno: { ...aluno, cpf: "" } }).ok).toBe(false);
  });
});

describe("campos obrigatórios e validade", () => {
  it("unidade e origem são obrigatórias, e a validade padrão é de 3 dias sem nascer avisando", () => {
    expect(falha(criarOrcamentoDireto(limpo(), { ...pessoa, unidade: "" }, dados()))).toContain("unidade");
    expect(falha(criarOrcamentoDireto(limpo(), { ...pessoa, origem: "" }, dados()))).toContain("soube");
    expect(regrasComerciais(limpo())).toMatchObject({ validadeDias: 3, alertaVencimentoDias: 1 });
    const r = criarOrcamentoDireto(limpo(), pessoa, dados({ validade: "2026-11-21" }));
    const s = apresentar(ok(r), (r as { id: string }).id);
    expect(validadeDe(s, s.orcamentos[0].versoes[0], H)).toBe("vigente");
    expect(validadeDe(s, s.orcamentos[0].versoes[0], "2026-11-20")).toBe("proxima");
    expect(todasPendencias(s, H).some((p) => p.id === `auto:orc:${s.orcamentos[0].id}`)).toBe(false);
    expect(todasPendencias(s, "2026-11-20").some((p) => p.id === `auto:orc:${s.orcamentos[0].id}`)).toBe(true);
  });
});

describe("versões, validade e aceite", () => {
  it("três versões = uma oportunidade, uma vigente, potencial sem somar revisões", () => {
    const a = comOrcamento();
    let s = apresentar(a.st, a.orcId);
    s = ok(revisarProposta(s, a.orcId, { ...dados({ itens: [{ itemId: pacote.id, qtd: 2 }] }), leadId: a.leadId, motivo: "Mais aulas", usuarioId: ATD }));
    s = ok(revisarProposta(s, a.orcId, { ...dados(), leadId: a.leadId, motivo: "Voltou ao pacote", usuarioId: ATD }));
    expect(s.leads).toHaveLength(1);
    expect(s.orcamentos[0].versoes.map((v) => v.n)).toEqual([1, 2, 3]);
    expect(s.orcamentos[0].versoes[1].motivo).toBe("Mais aulas");
    const m = metricasComerciais(s, oportunidadesVisiveis(s, GESTOR, H), periodo("mes", H), H);
    expect(m.coorte).toHaveLength(1); expect(m.revisoes).toBe(2);
    expect(m.potencialCents).toBe(valoresDaVersao(s, s.orcamentos[0]).comercialLiquido);
  });
  it("mudar o preço do catálogo não muda proposta feita; a venda sai pelo preço negociado", () => {
    const a = comOrcamento();
    let s = aprovar(apresentar(a.st, a.orcId), a.orcId);
    const antes = valoresDaVersao(s, s.orcamentos[0]).total;
    s = { ...s, catalogo: s.catalogo.map((c) => (c.id === pacote.id ? { ...c, precoCents: c.precoCents + 50000 } : c)) };
    expect(valoresDaVersao(s, s.orcamentos[0]).total).toBe(antes);
    const v = ok(converter(s, a.orcId)).vendas[0];
    expect(v.comercialCents + v.taxasCents).toBe(antes);
  });
  it("aprovar não é venda: cria a tarefa de conversão e não registra dinheiro", () => {
    const a = comOrcamento();
    const s = aprovar(apresentar(a.st, a.orcId), a.orcId);
    expect(s.vendas).toHaveLength(0); expect(s.fin.recebiveis).toHaveLength(0); expect(s.fin.movimentos).toHaveLength(0);
    const p = todasPendencias(s, H).filter((x) => x.leadId === a.leadId);
    expect(p).toHaveLength(1); expect(p[0].titulo).toContain("Converter em venda");
  });
  it("a proposta enviada é a atual, mesmo que outra opção ainda seja rascunho (feita no mesmo dia)", () => {
    const a = comOrcamento(), b = comOrcamento(a.st);
    expect(propostaVigente(b.st, a.leadId)!.id).toBe(b.orcId); // dois rascunhos: a mais nova
    expect(propostaVigente(apresentar(b.st, a.orcId), a.leadId)!.id).toBe(a.orcId);
    expect(propostaVigente(apresentar(b.st, b.orcId), a.leadId)!.id).toBe(b.orcId);
  });
  it("alternativas: só uma pode ser aprovada e vira uma venda só", () => {
    const a = comOrcamento(), b = comOrcamento(a.st);
    let s = apresentar(apresentar(b.st, a.orcId), b.orcId);
    s = aprovar(s, a.orcId);
    expect(falha(aprovarProposta(s, b.orcId, { usuarioId: ATD, hoje: H }))).toContain("outra proposta aprovada");
    expect(propostaVigente(s, a.leadId)!.id).toBe(a.orcId);
    s = ok(converter(s, a.orcId));
    expect(falha(converter({ ...s, orcamentos: s.orcamentos.map((o) => (o.id === b.orcId ? { ...o, status: "aprovado" as const } : o)) }, b.orcId))).toContain("já virou venda");
  });
  it("vencida exige nova versão antes de aprovar ou converter", () => {
    const a = comOrcamento();
    const s = apresentar(a.st, a.orcId);
    expect(falha(aprovarProposta(s, a.orcId, { usuarioId: ATD, hoje: "2027-01-10" }))).toContain("vencida");
    const aprovada = aprovar(s, a.orcId);
    expect(falha(converter(aprovada, a.orcId, { hoje: "2027-01-10" }))).toContain("vencido");
    expect(validadeDe(s, s.orcamentos[0].versoes[0], "2026-12-17")).toBe("proxima");
    const nova = ok(revisarProposta(s, a.orcId, { ...dados({ validade: "2027-02-10", hoje: "2027-01-10" }), leadId: a.leadId, motivo: "Revalidação", usuarioId: ATD }));
    expect(nova.orcamentos[0].versoes).toHaveLength(2);
  });
});

describe("conversão em venda", () => {
  it("R$ 500 confirmados de entrada: venda, recebimento e saldo certos; não converte duas vezes", () => {
    const a = comOrcamento();
    let s = ok(converter(aprovar(apresentar(a.st, a.orcId), a.orcId), a.orcId));
    const v = s.vendas[0], total = v.comercialCents + v.taxasCents;
    const caixa = s.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === ATD)!;
    s = ok(definirPagamentoComBaixa(s, v.id, { entradaCents: 50000, entradaForma: "dinheiro", parcelas: 3, restanteForma: "boleto" }, { contaId: caixa.id, usuarioId: ATD, hoje: H }));
    expect(s.fin.movimentos.filter((m) => m.confirmado).reduce((x, m) => x + m.valorCents, 0)).toBe(50000);
    expect(s.fin.recebiveis.reduce((x, r) => x + r.valorCents - r.pagoCents, 0)).toBe(total - 50000);
    expect(etapaDaOportunidade(s, lead(s, a.leadId))).toBe("ganha");
    expect(pend(s, a.leadId, "2026-12-30")).toHaveLength(0);
    expect(falha(converter(s, a.orcId))).toContain("já convertido");
    expect(s.vendas).toHaveLength(1);
    expect(falha(reabrirOportunidade(s, { leadId: a.leadId, usuarioId: ATD, hoje: H }))).toContain("não é reaberta");
  });
  it("falha na formalização não deixa nada convertido", () => {
    const a = comOrcamento();
    const s = aprovar(apresentar(a.st, a.orcId), a.orcId);
    expect(converter(s, a.orcId, { aluno: { ...aluno, cpf: "111" } }).ok).toBe(false);
    expect(s.orcamentos[0].status).toBe("aprovado"); expect(s.vendas).toHaveLength(0);
  });
  it("o crédito é de quem negociou; quem cadastra e quem apoia ficam registrados à parte", () => {
    const a = comOrcamento();
    let s = ok(registrarApoio(a.st, { leadId: a.leadId, funcionarioId: GER, usuarioId: ATD, hoje: H }));
    s = ok(converter(aprovar(apresentar(s, a.orcId), a.orcId), a.orcId, { operadorId: GESTOR, caixaId: GESTOR }));
    expect(s.vendas[0]).toMatchObject({ negociadorId: ATD, operadorId: GESTOR, participantesIds: [GER] });
    expect(falha(alterarResponsavelComercial(s, { leadId: a.leadId, paraId: GER, justificativa: "quero a venda", usuarioId: GER, hoje: H }))).toContain("virou venda");
  });
});

describe("perda, reabertura e legado", () => {
  it("recusa exige motivo, fecha as pendências e permite reabrir sem perder histórico", () => {
    const a = comOrcamento();
    let s = apresentar(a.st, a.orcId);
    expect(falha(encerrarOportunidade(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, tipo: "perdida" }))).toContain("motivo");
    s = ok(encerrarOportunidade(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, tipo: "perdida", motivo: "Fechou com concorrente" }));
    expect(s.orcamentos[0].status).toBe("recusado"); expect(pend(s, a.leadId, "2026-12-01")).toHaveLength(0);
    const n = lead(s, a.leadId).historico.length;
    s = ok(reabrirOportunidade(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, motivo: "Voltou a ligar" }));
    expect(s.leads).toHaveLength(1); expect(lead(s, a.leadId).historico).toHaveLength(n + 1);
    expect(etapaDaOportunidade(s, lead(s, a.leadId))).toBe("em_atendimento");
  });
  it("cancelar proposta exige justificativa", () => {
    const a = comOrcamento();
    expect(falha(cancelarProposta(a.st, a.orcId, { usuarioId: ATD, hoje: H, justificativa: "" }))).toContain("justificativa");
    expect(ok(cancelarProposta(a.st, a.orcId, { usuarioId: ATD, hoje: H, justificativa: "Criada em duplicidade" })).orcamentos[0].status).toBe("cancelado");
  });
  it("orçamento antigo sem situação não é adivinhado; nada se perde", () => {
    const a = comOrcamento();
    const antigo = { ...a.st, orcamentos: [{ ...a.st.orcamentos[0], status: undefined as never, versoes: [{ ...a.st.orcamentos[0].versoes[0], precos: undefined }] }] };
    const s = comPadroes(antigo);
    expect(s.orcamentos).toHaveLength(1); expect(s.orcamentos[0].status).toBe("indefinido");
    expect(valoresDaVersao(s, s.orcamentos[0]).total).toBeGreaterThan(0);
    expect(ok(classificarProposta(s, a.orcId, "enviado", { usuarioId: ATD, hoje: H })).orcamentos[0].status).toBe("enviado");
    expect(historicoDaPessoa(s, { cpf: pessoa.cpf }).leads).toHaveLength(1);
    const dup: Lead = { ...s.leads[0], id: "L-dup" };
    expect(possiveisDuplicadas(s, oportunidadesVisiveis({ ...s, leads: [...s.leads, dup] }, GESTOR, H).concat(oportunidade({ ...s, leads: [...s.leads, dup] }, dup, H)))).toHaveLength(1);
  });
});

describe("permissões e indicadores", () => {
  it("atendente não vê nem altera negociação de outra unidade; instrutor não vê nada", () => {
    const outra = seed.funcionarios.find((f) => f.id === ATD)!.unidade === "Unidade Centro" ? "Unidade Norte" : "Unidade Centro";
    const a = comOrcamento();
    const s = { ...a.st, leads: a.st.leads.map((l) => ({ ...l, unidade: outra, responsavelId: GER })) };
    expect(podeVer(s, ATD, s.leads[0])).toBe(false);
    expect(oportunidadesVisiveis(s, ATD, H)).toHaveLength(0);
    expect(falha(registrarContato(s, { leadId: a.leadId, usuarioId: ATD, hoje: H, canal: "WhatsApp", resultado: "interesse" }))).toContain("acesso");
    const instrutor = s.funcionarios.find((f) => f.cargo === "instrutor")!;
    expect(podeVer(s, instrutor.id, s.leads[0])).toBe(false);
    expect(falha(definirRegrasComerciais(s, regrasComerciais(s), ATD, H))).toContain("gestor ou gerente");
  });
  it("48 oportunidades com 18 conversões da coorte = 37,5%, sem média de médias", () => {
    const leads: Lead[] = Array.from({ length: 48 }, (_, i) => ({ id: `L${i}`, nome: `P${i}`, whatsapp: `389${String(i).padStart(8, "0")}`, categoria: "B", unidade: i < 40 ? "Unidade Centro" : "Unidade Norte", origem: "Google", responsavelId: ATD, etapa: i < 18 ? "convertido" : "em_atendimento", obs: "", historico: [{ em: "2026-11-02", texto: "Interessado cadastrado" }] }));
    const s = { ...limpo(), leads };
    const ops = oportunidadesVisiveis(s, GESTOR, H);
    expect(metricasComerciais(s, ops, periodo("mes", H), H).conversaoPct).toBe(37.5);
    const porUn = agruparOportunidades(s, ops, periodo("mes", H), (o) => o.lead.unidade, (x) => x);
    expect(porUn.map((g) => g.conversaoPct)).toEqual([45, 0]);
  });
});
