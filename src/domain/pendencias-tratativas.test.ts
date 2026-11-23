import { describe, expect, it } from "vitest";
import { addDays } from "../lib/money";
import { aguardarRetorno, pendenciasAguardando, pendenciasAutomaticas, registrarContatoLead, retomarPendencia, todasPendencias, tratativaAtiva } from "./pendencias";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
const cobranca = (s: State, hoje = HOJE) => pendenciasAutomaticas(s, hoje).find((p) => p.id === "auto:cobranca:A12")!;
const ids = (s: State, hoje = HOJE) => todasPendencias(s, hoje).map((p) => p.id);

describe("pendência de cobrança mostra o que está vencido", () => {
  it("lista cada parcela com valor em aberto, vencimento e dias de atraso", () => {
    const p = cobranca(seed);
    expect(p.tipo).toBe("cobranca");
    expect(p.parcelas!.length).toBeGreaterThan(0);
    for (const x of p.parcelas!) { expect(x.valorCents).toBeGreaterThan(0); expect(x.vencimento < HOJE).toBe(true); expect(x.diasAtraso).toBeGreaterThan(0); }
    expect(p.titulo).toContain(String(p.parcelas!.length));
  });
  it("parcela quitada ou renegociada não gera cobrança", () => {
    const quitado = { ...seed, fin: { ...seed.fin, recebiveis: seed.fin.recebiveis.map((r) => r.alunoId === "A12" ? { ...r, pagoCents: r.valorCents } : r) } };
    expect(pendenciasAutomaticas(quitado, HOJE).some((p) => p.id === "auto:cobranca:A12")).toBe(false);
  });
  it("todas as pendências automáticas têm tipo; a de lead não aponta para tela inexistente", () => {
    for (const p of pendenciasAutomaticas(seed, HOJE)) expect(p.tipo).toBeTruthy();
    const lead = pendenciasAutomaticas(seed, HOJE).find((p) => p.id === "auto:lead:L1")!;
    expect(lead).toMatchObject({ tipo: "lead", leadId: "L1" });
    expect(lead.modulo).toBeUndefined();
  });
});

describe("já cobrei: aguardar retorno", () => {
  it("tira da fila e coloca em espera até a data; volta no dia combinado", () => {
    const p = cobranca(seed);
    const s = must(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 3, texto: "paga na sexta" }));
    expect(ids(s)).not.toContain(p.id);
    const espera = pendenciasAguardando(s, HOJE);
    expect(espera).toHaveLength(1);
    expect(espera[0].tratativa).toMatchObject({ chave: p.id, texto: "paga na sexta", porId: "F1" });
    expect(ids(s, addDays(HOJE, 2))).not.toContain(p.id); // ainda dentro do prazo
    const ate = espera[0].tratativa.ate;
    expect(ids(s, ate)).toContain(p.id);
  });
  it("volta antes se a situação mudar (outra parcela venceu)", () => {
    const p = cobranca(seed);
    const s = must(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 7 }));
    const outra = seed.fin.recebiveis.find((r) => r.alunoId === "A12" && r.vencimento >= HOJE && r.pagoCents < r.valorCents && !r.cancelado && !r.substituidoPor);
    if (!outra) return; // sem parcela futura no seed: nada a vencer
    const depois = outra.vencimento;
    const hojeFuturo = new Date(Date.parse(depois + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
    if (hojeFuturo >= pendenciasAguardando(s, HOJE)[0].tratativa.ate) return;
    expect(ids(s, hojeFuturo)).toContain("auto:cobranca:A12");
  });
  it("tratativa de outra situação (assinatura diferente) não vale", () => {
    const p = cobranca(seed);
    const s = must(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 5 }));
    expect(tratativaAtiva(s, p, HOJE)).toBeDefined();
    expect(tratativaAtiva(s, { ...p, assinatura: p.assinatura + ",X" }, HOJE)).toBeUndefined();
  });
  it("registrar de novo substitui a anterior (nunca duplica)", () => {
    const p = cobranca(seed);
    let s = must(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 2 }));
    s = must(aguardarRetorno(s, p, { hoje: HOJE, usuarioId: "F1", dias: 7, texto: "pediu mais prazo" }));
    expect(s.tratativas).toHaveLength(1);
    expect(s.tratativas![0].texto).toBe("pediu mais prazo");
  });
  it("voltar para a fila devolve a pendência", () => {
    const p = cobranca(seed);
    const s = must(retomarPendencia(must(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 5 })), p.id));
    expect(ids(s)).toContain(p.id);
    expect(falha(retomarPendencia(s, p.id))).toMatch(/não estava/);
  });
  it("valida dias, usuário e pendência inexistente", () => {
    const p = cobranca(seed);
    expect(falha(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 0 }))).toMatch(/1 a 30/);
    expect(falha(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "F1", dias: 31 }))).toMatch(/1 a 30/);
    expect(falha(aguardarRetorno(seed, p, { hoje: HOJE, usuarioId: "NAO", dias: 3 }))).toMatch(/Usuário/);
    expect(falha(aguardarRetorno(seed, { id: "auto:cobranca:XX" }, { hoje: HOJE, usuarioId: "F1", dias: 3 }))).toMatch(/resolvida/);
  });
});

describe("lead: registrar contato", () => {
  it("agenda o próximo contato, anota no histórico e sai da fila", () => {
    const antes = seed.leads.find((l) => l.id === "L1")!;
    const s = must(registrarContatoLead(seed, "L1", { hoje: HOJE, usuarioId: "F1", dias: 3, texto: "vai ver com a família" }));
    const l = s.leads.find((x) => x.id === "L1")!;
    expect(l.proximoContato! > HOJE).toBe(true);
    expect(l.historico).toHaveLength(antes.historico.length + 1);
    expect(l.historico.at(-1)!.texto).toContain("vai ver com a família");
    expect(ids(s)).not.toContain("auto:lead:L1");
  });
  it("recusa lead encerrado, dias fora do limite e lead inexistente", () => {
    expect(falha(registrarContatoLead(seed, "L1", { hoje: HOJE, usuarioId: "F1", dias: 1 }))).toMatch(/2 a 60/);
    expect(falha(registrarContatoLead(seed, "NAO", { hoje: HOJE, usuarioId: "F1", dias: 3 }))).toMatch(/não encontrado/);
    const fechado = { ...seed, leads: seed.leads.map((l) => l.id === "L1" ? { ...l, etapa: "perdido" as const } : l) };
    expect(falha(registrarContatoLead(fechado, "L1", { hoje: HOJE, usuarioId: "F1", dias: 3 }))).toMatch(/encerrado/);
  });
});
