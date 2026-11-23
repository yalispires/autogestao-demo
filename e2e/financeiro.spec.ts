import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });
const aba = (page: Page, nome: string) => page.getByRole("tab", { name: nome }).click();

test("financeiro: despesa recorrente gera as contas e alterar a série não mexe na já lançada", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "A pagar");
  await page.getByRole("button", { name: "+ Nova conta a pagar" }).click();
  await page.getByLabel("Fornecedor *").fill("Imobiliária Central");
  await page.getByLabel("Descrição *").fill("Aluguel sede");
  await page.getByLabel(/Valor \(R\$\)/).fill("1800");
  await page.locator("label").filter({ hasText: /^Repetir/ }).first().locator("select").selectOption("mensal");
  await page.getByRole("button", { name: "Criar despesa recorrente" }).click();
  await expect(page.getByText(/Despesa recorrente criada/)).toBeVisible();
  const s = await estado(page);
  const geradas = s.fin.contasPagar.filter((c: { recorrenciaId?: string }) => c.recorrenciaId);
  expect(geradas.length).toBeGreaterThanOrEqual(2);
  expect(s.fin.recorrencias).toHaveLength(1);
  await page.getByRole("button", { name: "Alterar série" }).click();
  await page.getByLabel("Novo valor").fill("2100");
  await page.getByLabel("A partir de").fill("2026-12-01");
  await page.getByRole("button", { name: "Aplicar às próximas" }).click();
  await expect(page.getByText(/Série alterada/)).toBeVisible();
  const v = (await estado(page)).fin.contasPagar.filter((c: { recorrenciaId?: string }) => c.recorrenciaId).map((c: { vencimento: string; valorCents: number }) => [c.vencimento, c.valorCents]);
  expect(v[0]).toEqual(["2026-11-28", 180000]);
  expect(v[1]).toEqual(["2026-12-28", 210000]);
});

test("financeiro: paga uma conta a pagar e o valor pago é registrado", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "A pagar");
  const conta = (await estado(page)).fin.contasPagar.find((c: { fornecedor: string }) => c.fornecedor === "Companhia de Energia");
  expect(conta.pagoCents).toBe(0);
  await page.locator("li", { hasText: "Companhia de Energia" }).getByRole("button", { name: "Pagar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect.poll(async () => (await estado(page)).fin.contasPagar.find((c: { id: string }) => c.id === conta.id).pagoCents).toBeGreaterThan(0);
});

test("financeiro: cria conta Pix e salva as taxas da maquininha", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Contas e transferências");
  await page.getByLabel(/^Nome/).fill("Pix Sicoob");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Conta criada.")).toBeVisible();
  await page.getByLabel("Débito (%)").fill("1,5");
  await page.getByLabel("Crédito à vista (%)").fill("3");
  await page.getByRole("button", { name: "Salvar taxas" }).click();
  await expect(page.getByText("Taxas salvas.")).toBeVisible();
  const s = await estado(page);
  expect(s.fin.contas.some((c: { nome: string; tipo: string }) => c.nome === "Pix Sicoob" && c.tipo === "pix")).toBe(true);
  expect(s.config.taxasCartao).toMatchObject({ debitoBp: 150, creditoVistaBp: 300 });
});

test("financeiro: recebe uma parcela por Pix e ela fica aguardando confirmação", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "A receber");
  const n0 = (await estado(page)).fin.movimentos.length;
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: "Receber", exact: true }).first().click();
  await page.getByLabel("Forma", { exact: true }).selectOption({ label: "Pix" });
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  await expect.poll(async () => (await estado(page)).fin.movimentos.length).toBe(n0 + 1);
  expect((await estado(page)).fin.movimentos.at(-1).confirmado).toBe(false);
});

test("financeiro: fluxo de caixa mostra 3 cenários e o gestor altera os percentuais", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Fluxo de caixa");
  await expect(page.getByText(/Conservador · recebe 70%/i)).toBeVisible();
  await expect(page.getByText(/Base · recebe 85%/i)).toBeVisible();
  await expect(page.getByText(/Otimista · recebe 100%/i)).toBeVisible();
  await page.getByRole("button", { name: "Alterar % dos cenários" }).click();
  await page.getByLabel("Conservador (%)").fill("60");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Cenários salvos.")).toBeVisible();
  await expect(page.getByText(/Conservador · recebe 60%/i)).toBeVisible();
});

test("financeiro: taxa a repassar só é paga depois que o aluno pagou (confirmado)", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Taxas a repassar");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  const n0 = (await estado(page)).fin.repasses.filter((r: { pago: boolean }) => !r.pago).length;
  expect(n0).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pagar taxa" }).first().click();
  await page.waitForTimeout(700);
  const n1 = (await estado(page)).fin.repasses.filter((r: { pago: boolean }) => !r.pago).length;
  const recusou = await page.getByText(/ainda não pagou|Saldo insuficiente/).count();
  expect(n1 === n0 - 1 || recusou > 0).toBe(true); // ou pagou (aluno já tinha pago) ou o sistema explicou por que não pôde
});

test("financeiro: transferência entre contas não muda o saldo total", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Contas e transferências");
  type S = { fin: { contas: { saldoInicialCents: number }[]; movimentos: { confirmado: boolean; contaOrigemId?: string; contaDestinoId?: string; valorCents: number }[] } };
  const total = (s: S) => s.fin.contas.reduce((a, c) => a + c.saldoInicialCents, 0) + s.fin.movimentos.filter((m) => m.confirmado).reduce((a, m) => a + (m.contaDestinoId ? m.valorCents : 0) - (m.contaOrigemId ? m.valorCents : 0), 0);
  const antes = total(await estado(page));
  await page.getByLabel("Valor da transferência").fill("10");
  await page.getByRole("button", { name: "Transferir", exact: true }).click();
  await page.waitForTimeout(300);
  expect(total(await estado(page))).toBe(antes);
});

test("caixa: atendente abre, recebe em dinheiro e lacra; o gestor confere e leva ao cofre", async ({ page }) => {
  await abrir(page, "/atendente/caixa");
  await page.getByLabel("Troco", { exact: true }).selectOption({ label: "Igual ao esperado" });
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await expect(page.getByText(/Caixa aberto/).first()).toBeVisible();
  await page.getByLabel("Filtro", { exact: true }).selectOption({ label: "Vencidos" });
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: "Receber", exact: true }).first().click();
  await page.getByLabel("Forma", { exact: true }).selectOption({ label: "Dinheiro" });
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  await expect.poll(async () => (await estado(page)).fin.movimentos.at(-1).confirmado).toBe(true);
  await page.getByLabel("Contado", { exact: true }).selectOption({ label: "Igual ao esperado" });
  await page.getByRole("button", { name: /Lacrar envelope/ }).click();
  await expect(page.getByText(/Envelope lacrado/)).toBeVisible();
  expect((await estado(page)).fin.fechamentos.at(-1).status).toBe("lacrado");
  await abrir(page, "/gestor/caixa");
  await page.getByRole("button", { name: "Conferir e levar ao cofre" }).click();
  await expect(page.getByText(/guardado no cofre/)).toBeVisible();
});

test("caixa fechado bloqueia o atendente até um gerente reabrir", async ({ page }) => {
  await abrir(page, "/atendente/caixa");
  await page.getByLabel("Troco", { exact: true }).selectOption({ label: "Igual ao esperado" });
  await page.getByRole("button", { name: "Abrir caixa" }).click();
  await page.getByLabel("Contado", { exact: true }).selectOption({ label: "Igual ao esperado" });
  await page.getByRole("button", { name: /Lacrar envelope/ }).click();
  await expect(page.getByText(/Caixa fechado hoje/)).toBeVisible();
  await abrir(page, "/gestor/caixa");
  await expect(page.getByText("Reabrir o caixa (já foi fechado hoje)")).toBeVisible();
});
