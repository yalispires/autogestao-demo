import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

async function financeiroDaJoana(page: Page, perfil: string) {
  await abrir(page, `/${perfil}/alunos`);
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Joana Alves/ }).first().click();
  await page.getByRole("tab", { name: "Financeiro", exact: true }).click();
}
const parcela = async (page: Page, id: string) => (await estado(page)).fin.recebiveis.find((r: { id: string }) => r.id === id);

test("marcar parcelas, ir ao Caixa do aluno e quitar tudo no Pix com baixa automática; depois aparece o Recibo", async ({ page }) => {
  await financeiroDaJoana(page, "atendente");
  await page.getByRole("button", { name: "Quitar ou renegociar parcelas" }).click();
  // a atrasada dos dados de exemplo já tem um Pix aguardando baixa: não entra na seleção
  for (const d of [/vencimento 12\/12\/2026/, /vencimento 11\/01\/2027/]) await page.getByRole("checkbox", { name: d }).check();
  await expect(page.getByText(/2 parcela\(s\) marcada\(s\)/)).toBeVisible();
  await page.getByRole("button", { name: "Ir para o Caixa do aluno" }).click();
  const painel = page.getByRole("region", { name: "Acertar parcelas marcadas" });
  const forma = painel.getByLabel("Forma", { exact: true });
  await expect(forma.locator("option:checked")).toHaveText("Selecione…"); // nada vem marcado
  await expect(forma.locator("option")).toHaveText(["Selecione…", "Dinheiro", "Pix", "Cartão"]); // sem boleto nem promissória
  await expect(painel.getByRole("button", { name: /^Receber R\$/ })).toBeDisabled();
  await forma.selectOption({ label: "Pix" });
  await expect(painel.getByText(/automática na hora/)).toBeVisible();
  await painel.getByRole("button", { name: /^Receber R\$/ }).click();
  await expect(page.locator("#baloes").getByText(/2 parcela\(s\) recebida\(s\)/)).toBeVisible();
  for (const id of ["R102", "R103"]) { const r = await parcela(page, id); expect(r.pagoCents, id).toBe(r.valorCents); }
  await page.getByRole("button", { name: "Ver no Financeiro do aluno" }).click();
  await expect(page.getByRole("button", { name: /^Recibo:/ })).toHaveCount(2);
});

test("cartão fica aguardando baixa, com cor própria, até alguém dar a baixa", async ({ page }) => {
  await financeiroDaJoana(page, "gestor");
  const linha = page.getByRole("row").filter({ hasText: "12/12/2026" });
  await linha.getByRole("button", { name: "Receber", exact: true }).click();
  await expect(page.getByRole("button", { name: "Registrar recebimento" })).toBeDisabled();
  await expect(page.getByLabel("Forma", { exact: true }).locator("option")).toHaveText(["Selecione…", "Dinheiro", "Pix", "Cartão"]);
  await page.getByLabel("Forma", { exact: true }).selectOption({ label: "Cartão" });
  await page.getByLabel("Cartão", { exact: true }).selectOption({ label: "Débito" });
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  await expect(linha.getByText("R$ 420,00 aguardando baixa")).toBeVisible();
  await expect(linha.getByRole("button", { name: "Receber", exact: true })).toHaveCount(0);
  await expect(linha).toHaveClass(/bg-\[#f1fbd8\]/);
  expect((await parcela(page, "R102")).pagoCents).toBe(0);
  await linha.getByRole("button", { name: "Dar baixa" }).click();
  await expect(linha.getByRole("button", { name: /^Recibo:/ })).toBeVisible();
  expect((await parcela(page, "R102")).pagoCents).toBe(42000);
});

test("imprime todas as promissórias em aberto de uma vez", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { impresso: string };
    window.open = () => ({ document: { write: (h: string) => { w.impresso = h; }, close: () => undefined } }) as unknown as Window;
  });
  await financeiroDaJoana(page, "atendente");
  await page.getByRole("button", { name: "Imprimir todas as promissórias" }).click();
  const html = await page.evaluate(() => (window as unknown as { impresso: string }).impresso);
  const abertas = (await estado(page)).fin.recebiveis.filter((r: { alunoId: string; meio: string; valorCents: number; pagoCents: number; cancelado?: boolean; substituidoPor?: string }) => r.alunoId === "A10" && r.meio === "promissoria" && !r.cancelado && !r.substituidoPor && r.valorCents > r.pagoCents);
  expect(html.match(/<h1>Nota promissória/g)!.length).toBe(abertas.length);
  expect(abertas.length).toBeGreaterThan(1);
});

test("gestor ajusta os meios de pagamento; gerente só altera as taxas", async ({ page }) => {
  await abrir(page, "/gestor/pagamentos");
  await page.getByLabel("Baixa: Pix", { exact: true }).selectOption({ label: "Depende de autorização" });
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText(/^Salvo\./)).toBeVisible();
  expect((await estado(page)).config.meiosPagamento.baixa.pix.modo).toBe("autorizacao");
  await abrir(page, "/gerente/pagamentos");
  await expect(page.getByLabel("Baixa: Pix", { exact: true })).toBeDisabled();
  await expect(page.getByLabel("Taxa: Cartão de débito", { exact: true })).toBeEnabled();
});

test("atendente não abre os meios de pagamento", async ({ page }) => {
  const r = await page.goto("/atendente/pagamentos");
  expect(r!.status()).toBe(404);
});

test("data passada: o campo trava para quem não tem permissão e abre para o gestor", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-21T09:00:00"));
  for (const [perfil, min] of [["gerente", "2026-11-21"], ["gestor", null]] as const) {
    await abrir(page, `/${perfil}/financeiro`);
    await page.getByRole("tab", { name: "A pagar" }).click();
    await page.getByRole("button", { name: /Nova (conta|despesa)/ }).first().click();
    const campoData = page.locator("label").filter({ hasText: "Vencimento *" }).locator("input");
    if (min) await expect(campoData).toHaveAttribute("min", min); else await expect(campoData).not.toHaveAttribute("min", /.*/);
  }
});
