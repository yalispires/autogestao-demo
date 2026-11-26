import { describe, expect, it } from "vitest";
import { ativarItem, itensAtivos, resumoInclui, salvarItem } from "./catalogo";
import { registrarVenda } from "./engine";
import { abertoRecebivel, carteira, definirPagamento } from "./finance";
import { seedInicial } from "./seed-inicial";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const HOJE = "2026-11-15";

describe("cadastro de pacotes, itens e taxas", () => {
  it("cria pacote com o que inclui, edita e desativa", () => {
    let s = must(salvarItem(seedInicial, { grupo: "pacote", nome: "Pacote inicial B 10 aulas", precoCents: 150000, categoria: "B", creditos: [{ servico: "aula_pratica", qtd: 10, categoria: "B" }, { servico: "exame_teorico", qtd: 1 }], usuarioId: "F2" }));
    const it = s.catalogo.at(-1)!;
    expect(it.grupo).toBe("pacote"); expect(it.tipoVenda).toBe("matricula_completa");
    expect(resumoInclui(it)).toBe("10 aulas de Carro (B) · 1 exame teórico");
    s = must(salvarItem(s, { id: it.id, grupo: "pacote", nome: "Pacote B 12 aulas", precoCents: 170000, categoria: "B", creditos: [{ servico: "aula_pratica", qtd: 12, categoria: "B" }], usuarioId: "F2" }));
    expect(s.catalogo.find((c) => c.id === it.id)).toMatchObject({ nome: "Pacote B 12 aulas", precoCents: 170000 });
    s = must(ativarItem(s, it.id, false, "F2"));
    expect(itensAtivos(s, "pacote").some((c) => c.id === it.id)).toBe(false);
  });
  it("valida: só gerência, nome, valor, pacote precisa incluir algo, aulas precisam de categoria", () => {
    const base = { grupo: "pacote" as const, nome: "Pacote X", precoCents: 1000, usuarioId: "F2" };
    expect(falha(salvarItem(seedInicial, { ...base, creditos: [{ servico: "exame_teorico", qtd: 1 }], usuarioId: "F3" }))).toMatch(/gerente\/gestor/);
    expect(falha(salvarItem(seedInicial, { ...base, nome: "ab" }))).toMatch(/nome/);
    expect(falha(salvarItem(seedInicial, base))).toMatch(/ao menos um serviço/);
    expect(falha(salvarItem(seedInicial, { ...base, creditos: [{ servico: "aula_pratica", qtd: 5 }] }))).toMatch(/categoria/);
    expect(falha(salvarItem(seedInicial, { grupo: "taxa", nome: "Taxa Y", precoCents: 0, usuarioId: "F2" }))).toMatch(/valor/);
  });
  it("taxa e avulso sem duplicar nome", () => {
    const s = must(salvarItem(seedInicial, { grupo: "taxa", nome: "Taxa nova", precoCents: 5000, naMatricula: true, usuarioId: "F1" }));
    expect(s.catalogo.at(-1)).toMatchObject({ grupo: "taxa", tipoVenda: "matricula_completa" });
    expect(falha(salvarItem(s, { grupo: "taxa", nome: "taxa nova", precoCents: 5000, usuarioId: "F1" }))).toMatch(/Já existe/);
  });
});

describe("compra com pagamento definido depois (Caixa do aluno)", () => {
  it("gera créditos já, cobranças só depois de definir o pagamento", () => {
    const aluno = seedInicial.alunos[0];
    let s = must(registrarVenda(seedInicial, { tipo: "venda_rapida", aluno: { nome: aluno.nome, cpf: aluno.cpf, telefone: aluno.telefone, unidade: aluno.unidade }, itens: [{ itemId: "A4", qtd: 3 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: aluno.unidade, aguardarPagamento: true }));
    const v = s.vendas.at(-1)!;
    expect(v.pagamentoPendente).toBe(true);
    expect(s.fin.recebiveis.filter((r) => r.vendaId === v.id)).toHaveLength(0);
    expect(carteira(s, aluno.id).some((l) => l.vendaId === v.id && l.contratado === 3)).toBe(true);
    expect(falha(definirPagamento(s, v.id, { entradaCents: 99999999, entradaForma: "pix", parcelas: 1, restanteForma: "pix" }))).toMatch(/maior que o total/);
    s = must(definirPagamento(s, v.id, { entradaCents: 9000, entradaForma: "pix", parcelas: 3, restanteForma: "boleto" }));
    const recs = s.fin.recebiveis.filter((r) => r.vendaId === v.id);
    expect(recs.map((r) => r.descricao)).toEqual(["Entrada", "Parcela 1/3", "Parcela 2/3", "Parcela 3/3"]);
    expect(recs.reduce((a, r) => a + abertoRecebivel(r), 0)).toBe(27000);
    expect(s.vendas.at(-1)!.pagamentoPendente).toBe(false);
    expect(falha(definirPagamento(s, v.id, { entradaCents: 0, entradaForma: "pix", parcelas: 1, restanteForma: "pix" }))).toMatch(/já foi definido/);
    expect(s.fin.creditos.filter((c) => c.vendaId === v.id)).toHaveLength(1); // créditos não duplicam
  });
});

describe("pagamento à vista e promissória com baixa no caixa", () => {
  const compra = () => {
    const al = seedInicial.alunos[1];
    const s = must(registrarVenda(seedInicial, { tipo: "venda_rapida", aluno: { nome: al.nome, cpf: al.cpf, telefone: al.telefone, unidade: al.unidade }, itens: [{ itemId: "A1", qtd: 1 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: al.unidade, aguardarPagamento: true }));
    return { s, v: s.vendas.at(-1)! };
  };
  it("à vista em dinheiro com baixa: quita e entra confirmado no caixa", async () => {
    const { definirPagamentoComBaixa } = await import("./finance");
    const { s, v } = compra();
    const r = must(definirPagamentoComBaixa(s, v.id, { entradaCents: 45000, entradaForma: "dinheiro", parcelas: 1, restanteForma: "dinheiro" }, { contaId: "CX1", usuarioId: "F3", hoje: HOJE }));
    const recs = r.fin.recebiveis.filter((x) => x.vendaId === v.id);
    expect(recs).toHaveLength(1);
    expect(recs[0].pagoCents).toBe(45000);
    expect(abertoRecebivel(recs[0])).toBe(0);
  });
  it("à vista no Pix com baixa: registra e fica aguardando confirmação (regra existente)", async () => {
    const { definirPagamentoComBaixa } = await import("./finance");
    const { s, v } = compra();
    const r = must(definirPagamentoComBaixa(s, v.id, { entradaCents: 45000, entradaForma: "pix", parcelas: 1, restanteForma: "pix" }, { contaId: "BCO1", usuarioId: "F3", hoje: HOJE }));
    const mov = r.fin.movimentos.at(-1)!;
    expect(mov.confirmado).toBe(false);
    expect(r.fin.recebiveis.find((x) => x.vendaId === v.id)!.pagoCents).toBe(0);
  });
  it("promissória com entrada: dá baixa só da entrada e gera as parcelas", async () => {
    const { definirPagamentoComBaixa } = await import("./finance");
    const { s, v } = compra();
    const r = must(definirPagamentoComBaixa(s, v.id, { entradaCents: 15000, entradaForma: "dinheiro", parcelas: 3, restanteForma: "promissoria" }, { contaId: "CX1", usuarioId: "F3", hoje: HOJE }));
    const recs = r.fin.recebiveis.filter((x) => x.vendaId === v.id);
    expect(recs.map((x) => x.descricao)).toEqual(["Entrada", "Parcela 1/3", "Parcela 2/3", "Parcela 3/3"]);
    expect(recs[0].pagoCents).toBe(15000);
    expect(recs.slice(1).every((x) => x.meio === "promissoria" && x.pagoCents === 0)).toBe(true);
    expect(recs.slice(1).reduce((a, x) => a + x.valorCents, 0)).toBe(30000);
  });
  it("promissória sem entrada: só parcelas, nada para dar baixa", async () => {
    const { definirPagamentoComBaixa } = await import("./finance");
    const { s, v } = compra();
    const r = must(definirPagamentoComBaixa(s, v.id, { entradaCents: 0, entradaForma: "dinheiro", parcelas: 2, restanteForma: "promissoria" }, { contaId: "CX1", usuarioId: "F3", hoje: HOJE }));
    expect(r.fin.recebiveis.filter((x) => x.vendaId === v.id).map((x) => x.descricao)).toEqual(["Parcela 1/2", "Parcela 2/2"]);
  });
});

describe("orçamento direto (pessoa + orçamento num passo, conectado ao CRM)", () => {
  const pessoa = { nome: "Fulano de Tal", cpf: "123.456.781-43", whatsapp: "(38) 99111-2233", categoria: "B", unidade: "Unidade João Pinheiro", origem: "Fachada", obs: "Quer aulas à noite" };
  const dados = { responsavelId: "F3", itens: [{ itemId: "P1", qtd: 1 }], descontoCents: 0, entradaCents: 0, parcelas: 1, validade: "2026-12-15", hoje: HOJE };
  it("cria o interessado no CRM e o orçamento, guardando CPF, e-mail e observação", async () => {
    const { criarOrcamentoDireto } = await import("./orcamento");
    const s = must(criarOrcamentoDireto(seedInicial, { ...pessoa, email: "fulano@email.com" }, dados));
    const lead = s.leads.at(-1)!;
    expect(lead).toMatchObject({ nome: "Fulano de Tal", cpf: "12345678143", email: "fulano@email.com", etapa: "orcamento" });
    expect(lead.historico.some((h) => h.texto.includes("Quer aulas à noite"))).toBe(true);
    expect(s.orcamentos.at(-1)!.leadId).toBe(lead.id);
  });
  it("reaproveita o interessado com o mesmo WhatsApp (não duplica no CRM)", async () => {
    const { criarOrcamentoDireto } = await import("./orcamento");
    const a = must(criarOrcamentoDireto(seedInicial, pessoa, dados));
    const b = must(criarOrcamentoDireto(a, { ...pessoa, obs: "Voltou a ligar" }, dados));
    expect(b.leads).toHaveLength(a.leads.length);
    expect(b.orcamentos).toHaveLength(2);
  });
  it("valida CPF, WhatsApp, validade e itens", async () => {
    const { criarOrcamentoDireto } = await import("./orcamento");
    expect(falha(criarOrcamentoDireto(seedInicial, { ...pessoa, cpf: "111.111.111-11" }, dados))).toMatch(/CPF/);
    expect(falha(criarOrcamentoDireto(seedInicial, { ...pessoa, whatsapp: "123" }, dados))).toMatch(/WhatsApp/);
    expect(falha(criarOrcamentoDireto(seedInicial, pessoa, { ...dados, validade: "2020-01-01" }))).toMatch(/validade/);
    expect(falha(criarOrcamentoDireto(seedInicial, pessoa, { ...dados, itens: [] }))).toMatch(/ao menos um item/);
  });
});

describe("negociação do Caixa do aluno: pagamento misto", () => {
  const compra = () => {
    const al = seedInicial.alunos[2];
    const s = must(registrarVenda(seedInicial, { tipo: "venda_rapida", aluno: { nome: al.nome, cpf: al.cpf, telefone: al.telefone, unidade: al.unidade }, itens: [{ itemId: "A1", qtd: 1 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: al.unidade, aguardarPagamento: true }));
    return { s, v: s.vendas.at(-1)! };
  };
  it("dinheiro + cartão + Pix fechando o total, com baixa das linhas à vista", async () => {
    const { definirNegociacao } = await import("./negociacao");
    const { s, v } = compra(); // R$ 450,00
    const r = must(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas: [
      { valorCents: 5000, forma: "dinheiro", vencimento: HOJE, baixar: true }, { valorCents: 9000, forma: "cartao", vencimento: HOJE, baixar: true }, { valorCents: 31000, forma: "pix", vencimento: HOJE, baixar: false },
    ] }));
    const recs = r.fin.recebiveis.filter((x) => x.vendaId === v.id);
    expect(recs.map((x) => x.descricao)).toEqual(["À vista 1 — Dinheiro", "À vista 2 — Cartão", "À vista 3 — Pix"]);
    expect(recs[0].pagoCents).toBe(5000);          // dinheiro entra confirmado
    expect(recs[1].pagoCents).toBe(0);             // cartão aguarda confirmação
    expect(r.fin.movimentos.filter((m) => m.recebivelId === recs[1].id)).toHaveLength(1);
    expect(r.fin.movimentos.filter((m) => m.recebivelId === recs[2].id)).toHaveLength(0); // Pix sem baixa
    expect(r.vendas.at(-1)!.pagamentoPendente).toBe(false);
  });
  it("só fecha se a soma bate com o total; acréscimo e desconto entram na conta", async () => {
    const { definirNegociacao } = await import("./negociacao");
    const { s, v } = compra();
    const um = (valorCents: number) => [{ valorCents, forma: "dinheiro" as const, vencimento: HOJE }];
    expect(falha(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas: um(40000) }))).toMatch(/falta distribuir/);
    expect(falha(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas: um(50000) }))).toMatch(/passam/);
    const ok = must(definirNegociacao(s, v.id, { acrescimoCents: 1000, descontoCents: 2000, usuarioId: "F3", hoje: HOJE, linhas: um(44000) }));
    expect(ok.vendas.at(-1)!.comercialCents).toBe(44000);
  });
  it("desconto acima da alçada do atendente é recusado; gerente pode", async () => {
    const { definirNegociacao } = await import("./negociacao");
    const { s, v } = compra();
    const l = [{ valorCents: 39000, forma: "dinheiro" as const, vencimento: HOJE }];
    expect(falha(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 6000, usuarioId: "F3", hoje: HOJE, linhas: l }))).toMatch(/alçada/);
    expect(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 6000, usuarioId: "F2", hoje: HOJE, linhas: l }).ok).toBe(true);
  });
  it("promissória com entrada: entrada à vista + parcelas de 30 em 30 dias", async () => {
    const { definirNegociacao, previaNegociacao } = await import("./negociacao");
    const { s, v } = compra();
    const linhas = [{ valorCents: 15000, forma: "dinheiro" as const, vencimento: HOJE, baixar: true }, { valorCents: 30000, forma: "promissoria" as const, vencimento: "2026-12-15", parcelas: 3 }];
    expect(previaNegociacao(linhas).map((p) => [p.descricao, p.vencimento, p.valorCents])).toEqual([["Entrada — Dinheiro", HOJE, 15000], ["Promissória 1/3", "2026-12-15", 10000], ["Promissória 2/3", "2027-01-14", 10000], ["Promissória 3/3", "2027-02-13", 10000]]);
    const r = must(definirNegociacao(s, v.id, { acrescimoCents: 0, descontoCents: 0, usuarioId: "F3", hoje: HOJE, linhas }));
    expect(r.fin.recebiveis.filter((x) => x.vendaId === v.id)).toHaveLength(4);
    expect(r.fin.recebiveis.find((x) => x.descricao === "Entrada — Dinheiro")!.pagoCents).toBe(15000);
  });
});

describe("itens contratados: remover/devolver crédito e entrega de material", () => {
  it("remove só o que não foi usado, exige gerência e motivo, e permite devolver", async () => {
    const { removerCredito, devolverCredito } = await import("./contratados");
    const c0 = seedInicial.fin.creditos.find((c) => c.servico === "aula_pratica")!;
    const base = { vendaId: c0.vendaId, servico: c0.servico, categoria: c0.categoria, cambio: c0.cambio, hoje: HOJE };
    expect(falha(removerCredito(seedInicial, { ...base, qtd: 2, motivo: "Aluno desistiu", usuarioId: "F3" }))).toMatch(/gerente\/gestor/);
    expect(falha(removerCredito(seedInicial, { ...base, qtd: 2, motivo: "x", usuarioId: "F2" }))).toMatch(/motivo/);
    expect(falha(removerCredito(seedInicial, { ...base, qtd: 999, motivo: "Aluno desistiu", usuarioId: "F2" }))).toMatch(/Só dá para remover/);
    let s = must(removerCredito(seedInicial, { ...base, qtd: 2, motivo: "Aluno desistiu", usuarioId: "F2" }));
    expect(s.fin.creditos.find((c) => c.vendaId === c0.vendaId && c.servico === "aula_pratica" && c.categoria === c0.categoria)!.contratado).toBe(c0.contratado - 2);
    const rid = s.fin.creditosRemovidos![0].id;
    s = must(devolverCredito(s, rid, "F2"));
    expect(s.fin.creditos.find((c) => c.vendaId === c0.vendaId && c.servico === "aula_pratica" && c.categoria === c0.categoria)!.contratado).toBe(c0.contratado);
    expect(falha(devolverCredito(s, rid, "F2"))).toMatch(/já foi devolvido/);
  });
  it("registra a entrega de material com quem entregou e quando", async () => {
    const { registrarEntrega } = await import("./contratados");
    const s0 = must(salvarItem(seedInicial, { grupo: "avulso", nome: "Apostila de 1ª habilitação", precoCents: 5000, material: true, usuarioId: "F2" }));
    const it = s0.catalogo.at(-1)!;
    expect(it.material).toBe(true);
    const al = s0.alunos[0];
    const s1 = must(registrarVenda(s0, { tipo: "venda_rapida", aluno: { nome: al.nome, cpf: al.cpf, telefone: al.telefone, unidade: al.unidade }, itens: [{ itemId: it.id, qtd: 1 }], descontoCents: 0, negociadorId: "F3", participantesIds: [], operadorId: "F3", caixaId: "F3", hoje: HOJE, unidade: al.unidade, aguardarPagamento: true }));
    const v = s1.vendas.at(-1)!;
    const s2 = must(registrarEntrega(s1, { vendaId: v.id, itemId: it.id, entregue: true, usuarioId: "F3", hoje: HOJE, hora: "09:30", obs: "Entregue em mãos" }));
    expect(s2.vendas.at(-1)!.entregas![it.id]).toMatchObject({ entregue: true, porId: "F3", em: `${HOJE} 09:30`, obs: "Entregue em mãos" });
    const s3 = must(registrarEntrega(s2, { vendaId: v.id, itemId: it.id, entregue: false, usuarioId: "F2", hoje: HOJE, hora: "10:00" }));
    expect(s3.vendas.at(-1)!.entregas![it.id].entregue).toBe(false);
    expect(falha(registrarEntrega(s2, { vendaId: v.id, itemId: "ZZ", entregue: true, usuarioId: "F3", hoje: HOJE, hora: "10:00" }))).toMatch(/não encontrado/);
  });
});

describe("anotações do aluno e exames (avisado + histórico)", () => {
  it("anota com data e autor, e recusa vazio", async () => {
    const { anotarAluno } = await import("./cadastro");
    const al = seedInicial.alunos[0];
    const s = must(anotarAluno(seedInicial, al.id, "  Prefere aulas à tarde ", "F3", HOJE));
    expect(s.alunos[0].anotacoes).toEqual([{ em: HOJE, texto: "Prefere aulas à tarde", porId: "F3" }]);
    expect(falha(anotarAluno(seedInicial, al.id, "  ", "F3", HOJE))).toMatch(/anotação/);
  });
});

describe("documentos do aluno (uploads)", () => {
  it("registra vários arquivos, valida e só gerência remove", async () => {
    const { adicionarDocumentos, removerDocumento } = await import("./cadastro");
    const al = seedInicial.alunos[0];
    const doc = (id: string) => ({ id, nome: `${id}.pdf`, tipo: "application/pdf", tamanho: 1234, categoria: "Declaração" });
    expect(falha(adicionarDocumentos(seedInicial, al.id, [], "F3", HOJE))).toMatch(/Nenhum arquivo/);
    expect(falha(adicionarDocumentos(seedInicial, al.id, [{ ...doc("A"), categoria: "Qualquer" }], "F3", HOJE))).toMatch(/tipo do arquivo/);
    let s = must(adicionarDocumentos(seedInicial, al.id, [doc("A"), { ...doc("B"), obs: "RG frente" }], "F3", HOJE));
    expect(s.alunos[0].documentos).toHaveLength(2);
    expect(s.alunos[0].documentos![1]).toMatchObject({ id: "B", obs: "RG frente", em: HOJE, porId: "F3" });
    expect(falha(removerDocumento(s, al.id, "A", "F3"))).toMatch(/gerente\/gestor/);
    s = must(removerDocumento(s, al.id, "A", "F2"));
    expect(s.alunos[0].documentos!.map((d) => d.id)).toEqual(["B"]);
    expect(falha(removerDocumento(s, al.id, "ZZ", "F2"))).toMatch(/não encontrado/);
  });
});

describe("matrícula completa: filiação, nacionalidade e naturalidade", () => {
  it("grava mãe, pai, nacionalidade e naturalidade no aluno e completa só o que estava vazio", async () => {
    const { finalizarMatricula, novoRascunho } = await import("./wizard");
    const r = { ...novoRascunho(), unidade: "Unidade João Pinheiro", nome: "Carlos Teste", email: "carlos@exemplo.test", cpf: "168.995.350-09", nascimento: "2000-05-10", telefone: "(38) 99111-2233", cep: "38770-000", rua: "Rua A", numero: "10", bairro: "Centro", cidade: "João Pinheiro", uf: "MG", itens: [{ itemId: "P1", qtd: 1 }, { itemId: "T1", qtd: 1 }], temEntrada: "nao" as const, restante: [{ id: 1, forma: "dinheiro" as const, valor: "3100,00", parcelas: "1", venc: HOJE }], nomeMae: "Maria Teste", nomePai: "José Teste", nacionalidade: "Brasileira", naturalEstado: "MG", naturalCidade: "João Pinheiro" };
    const s = must(finalizarMatricula(seedInicial, r, HOJE));
    const a = s.alunos.at(-1)!;
    expect(a).toMatchObject({ nomeMae: "Maria Teste", nomePai: "José Teste", nacionalidade: "Brasileira", naturalidade: { estado: "MG", cidade: "João Pinheiro" } });
    expect(falha(finalizarMatricula(seedInicial, { ...r, naturalEstado: "", naturalCidade: "Patos de Minas" }, HOJE))).toMatch(/estado da naturalidade/);
  });
});
