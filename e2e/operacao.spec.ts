import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { abrir, campo, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

// ---------------- Frota ----------------
test("frota: programa uma viagem de prova (ida e volta) para um veículo livre", async ({ page }) => {
  await abrir(page, "/gestor/frota");
  const n0 = (await estado(page)).frota.viagens.length;
  await page.getByRole("tab", { name: "Nova viagem" }).click();
  await campo(page, "Veículo").selectOption({ label: "Moto: FACTOR 4D56 · A" });
  await campo(page, "Dia da saída").fill("2026-12-02");
  await campo(page, "Hora da saída").fill("07:00");
  await campo(page, "Vai para").selectOption("Serra");
  // primeira viagem entre duas cidades: o sistema pede a distância (fica salva para as próximas)
  await page.getByRole("button", { name: "Salvar km" }).click();
  await campo(page, "Prova começa").fill("09:00");
  await campo(page, "Prova termina").fill("10:00");
  await campo(page, "Quem leva").selectOption({ label: "Rafael Torres" });
  await page.getByRole("button", { name: "Programar viagem" }).last().click();
  await expect.poll(async () => (await estado(page)).frota.viagens.length).toBe(n0 + 2);
  const novas = (await estado(page)).frota.viagens.slice(-2);
  expect(novas.map((v: { perna: string }) => v.perna).sort()).toEqual(["ida", "volta"]);
  expect(novas[0].programaId).toBe(novas[1].programaId);
});

test("frota: viagem sem motorista ou sem destino não é programada", async ({ page }) => {
  await abrir(page, "/gestor/frota");
  const n0 = (await estado(page)).frota.viagens.length;
  await page.getByRole("tab", { name: "Nova viagem" }).click();
  await campo(page, "Veículo").selectOption({ label: "Moto: FACTOR 4D56 · A" });
  await expect(page.getByText(/Falta:/)).toBeVisible();
  expect((await estado(page)).frota.viagens.length).toBe(n0);
});

test("frota: cadastra um veículo novo e informa o KM", async ({ page }) => {
  await abrir(page, "/gestor/frota");
  await page.getByRole("button", { name: "+ Novo veículo" }).click();
  await page.getByPlaceholder("Marca").fill("Renault");
  await page.getByPlaceholder("Modelo").fill("Kwid");
  await page.getByPlaceholder("Placa (ABC-1D23)").fill("KWD-1A23");
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect(page.getByText("Escolha uma cidade com unidade como base do veículo.")).toBeVisible(); // exige a cidade-base
  await page.getByLabel("Cidade base", { exact: true }).selectOption({ label: "Centro" });
  await page.getByRole("button", { name: "Cadastrar", exact: true }).click();
  await expect.poll(async () => (await estado(page)).frota.veiculos.some((v: { placa: string }) => v.placa === "KWD-1A23")).toBe(true);
});

// ---------------- Portal do instrutor ----------------
test("instrutor: registra um abastecimento do veículo dele", async ({ page }) => {
  await abrir(page, "/instrutor/veiculo");
  const n0 = ((await estado(page)).frota.abastecimentos ?? []).length;
  await page.getByLabel(/Litros/).fill("30");
  await page.getByLabel(/Valor pago/).fill("180");
  await page.getByLabel(/KM do painel/).fill("48500");
  await page.getByRole("button", { name: "Registrar abastecimento" }).click();
  await expect.poll(async () => ((await estado(page)).frota.abastecimentos ?? []).length).toBe(n0 + 1);
  await expect(page.getByText("Meus últimos registros")).toBeVisible();
});

test("instrutor: abastecimento com KM menor que o do painel do veículo é recusado", async ({ page }) => {
  await abrir(page, "/instrutor/veiculo");
  const n0 = ((await estado(page)).frota.abastecimentos ?? []).length;
  await page.getByLabel(/Litros/).fill("30");
  await page.getByLabel(/Valor pago/).fill("180");
  await page.getByLabel(/KM do painel/).fill("100");
  await page.getByRole("button", { name: "Registrar abastecimento" }).click();
  await page.waitForTimeout(500);
  expect(((await estado(page)).frota.abastecimentos ?? []).length).toBe(n0);
});

test("instrutor: avisa um problema no veículo e a gerência vê em Frota → Manutenção", async ({ page }) => {
  await abrir(page, "/instrutor/veiculo");
  const n0 = ((await estado(page)).frota.manutencoes ?? []).length;
  await page.getByRole("tab", { name: "Avisar problema" }).click();
  await page.getByRole("button", { name: "Freio", exact: true }).click();
  await page.getByLabel(/Descreva o problema/).fill("Barulho na suspensão dianteira");
  await page.getByRole("button", { name: "Enviar aviso" }).click();
  await expect.poll(async () => ((await estado(page)).frota.manutencoes ?? []).length).toBe(n0 + 1);
  await abrir(page, "/gestor/frota");
  await page.getByRole("tab", { name: "Manutenção" }).click();
  await expect(page.getByText("Barulho na suspensão dianteira")).toBeVisible();
});

test("instrutor: indica um aluno novo e a indicação vira proposta", async ({ page }) => {
  await abrir(page, "/instrutor/propostas");
  await page.getByLabel(/Nome da pessoa/).fill("Pessoa Indicada");
  await page.getByLabel(/WhatsApp/).fill("33988887777");
  await page.getByRole("button", { name: "Enviar indicação" }).click();
  await expect.poll(async () => (await estado(page)).leads.some((l: { nome: string }) => l.nome === "Pessoa Indicada")).toBe(true);
  expect((await estado(page)).leads.find((l: { nome: string }) => l.nome === "Pessoa Indicada").indicadoPor).toBeTruthy();
});

test("instrutor: o dia mostra o resumo e permite navegar entre dias", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-21T09:00:00")); // a data dos dados de demonstração
  await abrir(page, "/instrutor/painel");
  await expect(page.getByText(/Seu dia/)).toBeVisible();
  await page.getByRole("button", { name: "Próximo dia" }).click();
  await page.getByRole("button", { name: "Dia anterior" }).click();
  await expect(page.getByText("sáb., 21/11")).toBeVisible();
});

// ---------------- Portal do aluno ----------------
test("aluno: vê o processo, a parcela em atraso e as telas de aulas, documentos e créditos", async ({ page }) => {
  await abrir(page, "/aluno/painel");
  await expect(page.getByText(/Joana, seja bem-vindo/)).toBeVisible();
  await expect(page.getByText(/parcela\(s\) vencida\(s\)/)).toBeVisible();
  await abrir(page, "/aluno/aulas");
  await expect(page.locator("main")).toContainText(/Aulas|aulas/);
  await abrir(page, "/aluno/documentos");
  await expect(page.locator("main")).toContainText(/Documentos|contrato/i);
  await abrir(page, "/aluno/financeiro");
  await expect(page.locator("main")).toContainText(/Créditos|Pagamentos|pagamento/i);
});

test("aluno e instrutor não abrem telas da equipe", async ({ page }) => {
  for (const rota of ["/aluno/financeiro-geral", "/aluno/caixa", "/instrutor/caixa", "/instrutor/financeiro", "/aluno/relatorios"]) {
    expect((await page.goto(rota))?.status(), rota).toBe(404);
  }
});

// ---------------- Cadastros e backup ----------------
test("cadastros: cadastra um local de prova e a cidade nova", async ({ page }) => {
  await abrir(page, "/gestor/cadastros");
  await page.getByLabel("Tipo", { exact: true }).selectOption({ label: "Prova escrita (UAI)" });
  await page.getByLabel("Cidade", { exact: true }).selectOption({ label: "Norte" });
  await page.getByPlaceholder("Ex.: UAI Paracatu").fill("UAI Teste");
  await page.getByRole("button", { name: "Cadastrar local" }).click();
  await expect(page.getByText("UAI Teste").first()).toBeVisible();
  expect(JSON.stringify((await estado(page)).cadastro)).toContain("UAI Teste");
});

test("cadastros: define o nome da empresa (aparece nos relatórios)", async ({ page }) => {
  await abrir(page, "/gestor/cadastros");
  await page.getByRole("tab", { name: "Empresa" }).click();
  await page.getByLabel("Nome comercial da empresa").fill("Autoescola Modelo");
  await page.getByRole("button", { name: "Salvar personalização" }).click();
  await expect.poll(async () => (await estado(page)).cadastro.empresa?.nome).toBe("Autoescola Modelo");
});

test("backup: baixa o arquivo, volta à base inicial e restaura tudo pelo backup", async ({ page }) => {
  await abrir(page, "/gestor/cadastros");
  await page.getByRole("tab", { name: "Dados e backup" }).click();
  const vendasAntes = (await estado(page)).vendas.length;
  const movAntes = JSON.stringify((await estado(page)).fin.movimentos);
  expect(vendasAntes).toBeGreaterThan(0);
  const [arq] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Baixar backup" }).click()]);
  const caminho = await arq.path();
  expect(JSON.parse(readFileSync(caminho, "utf8")).app).toBe("autogestao");
  await page.getByRole("button", { name: "Voltar à base inicial…" }).click();
  await page.getByRole("button", { name: "Sim, apagar e recomeçar" }).click();
  await expect.poll(async () => JSON.stringify((await estado(page)).fin.movimentos)).not.toBe(movAntes); // base inicial: os lançamentos de exemplo somem
  await page.getByLabel("Arquivo de backup").setInputFiles(caminho);
  await expect.poll(async () => JSON.stringify((await estado(page)).fin.movimentos)).toBe(movAntes);
  expect((await estado(page)).vendas.length).toBe(vendasAntes);
  expect((await estado(page)).auditoria.some((a: { acao: string }) => a.acao === "Backup restaurado")).toBe(true);
});

test("backup: arquivo que não é do sistema é recusado", async ({ page }, info) => {
  await abrir(page, "/gestor/cadastros");
  await page.getByRole("tab", { name: "Dados e backup" }).click();
  const vendas = (await estado(page)).vendas.length;
  await page.getByLabel("Arquivo de backup").setInputFiles({ name: "lixo.json", mimeType: "application/json", buffer: Buffer.from('{"qualquer":"coisa"}') });
  await expect(page.getByText(/inválido|Não consegui/)).toBeVisible();
  expect((await estado(page)).vendas.length).toBe(vendas);
  void info;
});
