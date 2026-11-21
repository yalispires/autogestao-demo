import { describe, expect, it } from "vitest";
import { registrarVenda } from "./engine";
import {
  abertoRecebivel, carteira, confirmarMovimento, consumirCredito, criarContaPagar, depositarBanco, entregarCofre, enviarParaAssinatura,
  estornar, estornarCredito, fecharCaixa, fluxoCaixa, pagarConta, pagarRepasse, pendenteDe, percentualPago, podeAgendar, prorrogar,
  registrarAssinatura, registrarRecebimento, renegociar, saldoConsolidado, saldoConta, simularLiberacao, transferir,
} from "./finance";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const GESTOR = "F1", GERENTE = "F2", ATENDENTE = "F3";
const fin = seed.fin;
const rec = (vendaId: string, desc: string) => fin.recebiveis.find((r) => r.vendaId === vendaId && r.descricao === desc)!;

describe("recebimentos: Pix/comprovante não é confirmação", () => {
  it("Pix pendente não entra no caixa nem baixa o recebível", () => {
    const e = rec("V1", "Entrada");
    expect(e.pagoCents).toBe(0);
    expect(pendenteDe(seed, e.id)).toBe(100000);
    expect(saldoConta(seed, "BCO1")).toBe(3000000 + 390000 + 20000); // sem os 100.000 pendentes
  });
  it("confirmação baixa o recebível e só então entra no saldo", () => {
    const mov = seed.fin.movimentos.find((m) => m.recebivelId === rec("V1", "Entrada").id)!;
    expect(falha(confirmarMovimento(seed, mov.id, "F4"))).toMatch(/Sem permissão/);
    const s = must(confirmarMovimento(seed, mov.id, GESTOR));
    expect(s.fin.recebiveis.find((r) => r.id === mov.recebivelId)!.pagoCents).toBe(100000);
    expect(saldoConta(s, "BCO1")).toBe(saldoConta(seed, "BCO1") + 100000);
  });
  it("dinheiro em mãos fica confirmado no caixa físico da atendente", () => {
    expect(saldoConta(seed, "CX1")).toBe(40000);
  });
  it("não aceita receber além do saldo, nem duas vezes o mesmo valor pendente", () => {
    const p1 = rec("V3", "Parcela 1/2");
    expect(falha(registrarRecebimento(seed, { recebivelId: p1.id, valorCents: p1.valorCents + 1, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: ATENDENTE }))).toMatch(/maior/);
    const e = rec("V1", "Entrada");
    expect(falha(registrarRecebimento(seed, { recebivelId: e.id, valorCents: 100000, meio: "pix", contaId: "BCO1", hoje: HOJE, usuarioId: ATENDENTE }))).toMatch(/aguardando|saldo/);
  });
  it("pagamento parcial mantém o restante em aberto", () => {
    const p1 = rec("V3", "Parcela 1/2");
    const s = must(registrarRecebimento(seed, { recebivelId: p1.id, valorCents: 10000, meio: "dinheiro", contaId: "CX1", hoje: HOJE, usuarioId: ATENDENTE }));
    expect(abertoRecebivel(s.fin.recebiveis.find((r) => r.id === p1.id)!)).toBe(p1.valorCents - 10000);
  });
});

describe("Exemplo A — caixa, envelope, cofre e banco", () => {
  const fechado = must(fecharCaixa(seed, { contaId: "CX1", data: HOJE, contadoCents: 40000, usuarioId: ATENDENTE }));
  const fc = fechado.fin.fechamentos[0];
  it("fecha o caixa e exige justificativa quando há diferença", () => {
    expect(fc.esperadoCents).toBe(40000);
    expect(falha(fecharCaixa(seed, { contaId: "CX1", data: HOJE, contadoCents: 39000, usuarioId: ATENDENTE }))).toMatch(/justificativa/);
    expect(must(fecharCaixa(seed, { contaId: "CX1", data: HOJE, contadoCents: 39000, justificativa: "Troco devolvido", usuarioId: ATENDENTE })).fin.fechamentos[0].diferencaCents).toBe(-1000);
  });
  it("conferência independente: quem fechou não confere", () => {
    expect(falha(entregarCofre(fechado, { fechamentoId: fc.id, conferenteId: ATENDENTE, hoje: HOJE }))).toMatch(/outra pessoa/);
  });
  it("caixa → cofre → banco são transferências: não geram receita nem contam em dobro", () => {
    const total0 = saldoConsolidado(fechado);
    const noCofre = must(entregarCofre(fechado, { fechamentoId: fc.id, conferenteId: GERENTE, hoje: HOJE }));
    expect(saldoConta(noCofre, "CX1")).toBe(0);
    expect(saldoConta(noCofre, "COFRE")).toBe(40000);
    expect(saldoConsolidado(noCofre)).toBe(total0);
    const banco = must(depositarBanco(noCofre, { fechamentoId: fc.id, bancoId: "BCO1", hoje: HOJE, usuarioId: GESTOR }));
    expect(saldoConta(banco, "COFRE")).toBe(0);
    expect(saldoConta(banco, "BCO1")).toBe(saldoConta(seed, "BCO1") + 40000);
    expect(saldoConsolidado(banco)).toBe(total0);
    expect(fluxoCaixa(banco, { de: "2026-11-01", ate: HOJE, hoje: HOJE }).entradas).toBe(fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE }).entradas);
    expect(falha(depositarBanco(banco, { fechamentoId: fc.id, bancoId: "BCO1", hoje: HOJE, usuarioId: GESTOR }))).toMatch(/cofre/);
  });
});

describe("Exemplo B — taxa estadual: obrigação de repasse, não despesa", () => {
  const rp = (v: string) => seed.fin.repasses.find((p) => p.vendaId === v)!;
  it("só paga o repasse quando o aluno já pagou o suficiente (confirmado)", () => {
    expect(falha(pagarRepasse(seed, { repasseId: rp("V1").id, contaId: "BCO2", hoje: HOJE, usuarioId: GESTOR }))).toMatch(/ainda não pagou/);
  });
  it("paga de outra conta autorizada, baixa a obrigação e não vira despesa operacional", () => {
    const s = must(pagarRepasse(seed, { repasseId: rp("V2").id, contaId: "BCO2", hoje: HOJE, usuarioId: GESTOR }));
    const p = s.fin.repasses.find((x) => x.id === rp("V2").id)!;
    expect(p.pago).toBe(true); expect(p.vendaId).toBe("V2"); expect(p.contaPagamentoId).toBe("BCO2");
    expect(saldoConta(s, "BCO2")).toBe(500000 - 30000);
    const f = fluxoCaixa(s, { de: "2026-11-01", ate: HOJE, hoje: HOJE });
    expect(f.saidas).toBe(0);
    expect(f.repassesPagos).toBe(30000);
    expect(falha(pagarRepasse(s, { repasseId: p.id, contaId: "BCO2", hoje: HOJE, usuarioId: GESTOR }))).toMatch(/já pago/);
    expect(falha(pagarRepasse(seed, { repasseId: rp("V2").id, contaId: "BCO2", hoje: HOJE, usuarioId: ATENDENTE }))).toMatch(/Sem permissão/);
  });
});

describe("Exemplo C — contas a pagar", () => {
  const energia = seed.fin.contasPagar.find((c) => c.categoria === "energia")!;
  it("aparece no contas a pagar e na projeção, mas não como saída realizada", () => {
    const f = fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE });
    expect(f.saidas).toBe(0);
    expect(f.contasAPagar).toBeGreaterThanOrEqual(energia.valorCents);
    const p7 = f.projecao.find((p) => p.dias === 7)!;
    expect(p7.saidasPrevistas).toBe(250000 + 42000); // aluguel vencido + energia (vence 20/11)
  });
  it("só vira saída realizada após o pagamento confirmado; recorrente gera a competência seguinte", () => {
    const s = must(pagarConta(seed, { contaPagarId: energia.id, valorCents: energia.valorCents, contaId: "BCO1", hoje: HOJE, usuarioId: GESTOR }));
    expect(fluxoCaixa(s, { de: "2026-11-01", ate: HOJE, hoje: HOJE }).saidas).toBe(42000);
    expect(s.fin.contasPagar.find((c) => c.id === energia.id)!.pagoCents).toBe(42000);
    expect(s.fin.contasPagar.some((c) => c.categoria === "energia" && c.vencimento === "2026-12-20")).toBe(true);
  });
  it("pagamento parcial, saldo insuficiente e permissão", () => {
    const s = must(pagarConta(seed, { contaPagarId: energia.id, valorCents: 10000, contaId: "BCO1", hoje: HOJE, usuarioId: GERENTE }));
    expect(abertoParcial(s, energia.id)).toBe(32000);
    expect(falha(pagarConta(seed, { contaPagarId: energia.id, valorCents: 42000, contaId: "CX2", hoje: HOJE, usuarioId: GESTOR }))).toMatch(/Saldo insuficiente/);
    expect(falha(pagarConta(seed, { contaPagarId: energia.id, valorCents: 42000, contaId: "BCO1", hoje: HOJE, usuarioId: ATENDENTE }))).toMatch(/Sem permissão/);
  });
  it("atendente pode cadastrar a despesa (mas não pagar)", () => {
    expect(criarContaPagar(seed, { fornecedor: "Papelaria", categoria: "material", unidade: "Unidade Centro", descricao: "Resmas", vencimento: "2026-11-30", valorCents: 9000, recorrente: false, responsavelId: ATENDENTE }).ok).toBe(true);
  });
});
const abertoParcial = (s: State, id: string) => { const c = s.fin.contasPagar.find((x) => x.id === id)!; return c.valorCents - c.pagoCents; };

describe("Exemplo D — transferência entre contas", () => {
  it("não altera o saldo consolidado, só origem e destino", () => {
    const s = must(transferir(seed, { origemId: "BCO1", destinoId: "BCO2", valorCents: 200000, hoje: HOJE, usuarioId: GESTOR }));
    expect(saldoConsolidado(s)).toBe(saldoConsolidado(seed));
    expect(saldoConta(s, "BCO1")).toBe(saldoConta(seed, "BCO1") - 200000);
    expect(saldoConta(s, "BCO2")).toBe(saldoConta(seed, "BCO2") + 200000);
    const f = fluxoCaixa(s, { de: "2026-11-01", ate: HOJE, hoje: HOJE });
    const f0 = fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE });
    expect([f.entradas, f.saidas]).toEqual([f0.entradas, f0.saidas]);
  });
  it("valida permissão, saldo e contas", () => {
    expect(falha(transferir(seed, { origemId: "BCO1", destinoId: "BCO2", valorCents: 1, hoje: HOJE, usuarioId: ATENDENTE }))).toMatch(/Sem permissão/);
    expect(falha(transferir(seed, { origemId: "CX2", destinoId: "BCO2", valorCents: 1, hoje: HOJE, usuarioId: GESTOR }))).toMatch(/Saldo/);
    expect(falha(transferir(seed, { origemId: "BCO1", destinoId: "BCO1", valorCents: 1, hoje: HOJE, usuarioId: GESTOR }))).toMatch(/diferentes/);
  });
});

describe("estorno rastreável", () => {
  const mov = seed.fin.movimentos.find((m) => m.meio === "cartao")!;
  it("reverte sem apagar, exige justificativa e alçada, e não duplica", () => {
    expect(falha(estornar(seed, mov.id, "", GERENTE, HOJE))).toMatch(/Justificativa/);
    expect(falha(estornar(seed, mov.id, "erro", ATENDENTE, HOJE))).toMatch(/gerente/);
    const s = must(estornar(seed, mov.id, "Cartão recusado", GERENTE, HOJE));
    expect(s.fin.movimentos.find((m) => m.id === mov.id)).toBeTruthy();
    expect(s.fin.recebiveis.find((r) => r.id === mov.recebivelId)!.pagoCents).toBe(0);
    expect(saldoConta(s, "BCO1")).toBe(saldoConta(seed, "BCO1") - mov.valorCents);
    expect(falha(estornar(s, mov.id, "de novo", GERENTE, HOJE))).toMatch(/já estornado/);
    expect(fluxoCaixa(s, { de: "2026-11-01", ate: HOJE, hoje: HOJE }).entradas).toBe(fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE }).entradas - mov.valorCents);
  });
});

describe("renegociação", () => {
  const abertos = () => fin.recebiveis.filter((r) => r.vendaId === "V4" && abertoRecebivel(r) > 0).map((r) => r.id);
  const base = { entradaCents: 10000, entradaMeio: "dinheiro" as const, parcelas: 3, primeiroVencimento: "2026-12-15", meio: "promissoria" as const, acordoFormalizado: true, usuarioId: GERENTE, hoje: HOJE };
  it("exige acordo formalizado, entrada e alçada", () => {
    expect(falha(renegociar(seed, { recebiveisIds: abertos(), ...base, acordoFormalizado: false }))).toMatch(/Formalize/);
    expect(falha(renegociar(seed, { recebiveisIds: abertos(), ...base, entradaCents: 0 }))).toMatch(/entrada/);
    expect(falha(renegociar(seed, { recebiveisIds: abertos(), ...base, usuarioId: ATENDENTE }))).toMatch(/gerente/);
  });
  it("substitui as obrigações antigas sem cobrar em dobro nem apagar pagamentos já feitos", () => {
    const antesAberto = seed.fin.recebiveis.filter((r) => r.vendaId === "V4").reduce((a, r) => a + abertoRecebivel(r), 0);
    const pagoAntes = seed.fin.recebiveis.filter((r) => r.vendaId === "V4").reduce((a, r) => a + r.pagoCents, 0);
    const s = must(renegociar(seed, { recebiveisIds: abertos(), ...base }));
    const rs = s.fin.recebiveis.filter((r) => r.vendaId === "V4");
    expect(rs.reduce((a, r) => a + abertoRecebivel(r), 0)).toBe(antesAberto);        // mesmo saldo total, sem dobrar
    expect(rs.reduce((a, r) => a + r.pagoCents, 0)).toBe(pagoAntes);                  // pagamentos preservados
    expect(rs.filter((r) => r.substituidoPor)).toHaveLength(2);
    expect(rs.filter((r) => r.descricao.startsWith("Renegociação") || r.descricao.startsWith("Entrada da")).length).toBe(4);
  });
  it("levanta o bloqueio por atraso, pois o débito antigo deixa de existir", () => {
    expect(podeAgendar(seed, "A12", HOJE).ok).toBe(false);
    expect(podeAgendar(must(renegociar(seed, { recebiveisIds: abertos(), ...base })), "A12", HOJE).ok).toBe(true);
  });
});

describe("créditos e bloqueios", () => {
  const pix = seed.fin.movimentos.find((m) => m.recebivelId === rec("V1", "Entrada").id)!;
  const pago = must(confirmarMovimento(seed, pix.id, GESTOR));
  const linha = (s: State, a: string, sv: string) => carteira(s, a).find((l) => l.servico === sv)!;
  it("nada é liberado enquanto o Pix não é confirmado", () => {
    expect(percentualPago(seed, "V1")).toBe(0);
    expect(carteira(seed, "A10").every((l) => l.disponivel === 0)).toBe(true);
    expect(linha(seed, "A10", "aula_pratica").contratado).toBe(20);
  });
  it("liberação proporcional (aulas), por marco (teórico) e só com quitação (prático)", () => {
    expect(linha(pago, "A10", "aula_pratica").liberado).toBe(6);   // 32% de 20
    expect(linha(pago, "A10", "exame_teorico").liberado).toBe(1);   // marco de 30%
    expect(linha(pago, "A10", "exame_pratico").liberado).toBe(0);
    expect(linha(pago, "A10", "exame_pratico").bloqueado).toBe(1);
    expect(linha(seed, "A11", "exame_pratico").liberado).toBe(2);   // V2 quitada
  });
  it("simula quais serviços serão liberados antes do pagamento", () => {
    const sim = simularLiberacao(pago, "V1", 210000);
    expect(sim.find((x) => x.servico === "exame_pratico")).toMatchObject({ agora: 0, depois: 1 });
    expect(sim.find((x) => x.servico === "aula_pratica")!.depois).toBe(20);
  });
  it("consome aulas liberadas; exame só com marcação oficial; não passa do liberado", () => {
    const s = must(consumirCredito(pago, { alunoId: "A10", servico: "aula_pratica", qtd: 3, hoje: HOJE }));
    expect(linha(s, "A10", "aula_pratica")).toMatchObject({ utilizado: 3, disponivel: 3 });
    expect(falha(consumirCredito(pago, { alunoId: "A10", servico: "exame_teorico", qtd: 1, hoje: HOJE }))).toMatch(/marcação oficial/);
    expect(consumirCredito(pago, { alunoId: "A10", servico: "exame_teorico", qtd: 1, hoje: HOJE, marcacaoOficial: true }).ok).toBe(true);
    expect(falha(consumirCredito(pago, { alunoId: "A10", servico: "aula_pratica", qtd: 7, hoje: HOJE }))).toMatch(/insuficientes/);
  });
  it("atraso além da tolerância bloqueia novos agendamentos", () => {
    expect(podeAgendar(seed, "A12", "2026-11-08").ok).toBe(true);   // dentro da tolerância
    expect(podeAgendar(seed, "A12", HOJE).ok).toBe(false);
    const tarde = must(consumirCredito(pago, { alunoId: "A10", servico: "aula_pratica", qtd: 1, hoje: HOJE }));
    expect(falha(consumirCredito(tarde, { alunoId: "A10", servico: "aula_pratica", qtd: 1, hoje: "2027-03-01" }))).toMatch(/atraso/);
  });
  it("estorno de crédito exige alçada e justificativa", () => {
    const usado = must(consumirCredito(pago, { alunoId: "A10", servico: "aula_pratica", qtd: 2, hoje: HOJE }));
    expect(falha(estornarCredito(usado, { alunoId: "A10", vendaId: "V1", servico: "aula_pratica", qtd: 1, justificativa: "x", aprovadorId: ATENDENTE }))).toMatch(/gerente/);
    const s = must(estornarCredito(usado, { alunoId: "A10", vendaId: "V1", servico: "aula_pratica", qtd: 1, justificativa: "Aula cancelada pela escola", aprovadorId: GERENTE }));
    expect(linha(s, "A10", "aula_pratica")).toMatchObject({ utilizado: 1, estornado: 1 });
  });
});

describe("contratos e ZapSign (simulado)", () => {
  const ct = (m: string) => seed.fin.contratos.find((c) => c.matriculaId === m)!;
  it("prazo inicial de 12 meses e status de assinatura", () => {
    expect(ct("M1")).toMatchObject({ inicio: "2026-11-12", fim: "2027-11-12", assinatura: "assinado" });
    expect(ct("M2").assinatura).toBe("enviado");
    expect(ct("M2").zapsign?.link).toMatch(/^simulado:/); // nada real foi chamado
    expect(falha(enviarParaAssinatura(seed, ct("M1").id))).toMatch(/já foi enviado/);
    expect(registrarAssinatura(seed, ct("M2").id).ok).toBe(true);
  });
  it("contrato vencido bloqueia novos usos; prorrogação libera sem criar créditos", () => {
    const tarde = "2027-11-06";
    expect(podeAgendar(seed, "A11", tarde).ok).toBe(false);
    const antes = JSON.stringify(carteira(seed, "A11"));
    const s = must(prorrogar(seed, { contratoId: ct("M2").id, meses: 3, tipo: "gratuita", valorCents: 0, aprovadorId: GERENTE, hoje: tarde }));
    expect(podeAgendar(s, "A11", tarde).ok).toBe(true);
    expect(JSON.stringify(carteira(s, "A11"))).toBe(antes); // nenhum crédito novo
    expect(s.fin.contratos.find((c) => c.id === ct("M2").id)!.prorrogacoes).toHaveLength(1);
  });
  it("prorrogação paga gera recebível; gratuita não pode ter valor; exige alçada", () => {
    const s = must(prorrogar(seed, { contratoId: ct("M1").id, meses: 2, tipo: "paga", valorCents: 15000, aprovadorId: GESTOR, hoje: HOJE }));
    expect(s.fin.recebiveis.some((r) => r.descricao.startsWith("Prorrogação") && r.valorCents === 15000)).toBe(true);
    expect(falha(prorrogar(seed, { contratoId: ct("M1").id, meses: 2, tipo: "gratuita", valorCents: 100, aprovadorId: GESTOR, hoje: HOJE }))).toMatch(/gratuita/);
    expect(falha(prorrogar(seed, { contratoId: ct("M1").id, meses: 2, tipo: "paga", valorCents: 100, aprovadorId: ATENDENTE, hoje: HOJE }))).toMatch(/gerente/);
  });
});

describe("venda nova gera o financeiro completo", () => {
  const aluno = { nome: "Nova Aluna", cpf: "168.995.350-09", telefone: "(11) 91111-2222", unidade: "Unidade Centro" };
  it("recebíveis somam o total, repasse das taxas, créditos e contrato", () => {
    const s = must(registrarVenda(seed, {
      tipo: "matricula_completa", aluno, itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], descontoCents: 0, negociadorId: ATENDENTE, participantesIds: [],
      operadorId: ATENDENTE, caixaId: ATENDENTE, categoria: "B", tipoProcesso: "Primeira habilitação", hoje: HOJE, unidade: "Unidade Centro",
      pagamento: { entradaCents: 50000, entradaForma: "pix", parcelas: 7, restanteForma: "boleto" },
    }));
    const v = s.vendas.at(-1)!;
    const rs = s.fin.recebiveis.filter((r) => r.vendaId === v.id);
    expect(rs.reduce((a, r) => a + r.valorCents, 0)).toBe(310000);
    expect(rs).toHaveLength(8);
    expect(s.fin.repasses.find((p) => p.vendaId === v.id)).toMatchObject({ valorCents: 30000, pago: false });
    expect(s.fin.creditos.filter((c) => c.vendaId === v.id).map((c) => c.servico).sort()).toEqual(["aula_pratica", "exame_pratico", "exame_teorico"]);
    expect(s.fin.contratos.some((c) => c.matriculaId === v.matriculaId)).toBe(true);
    expect(carteira(s, v.alunoId).every((l) => l.disponivel === 0)).toBe(true); // nada recebido ainda
  });
});

describe("fluxo de caixa e projeção", () => {
  it("saldo final = inicial + entradas − saídas − repasses (consolidado)", () => {
    let s = must(pagarConta(seed, { contaPagarId: seed.fin.contasPagar[1].id, valorCents: 250000, contaId: "BCO1", hoje: HOJE, usuarioId: GESTOR }));
    s = must(pagarRepasse(s, { repasseId: s.fin.repasses.find((p) => p.vendaId === "V2")!.id, contaId: "BCO2", hoje: HOJE, usuarioId: GESTOR }));
    s = must(transferir(s, { origemId: "BCO1", destinoId: "COFRE", valorCents: 100000, hoje: HOJE, usuarioId: GESTOR }));
    const f = fluxoCaixa(s, { de: "2026-01-01", ate: HOJE, hoje: HOJE });
    expect(f.saldoInicial + f.entradas - f.saidas - f.repassesPagos).toBe(f.saldoFinal);
    expect(f.saldoFinal).toBe(saldoConsolidado(s));
  });
  it("projeção = saldo atual + a receber − a pagar − repasses; vencidos separados do caixa", () => {
    const f = fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE });
    for (const p of f.projecao) expect(p.projetado).toBe(p.saldoAtual + p.entradasPrevistas - p.saidasPrevistas - p.repasses);
    expect(f.recebiveisVencidos).toBeGreaterThan(0);
    expect(f.pendentesConfirmacao).toBe(100000);
    expect(f.projecao[2].entradasPrevistas).toBeGreaterThanOrEqual(f.projecao[0].entradasPrevistas);
  });
  it("filtra por unidade", () => {
    expect(fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE, unidade: "Unidade Centro" }).contasAPagar).toBe(250000 + 42000);
    expect(fluxoCaixa(seed, { de: "2026-11-01", ate: HOJE, hoje: HOJE, unidade: "Unidade Norte" }).contasAPagar).toBe(18000);
  });
});
