import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { abrir, comDemo } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

test("atendente não abre Relatórios sem permissão", async ({ page }) => {
  await abrir(page, "/atendente/relatorios");
  await expect(page.getByText("Você não tem permissão para abrir esta tela.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Relatórios" })).toHaveCount(0);
});

test("gestor libera Relatórios para o atendente: menu aparece e exportar continua bloqueado", async ({ page }) => {
  await abrir(page, "/gestor/configuracoes");
  await page.getByRole("checkbox", { name: "Atendente: Relatórios financeiros" }).check();
  await expect(page.getByText("Relatórios financeiros: liberada para atendentes.")).toBeVisible();
  await abrir(page, "/atendente/painel");
  await expect(page.getByRole("link", { name: "Relatórios" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Indicadores" })).toHaveCount(0);
  await abrir(page, "/atendente/relatorios");
  await expect(page.getByRole("heading", { name: "Relatórios", exact: true })).toBeVisible();
  await expect(page.getByText("não exportar")).toBeVisible();
  await expect(page.getByRole("button", { name: /Baixar CSV/ })).toHaveCount(0);
});

test("painel do gestor mostra os 12 indicadores e abre a lista de origem", async ({ page }) => {
  await abrir(page, "/gestor/indicadores");
  await expect(page.getByRole("heading", { name: "Indicadores", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Ver \d+ →/ })).toHaveCount(12);
  await page.getByRole("button", { name: /Contas a receber vencidas/i }).click();
  await expect(page.getByRole("dialog")).toContainText("Marta Freitas");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("pix pendente aparece no Caixa sem pesquisar e o gestor confirma", async ({ page }) => {
  await abrir(page, "/gestor/caixa");
  await expect(page.getByText("Aguardando confirmação (1)")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Recebimento confirmado: valor entrou na conta.")).toBeVisible();
  await expect(page.getByText("Aguardando confirmação (")).toHaveCount(0);
});

test("relatório de inadimplência gera CSV para o Excel e registra na auditoria", async ({ page }) => {
  await abrir(page, "/gestor/relatorios");
  await page.getByRole("button", { name: /Inadimplência por faixa/ }).click();
  const [arq] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Baixar CSV/ }).click()]);
  expect(arq.suggestedFilename()).toMatch(/^inadimplencia-\d{4}-\d{2}-01_a_\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = readFileSync(await arq.path(), "utf8");
  expect(csv.startsWith("﻿Aluno;Unidade;Parcelas;")).toBe(true);
  expect(csv).toContain("Marta Freitas;Vale;2;17;");
  await abrir(page, "/gestor/auditoria");
  await expect(page.getByText("Relatório exportado (CSV)").first()).toBeVisible();
});

test("gerente restrito a uma unidade só vê essa unidade no painel", async ({ page }) => {
  await abrir(page, "/gestor/configuracoes");
  await page.getByLabel("Norte", { exact: true }).check();
  await abrir(page, "/gerente/indicadores");
  const unidade = page.getByLabel("Unidade", { exact: true });
  await expect(unidade).toHaveValue(/Norte/);
  await expect(unidade.locator("option", { hasText: "Empresa toda" })).toHaveCount(0);
});

test("celular: painel e relatórios sem rolagem lateral", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const rota of ["/gestor/indicadores", "/gestor/relatorios", "/gestor/financeiro"]) {
    await page.goto(rota);
    await page.waitForLoadState("networkidle");
    const estoura = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(estoura, rota).toBe(false);
  }
});
