import { expect, test, type Locator, type Page } from "@playwright/test";
import { abrir, comDemo, estado } from "./util";

test.beforeEach(async ({ page }) => { await comDemo(page); });

const emDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
/** Data do computador (a mesma conta do sistema), sem virar o dia por causa do fuso. */
const diaLocal = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
type Lead = { id: string; nome: string; etapa: string; proximoContato?: string; desfecho?: { tipo: string; motivo?: string } };
type Orc = { id: string; leadId: string; status: string; versoes: unknown[]; vendaId?: string };

/** Faz um orçamento pela tela e devolve a ficha aberta (é o que acontece depois de salvar). */
async function novoOrcamento(page: Page, nome: string, servico: RegExp | string, cpf = "52998224725") {
  await abrir(page, "/gestor/orcamentos");
  await page.getByRole("button", { name: "+ Novo orçamento" }).click();
  await page.getByLabel(/Nome do aluno/).fill(nome);
  await page.getByLabel(/CPF/).fill(cpf);
  await page.getByLabel(/Celular/).fill("33999990000");
  // validade já vem preenchida com 3 dias; unidade e origem começam sem escolha
  await expect(page.getByLabel(/Data de validade/)).toHaveValue(diaLocal(3));
  await expect(page.getByLabel("Unidade *")).toHaveValue("");
  await expect(page.getByLabel("Como soube do CFC *")).toHaveValue("");
  await page.getByLabel("Unidade *").selectOption({ index: 1 });
  await page.getByLabel("Como soube do CFC *").selectOption({ label: "Instagram" });
  await page.getByLabel(/Data de validade/).fill(emDias(20));
  const lista = page.getByLabel(/Serviço ou taxa/);
  const valor = await lista.locator("option").filter({ hasText: servico }).first().getAttribute("value");
  await lista.selectOption(valor!);
  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await page.getByRole("button", { name: "Novo orçamento", exact: true }).last().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  return page.getByRole("dialog");
}
/** Saindo do formulário aberto, usa uma ação guardada em "Mais opções". */
async function maisOpcoes(ficha: Locator, nome: string) {
  const voltar = ficha.getByRole("button", { name: /Voltar para a negociação/ });
  if (await voltar.count()) await voltar.click();
  await ficha.getByText("Mais opções", { exact: true }).click();
  await ficha.getByRole("button", { name: nome, exact: true }).click();
}
const daPessoa = async (page: Page, nome: string) => {
  const s = await estado(page);
  const lead: Lead = s.leads.find((l: Lead) => l.nome === nome);
  return { s, lead, orcs: s.orcamentos.filter((o: Orc) => o.leadId === lead.id) as Orc[] };
};

test("central: os orçamentos aparecem sem pesquisar, e a busca só complementa", async ({ page }) => {
  await abrir(page, "/gestor/orcamentos");
  await expect(page.getByRole("heading", { name: "Central de Propostas" })).toBeVisible();
  await page.getByRole("tab", { name: "Orçamentos" }).click();
  const total = (await estado(page)).orcamentos.length;
  await expect(page.getByRole("heading", { name: `Orçamentos (${total})` })).toBeVisible();
  await page.getByLabel("Buscar").fill("nome que não existe");
  await expect(page.getByRole("heading", { name: "Orçamentos (0)" })).toBeVisible();
  await page.getByRole("button", { name: "Limpar filtros" }).count();
});

test("jornada: novo orçamento entra no acompanhamento, aprovar não vende, e o serviço avulso converte uma vez só", async ({ page }) => {
  const nome = "Jornada Completa";
  const ficha = await novoOrcamento(page, nome, /simulado/i);
  await ficha.getByRole("button", { name: "Já enviei ao cliente" }).click();
  await expect(page.locator("#baloes").getByText(/primeiro retorno já está agendado/)).toBeVisible();
  let d = await daPessoa(page, nome);
  expect(d.orcs[0].status).toBe("enviado");
  expect(d.lead.proximoContato).toBeTruthy();
  const vendasAntes = d.s.vendas.length;

  await ficha.getByRole("button", { name: "Cliente aprovou" }).click();
  d = await daPessoa(page, nome);
  expect(d.orcs[0].status).toBe("aprovado");
  expect(d.s.vendas.length).toBe(vendasAntes);

  await ficha.getByRole("button", { name: "Converter em venda" }).click();
  await ficha.getByRole("button", { name: "Concluir venda e ir ao Caixa do aluno" }).dblclick();
  // abre o Caixa do aluno da venda; definido o pagamento, abre o financeiro com ela em destaque
  await expect(page.getByText("Caixa do aluno — como será pago")).toBeVisible();
  await page.getByRole("group", { name: "Adicionar forma de pagamento" }).getByRole("button", { name: "Dinheiro" }).click();
  await page.getByRole("button", { name: "Confirmar pagamento" }).click();
  await expect(page).toHaveURL(/\/alunos\?aluno=/);
  await expect(page.getByRole("region", { name: "Venda recém-registrada" })).toBeVisible();
  const feita = (await estado(page)).vendas.at(-1); // CPF já cadastrado: abre a ficha do aluno reaproveitado
  await expect(page).toHaveURL(new RegExp(`aluno=${feita.alunoId}(&|$)`));
  d = await daPessoa(page, nome);
  expect(d.s.vendas.length).toBe(vendasAntes + 1);
  expect(d.orcs[0].status).toBe("convertido");
  expect(d.lead.etapa).toBe("convertido");
  await abrir(page, "/gestor/orcamentos");
  await page.getByRole("tab", { name: "Acompanhamento" }).click();
  await expect(page.getByRole("region", { name: /Convertidos/ }).getByText(nome)).toBeVisible();
  await expect(page.getByRole("button", { name: `Abrir ${nome}` })).toHaveCount(1);
});

test("pacote: a conversão abre a matrícula já preenchida com a proposta", async ({ page }) => {
  const ficha = await novoOrcamento(page, "Pacote Preenchido", /pacote categoria b/i, "15350946056");
  await maisOpcoes(ficha, "Converter em venda");
  await ficha.getByLabel("O cliente viu esta proposta e aceitou.").check();
  await ficha.getByRole("button", { name: "Registrar aceite" }).click();
  await ficha.getByRole("button", { name: "Abrir a matrícula preenchida" }).click();
  await expect(page).toHaveURL(/\/matricula/);
  await expect(page.getByText(/Partindo do orçamento/)).toBeAttached(); // nota recolhida no selo
  await expect(page.getByLabel(/Nome completo/)).toHaveValue("Pacote Preenchido");
});

test("contato, retorno e recusa: pendência única, motivo obrigatório e reabertura", async ({ page }) => {
  const nome = "Retorno E Recusa";
  const ficha = await novoOrcamento(page, nome, /simulado/i);
  await maisOpcoes(ficha, "Agendar retorno");
  await ficha.getByLabel("Data do retorno").fill(emDias(0));
  await ficha.getByRole("button", { name: "Agendar", exact: true }).click();
  await maisOpcoes(ficha, "Registrar contato");
  await ficha.getByLabel("Resultado *").selectOption({ label: "Não respondeu" });
  await ficha.getByRole("button", { name: "Salvar contato" }).click();
  await expect(page.locator("#baloes").getByText("Contato registrado.")).toBeVisible();
  let d = await daPessoa(page, nome);
  expect(d.orcs[0].status).toBe("rascunho"); // não respondeu nunca vira recusa

  await maisOpcoes(ficha, "Encerrar sem venda");
  await expect(ficha.getByRole("button", { name: "Encerrar", exact: true })).toBeDisabled();
  await ficha.getByLabel("Motivo da perda *").selectOption({ label: "Fechou com concorrente" });
  await ficha.getByRole("button", { name: "Encerrar", exact: true }).click();
  d = await daPessoa(page, nome);
  expect(d.lead.desfecho?.motivo).toBe("Fechou com concorrente");
  expect(d.orcs[0].status).toBe("recusado");
  await ficha.getByRole("button", { name: "Reabrir oportunidade" }).click();
  d = await daPessoa(page, nome);
  expect(d.lead.desfecho).toBeUndefined();
});

test("orçamento sem CPF é aceito", async ({ page }) => {
  await novoOrcamento(page, "Sem Cpf Agora", /simulado/i, "");
  const d = await daPessoa(page, "Sem Cpf Agora");
  expect(d.orcs).toHaveLength(1);
});

test("revisões: a mesma oportunidade guarda as versões", async ({ page }) => {
  const nome = "Tres Versoes";
  const ficha = await novoOrcamento(page, nome, /simulado/i);
  // logo depois de salvar, a tela mostra só o envio; "Voltar" devolve a negociação
  await expect(ficha.getByRole("button", { name: /Nova versão/ })).toHaveCount(0);
  await ficha.getByRole("button", { name: /Voltar para a negociação/ }).click();
  await ficha.getByRole("button", { name: /nova versão/ }).click();
  await page.getByLabel("Motivo da revisão *").fill("Cliente pediu ajuste");
  await page.getByRole("button", { name: "Salvar nova versão" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const d = await daPessoa(page, nome);
  expect(d.orcs).toHaveLength(1);
  expect(d.orcs[0].versoes).toHaveLength(2);
});

test("acompanhamento: interessado sem orçamento entra no quadro", async ({ page }) => {
  await abrir(page, "/atendente/orcamentos");
  await expect(page.getByRole("tab", { name: "Configurações" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Acompanhamento" }).click();
  await page.getByRole("button", { name: "+ Novo interessado" }).click();
  await page.getByLabel("Nome *").fill("Interessado Direto");
  await page.getByLabel("WhatsApp *").fill("38999887766");
  await page.getByRole("button", { name: "Cadastrar interessado" }).click();
  await expect(page.getByRole("dialog", { name: /Interessado Direto/ })).toBeVisible();
  const d = await daPessoa(page, "Interessado Direto");
  expect(d.orcs).toHaveLength(0);
  expect(d.lead.proximoContato).toBeTruthy();
});

test("painéis: o quadro comercial abre a Central na lista contada", async ({ page }) => {
  for (const perfil of ["gestor", "gerente", "atendente"]) {
    await abrir(page, `/${perfil}/painel`);
    await expect(page.getByRole("button", { name: "Abrir a Central de Propostas" })).toBeVisible();
  }
  await abrir(page, "/gestor/painel");
  await page.getByRole("button", { name: /^Retornos atrasados: \d+.*Central de Propostas/ }).click();
  await expect(page).toHaveURL(/\/gestor\/orcamentos/);
  await expect(page.getByRole("tab", { name: "Acompanhamento" })).toHaveAttribute("aria-selected", "true");
});

for (const largura of [360, 390, 768, 1024, 1280]) {
  test(`central sem rolagem lateral em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await abrir(page, "/gestor/orcamentos");
    for (const aba of ["Visão geral", "Orçamentos", "Acompanhamento", "Relatórios", "Configurações"]) {
      await page.getByRole("tab", { name: aba }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), aba).toBeLessThanOrEqual(largura);
    }
  });
}
