import { describe, expect, it } from "vitest";
import { agendarAula, cancelarAula, moverAula, saldoCategoria } from "./agenda";
import { converterAulas, definirCambioDoCredito, podeConverter, simularConversao } from "./conversao";
import { conferirExame, requisitosExame, veiculoAutorizadoParaExame } from "./agenda";
import { composicaoVazia, resolverComposicao, trocarComercial } from "./composicao";
import { registrarVenda } from "./engine";
import { itemDaLinha } from "./linhas";
import { cambiosDaFrota, categoriasDaContratacao, definirStandby } from "./modalidades";
import { removerItemDaCompra } from "./contratados";
import { comPadroes } from "../lib/persistencia";
import { carteira, confirmarMovimento, creditosDescobertos, estornar, registrarRecebimento, saldoConta } from "./finance";
import { htmlRelatorioFinanceiro } from "../lib/relatorioFinanceiro";
import { demandaPorModalidade } from "./demanda";
import { gerarRelatorio } from "./relatorios";
import { creditosPorModalidade } from "./creditos";
import { comCenariosDePacotes } from "./seed-cenarios";
import { PADRAO_INICIAL } from "./meiosPagamento";
import { idModalidade, nomeModalidade } from "./modalidades";
import { definirPoliticaSemPreco, linhasDoModelo, montarBloco, precificar, salvarModelo, salvarPreco, type BlocoPedido } from "./precos";
import { HOJE, seed } from "./seed";
import type { LinhaItem, ModalidadeComercial, Resultado, State } from "./types";
import { parcelasDoSaldo, venderComPagamento, type PagoAgora, type ParaDepois } from "./vendaCompleta";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: { ok: boolean; erro?: string }) => (r.ok ? "" : r.erro!);
const caixa = seed.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === "F3")!;
const banco = seed.fin.contas.find((c) => c.tipo === "banco")!;

/** Frota de teste: acrescenta uma moto automática (os dados de exemplo só têm moto manual). */
const base: State = {
  ...seed,
  frota: {
    ...seed.frota,
    veiculos: [...seed.frota.veiculos, { id: "VE9", tipo: "moto", categoria: "A", marca: "HONDA", modelo: "PCX", placa: "ABJ-9H00", automatico: true, cidadeBase: "Centro", kmAtual: 10, ativo: true }],
    grades: [...seed.frota.grades, { veiculoId: "VE9", horaInicio: "07:00", horaFim: "18:00", duracaoMin: 50, intervaloMin: 10 }],
  },
};
const pessoa = { nome: "Rita Modalidade", cpf: "86288366757", telefone: "38999990000", unidade: "Unidade Centro" };

function bloco(s: State, b: BlocoPedido, comercial: ModalidadeComercial = "avulsa", usuarioId = "F3"): LinhaItem {
  const r = montarBloco(s, b, { comercial, unidade: "Unidade Centro", hoje: HOJE, usuarioId });
  if (!r.ok) throw new Error(r.erro);
  return r.linha;
}
const dinheiro = (valorCents: number): PagoAgora => ({ forma: "dinheiro", valorCents, contaId: caixa.id });
const promissoria = (valorCents: number, parcelas = 2): ParaDepois => ({ forma: "promissoria", valorCents, parcelas, primeiroVencimento: "2026-12-15" });
const total = (l: LinhaItem[]) => l.reduce((a, x) => a + x.precoUnitCents! * x.qtd, 0);
let n = 0;
function vender(s: State, itens: LinhaItem[], agora: PagoAgora[] = [dinheiro(total(itens))], depois: ParaDepois[] = [], chave = `chave-${++n}`): Resultado {
  return venderComPagamento(s, { tipo: "venda_rapida", aluno: pessoa, itens, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: "Unidade Centro", agora, depois, chave });
}
const idDaPessoa = (s: State) => s.alunos.find((a) => a.cpf === pessoa.cpf)!.id;
const resumo = (s: State) => Object.fromEntries(carteira(s, idDaPessoa(s)).filter((l) => l.servico === "aula_pratica").map((l) => [idModalidade(l.categoria!, l.cambio), [l.contratado, l.liberado]]));
const aula = (s: State, veiculoId: string, hora = "09:00", data = "2026-11-19") => ({ alunoId: idDaPessoa(s), instrutorId: "F4", veiculoId, data, hora, hoje: HOJE, usuarioId: "F3", confirmarOutraCidade: true });

describe("composição de pacotes", () => {
  it.each([
    ["10 de carro manual", [{ categoria: "B", cambio: "manual" as const, quantidade: 10 }], { "B-manual": [10, 10] }],
    ["5 de carro automático", [{ categoria: "B", cambio: "automatico" as const, quantidade: 5 }], { "B-automatico": [5, 5] }],
    ["10 carro manual + 5 moto automática", [{ categoria: "B", cambio: "manual" as const, quantidade: 10 }, { categoria: "A", cambio: "automatico" as const, quantidade: 5 }], { "B-manual": [10, 10], "A-automatico": [5, 5] }],
    ["5 carro automático + 10 moto manual", [{ categoria: "B", cambio: "automatico" as const, quantidade: 5 }, { categoria: "A", cambio: "manual" as const, quantidade: 10 }], { "B-automatico": [5, 5], "A-manual": [10, 10] }],
    ["misto na mesma categoria", [{ categoria: "B", cambio: "manual" as const, quantidade: 10 }, { categoria: "B", cambio: "automatico" as const, quantidade: 5 }], { "B-manual": [10, 10], "B-automatico": [5, 5] }],
    ["quantidade personalizada (13)", [{ categoria: "B", cambio: "manual" as const, quantidade: 13 }], { "B-manual": [13, 13] }],
  ])("%s gera créditos específicos", (_n, blocos, esperado) => {
    const s = must(vender(base, blocos.map((b) => bloco(base, b))));
    expect(resumo(s)).toEqual(esperado);
  });
  it("sem câmbio não monta", () => {
    expect(falha(montarBloco(base, { categoria: "B", quantidade: 5 }, { comercial: "avulsa", hoje: HOJE, usuarioId: "F3" }))).toMatch(/manual ou automático/);
    expect(nomeModalidade("A", "automatico")).toBe("Moto automática");
  });
  it("aulas extras não mudam a compra original", () => {
    const s1 = must(vender(base, [bloco(base, { categoria: "B", cambio: "manual", quantidade: 10 })]));
    const primeira = s1.vendas.at(-1)!;
    const s2 = must(vender(s1, [bloco(s1, { categoria: "B", cambio: "automatico", quantidade: 3 })]));
    expect(s2.vendas.find((v) => v.id === primeira.id)).toEqual(primeira);
    expect(resumo(s2)).toEqual({ "B-manual": [10, 10], "B-automatico": [3, 3] });
    expect(s2.matriculas).toHaveLength(s1.matriculas.length); // não abre matrícula só para vender aula
  });
});

describe("tabela de preços", () => {
  const pedido = { categoria: "B", cambio: "manual" as const, comercial: "avulsa" as const, unidade: "Unidade Centro", hoje: HOJE };
  const preco = (s: State, quantidade: number, precoCents: number, extra: Record<string, unknown> = {}) => must(salvarPreco(s, { categoria: "B", cambio: "manual", comercial: "todas", quantidade, precoCents, usuarioId: "F1", hoje: HOJE, ...extra }));
  it("precedência: promoção, tabela exata e depois a política de quantidade sem preço", () => {
    let s = preco(base, 10, 80000);
    expect(precificar(s, { ...pedido, quantidade: 10 })).toMatchObject({ precoCents: 80000, origem: "tabela" });
    expect(precificar(s, { ...pedido, quantidade: 7 })).toMatchObject({ precoCents: 63000, origem: "avulsa" });
    s = preco(s, 10, 75000, { promocao: true, ate: "2026-11-30" });
    expect(precificar(s, { ...pedido, quantidade: 10 })).toMatchObject({ precoCents: 75000, origem: "promocao" });
    expect(precificar(s, { ...pedido, quantidade: 10, hoje: "2026-12-01" })).toMatchObject({ precoCents: 80000, origem: "tabela" });
    s = must(definirPoliticaSemPreco(s, "faixa_inferior", { usuarioId: "F1", hoje: HOJE }));
    expect(precificar(s, { ...pedido, quantidade: 12 })).toMatchObject({ precoCents: 90000, origem: "faixa" });
    s = must(definirPoliticaSemPreco(s, "autorizacao", { usuarioId: "F1", hoje: HOJE }));
    expect(precificar(s, { ...pedido, quantidade: 12 })).toBeNull();
  });
  it("preço da unidade vale mais que o geral; só o gestor altera", () => {
    const s = preco(preco(base, 10, 80000), 10, 82000, { unidade: "Unidade Centro" });
    expect(precificar(s, { ...pedido, quantidade: 10 })!.precoCents).toBe(82000);
    expect(precificar(s, { ...pedido, quantidade: 10, unidade: "Unidade Norte" })!.precoCents).toBe(80000);
    expect(falha(salvarPreco(base, { categoria: "B", cambio: "manual", comercial: "todas", quantidade: 5, precoCents: 1, usuarioId: "F2", hoje: HOJE }))).toMatch(/gestor/);
  });
  it("sem preço de tabela só gerente ou gestor define; a venda confere o preço no domínio", () => {
    const pedidoC = { categoria: "D", cambio: "manual" as const, quantidade: 5 };
    expect(montarBloco(base, pedidoC, { comercial: "avulsa", hoje: HOJE, usuarioId: "F3" })).toMatchObject({ ok: false, semPreco: true });
    expect(falha(montarBloco(base, { ...pedidoC, precoManualCents: 90000 }, { comercial: "avulsa", hoje: HOJE, usuarioId: "F3" }))).toMatch(/gerente ou gestor/);
    expect(montarBloco(base, { ...pedidoC, precoManualCents: 90000 }, { comercial: "avulsa", hoje: HOJE, usuarioId: "F2" }).ok).toBe(true);
    const l = bloco(base, { categoria: "B", cambio: "manual", quantidade: 10 });
    expect(falha(vender(base, [{ ...l, precoUnitCents: 100 }], [dinheiro(100)]))).toMatch(/preço .* mudou/);
  });
  it("mudar a tabela não muda a venda feita", () => {
    const s1 = must(vender(base, [bloco(base, { categoria: "B", cambio: "manual", quantidade: 10 })]));
    const s2 = preco(s1, 1, 20000);
    const v = s2.vendas.at(-1)!;
    expect(v.comercialCents).toBe(90000);
    expect(v.itens[0]).toMatchObject({ precoUnitCents: 90000, nome: "10 aulas de Carro manual (aulas avulsas)" });
    expect(v.itens[0].aula!.versaoTabela).toBe(1);
  });
  it("modelo preenche os blocos; preço fechado só vale com os blocos do modelo", () => {
    const m = linhasDoModelo(base, "MOD-AB5", { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F3" });
    if (!m.ok) throw new Error(m.erro);
    expect(m.linhas.map((l) => [l.aula!.categoria, l.aula!.quantidade, l.precoUnitCents])).toEqual([["B", 5, 45000], ["A", 5, 35000]]);
    const r = salvarModelo(base, { nome: "AB fechado", comercial: "pacote_simultaneo", blocos: [{ categoria: "B", cambio: "manual", quantidade: 5 }, { categoria: "A", cambio: "manual", quantidade: 5 }], incluiExames: false, favorito: false, ativo: true, precoFechadoCents: 70001, usuarioId: "F1", hoje: HOJE });
    const s = must(r);
    const f = linhasDoModelo(s, (r as { id: string }).id, { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F3" });
    if (!f.ok) throw new Error(f.erro);
    expect(total(f.linhas)).toBe(70001); // os centavos fecham
    expect(vender(s, f.linhas).ok).toBe(true);
    expect(falha(vender(s, [f.linhas[0]]))).toMatch(/preço fechado/);
  });
});

describe("venda com pagamento na mesma operação", () => {
  const itens = () => [bloco(base, { categoria: "B", cambio: "manual", quantidade: 5 }), bloco(base, { categoria: "A", cambio: "automatico", quantidade: 5 })]; // 450 + 350 = 800
  it("à vista em dinheiro: quita, entra no caixa e libera tudo", () => {
    const s = must(vender(base, itens()));
    const v = s.vendas.at(-1)!;
    expect(v.pagamentoPendente).toBe(false);
    expect(s.fin.recebiveis.filter((r) => r.vendaId === v.id).map((r) => [r.descricao, r.pagoCents])).toEqual([["À vista — Dinheiro", 80000]]);
    expect(saldoConta(s, caixa.id) - saldoConta(base, caixa.id)).toBe(80000);
    expect(resumo(s)).toEqual({ "B-manual": [5, 5], "A-automatico": [5, 5] });
  });
  it("parcial: saldo vira parcelas que somam certo e a liberação é proporcional, sem arredondar para cima", () => {
    const s = must(vender(base, itens(), [dinheiro(40000)], [promissoria(40000, 3)]));
    const recs = s.fin.recebiveis.filter((r) => r.vendaId === s.vendas.at(-1)!.id);
    expect(recs.map((r) => r.valorCents)).toEqual([40000, 13334, 13333, 13333]);
    expect(resumo(s)).toEqual({ "B-manual": [5, 2], "A-automatico": [5, 2] }); // 50% de 5 = 2,5 → 2
    // o resíduo acumula: com mais 20% (70% no total) libera 3 de cada
    const pagou = must(registrarRecebimento(s, { recebivelId: recs[1].id, valorCents: 13334, meio: "dinheiro", contaId: caixa.id, hoje: HOJE, usuarioId: "F3" }));
    expect(resumo(pagou)["B-manual"]).toEqual([5, 3]);
  });
  it("tudo na promissória é recusado; com uma entrada pequena, libera só o proporcional", () => {
    expect(falha(vender(base, itens(), [], [promissoria(80000)]))).toMatch(/algum pagamento agora/);
    const s = must(vender(base, itens(), [dinheiro(1000)], [promissoria(79000)]));
    expect(resumo(s)).toEqual({ "B-manual": [5, 0], "A-automatico": [5, 0] });
  });
  it("Pix que aguarda conferência não libera; confirmado, libera", () => {
    const cfg: State = { ...base, config: { ...base.config, meiosPagamento: { ...PADRAO_INICIAL, baixa: { ...PADRAO_INICIAL.baixa, pix: { modo: "autorizacao", dias: 0 } } } } };
    const s = must(vender(cfg, itens(), [{ forma: "pix", valorCents: 80000, contaId: banco.id }]));
    expect(resumo(s)["B-manual"]).toEqual([5, 0]);
    expect(resumo(must(confirmarMovimento(s, s.fin.movimentos.at(-1)!.id, "F1")))["B-manual"]).toEqual([5, 5]);
  });
  it("duas formas somam certo", () => {
    const s = must(vender(base, itens(), [{ forma: "cartao", valorCents: 30000, contaId: banco.id, cartao: { modo: "debito", parcelas: 1 } }, dinheiro(50000)]));
    expect(s.fin.recebiveis.filter((r) => r.vendaId === s.vendas.at(-1)!.id).map((r) => r.valorCents)).toEqual([30000, 50000]);
  });
  it.each([
    ["valor negativo", [dinheiro(-100)], [] as ParaDepois[], /maior que zero/],
    ["acima do total", [dinheiro(90000)], [], /passa do total/],
    ["saldo sem condição", [dinheiro(30000)], [], /Defina como será pago o saldo/],
    ["parcelas que não fecham", [dinheiro(30000)], [promissoria(10000)], /Falta distribuir/],
    ["boleto como pagamento de agora", [{ forma: "boleto" as const, valorCents: 80000, contaId: banco.id }], [], /dinheiro, Pix ou cartão/],
    ["vencimento no passado", [], [{ ...promissoria(80000), primeiroVencimento: "2026-11-01" }], /já passou/],
  ])("recusa %s sem gravar nada", (_n, agora, depois, msg) => {
    expect(falha(vender(base, itens(), agora, depois))).toMatch(msg);
    expect(base.vendas).toHaveLength(seed.vendas.length);
  });
  it("falha no recebimento desfaz a venda inteira", () => {
    const r = vender(base, itens(), [{ forma: "dinheiro", valorCents: 80000, contaId: "NAO-EXISTE" }]);
    expect(r.ok).toBe(false);
    expect(r).not.toHaveProperty("state");
  });
  it("repetir o mesmo envio não cria outra venda, cobrança, crédito nem recebimento", () => {
    const s1 = must(vender(base, itens(), undefined, [], "mesma"));
    const r = vender(s1, itens(), undefined, [], "mesma");
    expect(must(r)).toBe(s1);
    expect((r as { id: string }).id).toBe(s1.vendas.at(-1)!.id);
  });
  it("parcelas do saldo: centavos que sobram vão na primeira", () => {
    expect(parcelasDoSaldo([promissoria(10000, 3)]).map((p) => p.valorCents)).toEqual([3334, 3333, 3333]);
  });
});

describe("agenda só usa o crédito do mesmo tipo", () => {
  const dado = () => must(vender(base, [bloco(base, { categoria: "B", cambio: "manual", quantidade: 10 }), bloco(base, { categoria: "A", cambio: "automatico", quantidade: 1 })]));
  it("carro manual e moto automática sim; carro automático e moto manual não", () => {
    const s = dado();
    expect(agendarAula(s, aula(s, "VE2")).ok).toBe(true);
    expect(agendarAula(s, aula(s, "VE9")).ok).toBe(true);
    expect(falha(agendarAula(s, aula(s, "VE1")))).toMatch(/automático contratadas/);
    expect(falha(agendarAula(s, aula(s, "VE4")))).toMatch(/manual contratadas/);
  });
  it("o último crédito não é reservado duas vezes", () => {
    const s = must(agendarAula(dado(), aula(dado(), "VE9")));
    expect(falha(agendarAula(s, aula(s, "VE9", "11:00")))).toMatch(/Sem aulas de Moto .* liberadas/);
  });
  it("cancelar devolve na mesma compra que a aula reservou", () => {
    const s1 = dado();
    const s2 = must(vender(s1, [bloco(s1, { categoria: "B", cambio: "manual", quantidade: 2 })]));
    const marcada = must(agendarAula(s2, aula(s2, "VE2")));
    const a = marcada.agenda.aulas.at(-1)!;
    expect(a.credito!.vendaId).toBe(s1.vendas.at(-1)!.id); // a compra mais antiga primeiro
    const volta = must(cancelarAula(marcada, a.id, { agora: `${HOJE} 08:00`, justificativa: "Pedido do aluno", porId: "F3" }));
    expect(volta.fin.creditos).toEqual(s2.fin.creditos);
  });
  it("remarcar para outro câmbio exige crédito dele", () => {
    const s = must(agendarAula(dado(), aula(dado(), "VE2")));
    const a = s.agenda.aulas.at(-1)!;
    expect(falha(moverAula(s, a.id, { data: a.data, hora: "10:00", veiculoId: "VE1", agora: `${HOJE} 08:00`, hoje: HOJE, porId: "F3", confirmarOutraCidade: true }))).toMatch(/automático contratadas/);
    expect(moverAula(s, a.id, { data: a.data, hora: "10:00", agora: `${HOJE} 08:00`, hoje: HOJE, porId: "F3", confirmarOutraCidade: true }).ok).toBe(true);
  });
  it("estorno não desmarca aula: gera alerta de crédito descoberto", () => {
    const s0 = dado();
    const marcada = must(agendarAula(s0, aula(s0, "VE9")));
    const mov = marcada.fin.movimentos.at(-1)!;
    const s = must(estornar(marcada, mov.id, "devolvido ao cliente", "F1", HOJE));
    expect(s.agenda.aulas.at(-1)!.status).toBe("agendada");
    expect(creditosDescobertos(s).filter((x) => x.alunoId === idDaPessoa(s))).toEqual([expect.objectContaining({ categoria: "A", cambio: "automatico", excesso: 1 })]);
  });
});

describe("conversão entre manual e automático", () => {
  const comPrecoAuto = () => must(salvarPreco(base, { categoria: "B", cambio: "automatico", comercial: "todas", quantidade: 1, precoCents: 13000, usuarioId: "F1", hoje: HOJE }));
  const vendido = (s: State) => must(vender(s, [bloco(s, { categoria: "B", cambio: "manual", quantidade: 10 })]));
  const origem = (s: State) => ({ vendaId: s.vendas.at(-1)!.id, categoria: "B", cambio: "manual" as const });
  const converter = (s: State, quantidade: number, usuarioId = "F2") => converterAulas(s, { ...origem(s), para: "automatico", quantidade, justificativa: "Aluno vai tirar no automático", usuarioId, hoje: HOJE });
  it("com diferença a pagar: cobra à parte e só libera o destino depois de pago", () => {
    const s0 = vendido(comPrecoAuto());
    expect(simularConversao(s0, { ...origem(s0), para: "automatico", quantidade: 5, hoje: HOJE })).toMatchObject({ valorOrigemCents: 45000, valorDestinoCents: 65000, diferencaCents: 20000 });
    const s = must(converter(s0, 5));
    expect(resumo(s)).toEqual({ "B-manual": [5, 5], "B-automatico": [5, 0] });
    const cobranca = s.fin.recebiveis.at(-1)!;
    expect(cobranca).toMatchObject({ valorCents: 20000, extra: true });
    const pago = must(registrarRecebimento(s, { recebivelId: cobranca.id, valorCents: 20000, meio: "dinheiro", contaId: caixa.id, hoje: HOJE, usuarioId: "F3" }));
    expect(resumo(pago)["B-automatico"]).toEqual([5, 5]);
    expect(pago.vendas.at(-1)!.comercialCents).toBe(90000); // a venda original não muda
    expect(pago.fin.conversoes).toHaveLength(1);
  });
  it("diferença a favor do aluno vira pendência, sem devolução automática", () => {
    const s0 = vendido(base);
    const barato = must(salvarPreco(s0, { categoria: "B", cambio: "automatico", comercial: "todas", quantidade: 1, precoCents: 5000, usuarioId: "F1", hoje: HOJE }));
    const s = must(converter(barato, 2));
    expect(s.fin.recebiveis).toHaveLength(barato.fin.recebiveis.length);
    expect(s.fin.movimentos).toHaveLength(barato.fin.movimentos.length);
    expect(s.pendencias.at(-1)!.titulo).toMatch(/diferença a favor/i);
    expect(resumo(s)["B-automatico"]).toEqual([2, 2]);
  });
  it("não converte aula usada ou marcada, nem sem gerência", () => {
    const s0 = vendido(comPrecoAuto());
    const marcada = must(agendarAula(s0, aula(s0, "VE2")));
    expect(podeConverter(marcada, origem(marcada))).toBe(9);
    expect(falha(converter(marcada, 10))).toMatch(/Só dá para converter 9/);
    expect(falha(converter(marcada, 1, "F3"))).toMatch(/gerente ou gestor/);
    expect(saldoCategoria(must(converter(marcada, 9)), idDaPessoa(marcada), "B", "manual").livres).toBe(0);
  });
});

describe("crédito antigo sem câmbio", () => {
  it("a gerência confere, com motivo, e só então ele vale", () => {
    const s0 = must(vender(base, [bloco(base, { categoria: "B", cambio: "manual", quantidade: 3 })]));
    const antigo: State = { ...s0, fin: { ...s0.fin, creditos: s0.fin.creditos.map((c) => (c.vendaId === s0.vendas.at(-1)!.id ? { ...c, cambio: undefined } : c)) } };
    expect(falha(agendarAula(antigo, aula(antigo, "VE2")))).toMatch(/sem câmbio definido/);
    const d = { vendaId: antigo.vendas.at(-1)!.id, categoria: "B", categoriaNova: "B", cambio: "manual" as const, justificativa: "Conferido no contrato", hoje: HOJE };
    expect(falha(definirCambioDoCredito(antigo, { ...d, usuarioId: "F3" }))).toMatch(/gerente ou gestor/);
    const s = must(definirCambioDoCredito(antigo, { ...d, usuarioId: "F2" }));
    expect(agendarAula(s, aula(s, "VE2")).ok).toBe(true);
  });
});

describe("relatórios por tipo de aula", () => {
  const filtro = { de: HOJE, ate: HOJE };
  const dado = () => must(vender(base, [bloco(base, { categoria: "B", cambio: "manual", quantidade: 10 }), bloco(base, { categoria: "A", cambio: "automatico", quantidade: 5 })], [dinheiro(62500)], [promissoria(62500, 1)]));
  it("aulas vendidas: quantidade, valor e recebido rateado, sem contar a venda duas vezes", () => {
    const r = gerarRelatorio(dado(), "aulas_tipo", filtro);
    expect(r.linhas.filter((l) => l[1] === "Aulas avulsas").map((l) => [l[0], l[2], l[4], l[5]])).toEqual([["Carro manual", 10, 90000, 45000], ["Moto automática", 5, 35000, 17500]]);
    expect(r.totais![4]).toBeGreaterThanOrEqual(125000);
  });
  it("aulas a dar x vagas: separa os tipos e marca quando falta horário", () => {
    const d = demandaPorModalidade(dado(), { hoje: HOJE });
    expect(d.find((x) => x.id === "A-automatico")).toMatchObject({ veiculos: 1, disponiveis: 2, falta: false });
    const semVeiculo = { ...dado(), frota: { ...base.frota, veiculos: base.frota.veiculos.filter((v) => v.id !== "VE9") } };
    expect(demandaPorModalidade(semVeiculo, { hoje: HOJE }).find((x) => x.id === "A-automatico")).toMatchObject({ veiculos: 0, vagas: 0, falta: true });
    expect(gerarRelatorio(semVeiculo, "aulas_frota", filtro).linhas.find((l) => l[0] === "Moto automática")!.at(-1)).toBe("Sem veículo deste tipo");
  });
  it("saem no modelo padrão: nome da empresa e do sistema no cabeçalho", () => {
    const html = htmlRelatorioFinanceiro(gerarRelatorio(dado(), "aulas_tipo", filtro), { empresa: { nome: "CFC Teste" }, geradoPor: "Fulano", geradoEm: "2026-11-15 08:00" });
    expect(html).toContain("CFC Teste");
    expect(html).toContain("AutoGestão");
    expect(html).toContain("#ea580c");
  });
});

describe("cenários de demonstração", () => {
  it("são criados pelas regras do sistema: pendências, reserva, créditos esgotados e conversão", () => {
    const s = comCenariosDePacotes(seed, HOJE);
    const de = (nome: string) => creditosPorModalidade(s, s.alunos.find((a) => a.nome === nome)!.id);
    expect(de("Ana Pacote Simultâneo").map((x) => [x.id, x.disponiveis])).toEqual([["A-automatico", 5], ["B-manual", 10]]);
    expect(de("Bruno Pacote Misto").map((x) => [x.id, x.liberadas])).toEqual([["A-automatico", 2], ["B-automatico", 2], ["B-manual", 4]]);
    expect(de("Carla Pix Pendente")[0]).toMatchObject({ liberadas: 0 });
    expect(de("Diego Aula Reservada")[0]).toMatchObject({ reservadas: 1, disponiveis: 3 });
    expect(de("Elisa Créditos Esgotados")[0]).toMatchObject({ disponiveis: 0 });
    expect(s.fin.conversoes).toHaveLength(1);
  });
});

describe("categorias por contratação, standby e exames", () => {
  const ctx = { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F2" };
  const monta = (comercial: ModalidadeComercial, categoria: string, s: State = base) => montarBloco(s, { categoria, cambio: "manual", quantidade: 5, precoManualCents: 50000 }, { ...ctx, comercial });
  it("primeira habilitação e adição: só A ou B; mudança: D ou E", () => {
    expect(categoriasDaContratacao(base, "pacote_inicial")).toEqual(["A", "B"]);
    expect(categoriasDaContratacao(base, "adicao")).toEqual(["A", "B"]);
    expect(categoriasDaContratacao(base, "mudanca")).toEqual(["D", "E"]);
    expect(falha(monta("adicao", "D"))).toMatch(/não vale para adição/);
    expect(falha(monta("mudanca", "B"))).toMatch(/não vale para mudança/);
    expect(monta("mudanca", "E").ok).toBe(true);
  });
  it("caminhão, ACC e simulador começam em standby; só o gestor libera", () => {
    expect(falha(monta("mudanca", "C"))).toMatch(/standby/);
    expect(falha(monta("avulsa", "ACC"))).toMatch(/standby/);
    expect(categoriasDaContratacao(base, "avulsa")).toEqual(["A", "B", "D", "E"]);
    expect(definirStandby(base, { categoria: "C", standby: false, usuarioId: "F2", hoje: HOJE }).ok).toBe(false);
    const s = must(definirStandby(base, { categoria: "C", standby: false, usuarioId: "F1", hoje: HOJE }));
    expect(falha(monta("mudanca", "C", s))).toMatch(/Não há veículo/); // liberada, mas sem caminhão na frota
    const caminhao = { ...s.frota.veiculos[0], id: "VEC", categoria: "C", tipo: "carro" as const, automatico: false };
    expect(monta("mudanca", "C", { ...s, frota: { ...s.frota, veiculos: [...s.frota.veiculos, caminhao] } }).ok).toBe(true);
  });
  it("nada vem escolhido: sem a contratação não há bloco, e cada uma pergunta a categoria", () => {
    expect(composicaoVazia("").blocos).toEqual([]);
    expect(resolverComposicao(base, composicaoVazia(""), ctx).pendencias[0]).toMatch(/Selecione como está contratando/);
    for (const c of ["pacote_inicial", "adicao", "mudanca"] as const) expect(trocarComercial(composicaoVazia(""), c).blocos.map((b) => b.categoria)).toEqual([""]);
  });
  const exames = (comercial: ModalidadeComercial, categoria: string, cambio: "manual" | "automatico" = "manual") => {
    const r = resolverComposicao(base, { ...composicaoVazia(comercial), blocos: [{ id: 1, categoria, cambio, quantidade: 5, precoManualCents: 50000, autorizadoPorId: "F2" }] }, ctx);
    return itemDaLinha(base, r.itens[0])!.creditos!.filter((c) => c.servico !== "aula_pratica").map((c) => c.servico);
  };
  it("primeira habilitação traz teórico e prático; adição e mudança só o prático; avulsa nenhum", () => {
    expect(exames("pacote_inicial", "B")).toEqual(["exame_teorico", "exame_pratico"]);
    expect(exames("adicao", "A")).toEqual(["exame_pratico"]);
    expect(exames("mudanca", "E")).toEqual(["exame_pratico"]);
    expect(exames("avulsa", "B")).toEqual([]);
  });
  const comprar = (tipoProcesso: string, comercial: ModalidadeComercial, cambio: "manual" | "automatico") => {
    const r = resolverComposicao(base, { ...composicaoVazia(comercial), blocos: [{ id: 1, categoria: "B", cambio, quantidade: 5 }] }, ctx);
    return must(registrarVenda(base, { tipo: "matricula_completa", aluno: pessoa, itens: r.itens, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: "Unidade Centro", categoria: "B", tipoProcesso, aguardarPagamento: true }));
  };
  it("o crédito do exame prático vale só no veículo contratado; adição não exige teórico", () => {
    const s = comprar("Adição de categoria", "adicao", "automatico");
    const id = idDaPessoa(s);
    const carro = (v: string) => s.frota.veiculos.find((x) => x.id === v)!;
    expect(veiculoAutorizadoParaExame(s, id, carro("VE1"))).toBe(true); // B automático
    expect(veiculoAutorizadoParaExame(s, id, carro("VE2"))).toBe(false); // B manual
    expect(veiculoAutorizadoParaExame(s, id, carro("VE4"))).toBe(false); // moto
    expect(requisitosExame(s, id, "pratico", HOJE).itens.map((i) => i.rotulo)).not.toContain("Exame teórico aprovado");
    const motivos = conferirExame(s, { alunoId: id, tipo: "pratico", data: "2026-12-01", hora: "08:00", cidade: "Centro", local: "Banca", protocolo: "P-1", veiculoId: "VE1", hoje: HOJE, usuarioId: "F3" });
    expect(motivos.join(" ")).not.toMatch(/teórico/);
  });
  it("na primeira habilitação o prático continua exigindo o teórico", () => {
    const s = comprar("Primeira habilitação", "pacote_inicial", "manual");
    expect(requisitosExame(s, idDaPessoa(s), "pratico", HOJE).itens.map((i) => i.rotulo)).toContain("Exame teórico aprovado");
  });
  it("concluir a compra duas vezes com o mesmo envio não duplica", () => {
    const r = resolverComposicao(base, { ...composicaoVazia("avulsa"), blocos: [{ id: 1, categoria: "B", cambio: "manual", quantidade: 2 }] }, ctx);
    const d = { tipo: "venda_rapida" as const, aluno: pessoa, itens: r.itens, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: "Unidade Centro", aguardarPagamento: true, chaveEnvio: "uma-so" };
    const s = must(registrarVenda(base, d));
    expect(must(registrarVenda(s, d))).toBe(s);
  });
});

describe("aulas antigas de teste viram manuais", () => {
  const semCambio = { ...seed, fin: { ...seed.fin, creditos: seed.fin.creditos.map((c) => ({ ...c, cambio: undefined })) } };
  it("as aulas sem câmbio passam a manuais, uma vez só; exame não muda", () => {
    const s = comPadroes(semCambio);
    expect(s.fin.creditos.filter((c) => c.servico === "aula_pratica").every((c) => c.cambio === "manual")).toBe(true);
    expect(s.fin.creditos.filter((c) => c.servico !== "aula_pratica").every((c) => !c.cambio)).toBe(true);
    // depois de feito, um crédito sem câmbio que apareça não é mudado sozinho
    const depois = comPadroes({ ...s, fin: semCambio.fin });
    expect(depois.fin.creditos.every((c) => !c.cambio)).toBe(true);
  });
});

describe("o que se vende vem da frota", () => {
  const ctx = { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F2" };
  const onibusAuto = { ...base.frota.veiculos.find((v) => v.categoria === "D")!, id: "VEDA", automatico: true };
  const comAuto: State = { ...base, frota: { ...base.frota, veiculos: [...base.frota.veiculos, onibusAuto] } };
  const bloco = { ...composicaoVazia("mudanca"), blocos: [{ id: 1, categoria: "D", quantidade: 5, precoManualCents: 50000, autorizadoPorId: "F2" }] };
  it("só com ônibus manual, não há o que perguntar: o bloco já vale como manual", () => {
    expect(cambiosDaFrota(base, "D")).toEqual(["manual"]);
    const r = resolverComposicao(base, bloco, ctx);
    expect(r.itens[0].aula).toMatchObject({ categoria: "D", cambio: "manual" });
    expect(falha(montarBloco(base, { categoria: "D", cambio: "automatico", quantidade: 5, precoManualCents: 50000 }, { ...ctx, comercial: "mudanca" }))).toMatch(/Não há veículo/);
  });
  it("cadastrado um ônibus automático, a opção aparece e passa a ser perguntada", () => {
    expect(cambiosDaFrota(comAuto, "D")).toEqual(["manual", "automatico"]);
    expect(resolverComposicao(comAuto, bloco, ctx).itens).toHaveLength(0);
    expect(resolverComposicao(comAuto, bloco, ctx).pendencias.join(" ")).toMatch(/manual ou automático/);
  });
  it("veículo desativado sai das opções", () => {
    const sem: State = { ...base, frota: { ...base.frota, veiculos: base.frota.veiculos.map((v) => (v.categoria === "D" ? { ...v, ativo: false } : v)) } };
    expect(categoriasDaContratacao(sem, "mudanca")).toEqual(["E"]);
  });
});

describe("remover item no Caixa do aluno", () => {
  const compra = (itens: LinhaItem[], comercial: "avulsa" | "pacote_simultaneo" = "avulsa") => must(registrarVenda(base, { tipo: comercial === "avulsa" ? "venda_rapida" : "matricula_completa", aluno: pessoa, itens, descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: "Unidade Centro", ...(comercial === "avulsa" ? {} : { categoria: "AB", tipoProcesso: "Primeira habilitação" }), aguardarPagamento: true }));
  const itens = () => resolverComposicao(base, { ...composicaoVazia("avulsa"), blocos: [{ id: 1, categoria: "B", cambio: "manual" as const, quantidade: 5 }], extras: [{ itemId: "A2", qtd: 1 }, { itemId: "T1", qtd: 1 }] }, { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F3" }).itens;
  const tirar = (s: State, indice: number) => removerItemDaCompra(s, { vendaId: s.vendas.at(-1)!.id, indice, usuarioId: "F3", hoje: HOJE });
  it("recalcula valor, créditos e repasse da taxa, e anota na ficha", () => {
    let s = compra(itens());
    s = must(tirar(s, 2)); // a taxa
    expect(s.vendas.at(-1)).toMatchObject({ comercialCents: 53000, taxasCents: 0 });
    expect(s.fin.repasses.filter((r) => r.vendaId === s.vendas.at(-1)!.id)).toHaveLength(0);
    s = must(tirar(s, 0)); // as aulas
    expect(s.fin.creditos.filter((c) => c.vendaId === s.vendas.at(-1)!.id)).toHaveLength(0);
    expect(s.vendas.at(-1)!.comercialCents).toBe(8000);
    expect(s.alunos.find((a) => a.id === s.vendas.at(-1)!.alunoId)!.anotacoes!.at(-1)!.texto).toMatch(/Item removido/);
  });
  it("tirando o último, a compra é cancelada sem sobrar cobrança, crédito ou matrícula", () => {
    const linhas = resolverComposicao(base, { ...composicaoVazia("pacote_simultaneo"), blocos: [{ id: 1, categoria: "B", cambio: "manual" as const, quantidade: 5 }, { id: 2, categoria: "A", cambio: "manual" as const, quantidade: 5 }] }, { unidade: "Unidade Centro", hoje: HOJE, usuarioId: "F3" }).itens;
    let s = compra(linhas, "pacote_simultaneo");
    const id = s.vendas.at(-1)!.id;
    s = must(tirar(s, 0)); // o primeiro bloco levava a prova teórica: ela passa para o que ficou
    expect(s.fin.creditos.filter((c) => c.vendaId === id).map((c) => c.servico).sort()).toEqual(["aula_pratica", "exame_teorico"].concat(s.fin.creditos.some((c) => c.vendaId === id && c.servico === "exame_pratico") ? ["exame_pratico"] : []).sort());
    expect(s.fin.creditos.some((c) => c.vendaId === id && c.servico === "exame_teorico")).toBe(true);
    s = must(tirar(s, 0));
    expect(s.vendas.some((v) => v.id === id)).toBe(false);
    expect(s.matriculas.some((m) => m.vendaId === id)).toBe(false);
    expect(s.fin.creditos.some((c) => c.vendaId === id)).toBe(false);
    expect(s.fin.recebiveis.some((r) => r.vendaId === id)).toBe(false);
  });
  it("depois de definir o pagamento não remove mais", () => {
    const s = must(vender(base, itens(), [dinheiro(45000 + 8000 + 30000)]));
    expect(falha(tirar(s, 0))).toMatch(/antes de definir o pagamento/);
  });
});
