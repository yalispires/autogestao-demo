import { describe, expect, it } from "vitest";
import { diferencasAuditaveis } from "./auditoria";
import { podeRetroativo } from "./agenda";
import { abertoRecebivel, confirmarMovimento, pagarConta, pendenteDe, registrarRecebimento, rejeitarMovimento, transferir } from "./finance";
import { PERMISSOES, PERMISSAO_DA_TELA, ajusteDaPessoa, definirPermissaoCargo, definirPermissaoPessoa, definirUnidadesPessoa, permissaoDoCargo, temPermissao, unidadesPermitidas } from "./permissoes";
import { seed } from "./seed";
import type { Resultado, State } from "./types";
import { perfilComPermissoes } from "../lib/menu";
import { perfis } from "../lib/profiles";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const H = "2026-11-21";
// F1 gestor, F2 gerente, F3 atendente (usuários de demonstração)
const cargoDe = (id: string) => seed.funcionarios.find((f) => f.id === id)!.cargo;

describe("permissões: padrões", () => {
  it("gestor sempre pode; gerente tem os padrões; atendente não tem consulta nem dinheiro; instrutor nada", () => {
    expect([cargoDe("F1"), cargoDe("F2"), cargoDe("F3")]).toEqual(["gestor", "gerente", "atendente"]);
    for (const p of PERMISSOES) {
      expect(temPermissao(seed, "F1", p.id)).toBe(true);
      expect(temPermissao(seed, "F2", p.id)).toBe(!["conferir_envelopes", "folha", "retroativo", "identidade_visual"].includes(p.id)); // por padrão, só o gestor
      expect(temPermissao(seed, "F3", p.id)).toBe(false);
      expect(temPermissao(seed, "F4", p.id)).toBe(false);
    }
    expect(temPermissao(seed, "NAOEXISTE", "painel")).toBe(false);
  });
  it("datas passadas: só o gestor por padrão; gerente quando liberado; a autorização precisa vir de quem pode", () => {
    expect([podeRetroativo(seed, "F1"), podeRetroativo(seed, "F2"), podeRetroativo(seed, "F3")]).toEqual([true, false, false]);
    expect(podeRetroativo(seed, "F3", "F1")).toBe(true);
    expect(podeRetroativo(seed, "F3", "F2")).toBe(false);
    const s = { ...seed, permissoes: { cargos: {}, pessoas: { F2: { conceder: ["retroativo"], negar: [] } } } };
    expect(podeRetroativo(s, "F2")).toBe(true);
    expect(podeRetroativo(s, "F3", "F2")).toBe(true);
  });
});

describe("permissões: quem altera e como", () => {
  it("só o gestor altera; o gestor nunca perde permissão; instrutor não é ajustável", () => {
    expect(falha(definirPermissaoCargo(seed, { cargo: "atendente", permissao: "painel", valor: true, usuarioId: "F2", hoje: H }))).toMatch(/Só o gestor/);
    expect(falha(definirPermissaoCargo(seed, { cargo: "gestor" as never, permissao: "painel", valor: false, usuarioId: "F1", hoje: H }))).toMatch(/não pode ser ajustado/);
    expect(falha(definirPermissaoPessoa(seed, { funcionarioId: "F1", permissao: "painel", valor: false, usuarioId: "F1", hoje: H }))).toMatch(/sempre tem/);
    expect(falha(definirPermissaoPessoa(seed, { funcionarioId: "F4", permissao: "painel", valor: true, usuarioId: "F1", hoje: H }))).toMatch(/gerentes e atendentes/);
    expect(falha(definirPermissaoPessoa(seed, { funcionarioId: "F3", permissao: "inexistente" as never, valor: true, usuarioId: "F1", hoje: H }))).toMatch(/desconhecida/);
  });
  it("liberar para o cargo vale para todos do cargo; voltar ao padrão limpa o ajuste", () => {
    let s = must(definirPermissaoCargo(seed, { cargo: "atendente", permissao: "relatorios", valor: true, usuarioId: "F1", hoje: H }));
    expect(temPermissao(s, "F3", "relatorios")).toBe(true);
    expect(permissaoDoCargo(s, "atendente", "relatorios")).toBe(true);
    expect(temPermissao(s, "F3", "exportar_relatorios")).toBe(false); // ver não é exportar
    s = must(definirPermissaoCargo(s, { cargo: "atendente", permissao: "relatorios", valor: false, usuarioId: "F1", hoje: H }));
    expect(s.permissoes!.cargos.atendente).toEqual({ conceder: [], negar: [] });
    expect(temPermissao(s, "F3", "relatorios")).toBe(false);
  });
  it("ajuste da pessoa vence o do cargo; 'segue o cargo' desfaz", () => {
    let s = must(definirPermissaoPessoa(seed, { funcionarioId: "F2", permissao: "confirmar_recebimentos", valor: false, usuarioId: "F1", hoje: H }));
    expect(ajusteDaPessoa(s, "F2", "confirmar_recebimentos")).toBe("negar");
    expect(temPermissao(s, "F2", "confirmar_recebimentos")).toBe(false);
    expect(temPermissao(s, "F2", "pagar_contas")).toBe(true); // só a negada muda
    s = must(definirPermissaoPessoa(s, { funcionarioId: "F2", permissao: "confirmar_recebimentos", valor: null, usuarioId: "F1", hoje: H }));
    expect(temPermissao(s, "F2", "confirmar_recebimentos")).toBe(true);
    const s2 = must(definirPermissaoPessoa(seed, { funcionarioId: "F3", permissao: "painel", valor: true, usuarioId: "F1", hoje: H }));
    expect(temPermissao(s2, "F3", "painel")).toBe(true);
  });
  it("unidades: restringe a consulta; lista vazia = todas; só unidades válidas", () => {
    const validas = ["Unidade Centro", "Unidade Norte"];
    expect(unidadesPermitidas(seed, "F2")).toBeNull();
    expect(falha(definirUnidadesPessoa(seed, { funcionarioId: "F2", unidades: ["Unidade Marte"], unidadesValidas: validas, usuarioId: "F1", hoje: H }))).toMatch(/inválida/);
    let s = must(definirUnidadesPessoa(seed, { funcionarioId: "F2", unidades: ["Unidade Norte"], unidadesValidas: validas, usuarioId: "F1", hoje: H }));
    expect(unidadesPermitidas(s, "F2")).toEqual(["Unidade Norte"]);
    expect(unidadesPermitidas(s, "F1")).toBeNull(); // gestor vê tudo
    s = must(definirUnidadesPessoa(s, { funcionarioId: "F2", unidades: [], unidadesValidas: validas, usuarioId: "F1", hoje: H }));
    expect(unidadesPermitidas(s, "F2")).toBeNull();
  });
  it("cada mudança entra na auditoria como 'Permissões alteradas'", () => {
    const s = must(definirPermissaoPessoa(seed, { funcionarioId: "F3", permissao: "painel", valor: true, usuarioId: "F1", hoje: H }));
    const d = diferencasAuditaveis(seed, s);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ area: "regras", acao: "Permissões alteradas" });
    expect(d[0].resumo).toMatch(/Painel do gestor/);
  });
});

describe("permissões: aplicadas nas funções do dinheiro", () => {
  const rec = seed.fin.recebiveis.find((r) => abertoRecebivel(r) - pendenteDe(seed, r.id) >= 5000)!;
  const pendente = (s: State) => must(registrarRecebimento(s, { recebivelId: rec.id, valorCents: 5000, meio: "pix", contaId: "BCO1", hoje: H, usuarioId: "F3" }));
  it("gerente sem 'confirmar' não confirma nem rejeita; com a permissão, o atendente confirma", () => {
    let s = pendente(seed);
    const mov = s.fin.movimentos.at(-1)!.id;
    expect(falha(confirmarMovimento(s, mov, "F3"))).toMatch(/Sem permissão/);
    s = must(definirPermissaoPessoa(s, { funcionarioId: "F2", permissao: "confirmar_recebimentos", valor: false, usuarioId: "F1", hoje: H }));
    expect(falha(confirmarMovimento(s, mov, "F2"))).toMatch(/Sem permissão/);
    expect(falha(rejeitarMovimento(s, mov, "F2"))).toMatch(/Sem permissão/);
    expect(confirmarMovimento(s, mov, "F1").ok).toBe(true);
    s = must(definirPermissaoPessoa(s, { funcionarioId: "F3", permissao: "confirmar_recebimentos", valor: true, usuarioId: "F1", hoje: H }));
    expect(confirmarMovimento(s, mov, "F3").ok).toBe(true);
  });
  it("pagar contas e transferir seguem 'pagar_contas'", () => {
    const s0 = must(definirPermissaoCargo(seed, { cargo: "gerente", permissao: "pagar_contas", valor: false, usuarioId: "F1", hoje: H }));
    expect(falha(transferir(s0, { origemId: "CX1", destinoId: "BCO1", valorCents: 100, hoje: H, usuarioId: "F2" }))).toMatch(/Sem permissão/);
    const conta = seed.fin.contasPagar.find((c) => c.valorCents - c.pagoCents > 0);
    if (conta) expect(falha(pagarConta(s0, { contaPagarId: conta.id, valorCents: 100, contaId: "BCO1", hoje: H, usuarioId: "F2" }))).toMatch(/Sem permissão/);
  });
  it("aula retroativa: liberar a atendente específica", () => {
    const s = must(definirPermissaoPessoa(seed, { funcionarioId: "F3", permissao: "retroativo", valor: true, usuarioId: "F1", hoje: H }));
    expect(podeRetroativo(s, "F3")).toBe(true);
    const s2 = must(definirPermissaoPessoa(seed, { funcionarioId: "F2", permissao: "retroativo", valor: false, usuarioId: "F1", hoje: H }));
    expect(podeRetroativo(s2, "F2")).toBe(false);
    expect(podeRetroativo(s2, "F2", "F1")).toBe(true); // mas pode pedir autorização ao gestor
  });
});

describe("permissões: menu", () => {
  it("telas guardadas somem do menu de quem não tem a permissão", () => {
    const slugs = (id: string, s: State, p: "gestor" | "gerente" | "atendente") => perfilComPermissoes(perfis[p], s, id).nav.map((n) => n.slug);
    expect(Object.keys(PERMISSAO_DA_TELA).sort()).toEqual(["auditoria", "comercial", "comissoes", "conferencia", "indicadores", "metas", "pedagogico", "relatorios"]);
    expect(slugs("F3", seed, "atendente")).not.toContain("relatorios");
    expect(slugs("F2", seed, "gerente")).toEqual(expect.arrayContaining(["relatorios", "indicadores", "auditoria"]));
    const s = must(definirPermissaoPessoa(seed, { funcionarioId: "F3", permissao: "relatorios", valor: true, usuarioId: "F1", hoje: H }));
    expect(slugs("F3", s, "atendente")).toContain("relatorios");
    expect(slugs("F3", s, "atendente")).not.toContain("indicadores");
    const s2 = must(definirPermissaoPessoa(seed, { funcionarioId: "F2", permissao: "painel", valor: false, usuarioId: "F1", hoje: H }));
    expect(slugs("F2", s2, "gerente")).not.toContain("indicadores");
  });
});
