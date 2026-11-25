import { expect, test } from "@playwright/test";
import { abrir, comDemo } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

test("metas: o gestor define dois níveis e o progresso mostra quanto falta", async ({ page }) => {
  await abrir(page, "/gestor/metas");
  await expect(page.getByRole("heading", { name: "Metas", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Definir meta" }).first().click();
  await page.getByLabel("Alvo do nível 1").fill("10000000");
  await page.getByRole("button", { name: /Adicionar nível 2/ }).click();
  await page.getByLabel("Alvo do nível 2").fill("20000000");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await expect(page.getByText(/Meta de .* salva\./)).toBeVisible();
  await expect(page.getByText(/para bater o nível 1|para avançar para o nível 2/).first()).toBeVisible();
});

test("metas aparecem nos painéis da vendedora e do instrutor", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await expect(page.getByRole("heading", { name: "Minha meta do mês" })).toBeVisible();
  await abrir(page, "/instrutor/painel");
  await expect(page.getByRole("heading", { name: "Minha meta do mês" })).toBeVisible();
});

test("conferência de envelopes: some para o gerente e volta se o gestor liberar", async ({ page }) => {
  await abrir(page, "/gerente/painel");
  await expect(page.getByRole("link", { name: "Conferência de envelopes" })).toHaveCount(0);
  await expect(page.getByText("A conferência dos envelopes é feita pelo gestor.")).toBeVisible();
  await abrir(page, "/gerente/conferencia");
  await expect(page.getByText("Você não tem permissão para abrir esta tela.")).toBeVisible();
  await abrir(page, "/gestor/configuracoes");
  await page.getByRole("checkbox", { name: "Gerente: Conferir envelopes do caixa" }).check();
  await abrir(page, "/gerente/conferencia");
  await expect(page.getByRole("heading", { name: "Conferência de envelopes" })).toBeVisible();
});

test("encaixe: o botão abre a gaveta e fecha com Esc, sem marcar nada", async ({ page }) => {
  await abrir(page, "/gestor/agenda");
  await page.getByRole("button", { name: "Quem quer encaixe" }).click();
  await expect(page.getByRole("dialog", { name: "Interessados em encaixe" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("salários: o gestor define o salário e o pagamento do mês já aparece montado", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await page.getByRole("tab", { name: "A pagar" }).click();
  await page.getByText("Salários: pagamento mês a mês e salários base").click();
  await page.getByText(/Salários base \(/).click();
  const campo = page.getByLabel(/^Salário base de /).first();
  await campo.fill("180000");
  await campo.locator("xpath=..").getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText(/Salário de .* salvo\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Dar baixa" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Dar baixa" }).first().click();
  await expect(page.getByRole("button", { name: /Dar baixa em R\$/ })).toBeVisible();
});

test("gerente não vê salários no financeiro", async ({ page }) => {
  await abrir(page, "/gerente/financeiro");
  await expect(page.getByText("Precisa de atenção")).toBeVisible();
  await expect(page.getByText(/salário/i)).toHaveCount(0);
  await page.getByRole("tab", { name: "A pagar" }).click();
  await expect(page.getByText(/^Para pagar \(/)).toBeVisible();
  await expect(page.getByText(/salário/i)).toHaveCount(0);
});

test("metas: tipo de pagamento por nível, valor fixo ou porcentagem", async ({ page }) => {
  await abrir(page, "/gestor/metas");
  await page.getByRole("button", { name: "Definir meta" }).first().click();
  await page.getByLabel("Alvo do nível 1").fill("1000000");
  await page.getByLabel("Tipo de pagamento do nível 1").selectOption({ label: "Valor fixo (R$)" });
  await page.getByLabel("Prêmio do nível 1").fill("10000");
  await page.getByRole("button", { name: /Adicionar nível 2/ }).click();
  await page.getByLabel("Alvo do nível 2").fill("2000000");
  await page.getByLabel("Tipo de pagamento do nível 2").selectOption({ label: "Porcentagem (%)" });
  await page.getByLabel("Porcentagem do nível 2", { exact: true }).fill("2,5");
  await expect(page.getByLabel("Base da porcentagem do nível 2")).toHaveValue("vendido");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await expect(page.getByText(/Meta de .* salva\./)).toBeVisible();
  await expect(page.getByText("prêmio R$ 100,00").first()).toBeVisible();
  await expect(page.getByText("prêmio 2,5% do valor vendido").first()).toBeVisible();
});
