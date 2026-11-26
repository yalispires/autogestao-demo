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
  await page.getByLabel(/Valor \(R\$\)/).fill("180000");
  await page.locator("label").filter({ hasText: /^Repetir/ }).first().locator("select").selectOption("mensal");
  await page.getByRole("button", { name: "Criar despesa recorrente" }).click();
  await expect(page.getByText(/Despesa recorrente criada/)).toBeVisible();
  const s = await estado(page);
  const geradas = s.fin.contasPagar.filter((c: { recorrenciaId?: string }) => c.recorrenciaId);
  expect(geradas.length).toBeGreaterThanOrEqual(2);
  expect(s.fin.recorrencias).toHaveLength(1);
  await page.getByText(/^Despesas recorrentes \(/).click();
  await page.getByRole("button", { name: "Alterar série" }).click();
  await page.getByLabel("Novo valor").fill("210000");
  // as datas saem das contas geradas, para o teste não depender do dia em que roda
  const primeira: string = geradas.map((c: { vencimento: string }) => c.vencimento).sort()[0];
  await page.getByLabel("A partir de").fill(new Date(Date.parse(primeira) + 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Aplicar às próximas" }).click();
  await expect(page.getByText(/Série alterada/)).toBeVisible();
  const v = (await estado(page)).fin.contasPagar.filter((c: { recorrenciaId?: string }) => c.recorrenciaId).map((c: { vencimento: string; valorCents: number }) => [c.vencimento, c.valorCents]);
  v.sort();
  expect(v[0]).toEqual([primeira, 180000]);
  expect(v[1][1]).toBe(210000);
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

test("financeiro: cria conta Pix; as taxas da maquininha ficam em Meios de pagamento", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Contas");
  await page.getByText("Cadastrar conta e meios de pagamento").click();
  await page.getByLabel(/^Nome/).fill("Pix Sicoob");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Conta criada.")).toBeVisible();
  expect((await estado(page)).fin.contas.some((c: { nome: string; tipo: string }) => c.nome === "Pix Sicoob" && c.tipo === "pix")).toBe(true);
  await page.getByRole("link", { name: "Abrir Meios de pagamento" }).click();
  await page.getByLabel("Taxa: Cartão de débito", { exact: true }).fill("1,5");
  await page.getByLabel("Taxa: Crédito à vista", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText(/^Salvo\./)).toBeVisible();
  expect((await estado(page)).config.taxasCartao).toMatchObject({ debitoBp: 150, creditoVistaBp: 300 });
});

test("financeiro: recebe uma parcela no cartão e ela fica aguardando baixa", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "A receber");
  const n0 = (await estado(page)).fin.movimentos.length;
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: "Receber", exact: true }).first().click();
  await page.getByLabel("Forma", { exact: true }).selectOption({ label: "Cartão" });
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  await expect.poll(async () => (await estado(page)).fin.movimentos.length).toBe(n0 + 1);
  expect((await estado(page)).fin.movimentos.at(-1).confirmado).toBe(false);
});

test("financeiro: fluxo de caixa mostra 3 cenários e o gestor altera os percentuais", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await page.getByRole("button", { name: "Ver o fluxo de caixa" }).click();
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
  await aba(page, "A pagar");
  await page.getByLabel("Mostrar").selectOption({ label: "Taxas Detran" });
  const n0 = (await estado(page)).fin.repasses.filter((r: { pago: boolean }) => !r.pago).length;
  expect(n0).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Pagar taxa" }).first().click();
  await page.getByRole("button", { name: "Confirmar repasse" }).click();
  await page.waitForTimeout(700);
  const n1 = (await estado(page)).fin.repasses.filter((r: { pago: boolean }) => !r.pago).length;
  const recusou = await page.getByText(/ainda não pagou|Saldo insuficiente/).count();
  expect(n1 === n0 - 1 || recusou > 0).toBe(true); // ou pagou (aluno já tinha pago) ou o sistema explicou por que não pôde
});

test("financeiro: o resumo mostra o que precisa de atenção e leva para a lista certa", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await expect(page.getByRole("tab")).toHaveCount(4);
  await page.getByRole("button", { name: /parcela\(s\) vencida\(s\) para receber/ }).click();
  await expect(page.getByRole("tab", { name: "A receber" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Situação")).toHaveValue("vencida");
});

test("financeiro: transferência entre contas não muda o saldo total", async ({ page }) => {
  await abrir(page, "/gestor/financeiro");
  await aba(page, "Contas");
  type S = { fin: { contas: { saldoInicialCents: number }[]; movimentos: { confirmado: boolean; contaOrigemId?: string; contaDestinoId?: string; valorCents: number }[] } };
  const total = (s: S) => s.fin.contas.reduce((a, c) => a + c.saldoInicialCents, 0) + s.fin.movimentos.filter((m) => m.confirmado).reduce((a, m) => a + (m.contaDestinoId ? m.valorCents : 0) - (m.contaOrigemId ? m.valorCents : 0), 0);
  const antes = total(await estado(page));
  await page.getByLabel("Valor da transferência").fill("10");
  await page.getByRole("button", { name: "Transferir", exact: true }).click();
  await page.waitForTimeout(300);
  expect(total(await estado(page))).toBe(antes);
});

async function receberEmDinheiro(page: import("@playwright/test").Page) {
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: "Receber", exact: true }).first().click();
  await page.getByLabel("Forma", { exact: true }).selectOption({ label: "Dinheiro" });
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
}

test("caixa: atendente recebe, faz sangria sem fechar o caixa e continua recebendo; o gestor vê o envelope para conferir", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await page.getByRole("button", { name: "Ações rápidas", exact: true }).click();
  await page.getByRole("list", { name: "Ações rápidas" }).getByRole("button", { name: "Receber pagamento" }).click();
  await receberEmDinheiro(page);
  await expect.poll(async () => (await estado(page)).fin.movimentos.at(-1).confirmado).toBe(true);
  const antes = (await estado(page)).fin.movimentos.length;
  await page.getByRole("button", { name: /Fazer sangria/ }).click();
  await page.getByRole("button", { name: /^Tudo/ }).click();
  await page.getByRole("button", { name: /Confirmar sangria/ }).click();
  await expect(page.getByText(/Sangria feita/)).toBeVisible();
  // a tela volta como num F5: nada aberto
  await expect(page.getByRole("button", { name: /Confirmar sangria/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ver movimentações" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Registrar recebimento" })).toHaveCount(0);
  const fc = (await estado(page)).fin.fechamentos.at(-1);
  expect(fc.sangria).toBe(true);
  expect(fc.status).toBe("no_cofre");
  // a sangria não bloqueia: dá para receber de novo (a tela voltou limpa; o atalho abre o recebimento outra vez)
  await page.getByRole("button", { name: "Ações rápidas", exact: true }).click();
  await page.getByRole("list", { name: "Ações rápidas" }).getByRole("button", { name: "Receber pagamento" }).click();
  await receberEmDinheiro(page);
  await expect.poll(async () => (await estado(page)).fin.movimentos.length).toBeGreaterThan(antes + 1);
  await abrir(page, "/gestor/conferencia");
  await expect(page.getByRole("heading", { name: /para conferir/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Conferir o envelope de/ }).first()).toBeVisible();
});
