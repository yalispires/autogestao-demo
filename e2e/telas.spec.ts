import { expect, test } from "@playwright/test";
import { perfis } from "../src/lib/profiles";
import { comDemo } from "./util";

// Fumaça: toda tela de todos os perfis abre, mostra conteúdo e não gera erro no navegador.
for (const perfil of Object.values(perfis)) {
  test.describe(`telas do perfil ${perfil.id}`, () => {
    for (const item of perfil.nav) {
      // Telas guardadas por permissão aparecem para o atendente como aviso (testado em sistema.spec.ts).
      const guardada = perfil.id === "atendente" && ["indicadores", "relatorios", "auditoria"].includes(item.slug);
      test(`${item.label} (/${perfil.id}/${item.slug})`, async ({ page }) => {
        await comDemo(page);
        const erros: string[] = [];
        page.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));
        page.on("console", (m) => { if (m.type() === "error") erros.push(`console: ${m.text()}`); });
        const r = await page.goto(`/${perfil.id}/${item.slug}`);
        expect(r?.status()).toBe(200);
        const main = page.locator("main");
        await expect(main).not.toBeEmpty();
        if (!guardada) await expect(main).not.toContainText("Módulo planejado");
        await expect(page.getByText("Application error")).toHaveCount(0);
        await page.waitForLoadState("networkidle");
        expect(erros, erros.join("\n")).toEqual([]);
      });
    }
  });
}

test("rota inexistente e perfil inválido dão 404", async ({ page }) => {
  expect((await page.goto("/gestor/nao-existe"))?.status()).toBe(404);
  expect((await page.goto("/atendente/configuracoes"))?.status()).toBe(404);
  expect((await page.goto("/perfil-falso/painel"))?.status()).toBe(404);
});

test("página inicial leva a cada perfil", async ({ page }) => {
  await comDemo(page);
  await page.goto("/");
  for (const p of Object.values(perfis)) await expect(page.getByRole("link", { name: new RegExp(p.nome) }).first()).toBeVisible();
});
