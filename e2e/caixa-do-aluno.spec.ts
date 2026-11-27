import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

/** Caio compra 10 aulas de carro manual pela ficha (R$ 900,00 na tabela inicial) e a ficha abre o Caixa do aluno. */
async function comprar(page: Page, o: { duasCategorias?: boolean } = {}) {
  await abrir(page, "/gestor/alunos");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Caio Ribeiro/ }).first().click();
  await page.getByRole("tab", { name: "Comprar serviços" }).click();
  await page.getByLabel("Como está contratando?", { exact: true }).selectOption({ label: "Aulas avulsas" });
  const blocos = o.duasCategorias ? [["Carro B", "Carro", "10"], ["Moto A", "Moto", "5"]] : [["Carro B", "Carro", "10"]];
  for (const [i, [botao, nome, qtd]] of blocos.entries()) {
    if (i) await page.getByRole("button", { name: /Adicionar outr/ }).first().click();
    await page.getByRole("group", { name: "Categoria", exact: true }).last().getByRole("button", { name: botao, exact: true }).click();
    await page.getByRole("group", { name: `Câmbio: ${nome}` }).getByRole("button", { name: "Manual" }).click();
    await page.getByRole("group", { name: `Quantidade de aulas: ${nome}` }).getByRole("button", { name: qtd, exact: true }).click();
  }
  await page.getByLabel("Contratado por *").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Concluir compra" }).click();
  await expect(page.getByText("Caixa do aluno — como será pago")).toBeVisible();
}
const toca = (page: Page, nome: string) => page.getByRole("group", { name: "Adicionar forma de pagamento" }).getByRole("button", { name: nome, exact: true }).click();
const resumo = (page: Page) => page.getByRole("region", { name: "Resumo do pagamento" });
const confirmar = (page: Page) => page.getByRole("button", { name: "Confirmar pagamento" });
const destaque = (page: Page) => page.getByRole("region", { name: "Venda recém-registrada" });
const daVenda = async (page: Page) => { const s = await estado(page); const v = s.vendas.at(-1); return { v, recs: s.fin.recebiveis.filter((r: { vendaId: string }) => r.vendaId === v.id) }; };

test("pagar tudo de uma vez: um toque na forma e confirmar", async ({ page }) => {
  await comprar(page);
  await expect(resumo(page)).toContainText("R$ 900,00");
  await toca(page, "Dinheiro");
  await expect(page.getByLabel("Valor em Dinheiro")).toHaveValue("900,00");
  await expect(resumo(page)).toContainText("Total coberto");
  await confirmar(page).dblclick();
  await expect(destaque(page)).toBeVisible();
  const { v, recs } = await daVenda(page);
  expect(v.pagamentoPendente).toBe(false);
  expect(recs.map((r: { valorCents: number; pagoCents: number }) => [r.valorCents, r.pagoCents])).toEqual([[90000, 90000]]);
});

test("dinheiro de entrada, um pouco no cartão e o resto parcelado na promissória", async ({ page }) => {
  await comprar(page);
  await toca(page, "Dinheiro");
  await page.getByLabel("Valor em Dinheiro").fill("20000");
  await expect(resumo(page)).toContainText("Falta");
  await expect(resumo(page)).toContainText("R$ 700,00");
  await toca(page, "Cartão");
  await expect(page.getByLabel("Valor em Cartão")).toHaveValue("700,00");
  await page.getByLabel("Valor em Cartão").fill("30000");
  await page.getByRole("listitem", { name: "Cartão" }).getByRole("button", { name: "Débito" }).click();
  await toca(page, "Promissória");
  await expect(page.getByLabel("Valor em Promissória")).toHaveValue("400,00");
  await page.getByLabel("Parcelas em Promissória").selectOption("2");
  await expect(resumo(page)).toContainText("Total coberto");
  await expect(resumo(page)).toContainText("Entrada (pago agora)");
  await confirmar(page).click();
  await expect(destaque(page)).toBeVisible();
  const { recs } = await daVenda(page);
  expect(recs.map((r: { meio: string; valorCents: number; pagoCents: number }) => [r.meio, r.valorCents, r.pagoCents])).toEqual([
    ["dinheiro", 20000, 20000], ["cartao", 30000, 0], ["promissoria", 20000, 0], ["promissoria", 20000, 0],
  ]);
});

test("o carrinho troca de forma, remove linha, avisa o que falta e o que passou", async ({ page }) => {
  await comprar(page);
  await confirmar(page).click();
  await expect(page.locator("#baloes")).toContainText("Escolha como o aluno vai pagar");
  await toca(page, "Pix");
  await toca(page, "Dinheiro"); // total já coberto por uma linha intocada: troca a forma
  await expect(page.getByLabel("Valor em Pix")).toHaveCount(0);
  await expect(page.getByLabel("Valor em Dinheiro")).toHaveValue("900,00");
  await page.getByLabel("Valor em Dinheiro").fill("100000");
  await expect(resumo(page)).toContainText("Passou do total");
  await page.getByRole("button", { name: "Tirar o que passou daqui" }).click();
  await expect(page.getByLabel("Valor em Dinheiro")).toHaveValue("900,00");
  await page.getByRole("button", { name: "Remover Dinheiro" }).click();
  await expect(resumo(page)).toContainText("Falta");
  expect((await daVenda(page)).v.pagamentoPendente).toBe(true);
});

test("remover item adicionado por engano no Caixa do aluno; o último cancela a compra", async ({ page }) => {
  await comprar(page, { duasCategorias: true });
  const antes = (await estado(page)).vendas.length;
  await expect(resumo(page)).toContainText("R$ 1.250,00");
  await page.getByRole("button", { name: /Remover item: .*moto/i }).click();
  await page.getByRole("button", { name: "Sim, remover" }).click();
  await expect(resumo(page)).toContainText("R$ 900,00");
  expect((await daVenda(page)).v.itens).toHaveLength(1);
  await page.getByRole("button", { name: /Remover item: .*carro/i }).click();
  await page.getByRole("button", { name: "Sim, cancelar a compra" }).click();
  await expect(page.getByText("Nenhuma compra aguardando negociação.")).toBeVisible();
  expect((await estado(page)).vendas.length).toBe(antes - 1);
});

test("o Caixa do aluno cabe no celular com três formas de pagamento", async ({ page }) => {
  await comprar(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await toca(page, "Dinheiro");
  await page.getByLabel("Valor em Dinheiro").fill("20000");
  await toca(page, "Cartão");
  await page.getByLabel("Valor em Cartão").fill("30000");
  await toca(page, "Promissória");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test("só aparecem categoria e câmbio que existem na frota", async ({ page }) => {
  await abrir(page, "/gestor/alunos");
  // deixa um único ônibus manual na frota e nenhum de moto automática
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Caio Ribeiro/ }).first().click();
  await page.getByRole("tab", { name: "Comprar serviços" }).click();
  await page.getByLabel("Como está contratando?", { exact: true }).selectOption({ label: "Mudança de categoria" });
  await page.getByRole("group", { name: "Categoria", exact: true }).getByRole("button", { name: "Ônibus D" }).click();
  const cambio = page.getByRole("group", { name: "Câmbio: Ônibus" }).getByRole("button");
  await expect(cambio).toHaveText(["Manual"]);
  await expect(cambio).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("group", { name: "Quantidade de aulas: Ônibus" })).toBeVisible();
  // cadastrado um ônibus automático, a opção aparece
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("autogestao:dados:v1")!); const o = s.frota.veiculos.find((v: { categoria: string }) => v.categoria === "D"); s.frota.veiculos.push({ ...o, id: "VE99", placa: "TST1A99", automatico: true }); localStorage.setItem("autogestao:dados:v1", JSON.stringify(s)); });
  await page.reload();
  await page.locator("html[data-pronto]").waitFor({ state: "attached" });
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*").catch(() => {});
  const caio = page.getByRole("button", { name: /Caio Ribeiro/ }).first();
  if (await caio.isVisible()) await caio.click();
  await page.getByRole("tab", { name: "Comprar serviços" }).click();
  await page.getByLabel("Como está contratando?", { exact: true }).selectOption({ label: "Mudança de categoria" });
  await page.getByRole("group", { name: "Categoria", exact: true }).getByRole("button", { name: "Ônibus D" }).click();
  await expect(page.getByRole("group", { name: "Câmbio: Ônibus" }).getByRole("button")).toHaveText(["Manual", "Automático"]);
});

test("desconto em um item só, na própria linha, e o total acompanha", async ({ page }) => {
  await comprar(page, { duasCategorias: true });
  await page.getByLabel(/^Desconto: .*moto/i).fill("5000");
  await expect(resumo(page)).toContainText("R$ 1.200,00");
  await page.getByLabel(/^Acréscimo: .*carro/i).fill("1000");
  await expect(resumo(page)).toContainText("R$ 1.210,00");
  await toca(page, "Dinheiro");
  await confirmar(page).click();
  await expect(destaque(page)).toBeVisible();
  expect((await daVenda(page)).v).toMatchObject({ comercialCents: 121000, descontoCents: 5000 });
});

test("promissória sozinha é recusada; com um pagamento agora é aceita", async ({ page }) => {
  await comprar(page);
  await toca(page, "Promissória");
  await expect(resumo(page)).toContainText("precisam de algum pagamento agora");
  await confirmar(page).click();
  await expect(page.locator("#baloes").getByRole("alert")).toContainText("algum pagamento agora");
  expect((await daVenda(page)).v.pagamentoPendente).toBe(true);
  await page.getByLabel("Valor em Promissória").fill("80000");
  await toca(page, "Dinheiro");
  await confirmar(page).click();
  await expect(destaque(page)).toBeVisible();
});
