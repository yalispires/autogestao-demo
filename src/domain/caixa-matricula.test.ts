import { describe, expect, it } from "vitest";
import { alunoDeTeste } from "./alunoTeste";
import { aguardandoPagamento, podeAgendarAula } from "./agenda";
import { confirmarMovimento } from "./finance";
import { PADRAO_INICIAL } from "./meiosPagamento";
import { definirNegociacao, type LinhaNegociacao } from "./negociacao";
import { HOJE } from "./relogio";
import { seed } from "./seed";
import type { Resultado, State } from "./types";
import { cpfValido, finalizarMatricula, novoRascunho, totais, type Rascunho } from "./wizard";
import { composicaoVazia, resolverComposicao } from "./composicao";

const must = (r: Resultado) => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const base: State = { ...seed, config: { ...seed.config, meiosPagamento: PADRAO_INICIAL } };
const caixa = base.fin.contas.find((c) => c.tipo === "caixa")!;
const banco = base.fin.contas.find((c) => c.tipo === "banco")!;

function rascunho(s: State): Rascunho {
  const r: Rascunho = { ...novoRascunho(), ...alunoDeTeste(s, 12345), unidade: "Unidade Centro" };
  const c = { ...composicaoVazia("pacote_inicial"), blocos: [{ id: 1, categoria: "B", cambio: "manual" as const, quantidade: 10, precoManualCents: 90000 }] };
  return { ...r, itens: resolverComposicao(s, c, { unidade: r.unidade, hoje: HOJE, usuarioId: "F1" }).itens, operadorId: "F1", negociadorId: "F1", caixaId: "F1" };
}
function matricular(s: State = base) {
  const r = finalizarMatricula(s, rascunho(s), HOJE, { pagarNoCaixa: true });
  const st = must(r);
  const venda = st.vendas.find((v) => v.id === (r as { id: string }).id)!;
  return { s: st, venda, total: venda.comercialCents + venda.taxasCents };
}
const pagar = (s: State, vendaId: string, linhas: LinhaNegociacao[]) => definirNegociacao(s, vendaId, { acrescimoCents: 0, descontoCents: 0, linhas, usuarioId: "F1", hoje: HOJE });
const matriculaDe = (s: State, vendaId: string) => s.matriculas.find((m) => m.vendaId === vendaId)!;
const agora = (forma: "dinheiro" | "cartao", valorCents: number): LinhaNegociacao => ({ forma, valorCents, vencimento: HOJE, baixar: true, contaId: forma === "dinheiro" ? caixa.id : banco.id, ...(forma === "cartao" ? { cartao: { modo: "debito" as const, parcelas: 1 } } : {}) });
const promissoria = (valorCents: number): LinhaNegociacao => ({ forma: "promissoria", valorCents, vencimento: "2026-12-15", parcelas: 2 });

describe("matrícula só fica ativa depois do pagamento", () => {
  it("nasce aguardando pagamento e não deixa marcar aula", () => {
    const { s, venda } = matricular();
    expect(matriculaDe(s, venda.id).status).toBe("aguardando_pagamento");
    expect(aguardandoPagamento(s, venda.alunoId)).toBe(true);
    expect(podeAgendarAula(s, venda.alunoId)).toMatchObject({ ok: false, motivo: expect.stringMatching(/aguardando pagamento/) });
  });
  it("entrada em dinheiro mais promissória: ativa na hora", () => {
    const { s, venda, total } = matricular();
    const p = must(pagar(s, venda.id, [agora("dinheiro", 20000), promissoria(total - 20000)]));
    expect(matriculaDe(p, venda.id).status).toBe("ativa");
  });
  it("entrada no cartão que aguarda baixa: só ativa quando a baixa sai", () => {
    const { s, venda, total } = matricular();
    const p = must(pagar(s, venda.id, [agora("dinheiro", 10000), agora("cartao", total - 10000)]));
    expect(matriculaDe(p, venda.id).status).toBe("aguardando_pagamento");
    const pendente = p.fin.movimentos.find((m) => !m.confirmado && !m.rejeitado && p.fin.recebiveis.some((r) => r.id === m.recebivelId && r.vendaId === venda.id))!;
    expect(matriculaDe(must(confirmarMovimento(p, pendente.id, "F1")), venda.id).status).toBe("ativa");
  });
  it("não deixa matricular de novo enquanto a primeira aguarda", () => {
    const { s } = matricular();
    expect(falha(finalizarMatricula(s, rascunho(base), HOJE, { pagarNoCaixa: true }))).toMatch(/matrícula ATIVA|matrícula ativa/);
  });
});

describe("promissória precisa de um pagamento agora", () => {
  it("tudo na promissória ou no boleto é recusado", () => {
    const { s, venda, total } = matricular();
    expect(falha(pagar(s, venda.id, [promissoria(total)]))).toMatch(/algum pagamento agora/);
    expect(falha(pagar(s, venda.id, [{ forma: "boleto", valorCents: total, vencimento: "2026-12-15", parcelas: 3 }]))).toMatch(/algum pagamento agora/);
  });
  it("com percentual mínimo definido pelo gestor, abaixo dele é recusado", () => {
    const regra = PADRAO_INICIAL.parcelamento["Primeira habilitação"];
    const exigente: State = { ...base, config: { ...base.config, meiosPagamento: { ...PADRAO_INICIAL, parcelamento: { ...PADRAO_INICIAL.parcelamento, "Primeira habilitação": { ...regra, entradaMinimaPct: 30 } } } } };
    const { s, venda, total } = matricular(exigente);
    const minimo = Math.ceil(total * 0.3);
    expect(falha(pagar(s, venda.id, [agora("dinheiro", minimo - 1), promissoria(total - minimo + 1)]))).toMatch(/30% do total/);
    expect(pagar(s, venda.id, [agora("dinheiro", minimo), promissoria(total - minimo)]).ok).toBe(true);
  });
  it("à vista não pede entrada mínima", () => {
    const { s, venda, total } = matricular();
    expect(pagar(s, venda.id, [agora("dinheiro", total)]).ok).toBe(true);
    expect(totais(base, rascunho(base)).total).toBe(total);
  });
});

describe("aluno de teste", () => {
  it("tem CPF válido que ninguém usa", () => {
    for (let n = 0; n < 200; n++) {
      const t = alunoDeTeste(base, n * 99991);
      expect(cpfValido(t.cpf)).toBe(true);
      expect(base.alunos.some((a) => a.cpf === t.cpf.replace(/\D/g, ""))).toBe(false);
      expect(t.nascimento).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
