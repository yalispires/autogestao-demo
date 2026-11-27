import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });
const abaAtiva = (page: Page, nome: string) => expect(page.getByRole("tab", { name: nome })).toHaveAttribute("aria-selected", "true");

test("alerta de parcelas vencidas abre A receber já em Vencidas, e atualizar mantém", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.getByRole("button", { name: "Cobrar", exact: true }).click();
  await expect(page).toHaveURL(/financeiro\?ir=/);
  await abaAtiva(page, "A receber");
  await expect(page.getByLabel("Situação")).toHaveValue("vencida");
  await page.reload();
  await page.locator("html[data-pronto]").waitFor({ state: "attached" });
  await abaAtiva(page, "A receber");
  await expect(page.getByLabel("Situação")).toHaveValue("vencida");
});

test("contas a pagar vencidas abre A pagar", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.getByRole("button", { name: "Ver contas", exact: true }).click();
  await abaAtiva(page, "A pagar");
});

test("painel: unidade e período seguem para a análise e continuam ao voltar", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.getByLabel("Período", { exact: true }).selectOption({ label: "Mês anterior" });
  await page.getByLabel("Unidade", { exact: true }).first().selectOption({ label: "Norte" });
  await page.getByRole("button", { name: /^Norte: .*Abrir análise/ }).click();
  await expect(page).toHaveURL(/indicadores\?ir=/);
  await expect(page.getByLabel("Período", { exact: true })).toHaveValue("mes_anterior");
  await expect(page.getByLabel("Unidade", { exact: true }).locator("option:checked")).toHaveText("Norte");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
  await expect(page.getByLabel("Período", { exact: true })).toHaveValue("mes_anterior");
  await expect(page.getByLabel("Unidade", { exact: true }).first().locator("option:checked")).toHaveText("Norte");
});

test("gerente: exames a registrar abre os resultados, e negociações em aberto bate com a lista", async ({ page }) => {
  await abrir(page, "/gerente/painel");
  await page.getByRole("button", { name: /^Exames a registrar/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Lançar os resultados" }).click();
  await abaAtiva(page, "Resultados");
  await abrir(page, "/gerente/painel");
  const cartao = page.getByRole("button", { name: /^Negociações em aberto: \d+/ });
  const n = Number((await cartao.getAttribute("aria-label"))!.match(/: (\d+)/)![1]);
  await cartao.click();
  const janela = page.getByRole("dialog", { name: `Negociações em aberto (${n})` });
  await expect(janela.getByRole("listitem")).toHaveCount(n);
  await janela.getByRole("button", { name: "Abrir a Central de Propostas" }).click();
  await abaAtiva(page, "Acompanhamento");
  await expect(page.getByRole("heading", { name: `Oportunidades (${n})` })).toBeVisible();
});

test("atendente: o retorno da lista de trabalho abre a negociação (não um orçamento novo)", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await page.getByRole("button", { name: /^Retornar contato: .*Abrir/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cadastro de orçamento" })).toHaveCount(0);
});

test("a mesma ação rápida funciona de novo na própria tela", async ({ page }) => {
  await abrir(page, "/gestor/orcamentos");
  const fab = async () => { await page.getByRole("button", { name: "Ações rápidas", exact: true }).click(); await page.getByRole("list", { name: "Ações rápidas" }).getByRole("button", { name: "Novo orçamento" }).click(); };
  await fab();
  await expect(page.getByRole("heading", { name: "Cadastro de orçamento" })).toBeVisible();
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await fab();
  await expect(page.getByRole("heading", { name: "Cadastro de orçamento" })).toBeVisible();
});

test("gerente não recebe botão para a conferência que não pode abrir", async ({ page }) => {
  await abrir(page, "/gerente/pendencias");
  await expect(page.getByText(/Conferir .*envelope/).first()).toBeVisible();
  const cartoes = page.locator("li", { hasText: /Conferir .*envelope/ });
  await expect(cartoes.first().getByRole("button", { name: "Resolver" })).toHaveCount(0);
  expect((await estado(page)).pendencias).toBeDefined();
});

test("endereço antigo do CRM leva à Central de Propostas", async ({ page }) => {
  await abrir(page, "/gestor/crm");
  await expect(page).toHaveURL(/gestor\/orcamentos/);
  await expect(page.getByRole("heading", { name: "Central de Propostas" })).toBeVisible();
});

test("endereço digitado não abre tela fora do perfil", async ({ page }) => {
  for (const rota of ["/aluno/financeiro-geral", "/instrutor/caixa", "/atendente/comissoes"]) {
    const r = await page.goto(rota);
    expect(r!.status(), rota).toBe(404);
  }
});
