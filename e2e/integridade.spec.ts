import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

async function novoInteressado(page: Page, nome: string, fone: string) {
  await page.getByRole("tab", { name: "Acompanhamento" }).click();
  await page.getByRole("button", { name: "+ Novo interessado" }).click();
  await page.getByLabel("Nome *").fill(nome);
  await page.getByLabel("WhatsApp *").fill(fone);
  await page.getByRole("button", { name: "Cadastrar interessado" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

test("duas abas: o que uma grava a outra não apaga", async ({ page, context }) => {
  await abrir(page, "/gestor/orcamentos");
  const outra = await context.newPage();
  await abrir(outra, "/gestor/orcamentos"); // a segunda aba abre antes de a primeira registrar
  await novoInteressado(page, "Feito Na Primeira", "38999000111");
  await novoInteressado(outra, "Feito Na Segunda", "38999000222");
  await page.close();
  await outra.close();
  const confere = await context.newPage();
  await abrir(confere, "/gestor/orcamentos");
  const nomes = (await estado(confere)).leads.map((l: { nome: string }) => l.nome);
  expect(nomes).toContain("Feito Na Primeira");
  expect(nomes).toContain("Feito Na Segunda");
});

test("dados ilegíveis não são substituídos pela base inicial", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.evaluate(() => localStorage.setItem("autogestao:dados:v1", "{quebrado"));
  await abrir(page, "/gestor/painel");
  await expect(page.getByRole("alert").filter({ hasText: "Não consegui ler os dados" })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => localStorage.getItem("autogestao:dados:v1"))).toBe("{quebrado");
});

test("ficha: abrir outro aluno pela busca não leva o formulário do anterior", async ({ page }) => {
  await abrir(page, "/gestor/alunos");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Joana Alves/ }).first().click();
  await page.getByRole("button", { name: /Editar/ }).first().click();
  const antes = (await estado(page)).alunos;
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").getByLabel("Pesquisar", { exact: true }).fill("Marta");
  await page.keyboard.press("Enter");
  await expect(page.getByText("AL-000003").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar cadastro" })).toHaveCount(0);
  expect((await estado(page)).alunos).toEqual(antes);
});
