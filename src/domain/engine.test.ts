import { describe, expect, it } from "vitest";
import {
  alterarAutoria, aprovarOrcamento, calcularOrcamento, converterOrcamento, criarOrcamento, marcarEnviado,
  registrarVenda, relatorioComercial, revisarOrcamento, addLead,
} from "./engine";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const aluno = { nome: "Novo Aluno", cpf: "123.456.789-09", telefone: "(11) 90000-9999", unidade: "Unidade Centro" };
const base = { tipo: "matricula_completa" as const, aluno, itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], descontoCents: 0, participantesIds: [], operadorId: "F3", caixaId: "F3", categoria: "B", tipoProcesso: "Primeira habilitação", hoje: HOJE, unidade: "Unidade Centro" };

describe("cálculo em centavos", () => {
  it("parcelas somam exatamente o restante (sem perder centavos)", () => {
    const c = calcularOrcamento(seed, [{ itemId: "P1", qtd: 1 }], 0, 10000, 7, "atendente");
    expect(c.valoresParcelas.reduce((a, b) => a + b, 0)).toBe(c.restante);
    expect(Number.isInteger(c.valoresParcelas[0])).toBe(true);
  });
  it("desconto não incide sobre taxas oficiais", () => {
    const c = calcularOrcamento(seed, [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], 999999999, 0, 1, "gestor");
    expect(c.taxas).toBe(30000);
    expect(c.desconto).toBe(280000);
  });
});

describe("descontos e alçada", () => {
  it("atendente com desconto acima da alçada exige aprovação", () => {
    const r = criarOrcamento(seed, { leadId: "L3", responsavelId: "F3", itens: [{ itemId: "P1", qtd: 1 }], descontoCents: 50000, entradaCents: 0, parcelas: 1, validade: "2026-12-01", hoje: HOJE });
    expect(r.ok).toBe(false);
  });
  it("aprovação por gerente é registrada na versão", () => {
    const s = must(criarOrcamento(seed, { leadId: "L3", responsavelId: "F3", itens: [{ itemId: "P1", qtd: 1 }], descontoCents: 20000, entradaCents: 0, parcelas: 1, validade: "2026-12-01", hoje: HOJE, aprovadorId: "F2", justificativa: "Fidelização" }));
    expect(s.orcamentos.at(-1)!.versoes[0].aprovacaoDesconto?.porId).toBe("F2");
  });
  it("revisão preserva versões anteriores", () => {
    const s = must(revisarOrcamento(seed, "O1", { leadId: "L1", responsavelId: "F3", itens: [{ itemId: "P1", qtd: 1 }], descontoCents: 0, entradaCents: 0, parcelas: 3, validade: "2026-12-20", hoje: HOJE }));
    expect(s.orcamentos[0].versoes).toHaveLength(2);
    expect(s.orcamentos[0].versoes[0].parcelas).toBe(6);
  });
});

describe("duplicidade de matrícula", () => {
  it("bloqueia segunda matrícula ativa na mesma categoria/processo", () => {
    const s1 = must(registrarVenda(seed, { ...base, negociadorId: "F3" }));
    const r2 = registrarVenda(s1, { ...base, negociadorId: "F3" });
    expect(r2.ok).toBe(false);
  });
  it("identidade do aluno é única (mesmo CPF não cria 2º aluno)", () => {
    const s1 = must(registrarVenda(seed, { ...base, negociadorId: "F3" }));
    const s2 = must(registrarVenda(s1, { ...base, categoria: "A", negociadorId: "F3" }));
    expect(s2.alunos.filter((a) => a.cpf === "12345678909")).toHaveLength(1);
    expect(s2.matriculas.filter((m) => m.alunoId === s2.alunos.at(-1)!.id)).toHaveLength(2);
  });
  it("venda rápida não cria matrícula completa", () => {
    const s = must(registrarVenda(seed, { ...base, tipo: "venda_rapida", itens: [{ itemId: "A2", qtd: 1 }], categoria: undefined, tipoProcesso: undefined, negociadorId: "F3" }));
    expect(s.matriculas.length).toBe(seed.matriculas.length);
  });
});

describe("conversão de orçamento", () => {
  const dados = { aluno, operadorId: "F3", caixaId: "F3", categoria: "B", tipoProcesso: "Primeira habilitação", hoje: HOJE, unidade: "Unidade Centro" };
  it("exige envio confirmado e aprovação; converte uma única vez", () => {
    expect(marcarEnviado(seed, "O1", false).ok).toBe(false);
    expect(converterOrcamento(seed, "O1", dados).ok).toBe(false); // ainda "enviado"
    const s = must(aprovarOrcamento(seed, "O1"));
    const s2 = must(converterOrcamento(s, "O1", dados));
    expect(s2.vendas.length).toBe(seed.vendas.length + 1);
    expect(converterOrcamento(s2, "O1", dados).ok).toBe(false); // sem duplicar
    expect(s2.vendas.length).toBe(seed.vendas.length + 1);
  });
  it("orçamento vencido não converte", () => {
    const s = must(aprovarOrcamento(seed, "O1"));
    expect(converterOrcamento(s, "O1", { ...dados, hoje: "2027-01-01" }).ok).toBe(false);
  });
});

describe("autoria e comissões", () => {
  it("instrutor vende, atendente recebe: venda do instrutor, recebimento da atendente", () => {
    const r = relatorioComercial(seed);
    const instr = r.find((x) => x.funcionarioId === "F4")!;
    expect(instr.valorAtribuidoCents).toBe(100000);
    expect(instr.recebimentosProcessadosCents).toBe(0);
    expect(r.find((x) => x.funcionarioId === "F3")!.recebimentosProcessadosCents).toBeGreaterThan(0);
  });
  it("gestor negocia, atendente conclui: venda do gestor; gerente participante sem duplicar valor", () => {
    const r = relatorioComercial(seed);
    expect(r.find((x) => x.funcionarioId === "F1")!.valorAtribuidoCents).toBe(360000);
    const ger = r.find((x) => x.funcionarioId === "F2")!;
    expect(ger.participacoes).toBe(1);
    expect(ger.valorAtribuidoCents).toBe(0);
    expect(r.reduce((a, x) => a + x.valorAtribuidoCents, 0)).toBe(seed.vendas.reduce((a, v) => a + v.comercialCents, 0));
  });
  it("taxas não entram no valor atribuído", () => {
    expect(relatorioComercial(seed).find((x) => x.funcionarioId === "F3")!.valorAtribuidoCents).toBe(280000);
  });
  it("funcionário inativo permanece nos relatórios", () => {
    const r = relatorioComercial(seed, { ativos: "inativos" });
    expect(r).toHaveLength(1);
    expect(r[0].valorAtribuidoCents).toBe(45000);
  });
  it("alterar autoria exige justificativa e aprovador; registra trilha", () => {
    expect(alterarAutoria(seed, "V1", "F1", "", "F2", HOJE).ok).toBe(false);
    expect(alterarAutoria(seed, "V1", "F1", "Gestor fechou", "F3", HOJE).ok).toBe(false); // atendente não aprova
    expect(alterarAutoria(seed, "V1", "F1", "Gestor fechou", "F6", HOJE).ok).toBe(false); // inativo/sem alçada
    const s = must(alterarAutoria(seed, "V1", "F1", "Gestor fechou por telefone", "F2", HOJE));
    const v = s.vendas.find((x) => x.id === "V1")!;
    expect(v.negociadorId).toBe("F1");
    expect(v.autoria).toHaveLength(1);
  });
});

describe("CRM", () => {
  it("bloqueia interessado ativo duplicado por WhatsApp", () => {
    expect(addLead(seed, { nome: "X", whatsapp: "11900000001", categoria: "B", unidade: "Unidade Centro", origem: "Teste", responsavelId: "F3", obs: "", hoje: HOJE }).ok).toBe(false);
  });
});

describe("ID permanente do aluno", () => {
  const novo = (cpf: string, nome: string) => ({ ...base, aluno: { ...aluno, cpf, nome }, negociadorId: "F3", tipo: "venda_rapida" as const, itens: [{ itemId: "A2", qtd: 1 }], categoria: undefined, tipoProcesso: undefined });
  it("é gerado pelo sistema, sequencial e único", () => {
    expect(new Set(seed.alunos.map((a) => a.codigo)).size).toBe(seed.alunos.length);
    const s1 = must(registrarVenda(seed, novo("168.995.350-09", "Aluno Quatro")));
    const s2 = must(registrarVenda(s1, novo("111.444.777-35", "Aluno Repetido")));
    const s3 = must(registrarVenda(s2, novo("390.533.447-05", "Aluno Existente")));
    expect(s1.alunos.at(-1)!.codigo).toBe("AL-000004");
    expect(s3.alunos.map((a) => a.codigo)).toEqual(["AL-000001", "AL-000002", "AL-000003", "AL-000004"]); // CPFs já existentes não geram novo ID
  });
  it("não muda quando o mesmo CPF é cadastrado de novo com outros dados", () => {
    const antes = seed.alunos.find((a) => a.cpf === "39053344705")!;
    const s = must(registrarVenda(seed, novo("390.533.447-05", "Nome Diferente")));
    const depois = s.alunos.find((a) => a.cpf === "39053344705")!;
    expect(depois.codigo).toBe(antes.codigo);
    expect(depois.id).toBe(antes.id);
    expect(depois.nome).toBe(antes.nome);
  });
  it("quem cadastra não consegue escolher o ID", () => {
    const forjado = novo("168.995.350-09", "Forjado");
    (forjado.aluno as Record<string, unknown>).codigo = "AL-999999";
    (forjado.aluno as Record<string, unknown>).id = "A10";
    const s = must(registrarVenda(seed, forjado));
    const a = s.alunos.at(-1)!;
    expect(a.codigo).toBe("AL-000004");
    expect(a.id).not.toBe("A10");
  });
});
