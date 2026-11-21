import { describe, expect, it } from "vitest";
import { aprovarOrcamento } from "./engine";
import { HOJE, seed } from "./seed";
import { cpfValido, finalizarMatricula, novoRascunho, rascunhoDeLead, rascunhoDeOrcamento, validarPasso, type Rascunho } from "./wizard";
import type { State } from "./types";

const completo = (): Rascunho => ({
  ...novoRascunho(), unidade: "Unidade Centro", nome: "Ana Teste", email: "ana@exemplo.test", nomeMae: "Maria Teste", naturalEstado: "SP", naturalCidade: "São Paulo", cpf: "168.995.350-09", nascimento: "2000-05-10", telefone: "(11) 91111-2222",
  cep: "01001-000", rua: "Rua A", numero: "10", bairro: "Centro", cidade: "São Paulo", uf: "SP",
  itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], entrada: "500,00", parcelas: "5",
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
    const r = { ...r0, cpf: "529.982.247-25", nascimento: "1999-01-01", email: "bruno@exemplo.test", nomeMae: "Mãe Teste", naturalEstado: "SP", naturalCidade: "São Paulo", cep: "01001-000", rua: "R", numero: "1", bairro: "B", cidade: "C", uf: "SP" };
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
