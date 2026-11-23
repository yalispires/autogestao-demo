import { describe, expect, it } from "vitest";
import { seed } from "../domain/seed";
import { comPadroes } from "./persistencia";

describe("dados salvos recebem os padrões das configurações novas", () => {
  it("completa só o que falta e não mexe no que já estava salvo", () => {
    const antigo = { ...seed, config: { ...seed.config, prazoDesmarcarHoras: 36, maxAulasDia: 3 } };
    delete antigo.config.diasFuncionamento; delete antigo.config.horaFechamento; delete antigo.config.alunoPodeDesmarcar;
    const novo = comPadroes(antigo);
    expect(novo.config.diasFuncionamento).toEqual([1, 2, 3, 4, 5]);
    expect(novo.config.horaFechamento).toBe("18:00");
    expect(novo.config.alunoPodeDesmarcar).toBe(false);
    expect(novo.config.prazoDesmarcarHoras).toBe(36); // o que a empresa já tinha definido continua valendo
    expect(novo.config.maxAulasDia).toBe(3);
  });
  it("não sobrescreve configuração que a empresa já fez", () => {
    const s = { ...seed, config: { ...seed.config, diasFuncionamento: [1, 2, 3, 4, 5, 6], alunoPodeDesmarcar: true } };
    expect(comPadroes(s).config).toMatchObject({ diasFuncionamento: [1, 2, 3, 4, 5, 6], alunoPodeDesmarcar: true });
  });
  it("mantém o histórico de mudanças de regras", () => {
    const s = { ...seed, config: { ...seed.config, alteracoes: [{ em: "2026-11-01", porId: "F1", texto: "teste" }] } };
    expect(comPadroes(s).config.alteracoes).toHaveLength(1);
  });
});
