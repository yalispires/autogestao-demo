import { expect, test } from "@playwright/test";
import { abrir, comDemo } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

const CARTOES = ["Retornos comerciais", "Cobranças de hoje", "Alunos para agendar", "Tarefas atrasadas", "Documentos pendentes"];

test("cada cartão do topo abre uma janela sobre a página, com o fundo desfocado, sem rolar nem sair", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  const cartoes = page.getByRole("region", { name: "Minhas atividades" }).getByRole("button");
  await expect(cartoes).toHaveCount(CARTOES.length);
  for (const [i, nome] of CARTOES.entries()) {
    const onde = await page.evaluate(() => window.scrollY);
    await cartoes.nth(i).click();
    const janela = page.getByRole("dialog", { name: new RegExp(`^${nome} \\(\\d+\\)$`) });
    await expect(janela).toBeVisible();
    expect(await janela.evaluate((d) => getComputedStyle(d, "::backdrop").backdropFilter)).toContain("blur");
    expect(await page.evaluate(() => window.scrollY)).toBe(onde);
    await expect(page).toHaveURL(new RegExp("/atendente/painel$"));
    await janela.getByRole("button", { name: "Fechar" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("a janela fecha no Esc e ao tocar fora, e a página volta a rolar", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  const cartao = page.getByRole("region", { name: "Minhas atividades" }).getByRole("button").nth(1);
  await cartao.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await cartao.click();
  await page.mouse.click(10, 10);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // a janela some antes de o navegador avisar que fechou: espera a página soltar a rolagem
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("tocar em um item da janela abre o que tem de fazer", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await page.getByRole("region", { name: "Minhas atividades" }).getByRole("button").nth(1).click();
  await page.getByRole("dialog").getByRole("button", { name: /Abrir parcelas$/ }).first().click();
  await expect(page).toHaveURL(/\/atendente\/alunos/);
});

test("a janela cabe no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await abrir(page, "/atendente/painel");
  await page.getByRole("region", { name: "Minhas atividades" }).getByRole("button").nth(1).click();
  const caixa = (await page.getByRole("dialog").boundingBox())!;
  expect(caixa.x).toBeGreaterThanOrEqual(0);
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(360);
  expect(caixa.height).toBeLessThanOrEqual(740);
});
