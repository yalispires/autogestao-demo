import { expect, test } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

test("venda rápida: vende um item avulso para um aluno cadastrado", async ({ page }) => {
  await abrir(page, "/gestor/venda-rapida");
  const antes = (await estado(page)).vendas.length;
  // A venda rápida abre só com a 1ª pergunta; cada etapa aparece quando a anterior está respondida.
  await expect(page.getByText("O que está vendendo?")).toHaveCount(0);
  await page.getByLabel("Tipo de cliente", { exact: true }).selectOption({ label: "Aluno já cadastrado" });
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: /Joana Alves/ }).first().click();
  await expect(page.getByText("O que está vendendo?")).toBeVisible();
  await expect(page.getByText("Contratado por")).toHaveCount(0);
  await page.getByLabel("Tipo de item", { exact: true }).selectOption({ label: "Item de serviço" });
  await page.getByLabel("Item de serviço").selectOption({ label: "SIMULADO IMPRESSO — R$ 80,00" });
  await page.getByRole("button", { name: "Adicionar" }).click();
  // quem vendeu começa sem escolha e é obrigatório
  await expect(page.getByRole("button", { name: "Registrar venda" })).toBeDisabled();
  await expect(page.getByText("Selecione quem vendeu para registrar.")).toBeVisible();
  await page.getByLabel("Contratado por", { exact: true }).selectOption({ label: "Marcos" });
  await page.getByRole("button", { name: "Registrar venda" }).click();
  await expect.poll(async () => (await estado(page)).vendas.length).toBe(antes + 1);
  const v = (await estado(page)).vendas.at(-1);
  expect(v.tipo).toBe("venda_rapida");
  expect(v.comercialCents).toBe(8000);
  expect(v.pagamentoPendente).toBe(true); // a forma de pagamento é definida no caixa do aluno
});

test("orçamento: cadastra com CPF válido e aparece na lista", async ({ page }) => {
  await abrir(page, "/gestor/orcamentos");
  const n0 = (await estado(page)).orcamentos.length;
  await page.getByRole("button", { name: "+ Novo orçamento" }).click();
  await page.getByLabel(/Nome do aluno/).fill("Teste Automatizado");
  await page.getByLabel(/CPF/).fill("52998224725");
  await page.getByLabel(/Celular/).fill("33999990000");
  await page.getByLabel("Unidade *").selectOption({ index: 1 });
  await page.getByLabel("Como soube do CFC *").selectOption({ label: "Instagram" });
  await page.getByLabel(/Data de validade/).fill("2026-12-31");
  await page.getByLabel(/Serviço pretendido/).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Novo orçamento" }).last().click();
  await expect.poll(async () => (await estado(page)).orcamentos.length).toBe(n0 + 1);
  expect((await estado(page)).leads.some((l: { nome: string }) => l.nome === "Teste Automatizado")).toBe(true);
});

test("orçamento recusa CPF inválido", async ({ page }) => {
  await abrir(page, "/gestor/orcamentos");
  const n0 = (await estado(page)).orcamentos.length;
  await page.getByRole("button", { name: "+ Novo orçamento" }).click();
  await page.getByLabel(/Nome do aluno/).fill("CPF Errado");
  await page.getByLabel(/CPF/).fill("11111111111");
  await page.getByLabel(/Celular/).fill("33999990000");
  await page.getByLabel("Unidade *").selectOption({ index: 1 });
  await page.getByLabel("Como soube do CFC *").selectOption({ label: "Instagram" });
  await page.getByLabel(/Data de validade/).fill("2026-12-31");
  await page.getByLabel(/Serviço pretendido/).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Adicionar" }).click();
  await page.getByRole("button", { name: "Novo orçamento" }).last().click();
  expect((await estado(page)).orcamentos.length).toBe(n0);
});

test("alunos: pesquisa por nome e abre a ficha com o aviso de atraso", async ({ page }) => {
  await abrir(page, "/gestor/alunos");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("Marta");
  await page.getByText("Marta Freitas").first().click();
  await expect(page.getByText("AL-000003").first()).toBeVisible();
  await expect(page.getByText(/em atraso/i).first()).toBeVisible();
});

test("alunos: pesquisa curta pede mais letras e '*' lista todos", async ({ page }) => {
  await abrir(page, "/gestor/alunos");
  const campo = page.getByPlaceholder(/Nome, CPF ou ID/);
  await campo.fill("ma");
  await expect(page.getByText(/Digite pelo menos 3 letras/)).toBeVisible();
  await campo.fill("*");
  await expect(page.getByText("Lista completa: 3 resultado(s).")).toBeVisible();
});

test("matrícula completa: abre o roteiro do zero", async ({ page }) => {
  await abrir(page, "/gestor/matricula");
  await page.getByRole("button", { name: "Começar do zero" }).click();
  await expect(page.getByLabel(/Nome/).first()).toBeVisible();
});

test("autoria das vendas e contratos listam registros", async ({ page }) => {
  await abrir(page, "/gestor/vendas");
  await expect(page.locator("main")).toContainText(/Venda|venda/);
  await abrir(page, "/gestor/contratos");
  await page.getByLabel("Filtro", { exact: true }).selectOption({ label: "A assinar" });
  await expect(page.getByText(/Digite pelo menos 3 letras|resultado/)).toBeVisible();
});
