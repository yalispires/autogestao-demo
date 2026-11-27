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
const valor = (page: Page) => page.getByLabel("Valor a receber agora");
const confirmar = (page: Page) => page.getByRole("button", { name: "Confirmar venda" });
const forma = (page: Page, nome: string) => page.getByRole("group", { name: "Forma de pagamento", exact: true }).getByRole("button", { name: nome, exact: true });
const destaque = (page: Page) => page.getByRole("region", { name: "Venda recém-registrada" });
const daVenda = async (page: Page) => { const s = await estado(page); const v = s.vendas.at(-1); return { s, v, recs: s.fin.recebiveis.filter((r: { vendaId: string }) => r.vendaId === v.id) }; };

test("o pagamento já abre com o total; à vista em dinheiro são forma e confirmar; abre o financeiro do aluno certo", async ({ page }) => {
  await montar(page);
  await expect(valor(page)).toHaveValue("350,00");
  await expect(page.getByLabel("Resumo financeiro")).toContainText("R$ 0,00");
  await forma(page, "Dinheiro").click();
  await page.getByLabel("Valor entregue pelo cliente").fill("40000");
  await expect(page.getByText(/Troco:/)).toContainText("R$ 50,00");
  const antes = (await estado(page)).vendas.length;
  await confirmar(page).click();
  await expect(page).toHaveURL(/\/atendente\/alunos\?aluno=A12/);
  await expect(destaque(page)).toContainText("5 aulas de Moto manual");
  await expect(page.locator("#baloes")).toContainText("Venda registrada com sucesso");
  const { s, v, recs } = await daVenda(page);
  expect(s.vendas.length).toBe(antes + 1);
  expect(v.alunoId).toBe("A12");
  expect(recs.map((r: { valorCents: number; pagoCents: number }) => [r.valorCents, r.pagoCents])).toEqual([[35000, 35000]]); // o troco não vira lançamento
  // atualizar a página não registra de novo e mantém o destaque
  await page.reload();
  await page.locator("html[data-pronto]").waitFor({ state: "attached" });
  await expect(destaque(page)).toBeVisible();
  expect((await estado(page)).vendas.length).toBe(antes + 1);
});

test("duplo clique em Confirmar venda cria uma venda só", async ({ page }) => {
  await montar(page);
  await forma(page, "Pix").click();
  const antes = (await estado(page)).vendas.length;
  await confirmar(page).dblclick();
  await expect(destaque(page)).toBeVisible();
  const { s, recs } = await daVenda(page);
  expect(s.vendas.length).toBe(antes + 1);
  expect(recs).toHaveLength(1);
});

test("cartão mostra só os campos do cartão e fica aguardando baixa", async ({ page }) => {
  await montar(page);
  await forma(page, "Cartão").click();
  await expect(page.getByLabel("Valor entregue pelo cliente")).toHaveCount(0);
  await page.getByRole("button", { name: "Débito", exact: true }).click();
  await expect(page.getByText(/Fica aguardando baixa/)).toBeVisible();
  await confirmar(page).click();
  await expect(destaque(page)).toBeVisible();
  expect((await daVenda(page)).recs[0].pagoCents).toBe(0);
});

test("pagamento parcial: o saldo e as parcelas aparecem na mesma tela", async ({ page }) => {
  await montar(page);
  await valor(page).fill("15000");
  await forma(page, "Dinheiro").click();
  await expect(page.getByText(/Saldo de/)).toContainText("R$ 200,00");
  await confirmar(page).click();
  await expect(page.locator("#baloes")).toContainText("Selecione a forma das parcelas");
  await page.getByRole("group", { name: "Forma das parcelas", exact: true }).getByRole("button", { name: "Promissória" }).click();
  await page.getByLabel("Parcelas", { exact: true }).selectOption("2");
  await confirmar(page).click();
  await expect(destaque(page)).toContainText("R$ 200,00");
  expect((await daVenda(page)).recs.map((r: { valorCents: number }) => r.valorCents)).toEqual([15000, 10000, 10000]);
});

test("sem entrada zera o valor; valor integral volta; valor acima do total é recusado", async ({ page }) => {
  await montar(page);
  await page.getByRole("button", { name: "Sem entrada" }).click();
  await expect(valor(page)).toHaveValue("0,00");
  await expect(page.getByText(/Saldo de/)).toContainText("R$ 350,00");
  await page.getByRole("button", { name: "Valor integral" }).click();
  await expect(valor(page)).toHaveValue("350,00");
  await valor(page).fill("99900");
  await forma(page, "Dinheiro").click();
  await expect(page.getByText(/passa do total em/).first()).toBeVisible();
  const antes = (await estado(page)).vendas.length;
  await confirmar(page).click();
  expect((await estado(page)).vendas.length).toBe(antes);
});

test("mudar a venda recalcula o valor integral, mas preserva a entrada digitada", async ({ page }) => {
  await montar(page);
  const qtd = page.getByRole("group", { name: "Quantidade de aulas: Moto" });
  await qtd.getByRole("button", { name: "10", exact: true }).click();
  await expect(valor(page)).toHaveValue("700,00");
  await valor(page).fill("30000");
  await qtd.getByRole("button", { name: "20", exact: true }).click();
  await expect(valor(page)).toHaveValue("300,00");
  await qtd.getByRole("button", { name: "2", exact: true }).click(); // 140,00: a entrada digitada passa do total
  await expect(valor(page)).toHaveValue("300,00");
  await forma(page, "Dinheiro").click();
  await expect(page.getByText(/passa do total/).first()).toBeVisible();
});

test("duas formas de pagamento somam o total", async ({ page }) => {
  await montar(page);
  await forma(page, "Pix").click();
  await page.getByRole("button", { name: "Adicionar outra forma de pagamento" }).click();
  await page.getByLabel("Valor da forma 2").fill("5000");
  await valor(page).fill("30000");
  await page.getByRole("group", { name: "Forma de pagamento 2" }).getByRole("button", { name: "Dinheiro" }).click();
  await confirmar(page).click();
  await expect(destaque(page)).toBeVisible();
  expect((await daVenda(page)).recs.map((r: { valorCents: number }) => r.valorCents)).toEqual([30000, 5000]);
});

test("falha na confirmação mantém o formulário e não redireciona", async ({ page }) => {
  await montar(page);
  await forma(page, "Dinheiro").click();
  // os preços mudam em outra aba entre montar e confirmar: a venda é recusada pela regra, não pela tela
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("autogestao:dados:v1")!); s.config.precos.itens = s.config.precos.itens.map((x: { precoCents: number }) => ({ ...x, precoCents: x.precoCents + 100 })); localStorage.setItem("autogestao:dados:v1", JSON.stringify(s)); });
  const antes = (await estado(page)).vendas.length;
  await confirmar(page).click();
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
  await expect(page.getByLabel("Valor a receber agora")).toHaveCount(0);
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
  await page.getByLabel("Entrada", { exact: true }).selectOption({ label: "Não, sem entrada" });
  await page.getByRole("button", { name: "+ Escolher a forma de pagamento" }).click();
  await page.getByLabel("Forma de pagamento", { exact: true }).selectOption({ label: "Promissória" });
  await page.getByRole("button", { name: "Confirmar negociação" }).click();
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
  await expect(valor(page)).toHaveValue("300,00");
  await abrir(page, "/gerente/precos");
  await expect(page.getByRole("button", { name: /^Preço de Moto manual, 5 aulas/ })).toBeDisabled();
  expect((await page.goto("/atendente/precos"))!.status()).toBe(404);
});

test("as telas novas cabem no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const sobra = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await montar(page);
  expect(await sobra()).toBeLessThanOrEqual(1);
  await valor(page).fill("10000");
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
  await page.getByLabel("Entrada", { exact: true }).selectOption({ label: "Não, sem entrada" });
  await page.getByRole("button", { name: "+ Escolher a forma de pagamento" }).click();
  await page.getByLabel("Forma de pagamento", { exact: true }).selectOption({ label: "Promissória" });
  await avancar();
  for (const nome of ["Quem negociou? (crédito comercial)", "Quem conclui a matrícula?", "Quem recebe no caixa?"]) await page.getByLabel(nome).selectOption({ index: 1 });
  await avancar();
  const antes = (await estado(page)).vendas.length;
  await page.getByRole("button", { name: "Concluir matrícula" }).click();
  await expect(page).toHaveURL(/\/gestor\/alunos\?aluno=/);
  await expect(destaque(page)).toContainText("10 aulas de Carro automático");
  await expect(page.getByRole("heading", { name: "Nina Matriculada" })).toBeVisible();
  await expect(destaque(page).getByRole("button", { name: "Abrir o contrato" })).toBeVisible();
  const s = await estado(page);
  expect(s.vendas.length).toBe(antes + 1);
  expect(s.fin.creditos.filter((c: { vendaId: string; servico: string }) => c.vendaId === s.vendas.at(-1).id && c.servico === "aula_pratica")).toEqual([expect.objectContaining({ categoria: "B", cambio: "automatico", contratado: 10 })]);
});
