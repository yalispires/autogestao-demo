import { describe, expect, it } from "vitest";
import { podeAgendarAula, requisitosExame, agendarAula, bloqueioCategoria, cancelarAula, marcarExame, saldoAluno, validarAula } from "./agenda";
import { carteira } from "./finance";
import { HOJE, seed } from "./seed";
import type { Cambio, Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);

// Caio (A11): troca os créditos de aula por linhas separadas de câmbio, na mesma venda quitada.
function comCreditos(linhas: { servico: "aula_pratica" | "exame_pratico"; categoria?: string; cambio?: Cambio; qtd: number }[]): State {
  const base = seed.fin.creditos.find((c) => c.alunoId === "A11" && c.servico === "aula_pratica")!;
  const sem = seed.fin.creditos.filter((c) => !(c.alunoId === "A11" && (c.servico === "aula_pratica" || c.servico === "exame_pratico")));
  const novas = linhas.map((l) => ({ ...base, servico: l.servico, categoria: l.categoria, cambio: l.cambio, contratado: l.qtd, utilizado: 0, estornado: 0 }));
  return { ...seed, fin: { ...seed.fin, creditos: [...sem, ...novas] } };
}
const manual = seed.frota.veiculos.find((v) => v.id === "VE2")!;      // carro B manual
const automatico = seed.frota.veiculos.find((v) => v.id === "VE1")!;  // carro B automático
const aula = (veiculoId: string, instrutorId: string, hora = "09:00") => ({ alunoId: "A11", instrutorId, veiculoId, data: "2026-11-19", hora, hoje: HOJE, usuarioId: "F3" });

describe("câmbio: aula e exame em carro manual ou automático", () => {
  it("o seed tem um carro manual e um automático", () => {
    expect(manual.automatico).toBe(false); expect(automatico.automatico).toBe(true);
  });

  it("só tem aulas de carro manual: o carro automático fica bloqueado (e vice-versa)", () => {
    const s = comCreditos([{ servico: "aula_pratica", categoria: "B", cambio: "manual", qtd: 5 }]);
    expect(bloqueioCategoria(s, "A11", manual)).toBeNull();
    expect(bloqueioCategoria(s, "A11", automatico)?.msg).toMatch(/B\).* · automático contratadas/);
    expect(falha(agendarAula(s, aula("VE1", "F4")))).toMatch(/automático/);
    expect(agendarAula(s, aula("VE2", "F7")).ok).toBe(true);
    const so = comCreditos([{ servico: "aula_pratica", categoria: "B", cambio: "automatico", qtd: 5 }]);
    expect(agendarAula(so, aula("VE1", "F4")).ok).toBe(true);
    expect(bloqueioCategoria(so, "A11", manual)?.msg).toMatch(/manual contratadas/);
  });

  it("aula sem câmbio definido não vale em nenhum carro até a gerência conferir", () => {
    const antigo = comCreditos([{ servico: "aula_pratica", categoria: "B", qtd: 4 }]);
    expect(validarAula(antigo, aula("VE1", "F4"))).toMatch(/sem câmbio definido/);
    expect(validarAula(antigo, aula("VE2", "F7"))).toMatch(/sem câmbio definido/);
  });
  it("com os dois, cada aula gasta o saldo do seu câmbio", () => {
    const s0 = comCreditos([{ servico: "aula_pratica", categoria: "B", cambio: "manual", qtd: 5 }, { servico: "aula_pratica", categoria: "B", cambio: "automatico", qtd: 3 }]);
    const s1 = must(agendarAula(s0, aula("VE1", "F4")));
    const s2 = must(agendarAula(s1, aula("VE2", "F7", "10:00")));
    const l = (st: State, c: Cambio) => carteira(st, "A11").find((x) => x.servico === "aula_pratica" && x.cambio === c)!;
    expect(l(s2, "automatico").utilizado).toBe(1);
    expect(l(s2, "manual").utilizado).toBe(1);
    const porCat = saldoAluno(s2, "A11", HOJE).porCategoria;
    expect(porCat.map((c) => [c.categoria, c.cambio, c.contratadas])).toEqual([["B", "manual", 5], ["B", "automatico", 3]]);
  });

  it("desmarcar devolve o crédito no câmbio certo", () => {
    const s0 = comCreditos([{ servico: "aula_pratica", categoria: "B", cambio: "manual", qtd: 5 }, { servico: "aula_pratica", categoria: "B", cambio: "automatico", qtd: 3 }]);
    const s1 = must(agendarAula(s0, aula("VE1", "F4")));
    const id = s1.agenda.aulas.at(-1)!.id;
    const s2 = must(cancelarAula(s1, id, { agora: "2026-11-15 08:00", justificativa: "Aluno pediu", porId: "F3" }));
    const usado = (c: Cambio) => carteira(s2, "A11").find((x) => x.servico === "aula_pratica" && x.cambio === c)!.utilizado;
    expect(usado("automatico")).toBe(0); expect(usado("manual")).toBe(0);
  });

  it("exame prático no carro automático gasta o crédito automático; sem ele, é recusado", () => {
    const base = (s: State): State => ({ ...s, agenda: { ...s.agenda, exames: s.agenda.exames.filter((e) => !(e.alunoId === "A11" && e.tipo === "pratico")) } });
    const dados = { alunoId: "A11", tipo: "pratico" as const, data: "2026-12-01", hora: "08:00", cidade: "Norte", local: "Banca", protocolo: "P-1", veiculoId: "VE1", hoje: HOJE, usuarioId: "F3" };
    const so = base(comCreditos([{ servico: "exame_pratico", cambio: "manual", qtd: 1 }]));
    expect(falha(marcarExame(so, dados))).toMatch(/automático/);
    const ok = base(comCreditos([{ servico: "exame_pratico", cambio: "automatico", qtd: 1 }]));
    const r = must(marcarExame(ok, dados));
    expect(carteira(r, "A11").find((x) => x.servico === "exame_pratico")!.utilizado).toBe(1);
  });
});

describe("chaves: teórico para aula e médico para teórico", () => {
  const cfg = (patch: Record<string, boolean>): State => ({ ...seed, config: { ...seed.config, ...patch } });
  it("por padrão (e em dados antigos sem a chave) as exigências valem", () => {
    expect(podeAgendarAula(seed, "A10").ok).toBe(false);
    const antigo: State = { ...seed, config: { ...seed.config, exigirTeoricoParaAula: undefined } };
    expect(podeAgendarAula(antigo, "A10").ok).toBe(false);
  });
  it("desligadas, libera aula sem teórico e teórico sem médico", () => {
    expect(podeAgendarAula(cfg({ exigirTeoricoParaAula: false }), "A10").ok).toBe(true);
    const s = cfg({ exigirMedicoParaTeorico: false });
    const itens = requisitosExame(s, "A10", "teorico", HOJE).itens.map((i) => i.rotulo);
    expect(itens.some((r) => /médico/.test(r))).toBe(false);
  });
});
