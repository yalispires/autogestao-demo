import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

// os dados de exemplo trazem aulas manuais: a grade padrão é a de um carro manual (o HB20 é automático)
async function abrirGrade(page: Page, aluno: string, veiculo = /MOBI/) {
  await abrir(page, "/gestor/agenda");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByText(aluno).first().click();
  await page.getByRole("button", { name: veiculo }).first().click();
  await page.locator("select").filter({ hasText: "5ª semana" }).selectOption({ label: "5ª semana · 23/11 a 28/11" });
}

test("agenda: aluno com parcela em atraso há mais de 5 dias não consegue agendar", async ({ page }) => {
  await abrir(page, "/gestor/agenda");
  await page.getByPlaceholder(/Nome, CPF ou ID/).fill("*");
  await page.getByText("Joana Alves").first().click();
  await expect(page.getByText(/novos agendamentos bloqueados/)).toBeVisible();
  await page.getByRole("button", { name: /HB20/ }).first().click();
  await expect(page.getByText("sem saldo").first()).toBeVisible();
});

test("agenda: marca uma aula num horário livre e desmarca", async ({ page }) => {
  await abrirGrade(page, "Caio Ribeiro");
  const n0 = (await estado(page)).agenda.aulas.filter((a: { status: string }) => a.status === "agendada").length;
  await page.getByRole("button", { name: "✔" }).first().click();
  await expect.poll(async () => (await estado(page)).agenda.aulas.filter((a: { status: string }) => a.status === "agendada").length).toBe(n0 + 1);
  const aula = (await estado(page)).agenda.aulas.at(-1);
  expect(aula).toMatchObject({ status: "agendada", instrutorId: expect.any(String), veiculoId: "VE2" });
  // desmarcar: clica na aula marcada (nome do aluno) com a ação padrão "Marcar / desmarcar"
  await page.getByRole("button", { name: /Caio/ }).first().click();
  await page.getByText("A pedido do aluno", { exact: true }).locator("xpath=..").getByRole("button", { name: "Desmarcar" }).click();
  await expect.poll(async () => (await estado(page)).agenda.aulas.filter((a: { status: string }) => a.status === "cancelada").length).toBeGreaterThan(0);
});

test("agenda: horário já ocupado não aceita outra aula do mesmo instrutor", async ({ page }) => {
  await abrirGrade(page, "Caio Ribeiro");
  await page.getByRole("button", { name: "✔" }).first().click();
  await expect.poll(async () => (await estado(page)).agenda.aulas.length).toBeGreaterThan(0);
  const ocupadas = (await estado(page)).agenda.aulas.filter((a: { status: string; data: string; hora: string; instrutorId: string }) => a.status === "agendada");
  const chaves = ocupadas.map((a: { data: string; hora: string; instrutorId: string }) => `${a.data} ${a.hora} ${a.instrutorId}`);
  expect(new Set(chaves).size).toBe(chaves.length); // nenhum instrutor com duas aulas no mesmo horário
});

test("agenda: presença só é liberada no horário da aula", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-21T09:00:00")); // a data dos dados de demonstração
  await abrirGrade(page, "Caio Ribeiro");
  await page.getByRole("button", { name: "✔" }).first().click();
  await expect.poll(async () => (await estado(page)).agenda.aulas.filter((a: { status: string }) => a.status === "agendada").length).toBeGreaterThan(0);
  await page.getByRole("button", { name: /Caio/ }).first().click();
  await expect(page.getByText("libera no horário da aula")).toBeVisible();
  await expect(page.getByRole("button", { name: /Realizada/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Faltou" })).toBeDisabled();
});

test("exames: aba Resultados exige filtrar e mostra o resumo; relatório só aparece após Visualizar", async ({ page }) => {
  await abrir(page, "/gestor/exames");
  await page.getByRole("tab", { name: "Resultados" }).click();
  await expect(page.locator("main")).toContainText(/Exames|Aproveitamento|Agendado/);
  await page.getByRole("tab", { name: "Relatório" }).click();
  await expect(page.getByRole("button", { name: "Visualizar" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Imprimir/ })).toHaveCount(0); // só depois de visualizar
  await page.getByRole("button", { name: "Visualizar" }).click();
  await expect(page.getByRole("button", { name: /Imprimir/ })).toBeVisible();
});

test("exames: cadastro pede pesquisa do aluno antes de marcar", async ({ page }) => {
  await abrir(page, "/gestor/exames");
  await page.getByPlaceholder(/Nome, CPF ou ID/).first().fill("*");
  await expect(page.getByText(/Lista completa: 3 resultado/)).toBeVisible();
});

test("datas passadas: o gerente só lança quando o gestor libera; a antiga chave das Regras saiu", async ({ page }) => {
  await abrir(page, "/gestor/regras");
  await expect(page.getByText("Atendente pode lançar e alterar aulas retroativas")).toHaveCount(0);
  await abrir(page, "/gestor/configuracoes");
  const doGerente = page.getByRole("checkbox", { name: "Gerente: Lançar em datas passadas" });
  await expect(doGerente).not.toBeChecked();
  await doGerente.check();
  await expect.poll(async () => (await estado(page)).permissoes?.cargos?.gerente?.conceder).toContain("retroativo");
});

test("regras de agenda: atendente não altera regras", async ({ page }) => {
  await abrir(page, "/atendente/painel");
  expect((await page.goto("/atendente/regras"))?.status()).toBe(404);
});

test("pendências: cria uma pendência manual, inicia e conclui", async ({ page }) => {
  await abrir(page, "/gestor/pendencias");
  const n0 = (await estado(page)).pendencias.length;
  await page.getByRole("button", { name: "+ Nova pendência" }).click();
  await page.getByLabel("O que precisa ser feito? *").fill("Ligar para o aluno de teste");
  await page.getByRole("button", { name: "Criar pendência" }).click();
  await expect.poll(async () => (await estado(page)).pendencias.length).toBe(n0 + 1);
  const linha = page.locator("li", { hasText: "Ligar para o aluno de teste" });
  await linha.getByRole("button", { name: "Iniciar" }).click();
  await expect.poll(async () => (await estado(page)).pendencias.at(-1).status).toBe("em_andamento");
  await linha.getByRole("button", { name: "Concluir" }).click();
  await expect.poll(async () => (await estado(page)).pendencias.at(-1).status).toBe("concluida");
});
