import { expect, test, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

const variavel = (page: Page, nome: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), nome);
const fundoDo = (page: Page, nome: string) => page.getByRole("button", { name: nome }).first().evaluate((e) => getComputedStyle(e).backgroundColor);
/** razão de contraste entre o fundo calculado e o branco do texto */
const contrasteComBranco = (rgb: string) => { const [r, g, b] = rgb.match(/\d+/g)!.slice(0, 3).map((v) => { const s = Number(v) / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05); };

async function abrirIdentidade(page: Page) {
  await abrir(page, "/gestor/configuracoes");
  await page.getByRole("tab", { name: "Empresa" }).click();
}
const hex = (page: Page, qual: "primária" | "secundária") => page.getByLabel(`Cor ${qual}: código HEX`);

test("sem personalização vale o laranja e o azul do AutoGestão", async ({ page }) => {
  await abrirIdentidade(page);
  expect(await variavel(page, "--marca-700")).toBe("#c2410c");
  expect(await variavel(page, "--apoio-800")).toBe("#16324f");
  await expect(hex(page, "primária")).toHaveValue("#F97316");
});

test("a pré-visualização muda na hora, só salva no botão e vale para todos os perfis", async ({ page }) => {
  await abrirIdentidade(page);
  await hex(page, "primária").fill("#7C3AED");
  await hex(page, "secundária").fill("#14532D");
  await expect.poll(() => variavel(page, "--marca-500")).toBe("#7c3aed");
  expect((await estado(page)).config.identidades ?? {}).toEqual({});
  await page.getByLabel("Nome comercial da empresa").fill("Autoescola Violeta");
  await page.getByRole("button", { name: "Salvar personalização" }).click();
  await expect(page.locator("#baloes")).toContainText("Personalização salva");
  expect((await estado(page)).config.identidades["empresa-1"]).toMatchObject({ primaria: "#7C3AED", secundaria: "#14532D" });
  for (const rota of ["/atendente/painel", "/gerente/painel", "/instrutor/painel", "/aluno/painel"]) {
    await abrir(page, rota);
    await expect.poll(() => variavel(page, "--marca-500"), rota).toBe("#7c3aed");
  }
  await abrir(page, "/atendente/painel");
  await expect(page.getByRole("button", { name: "Novo orçamento" }).first()).toBeVisible();
  expect(contrasteComBranco(await fundoDo(page, "Novo orçamento"))).toBeGreaterThanOrEqual(4.5);
});

test("sair sem salvar volta às cores salvas", async ({ page }) => {
  await abrirIdentidade(page);
  await hex(page, "primária").fill("#0EA5E9");
  await expect.poll(() => variavel(page, "--marca-500")).toBe("#0ea5e9");
  await page.getByRole("tab", { name: "Permissões" }).click();
  await expect.poll(() => variavel(page, "--marca-500")).toBe("#f97316");
});

test("cor muito clara é escurecida nos botões e a pessoa é avisada; cor mal escrita é apontada", async ({ page }) => {
  await abrirIdentidade(page);
  await hex(page, "primária").fill("#FFEB3B");
  await expect(page.getByText(/clara demais para texto/)).toBeVisible();
  // o botão troca de cor com uma transição curta: espera ela terminar
  await expect.poll(async () => contrasteComBranco(await fundoDo(page, "Salvar personalização"))).toBeGreaterThanOrEqual(4.5);
  await hex(page, "primária").fill("#12");
  await expect(page.getByText(/Use o formato #RRGGBB/)).toBeVisible();
});

test("restaurar o padrão pede confirmação e apaga só as cores", async ({ page }) => {
  await abrirIdentidade(page);
  await hex(page, "primária").fill("#7C3AED");
  await page.getByRole("button", { name: "Salvar personalização" }).click();
  await page.getByRole("button", { name: "Restaurar padrão AutoGestão" }).click();
  await page.getByRole("button", { name: "Sim, restaurar" }).click();
  await expect.poll(() => variavel(page, "--marca-500")).toBe("#f97316");
  expect((await estado(page)).config.identidades).toEqual({});
});

test("a logomarca enviada sugere as cores dela e aparece no menu depois de salvar", async ({ page }) => {
  await abrirIdentidade(page);
  // logomarca de teste desenhada no navegador: fundo branco, metade azul e um terço verde
  const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 120; c.height = 60; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, 120, 60); x.fillStyle = "#1d4ed8"; x.fillRect(0, 0, 60, 60); x.fillStyle = "#15803d"; x.fillRect(60, 0, 36, 60); return c.toDataURL("image/png").split(",")[1]; });
  await page.getByLabel("Arquivo da logomarca").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByText("Cores encontradas na logomarca")).toBeVisible();
  await page.getByRole("button", { name: /Usar #1D4ED8 como cor primária/ }).click();
  await expect(hex(page, "primária")).toHaveValue("#1D4ED8");
  await page.getByRole("button", { name: "Salvar personalização" }).click();
  await expect(page.getByRole("complementary").getByRole("img")).toHaveCount(1);
});

test("quem não tem permissão não vê como mudar", async ({ page }) => {
  await abrir(page, "/gerente/cadastros");
  await page.getByRole("tab", { name: "Empresa" }).click();
  await expect(page.getByText("Só o gestor, ou quem ele autorizar, altera a identidade visual.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvar personalização" })).toBeDisabled();
  await expect(hex(page, "primária")).toBeDisabled();
});
