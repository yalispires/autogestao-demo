import { expect, test } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

test("o resultado aparece em balão flutuante, fecha no X e volta se o mesmo erro se repetir", async ({ page }) => {
  await abrir(page, "/gestor/pagamentos");
  await page.getByLabel("Dias até a baixa: Pix").fill("99");
  const salvar = page.getByRole("button", { name: "Salvar", exact: true });
  await salvar.click();
  const balao = page.locator("#baloes").getByRole("alert");
  await expect(balao).toContainText("O prazo da baixa vai de 0 a 60 dias.");
  await expect(page.locator("#baloes")).toHaveCSS("position", "fixed");
  await balao.getByRole("button", { name: "Fechar aviso" }).click();
  await expect(balao).toHaveCount(0);
  await salvar.click();
  await expect(balao).toBeVisible();
  await page.getByLabel("Dias até a baixa: Pix").fill("0");
  await page.getByLabel("Baixa: Pix", { exact: true }).selectOption({ label: "Depende de autorização" });
  await salvar.click();
  await expect(page.locator("#baloes").getByRole("status")).toContainText("Salvo.");
});

test("aluno marca os horários em que pode e a equipe lê o recado na ficha e na agenda", async ({ page }) => {
  await abrir(page, "/gestor/agenda");
  // aluno dos dados de exemplo já aprovado na prova escrita
  const s = await estado(page);
  const exame = s.agenda.exames.find((e: { tipo: string; status: string }) => e.tipo === "teorico" && e.status === "aprovado");
  const id = exame.alunoId as string;
  const nome = s.alunos.find((a: { id: string }) => a.id === id).nome as string;
  await abrir(page, "/gestor/alunos");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByRole("button", { name: new RegExp(nome) }).first().click();
  await page.getByRole("tab", { name: "Prática", exact: true }).click();
  await page.getByRole("button", { name: /Preencher questionário|Alterar respostas/ }).click();
  const quadro = page.getByRole("group", { name: /Em quais horários/ });
  await expect(quadro.getByRole("button", { name: /^Sábado/ })).toHaveCount(0);
  await quadro.getByRole("button", { name: "Limpar" }).click();
  await quadro.getByRole("button", { name: "Segunda às 07:00" }).click();
  await quadro.getByRole("button", { name: "Segunda às 11:00" }).click();
  await quadro.getByRole("button", { name: "Sexta: dia inteiro" }).click();
  await page.getByLabel(/Algo que a gente precisa saber/).fill("Preciso treinar baliza");
  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(page.getByText("Segunda: 07:00, 11:00")).toBeVisible();
  await expect(page.getByText("Sexta: o dia inteiro")).toBeVisible();
  const salvo = (await estado(page)).interesses.find((i: { alunoId: string }) => i.alunoId === id);
  expect(salvo.horarios["1"]).toEqual(["07:00", "11:00"]);
  await expect(page.getByText("Recado do aluno: Preciso treinar baliza")).toBeVisible();
});

test("o quadro de horários cabe no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await abrir(page, "/aluno/painel");
  const botao = page.getByRole("button", { name: /Preencher questionário|Alterar respostas/ });
  if (await botao.count()) await botao.click();
  if (await page.getByRole("group", { name: /Em quais horários/ }).count()) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(361);
  }
});
