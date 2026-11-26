import { describe, expect, it } from "vitest";
import { atualizarManutencao, indicarInteressado, registrarAbastecimento, registrarManutencao, registrarPresencaInstrutor } from "./portal";
import { todasPendencias } from "./pendencias";
import { HOJE, seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);

describe("portal do instrutor", () => {
  it("presença: só o instrutor da aula, e não antes do dia", () => {
    const aula = seed.agenda.aulas.find((a) => a.status === "agendada")!;
    expect(falha(registrarPresencaInstrutor(seed, { aulaId: aula.id, status: "realizada", instrutorId: "F4", hoje: aula.data }))).toMatch(/Só o instrutor da aula/);
    expect(falha(registrarPresencaInstrutor(seed, { aulaId: aula.id, status: "realizada", instrutorId: aula.instrutorId, hoje: "2026-01-01" }))).toMatch(/ainda não aconteceu/);
    const s = must(registrarPresencaInstrutor(seed, { aulaId: aula.id, status: "realizada", instrutorId: aula.instrutorId, hoje: aula.data }));
    expect(s.agenda.aulas.find((a) => a.id === aula.id)!.status).toBe("realizada");
    expect(falha(registrarPresencaInstrutor(s, { aulaId: aula.id, status: "falta", instrutorId: aula.instrutorId, hoje: aula.data }))).toMatch(/já teve/);
  });

  it("abastecimento: o instrutor lança no dia ou no dia seguinte, não antes", () => {
    const v = seed.frota.veiculos[0];
    const base = { instrutorId: "F4", veiculoId: v.id, litros: 30, valorCents: 18000, km: v.kmAtual + 120, hoje: "2026-11-15" };
    expect(registrarAbastecimento(seed, { ...base, data: "2026-11-14" }).ok).toBe(true);
    expect(falha(registrarAbastecimento(seed, { ...base, data: "2026-11-13" }))).toMatch(/dia seguinte/);
  });

  it("abastecimento: valida e atualiza o KM do veículo", () => {
    const v = seed.frota.veiculos[0];
    const base = { instrutorId: "F4", veiculoId: v.id, data: HOJE, litros: 30, valorCents: 18000, km: v.kmAtual + 120, hoje: HOJE };
    expect(falha(registrarAbastecimento(seed, { ...base, km: v.kmAtual - 1 }))).toMatch(/menor que o último/);
    expect(falha(registrarAbastecimento(seed, { ...base, litros: 0 }))).toMatch(/litros/);
    expect(falha(registrarAbastecimento(seed, { ...base, data: "2099-01-01" }))).toMatch(/futura/);
    expect(falha(registrarAbastecimento(seed, { ...base, instrutorId: "F3" }))).toMatch(/Instrutor inválido/);
    const s = must(registrarAbastecimento(seed, base));
    expect(s.frota.abastecimentos).toHaveLength(1);
    expect(s.frota.veiculos[0].kmAtual).toBe(v.kmAtual + 120);
  });

  it("manutenção: instrutor abre, gerência acompanha e resolve", () => {
    const v = seed.frota.veiculos[0];
    expect(falha(registrarManutencao(seed, { instrutorId: "F4", veiculoId: v.id, tipo: "freio", descricao: "x", hoje: HOJE }))).toMatch(/Descreva/);
    let s = must(registrarManutencao(seed, { instrutorId: "F4", veiculoId: v.id, tipo: "freio", descricao: "Freio fazendo barulho", hoje: HOJE }));
    const id = s.frota.manutencoes![0].id;
    expect(falha(atualizarManutencao(s, id, { status: "resolvida", usuarioId: "F3", hoje: HOJE }))).toMatch(/gerente\/gestor/);
    s = must(atualizarManutencao(s, id, { status: "em_andamento", usuarioId: "F2", hoje: HOJE }));
    s = must(atualizarManutencao(s, id, { status: "resolvida", nota: "Trocou pastilhas", usuarioId: "F2", hoje: HOJE }));
    expect(s.frota.manutencoes![0]).toMatchObject({ status: "resolvida", nota: "Trocou pastilhas", resolvidaPorId: "F2" });
    expect(falha(atualizarManutencao(s, id, { status: "em_andamento", usuarioId: "F2", hoje: HOJE }))).toMatch(/já foi resolvida/);
  });

  it("indicação: vira interessado (origem Instrutor) e pendência para o atendimento", () => {
    const s = must(indicarInteressado(seed, { instrutorId: "F4", nome: "Pessoa Indicada", whatsapp: "(11) 98888-7777", categoria: "B", obs: "Quer aulas à noite", hoje: HOJE }));
    const lead = s.leads.at(-1)!;
    expect(lead).toMatchObject({ nome: "Pessoa Indicada", origem: "Instrutor", etapa: "novo" });
    expect(lead.indicadoPor).toContain("instrutor");
    expect(todasPendencias(s, HOJE).some((p) => p.titulo.includes("Pessoa Indicada"))).toBe(true);
    expect(falha(indicarInteressado(s, { instrutorId: "F4", nome: "Outra", whatsapp: "(11) 98888-7777", categoria: "B", hoje: HOJE }))).toMatch(/Já existe/);
  });
});
