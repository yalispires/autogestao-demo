import { expect, test } from "@playwright/test";
import { abrir, comDemo } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

test("cada perfil entra no seu painel, e os três são diferentes", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await expect(page.getByRole("heading", { name: "Visão geral", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comparativo entre unidades" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Minha lista de trabalho" })).toHaveCount(0);

  await abrir(page, "/gerente/painel");
  await expect(page.getByRole("heading", { name: "Gestão da unidade", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Equipe", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comparativo entre unidades" })).toHaveCount(0);

  await abrir(page, "/atendente/painel");
  await expect(page.getByRole("heading", { name: "Meu dia", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Minha lista de trabalho/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Equipe", exact: true })).toHaveCount(0);
});

test("atendente não vê dinheiro da empresa nem comissão de outros", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await expect(page.getByText("Saldo financeiro disponível")).toHaveCount(0);
  await expect(page.getByText("Projeção de caixa")).toHaveCount(0);
  await expect(page.getByText("Só você vê este quadro.")).toBeVisible();
});

test("ações rápidas continuam levando aos fluxos existentes nos três painéis", async ({ page }) => {
  test.setTimeout(90_000); // são 21 idas e voltas; no limite padrão de 30 s falhava com o computador ocupado
  const destinos: [string, RegExp][] = [["Novo orçamento", /\/orcamentos/], ["Matrícula completa", /\/matricula/], ["Venda rápida", /\/venda-rapida/], ["Agendar aula", /\/agenda/], ["Receber pagamento", /\/caixa/], ["Marcar exame", /\/exames/], ["Nova pendência", /\/pendencias/]];
  for (const perfil of ["gestor", "gerente", "atendente"]) {
    for (const [nome, rota] of destinos) {
      await abrir(page, `/${perfil}/painel`);
      await page.getByRole("button", { name: "Ações rápidas", exact: true }).click();
      await page.getByRole("list", { name: "Ações rápidas" }).getByRole("button", { name: nome }).click();
      await expect(page).toHaveURL(rota);
    }
  }
});

test("receber pagamento abre a busca de aluno no caixa; sem o atalho, a tela fica enxuta", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await page.getByRole("button", { name: "Ações rápidas", exact: true }).click();
  await page.getByRole("list", { name: "Ações rápidas" }).getByRole("button", { name: "Receber pagamento" }).click();
  await expect(page.getByRole("heading", { name: "Receber de um aluno" })).toBeVisible();
  await abrir(page, "/atendente/caixa");
  await expect(page.getByRole("heading", { name: "Receber de um aluno" })).toHaveCount(0);
});

test("gestor: número financeiro abre a lista de onde ele vem e fecha com Esc", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.getByRole("button", { name: /Vendas comerciais:/ }).click();
  await expect(page.getByRole("dialog", { name: "Vendas comerciais" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("gestor define a meta do mês e o progresso aparece", async ({ page }) => {
  await abrir(page, "/gestor/painel");
  await page.getByRole("textbox", { name: "Meta mensal de vendas" }).fill("20000");
  await page.getByRole("button", { name: "Salvar meta" }).click();
  await expect(page.getByText("Meta salva.")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Progresso da meta comercial" })).toBeVisible();
  await abrir(page, "/gerente/painel");
  await expect(page.getByText("A meta desta unidade ainda não foi definida pelo gestor.")).toBeVisible();
});

test("atendente: o número de atividades abre a lista filtrada e a tarefa abre o registro", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  await page.getByRole("button", { name: /Documentos pendentes:/ }).click();
  await expect(page.getByRole("combobox", { name: "Mostrar" })).toHaveValue("documentacao");
});

test("os três painéis abrem sem erro no navegador e sem rolagem horizontal no celular", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  await page.setViewportSize({ width: 390, height: 800 });
  for (const perfil of ["gestor", "gerente", "atendente"]) {
    await abrir(page, `/${perfil}/painel`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra, `rolagem horizontal em ${perfil}`).toBeLessThanOrEqual(1);
  }
  expect(erros).toEqual([]);
});

test("instrutor e aluno continuam com as suas telas iniciais", async ({ page }) => {
  await abrir(page, "/instrutor/painel");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await abrir(page, "/aluno/painel");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
