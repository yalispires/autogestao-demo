import { describe, expect, it } from "vitest";
import { aprovarOrcamento } from "./engine";
import { HOJE, seed } from "./seed";
import { addDays, toInput } from "../lib/money";
import { cpfValido, finalizarMatricula, novoRascunho, pagamentoDoRascunho, planoPagamento, rascunhoDeLead, rascunhoDeOrcamento, totais, validarPasso, type Rascunho } from "./wizard";
import type { State } from "./types";

/** Entrada de R$ 500 no Pix e o restante em 5 promissórias (o pagamento é sempre escolhido, nunca vem pronto). */
const comPagamento = (r: Rascunho): Rascunho => ({ ...r, temEntrada: "sim", entrada: "500,00", entradaForma: "pix", restante: [{ id: 1, forma: "promissoria", valor: toInput(totais(seed, r).total - 50000), parcelas: "5", venc: addDays(HOJE, 30) }] });
const completo = (): Rascunho => comPagamento({
  ...novoRascunho(), unidade: "Unidade Centro", nome: "Ana Teste", email: "ana@exemplo.test", nomeMae: "Maria Teste", naturalEstado: "SP", naturalCidade: "São Paulo", cpf: "168.995.350-09", nascimento: "2000-05-10", telefone: "(11) 91111-2222",
  cep: "01001-000", rua: "Rua A", numero: "10", bairro: "Centro", cidade: "São Paulo", uf: "SP",
  itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }],
});
const must = (s: State, r: Rascunho) => { const x = finalizarMatricula(s, r, HOJE); if (!x.ok) throw new Error(x.erro); return x.state; };

describe("roteiro de matrícula completa", () => {
  it("valida CPF pelos dígitos verificadores", () => {
    expect(cpfValido("111.444.777-35")).toBe(true);
    expect(cpfValido("111.444.777-36")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  it("cada passo bloqueia até estar completo", () => {
    const r = novoRascunho();
    expect(validarPasso(seed, "pessoa", r, HOJE).length).toBeGreaterThan(0);
    expect(validarPasso(seed, "endereco", r, HOJE).length).toBeGreaterThan(0);
    expect(validarPasso(seed, "pacote", r, HOJE).length).toBeGreaterThan(0);
    expect(validarPasso(seed, "revisao", completo(), HOJE)).toEqual([]);
  });
  it("matrícula completa exige pacote (só avulso não passa)", () => {
    expect(validarPasso(seed, "pacote", { ...completo(), itens: [{ itemId: "A2", qtd: 1 }] }, HOJE)).not.toEqual([]);
  });
  it("finaliza guardando endereço e condição de pagamento; marca o lead como convertido", () => {
    const s = must(seed, { ...completo(), leadId: "L3" });
    const a = s.alunos.at(-1)!;
    expect(a.endereco?.cep).toBe("01001000");
    const v = s.vendas.at(-1)!;
    expect(v.pagamento).toMatchObject({ entradaCents: 50000, parcelas: 5 });
    expect(s.leads.find((l) => l.id === "L3")!.etapa).toBe("convertido");
  });
  it("não permite finalizar duas vezes a mesma matrícula", () => {
    const s = must(seed, completo());
    expect(finalizarMatricula(s, completo(), HOJE).ok).toBe(false);
  });
  it("a partir do orçamento: pré-preenche e converte sem duplicar", () => {
    const r0 = rascunhoDeOrcamento(seed, "O1");
    expect(r0.nome).toBe("Bruno Mendes");
    expect(r0.itens).toHaveLength(2);
    const aprov = aprovarOrcamento(seed, "O1");
    if (!aprov.ok) throw new Error(aprov.erro);
    const r = comPagamento({ ...r0, cpf: "529.982.247-25", nascimento: "1999-01-01", email: "bruno@exemplo.test", nomeMae: "Mãe Teste", naturalEstado: "SP", naturalCidade: "São Paulo", cep: "01001-000", rua: "R", numero: "1", bairro: "B", cidade: "C", uf: "SP" });
    const s = must(aprov.state, { ...r, cpf: "168.995.350-09" });
    expect(s.orcamentos.find((o) => o.id === "O1")!.status).toBe("convertido");
    expect(finalizarMatricula(s, { ...r, cpf: "168.995.350-09" }, HOJE).ok).toBe(false);
    expect(s.vendas).toHaveLength(seed.vendas.length + 1);
  });
  it("aluno já cadastrado: reaproveita a identidade e completa só campos vazios", () => {
    const s = must(seed, { ...completo(), cpf: "390.533.447-05", nome: "Outro Nome" }); // CPF da Marta (A12)
    expect(s.alunos.filter((a) => a.cpf === "39053344705")).toHaveLength(1);
    const a = s.alunos.find((x) => x.cpf === "39053344705")!;
    expect(a.nome).toBe("Marta Freitas"); // não sobrescreve
    expect(a.endereco?.cep).toBe("01001000"); // completa o que faltava
  });
  it("prefill do CRM traz nome, telefone e categoria", () => {
    const r = rascunhoDeLead(seed, "L2");
    expect([r.nome, r.categoria]).toEqual(["Larissa Prado", "A"]);
  });
});

describe("campos obrigatórios da matrícula completa", () => {
  it("exige nome, CPF, nascimento, e-mail, mãe, nacionalidade, naturalidade e endereço; o pai é opcional", () => {
    const base = completo();
    const faltando = (patch: Partial<Rascunho>, passo: "pessoa" | "endereco") => validarPasso(seed, passo, { ...base, ...patch }, HOJE);
    expect(faltando({}, "pessoa")).toEqual([]);
    expect(faltando({ email: "" }, "pessoa")).toContain("Informe o e-mail.");
    expect(faltando({ nomeMae: "" }, "pessoa")).toContain("Informe o nome da mãe.");
    expect(faltando({ nacionalidade: "" }, "pessoa")).toContain("Informe a nacionalidade.");
    expect(faltando({ naturalEstado: "", naturalCidade: "" }, "pessoa")).toContain("Escolha o estado da naturalidade.");
    expect(faltando({ naturalCidade: "" }, "pessoa")).toContain("Escolha a cidade da naturalidade.");
    expect(faltando({ nomePai: "" }, "pessoa")).toEqual([]);
    expect(faltando({ nome: "", cpf: "", nascimento: "" }, "pessoa").length).toBeGreaterThanOrEqual(3);
    expect(faltando({ cep: "", rua: "", numero: "", bairro: "", cidade: "", uf: "" }, "endereco").length).toBeGreaterThanOrEqual(5);
  });
});

describe("pagamento da matrícula: aparece conforme a pessoa escolhe", () => {
  const base = (): Rascunho => ({ ...completo(), temEntrada: "", entrada: "", entradaForma: "", restante: [] });
  const erros = (r: Rascunho) => validarPasso(seed, "pagamento", r, HOJE);
  const total = () => totais(seed, base()).total;
  const linha = (id: number, forma: "dinheiro" | "pix" | "cartao" | "boleto" | "promissoria" | "", valorCents: number, parcelas = "1") => ({ id, forma, valor: toInput(valorCents), parcelas, venc: addDays(HOJE, 30) });

  it("nada vem preenchido: sem escolher, não há forma, entrada nem parcelas, e o passo pergunta primeiro da entrada", () => {
    const r = novoRascunho();
    expect(r).toMatchObject({ temEntrada: "", entrada: "", entradaForma: "", restante: [] });
    expect(erros(base())).toEqual(["Diga se haverá entrada."]);
  });
  it("com entrada: exige valor e forma; não deixa a entrada passar do total", () => {
    expect(erros({ ...base(), temEntrada: "sim" })).toEqual(expect.arrayContaining(["Informe o valor da entrada.", "Escolha como a entrada será paga."]));
    expect(erros({ ...base(), temEntrada: "sim", entrada: toInput(total() + 100), entradaForma: "pix" })).toContain("A entrada não pode ser maior que o total.");
  });
  it("só libera avançar quando a soma das partes zera o total; mostra quanto falta ou passou", () => {
    const sem = { ...base(), temEntrada: "nao" as const };
    expect(erros(sem)).toEqual([expect.stringMatching(/Falta distribuir/)]);
    const metade = Math.floor(total() / 2);
    expect(erros({ ...sem, restante: [linha(1, "pix", metade)] })).toEqual([expect.stringMatching(/Falta distribuir/)]);
    expect(erros({ ...sem, restante: [linha(1, "pix", metade), linha(2, "boleto", total() - metade, "3")] })).toEqual([]); // fechou
    expect(erros({ ...sem, restante: [linha(1, "pix", metade), linha(2, "boleto", total() - metade + 500, "3")] })).toEqual([expect.stringMatching(/passam do total em/)]);
  });
  it("cada parte precisa de forma, valor, parcelas de 1 a 36 e vencimento", () => {
    const sem = { ...base(), temEntrada: "nao" as const };
    expect(erros({ ...sem, restante: [linha(1, "", total())] })).toContain("Pagamento 1: escolha a forma de pagamento.");
    expect(erros({ ...sem, restante: [linha(1, "pix", total(), "40")] })).toContain("Pagamento 1: parcelas de 1 a 36.");
    expect(erros({ ...sem, restante: [{ ...linha(1, "pix", total()), venc: "" }] })).toContain("Pagamento 1: informe a data do vencimento.");
  });
  it("entrada que cobre tudo não pede mais nada", () => {
    expect(erros({ ...base(), temEntrada: "sim", entrada: toInput(total()), entradaForma: "dinheiro" })).toEqual([]);
  });
  it("conclui gerando as cobranças de cada parte, cada uma na sua forma e vencimento; o resumo antigo fica coerente", () => {
    const t = total();
    const r: Rascunho = { ...base(), temEntrada: "sim", entrada: "500,00", entradaForma: "pix", restante: [linha(1, "boleto", 100000, "2"), linha(2, "promissoria", t - 50000 - 100000, "3")] };
    expect(erros(r)).toEqual([]);
    const s = must(seed, r);
    const v = s.vendas.at(-1)!;
    const cobr = s.fin.recebiveis.filter((x) => x.vendaId === v.id);
    expect(cobr.reduce((a, x) => a + x.valorCents, 0)).toBe(t);
    expect(cobr.map((x) => [x.descricao, x.meio, x.valorCents])).toEqual([
      ["Entrada", "pix", 50000], ["Boleto 1/2", "boleto", 50000], ["Boleto 2/2", "boleto", 50000],
      ["Promissória 1/3", "promissoria", expect.any(Number)], ["Promissória 2/3", "promissoria", expect.any(Number)], ["Promissória 3/3", "promissoria", expect.any(Number)],
    ]);
    expect(cobr[2].vencimento).toBe(addDays(cobr[1].vencimento, 30));
    expect(v.pagamento).toMatchObject({ entradaCents: 50000, entradaForma: "pix", parcelas: 5, restanteForma: "boleto" });
    expect(v.pagamento!.linhas).toHaveLength(3);
    expect(pagamentoDoRascunho(r, HOJE, 50000).linhas![0]).toMatchObject({ entrada: true, forma: "pix", vencimento: HOJE });
  });
  it("não deixa concluir com o pagamento incompleto", () => {
    expect(finalizarMatricula(seed, { ...base(), temEntrada: "nao" }, HOJE)).toMatchObject({ ok: false });
    expect(planoPagamento(seed, { ...base(), temEntrada: "sim", entrada: "100,00", restante: [linha(1, "pix", 5000)] }).falta).toBe(total() - 10000 - 5000);
  });
  it("vindo de orçamento: só o valor da entrada e as parcelas previstas vêm; a forma de pagamento nunca", () => {
    const aprovado = seed.orcamentos.find((o) => o.status === "aprovado");
    if (!aprovado) return;
    const r = rascunhoDeOrcamento(seed, aprovado.id);
    expect(r.entradaForma).toBe("");
    expect(r.restante).toEqual([]);
    expect(r.temEntrada === "sim" || r.temEntrada === "nao").toBe(true);
    expect(r.parcelasOrcamento).toBeGreaterThanOrEqual(1);
  });
});
