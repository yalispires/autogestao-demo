import { describe, expect, it } from "vitest";
import { maskCep, maskCpf, maskTelefone, maskUf } from "./mask";

describe("máscaras de entrada", () => {
  it("CPF aceita no máximo 11 dígitos e ignora letras", () => {
    expect(maskCpf("16899535009999")).toBe("168.995.350-09");
    expect(maskCpf("abc168x995")).toBe("168.995");
    expect(maskCpf("1689")).toBe("168.9");
    expect(maskCpf("")).toBe("");
  });
  it("telefone aceita no máximo 11 dígitos", () => {
    expect(maskTelefone("11912345678999")).toBe("(11) 91234-5678");
    expect(maskTelefone("1132145678")).toBe("(11) 3214-5678");
    expect(maskTelefone("1")).toBe("(1");
  });
  it("CEP aceita no máximo 8 dígitos", () => {
    expect(maskCep("010010009999")).toBe("01001-000");
  });
  it("UF só 2 letras maiúsculas", () => {
    expect(maskUf("s1p9x")).toBe("SP");
  });
});
