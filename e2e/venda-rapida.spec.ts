import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

/** Atendente: escolhe o aluno, monta 5 aulas de moto manual (R$ 350,00 na tabela inicial) e escolhe quem vendeu. */
async function montar(page: Page, o: { aluno?: string; quantidade?: string } = {}) {
  await abrir(page, "/atendente/venda-rapida");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: new RegExp(o.aluno ?? "Marta Freitas") }).first().click();
  await page.getByRole("button", { name: "Adicionar aulas" }).click();
  await page.getByRole("button", { name: "Moto A", exact: true }).click();
  await page.getByRole("group", { name: "Câmbio: Moto" }).getByRole("button", { name: "Manual" }).click();
  await page.getByRole("group", { name: "Quantidade de aulas: Moto" }).getByRole("button", { name: o.quantidade ?? "5", exact: true }).click();
  await page.getByLabel("Contratado por *").selectOption({ index: 1 });
}
const resumoDaCompra = (page: Page) => page.getByLabel("Resumo da contratação");
const concluir = (page: Page) => page.getByRole("button", { name: "Concluir venda" });
const noCaixa = (page: Page) => page.getByText("Caixa do aluno — como será pago");
const destaque = (page: Page) => page.getByRole("region", { name: "Venda recém-registrada" });

test("venda rápida não cobra na tela: conclui e vai ao Caixa do aluno certo", async ({ page }) => {
  await montar(page);
  await expect(resumoDaCompra(page)).toContainText("R$ 350,00");
  await expect(page.getByRole("group", { name: /Forma de pagamento/ })).toHaveCount(0);
  const antes = (await estado(page)).vendas.length;
  await concluir(page).dblclick(); // duplo clique cria uma venda só
  await expect(page).toHaveURL(/\/atendente\/alunos\?aluno=A12/);
  await expect(noCaixa(page)).toBeVisible();
  await expect(page.locator("#baloes")).toContainText("Agora defina como o aluno vai pagar");
  const s = await estado(page);
  expect(s.vendas.length).toBe(antes + 1);
  expect(s.vendas.at(-1)).toMatchObject({ alunoId: "A12", pagamentoPendente: true });
  await page.getByRole("group", { name: "Adicionar forma de pagamento" }).getByRole("button", { name: "Dinheiro" }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect(destaque(page)).toContainText("5 aulas de Moto manual");
});

test("venda rápida com aluno de teste gerado em um clique", async ({ page }) => {
  await abrir(page, "/atendente/venda-rapida");
  await page.getByRole("button", { name: "Gerar aluno de teste" }).click();
  await expect(page.getByLabel("Nome *", { exact: true })).toHaveValue(/^Teste /);
  await expect(page.getByLabel("CPF *", { exact: true })).toHaveValue(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
  await page.getByRole("button", { name: "Adicionar aulas" }).click();
  await page.getByRole("button", { name: "Moto A", exact: true }).click();
  await page.getByRole("group", { name: "Câmbio: Moto" }).getByRole("button", { name: "Manual" }).click();
  await page.getByRole("group", { name: "Quantidade de aulas: Moto" }).getByRole("button", { name: "5", exact: true }).click();
  await page.getByLabel("Contratado por *").selectOption({ index: 1 });
  await concluir(page).click();
  await expect(noCaixa(page)).toBeVisible();
  expect((await estado(page)).alunos.at(-1).nome).toMatch(/^Teste /);
});

test("falha na confirmação mantém o formulário e não redireciona", async ({ page }) => {
  await montar(page);
  // os preços mudam em outra aba entre montar e confirmar: a venda é recusada pela regra, não pela tela
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("autogestao:dados:v1")!); s.config.precos.itens = s.config.precos.itens.map((x: { precoCents: number }) => ({ ...x, precoCents: x.precoCents + 100 })); localStorage.setItem("autogestao:dados:v1", JSON.stringify(s)); });
  const antes = (await estado(page)).vendas.length;
  await concluir(page).click();
  await expect(page.locator("#baloes").getByRole("alert")).toContainText(/mudou na tabela/);
  await expect(page).toHaveURL(/venda-rapida/);
  await expect(page.getByLabel("Contratado por *")).not.toHaveValue("");
  expect((await estado(page)).vendas.length).toBe(antes);
});

async function fichaDoCaio(page: Page) {
  await abrir(page, "/gestor/alunos");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Caio Ribeiro/ }).first().click();
}

test("comprar serviços não pede pagamento: conclui, vai ao Caixa do aluno e depois abre o financeiro com a compra", async ({ page }) => {
  await fichaDoCaio(page);
  await page.getByRole("tab", { name: "Itens contratados" }).click();
  const carro = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Carro manual" }) });
  await carro.getByRole("button", { name: "Comprar aulas extras" }).click();
  await expect(page.getByRole("group", { name: "Adicionar forma de pagamento" })).toHaveCount(0);
  await expect(page.getByText("Atalhos", { exact: true })).toHaveCount(0);
  await page.getByRole("group", { name: "Quantidade de aulas: Carro" }).getByRole("button", { name: "2", exact: true }).click();
  const s0 = await estado(page);
  await page.getByRole("button", { name: "Concluir compra" }).click();
  await expect(page.locator("#baloes")).toContainText("responsável pela contratação");
  await page.getByLabel("Contratado por *").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Concluir compra" }).dblclick();
  await expect(page.getByRole("tab", { name: "Caixa do aluno" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Caixa do aluno — como será pago")).toBeVisible();
  let s1 = await estado(page);
  expect(s1.vendas.length).toBe(s0.vendas.length + 1);
  expect(s1.vendas.slice(0, s0.vendas.length)).toEqual(s0.vendas);
  expect(s1.matriculas.length).toBe(s0.matriculas.length);
  expect(s1.vendas.at(-1).pagamentoPendente).toBe(true);
  const formas = page.getByRole("group", { name: "Adicionar forma de pagamento" });
  await formas.getByRole("button", { name: "Dinheiro" }).click();
  await page.getByLabel("Valor em Dinheiro").fill("5000");
  await formas.getByRole("button", { name: "Promissória" }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect(destaque(page)).toContainText("2 aulas de Carro manual");
  s1 = await estado(page);
  expect(s1.vendas.at(-1).pagamentoPendente).toBe(false);
});

test("contratação começa em Selecione e pergunta a categoria antes do câmbio e da quantidade", async ({ page }) => {
  await fichaDoCaio(page);
  await page.getByRole("tab", { name: "Comprar serviços" }).click();
  const como = page.getByLabel("Como está contratando?", { exact: true });
  await expect(como.locator("option:checked")).toHaveText("Selecione…");
  await expect(page.getByRole("group", { name: "Categoria" })).toHaveCount(0);
  const categorias = () => page.getByRole("group", { name: "Categoria", exact: true }).getByRole("button");
  for (const [tipo, esperado] of [["Primeira habilitação", ["Moto A", "Carro B"]], ["Adição de categoria", ["Moto A", "Carro B"]], ["Mudança de categoria", ["Ônibus D", "Carreta E"]], ["Aulas avulsas", ["Moto A", "Carro B", "Ônibus D", "Carreta E"]]] as const) {
    await como.selectOption({ label: tipo });
    await expect(categorias()).toHaveText([...esperado]);
    await expect(page.getByRole("group", { name: /Quantidade de aulas/ })).toHaveCount(0);
  }
  await como.selectOption({ label: "Mudança de categoria" });
  await categorias().filter({ hasText: "Carreta E" }).click();
  await expect(page.getByRole("group", { name: "Quantidade de aulas: Carreta" })).toBeVisible();
  await expect(page.getByLabel("Inclui a marcação do exame prático")).toBeChecked();
  await como.selectOption({ label: "Primeira habilitação" });
  await categorias().filter({ hasText: "Carro B" }).click();
  await expect(page.getByLabel("Inclui a marcação dos exames (teórico e prático)")).toBeChecked();
});

test("o gestor libera uma categoria que estava em standby", async ({ page }) => {
  await abrir(page, "/gestor/configuracoes");
  const caminhao = page.getByLabel("Trabalha com Caminhão (C)");
  await expect(caminhao).not.toBeChecked();
  await caminhao.check();
  await expect.poll(async () => (await estado(page)).config.categoriasEmStandby).not.toContain("C");
});

test("agenda começando pelo horário lista só quem tem aula daquele tipo", async ({ page }) => {
  await abrir(page, "/gestor/agenda");
  await page.getByRole("button", { name: /HB20/ }).first().click(); // automático
  await page.locator("select").filter({ hasText: "5ª semana" }).selectOption({ label: "5ª semana · 23/11 a 28/11" });
  await page.getByRole("button", { name: "✔" }).first().click();
  const janela = page.getByRole("dialog", { name: /Quem vai fazer a aula/ });
  await expect(janela).toContainText("Carro automático");
  await expect(janela).toContainText("Nenhum aluno com aula de Carro automático liberada");
});

test("tabela de preços: o gestor cadastra e a venda usa o preço novo; o gerente só consulta", async ({ page }) => {
  await abrir(page, "/gestor/precos");
  await page.getByRole("button", { name: /^Preço de Moto manual, 5 aulas/ }).click();
  await page.getByLabel("Preço do conjunto (R$)").fill("30000");
  await page.getByRole("button", { name: "Salvar preço" }).click();
  await expect(page.getByRole("button", { name: "Preço de Moto manual, 5 aulas: R$ 300,00" })).toBeVisible();
  await montar(page);
  await expect(resumoDaCompra(page)).toContainText("R$ 300,00");
  await abrir(page, "/gerente/precos");
  await expect(page.getByRole("button", { name: /^Preço de Moto manual, 5 aulas/ })).toBeDisabled();
  expect((await page.goto("/atendente/precos"))!.status()).toBe(404);
});

test("as telas novas cabem no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await montar(page);
  expect(await sobra()).toBeLessThanOrEqual(1);
  await abrir(page, "/gestor/precos");
  expect(await sobra()).toBeLessThanOrEqual(1);
});

test("matrícula completa com pacote montado: conclui e abre o financeiro do aluno novo, com o contrato a um clique", async ({ page }) => {
  await page.route((u) => !/localhost|127\.0\.0\.1/.test(u.hostname), (r) => r.abort()); // nenhuma consulta externa (CEP, cidades)
  await abrir(page, "/gestor/matricula");
  await page.getByRole("button", { name: "Começar do zero" }).click();
  const avancar = () => page.getByRole("button", { name: "Avançar →" }).click();
  await page.getByLabel("Nome completo *").fill("Nina Matriculada");
  await page.getByLabel("CPF *").fill("11122233396");
  await page.getByLabel("Data de nascimento *").fill("2000-05-10");
  await page.getByLabel("Telefone / WhatsApp *").fill("38999112233");
  await page.getByLabel("E-mail *").fill("nina@exemplo.test");
  await page.getByLabel("Nome da mãe *").fill("Maria Matriculada");
  await page.getByLabel("Estado (UF)").selectOption("MG");
  await page.getByLabel("Cidade de nascimento").fill("Cidade Teste");
  await avancar();
  await page.locator("input[placeholder*='000']").first().fill("38770000");
  await page.getByLabel("Rua *").fill("Rua Um");
  await page.getByLabel("Número *").fill("10");
  await page.getByLabel("Bairro *").fill("Centro");
  await page.getByLabel("Cidade *", { exact: true }).fill("Cidade Teste");
  await page.getByLabel("UF *").selectOption("MG");
  await avancar();
  await page.getByLabel("Unidade", { exact: true }).selectOption({ index: 1 });
  await avancar(); // processo: categoria B, primeira habilitação
  await page.getByRole("group", { name: "Câmbio: Carro" }).getByRole("button", { name: "Automático" }).click();
  await page.getByRole("group", { name: "Quantidade de aulas: Carro" }).getByRole("button", { name: "10", exact: true }).click();
  await expect(page.getByLabel("Resumo da contratação")).toContainText("10 aulas de Carro automático (primeira habilitação)");
  await avancar();
  for (const nome of ["Quem negociou? (crédito comercial)", "Quem conclui a matrícula?", "Quem recebe no caixa?"]) await page.getByLabel(nome).selectOption({ index: 1 });
  await avancar();
  const antes = (await estado(page)).vendas.length;
  await page.getByRole("button", { name: "Concluir matrícula" }).click();
  await expect(page).toHaveURL(/\/gestor\/alunos\?aluno=/);
  await expect(noCaixa(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nina Matriculada" })).toBeVisible();
  await expect(page.getByText("Matrícula aguardando pagamento", { exact: true })).toBeVisible();
  expect((await estado(page)).matriculas.at(-1).status).toBe("aguardando_pagamento");
  await page.getByRole("group", { name: "Adicionar forma de pagamento" }).getByRole("button", { name: "Dinheiro" }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect(destaque(page)).toContainText("10 aulas de Carro automático");
  await expect(page.getByText("Matrícula ativa", { exact: true })).toBeVisible();
  expect((await estado(page)).matriculas.at(-1).status).toBe("ativa");
  await expect(destaque(page).getByRole("button", { name: "Abrir o contrato" })).toBeVisible();
  const s = await estado(page);
  expect(s.vendas.length).toBe(antes + 1);
  expect(s.fin.creditos.filter((c: { vendaId: string; servico: string }) => c.vendaId === s.vendas.at(-1).id && c.servico === "aula_pratica")).toEqual([expect.objectContaining({ categoria: "B", cambio: "automatico", contratado: 10 })]);
});

test("matrícula com aluno de teste começa direto no processo", async ({ page }) => {
  await abrir(page, "/gestor/matricula");
  await page.getByRole("button", { name: "Gerar aluno de teste" }).click();
  await expect(page.getByText("Passo 3 de 6 — Processo")).toBeVisible();
  await page.getByRole("button", { name: "← Voltar" }).click();
  await page.getByRole("button", { name: "← Voltar" }).click();
  await expect(page.getByLabel("Nome completo *")).toHaveValue(/^Teste /);
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page.getByText("Passo 3 de 6 — Processo")).toBeVisible();
});

test("a atendente não marca em horário de hoje que já passou", async ({ page }) => {
  const meioDia = new Date(); meioDia.setHours(12, 0, 0, 0);
  test.skip(meioDia.getDay() === 0, "domingo não aparece na grade");
  await page.clock.setFixedTime(meioDia);
  await abrir(page, "/atendente/agenda");
  await page.getByRole("button", { name: /HB20/ }).first().click();
  const dia = `${String(meioDia.getDate()).padStart(2, "0")}/${String(meioDia.getMonth() + 1).padStart(2, "0")}`;
  const celula = (hora: string) => page.getByRole("button", { name: new RegExp(`${dia} ${hora}: `) });
  // ao meio-dia, a manhã de hoje fica travada e o próprio meio-dia continua disponível
  for (const hora of ["07:00", "11:00"]) await expect(celula(hora)).toBeDisabled();
  await expect(celula("12:00")).toBeEnabled();
});
