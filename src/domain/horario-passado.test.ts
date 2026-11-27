import { describe, expect, it } from "vitest";
import { celulaGrade, conferirAula, horarioPassou } from "./agenda";
import { HOJE } from "./relogio";
import { seed } from "./seed";

describe("horário de hoje que já passou", () => {
  it("só vale para o dia de hoje e para horários anteriores ao relógio", () => {
    expect(horarioPassou(HOJE, "07:00", HOJE, `${HOJE} 10:42`)).toBe(true);
    expect(horarioPassou(HOJE, "11:00", HOJE, `${HOJE} 10:42`)).toBe(false);
    expect(horarioPassou("2099-01-01", "07:00", HOJE, `${HOJE} 10:42`)).toBe(false);
  });
  it("a atendente não marca aula; o gestor marca", () => {
    const s = seed;
    const base = { alunoId: "A11", instrutorId: "F7", veiculoId: "VE2", data: HOJE, hora: "07:00", hoje: HOJE, agora: `${HOJE} 10:42` };
    const de = (cargo: string) => s.funcionarios.find((f) => f.cargo === cargo && f.ativo)!.id;
    const msg = /horário de hoje já passou/;
    expect(conferirAula(s, { ...base, usuarioId: de("atendente") }).some((m) => msg.test(m))).toBe(true);
    expect(conferirAula(s, { ...base, usuarioId: de("gestor") }).some((m) => msg.test(m))).toBe(false);
    expect(conferirAula(s, { ...base, hora: "11:00", usuarioId: de("atendente") }).some((m) => msg.test(m))).toBe(false);
  });
  it("a grade trava a célula livre que já passou", () => {
    // o relógio dos testes marca 08:00 do dia fixo
    const s = seed;
    const c = celulaGrade(s, { veiculoId: "VE2", instrutorId: "F7", data: HOJE, hora: "07:00", hoje: HOJE });
    expect(["passado", "aula", "exame", "viagem", "bloqueado"]).toContain(c.tipo);
    expect(c.tipo).not.toBe("livre");
  });
});
