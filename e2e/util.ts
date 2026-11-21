import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

const DEMO = readFileSync(join(__dirname, "fixtures", "demo.json"), "utf8");

/** Começa cada teste com os dados de demonstração (21/11/2026), só na primeira abertura: navegar depois não apaga o que o teste fez. */
export async function comDemo(page: Page) {
  await page.addInitScript((dados) => {
    try { if (!sessionStorage.getItem("e2e:iniciado")) { localStorage.setItem("autogestao:dados:v1", dados); sessionStorage.setItem("e2e:iniciado", "1"); } } catch { /* sem storage */ }
  }, DEMO);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Estado salvo do sistema (espera o salvamento automático, que tem um pequeno atraso). */
export async function estado(page: Page): Promise<any> {
  await page.waitForTimeout(700);
  return page.evaluate(() => JSON.parse(localStorage.getItem("autogestao:dados:v1") ?? "null"));
}

/** Pesquisa de aluno: lista todos com "*" e escolhe pelo nome. */
export async function escolherAluno(page: Page, nome: string) {
  await page.getByPlaceholder(/Nome, CPF ou ID/).first().fill("*");
  await page.getByText(nome, { exact: false }).first().click();
}

/** Abre a página e espera os dados salvos carregarem (senão o clique pode acontecer antes de a tela ter os dados). */
export async function abrir(page: Page, url: string) {
  await page.goto(url);
  await page.locator("html[data-pronto]").waitFor({ state: "attached" });
}


/** Campo (caixa de texto, data, hora ou lista) pelo rótulo que aparece acima dele no formulário. */
export function campo(page: Page, rotulo: string) {
  return page.locator("label").filter({ has: page.getByText(rotulo) }).locator("select, input").first();
}
